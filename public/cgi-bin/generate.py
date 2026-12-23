#!/usr/bin/env python3
import os
import sys
import json
import uuid
import time
import subprocess
import re
import urllib.request
import urllib.error
import site
from email.message import EmailMessage
import shutil

sys.path.append(site.getusersitepackages())

try:
    import mysql.connector as mysql_driver
except ImportError:
    import pymysql as mysql_driver

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SECRETS_PATH = os.path.join(BASE_DIR, "secrets.json")
PRESENTATIONS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "presentations"))

MAX_IP_24H = 2
MAX_DAILY_TOTAL = 10
MIN_ELAPSED_MS = 3000

def get_client_ip():
    fwd = os.environ.get("HTTP_X_FORWARDED_FOR", "")
    return (fwd.split(",")[0] if fwd else os.environ.get("REMOTE_ADDR", "unknown")).strip()[:45]

def load_config():
    with open(SECRETS_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def is_ai_enabled(config):
    value = config.get("AI_DISABLED", False)
    if isinstance(value, str):
        disabled = value.strip().lower() in ("true", "1", "yes", "on", "disabled")
    else:
        disabled = bool(value)
    return not disabled


def normalize_website_url(value):
    normalized = str(value or "").strip()
    if not normalized:
        return ""
    if re.match(r"^https?://", normalized, re.I):
        return normalized
    return f"https://{normalized.lstrip('/')}"


def normalize_instagram_url(value):
    normalized = str(value or "").strip()
    if not normalized:
        return ""
    if re.match(r"^https?://", normalized, re.I):
        return normalized
    if re.match(r"^www\.instagram\.com/", normalized, re.I):
        return f"https://{normalized}"
    if re.match(r"^instagram\.com/", normalized, re.I):
        return f"https://www.{normalized}"
    handle = normalized.lstrip("@/").rstrip("/")
    if re.fullmatch(r"[a-zA-Z0-9._]+", handle):
        return f"https://www.instagram.com/{handle}/"
    return normalized


def get_db(config):
    return mysql_driver.connect(
        host=config["DB_HOST"],
        user=config["DB_USER"],
        password=config["DB_PASSWORD"],
        database=config["DB_NAME"],
        charset="utf8mb4"
    )


def send_json(status_code, payload):
    status_text = "200 OK" if status_code == 200 else f"{status_code} Error"
    print(f"Status: {status_text}")
    print("Content-Type: application/json; charset=utf-8")
    print("Access-Control-Allow-Origin: *")
    print("Access-Control-Allow-Methods: POST, OPTIONS")
    print("Access-Control-Allow-Headers: Content-Type")
    print()
    print(json.dumps(payload, ensure_ascii=False))
    sys.stdout.flush()
    sys.exit(0)


def send_notification_email(config, subject, body):
    recipients = config.get("NOTIFY_TO", [])
    if isinstance(recipients, str):
        recipients = [r.strip() for r in recipients.split(",") if r.strip()]
    if not recipients:
        return

    sender = config.get("NOTIFY_FROM", "noreply@egonparis.com")
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"Egon Brand Flash <{sender}>"
    msg["To"] = ", ".join(recipients)
    msg.set_content(body)

    sendmail_path = shutil.which("sendmail") or "/usr/sbin/sendmail"
    if os.path.exists(sendmail_path):
        proc = subprocess.Popen([sendmail_path, "-t", "-oi"], stdin=subprocess.PIPE)
        proc.communicate(msg.as_bytes())


# ==============================================================
# BACKGROUND WORKER (Runs OpenAI + Saves to MySQL & Disk)
# ==============================================================
def run_background_worker(submission_id, site_url=None, secondary_prompt=None):
    API_BASE = "https://" + "api" + "." + "openai" + ".com/v1"
    config = load_config()
    db_conn = get_db(config)

    def mark_failed(err_msg):
        if db_conn and submission_id:
            try:
                cur = db_conn.cursor()
                cur.execute(
                    "UPDATE submissions SET status='failed', error_message=%s WHERE id=%s",
                    (err_msg[:2000], submission_id)
                )
                db_conn.commit()

                send_notification_email(
                    config,
                    f"[Egon Brand Flash] Échec génération (#{submission_id})",
                    f"La génération a échoué pour l'entrée #{submission_id}.\n\nErreur : {err_msg}"
                )
            except Exception:
                pass
        sys.exit(1)

    try:
        cur = db_conn.cursor()
        cur.execute(
            """
            SELECT brand_name, website_url, instagram_url, email, first_name, last_name, job_title, industry, competitors, strategic_challenge, language, model
            FROM submissions WHERE id = %s
            """,
            (submission_id,)
        )
        row = cur.fetchone()
        if not row:
            sys.exit(1)

        brand_name, website_url, instagram_url, email, first_name, last_name, job_title, industry, competitors, strategic_challenge, language, active_model = row
        normalized_website_url = normalize_website_url(website_url)
        normalized_instagram_url = normalize_instagram_url(instagram_url)
        if normalized_website_url != website_url or normalized_instagram_url != instagram_url:
            cur.execute(
                "UPDATE submissions SET website_url=%s, instagram_url=%s WHERE id=%s",
                (normalized_website_url, normalized_instagram_url, submission_id)
            )
            db_conn.commit()
            website_url = normalized_website_url
            instagram_url = normalized_instagram_url

        if not is_ai_enabled(config):
            cur.execute(
                """
                UPDATE submissions
                SET openai_response_id = NULL,
                    pptx_filename = NULL,
                    pptx_url = NULL,
                    status = 'completed',
                    error_message = NULL
                WHERE id = %s
                """,
                (submission_id,)
            )
            db_conn.commit()
            cur.close()
            db_conn.close()
            try:
                send_notification_email(
                    config,
                    f"[Egon Brand Flash] Diagnostic demandé : {brand_name}",
                    (
                        f"Une nouvelle demande Egon Brand Flash a été enregistrée sans génération IA.\n\n"
                        f"- Marque : {brand_name}\n"
                        f"- Nom : {first_name} {last_name}\n"
                        f"- Fonction : {job_title}\n"
                        f"- Site web : {website_url}\n"
                        f"- Compte Instagram : {instagram_url}\n"
                        f"- Secteur : {industry}\n"
                        f"- Prospect : {email}\n"
                        f"- Langue : {language}\n"
                        f"- Modèle : {active_model}\n"
                    )
                )
            except Exception:
                pass
            return

        # Normalize short language codes from Redux ('fr' -> 'Français', 'en' -> 'English')
        lang_map = {"fr": "Français", "en": "English"}
        full_language = lang_map.get(language.lower(), language)

        # Replace the 6 {{variables}} directly inside the System Prompt
        system_instructions = config["SYSTEM_PROMPT"]
        replacements = {
            "{{brand_name}}": brand_name,
            "{{website_url}}": website_url,
            "{{industry}}": industry,
            "{{competitors}}": competitors,
            "{{strategic_challenge}}": strategic_challenge,
            "{{language}}": full_language
        }
        for placeholder, val in replacements.items():
            system_instructions = system_instructions.replace(placeholder, val)
        secondary_prompt = str(secondary_prompt or "").strip()
        if secondary_prompt:
            system_instructions = (
                f"{system_instructions}\n\n"
                "PROMPT SECONDAIRE FOURNI PAR L'ADMINISTRATEUR "
                "(instructions complémentaires à respecter en plus du prompt maître ci-dessus) :\n"
                f"{secondary_prompt}"
            )

        user_prompt = (
            f"Lance le diagnostic EGON BRAND FLASH pour la marque '{brand_name}' ({website_url}). "
            f"Secteur : {industry}. Concurrents : {competitors}. Enjeu : {strategic_challenge}. "
            f"Langue de restitution : {full_language}. "
            f"Produis la restitution texte interne complète (Livrable N°1) ET génère le fichier .pptx prospect (Livrable N°2) via Code Interpreter."
        )

        code_interpreter_tool = {"type": "code_interpreter", "container": {"type": "auto"}}
        if config.get("LOGO_FILE_ID"):
            code_interpreter_tool["container"]["file_ids"] = [config["LOGO_FILE_ID"]]

        openai_payload = {
            "model": active_model,
            "background": True,
            "instructions": system_instructions,
            "input": user_prompt,
            "tools": [
                {"type": "web_search"},
                code_interpreter_tool
            ]
        }

        # 1. Start the background task on OpenAI
        start_req = urllib.request.Request(
            f"{API_BASE}/responses",
            data=json.dumps(openai_payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {config['OPENAI_API_KEY']}",
                "Content-Type": "application/json",
                "User-Agent": "EgonBrandFlash/1.0"
            },
            method="POST"
        )

        with urllib.request.urlopen(start_req, timeout=60) as resp:
            job = json.loads(resp.read().decode("utf-8"))

        response_id = job.get("id", "")

        cur.execute(
            "UPDATE submissions SET openai_response_id=%s WHERE id=%s",
            (response_id, submission_id)
        )
        db_conn.commit()

        # 2. Poll OpenAI every 10 seconds (up to 15 minutes) until finished
        max_polls = 90
        openai_result = job
        for _ in range(max_polls):
            status = openai_result.get("status")
            if status == "completed":
                break
            if status in ("failed", "cancelled", "incomplete"):
                err_detail = json.dumps(openai_result.get("error") or openai_result.get("incomplete_details"))
                mark_failed(f"OpenAI job {status}: {err_detail}")

            time.sleep(10)
            poll_req = urllib.request.Request(
                f"{API_BASE}/responses/{response_id}",
                headers={
                    "Authorization": f"Bearer {config['OPENAI_API_KEY']}",
                    "User-Agent": "EgonBrandFlash/1.0"
                },
                method="GET"
            )
            with urllib.request.urlopen(poll_req, timeout=60) as poll_resp:
                openai_result = json.loads(poll_resp.read().decode("utf-8"))
        else:
            mark_failed("OpenAI background job exceeded 15 minutes.")

        # Extract BOTH the internal text report AND the generated .pptx file reference
        file_id = None
        container_id = None

        for item in openai_result.get("output", []):
            if item.get("type") == "message":
                for content in item.get("content", []):
                    for ann in content.get("annotations", []):
                        ann_filename = ann.get("filename", "").lower()
                        if ann.get("type") == "container_file_citation" and ann_filename.endswith(".pptx"):
                            file_id = ann.get("file_id")
                            container_id = ann.get("container_id")
                        elif ann.get("type") == "file_citation" and ann_filename.endswith(".pptx"):
                            file_id = ann.get("file_id")

        if not file_id:
            cur.execute(
                """
                UPDATE submissions
                SET openai_response_id = %s,
                    status = 'failed',
                    error_message = %s
                WHERE id = %s
                """,
                (response_id, "OpenAI completed the text report but did not output a .pptx file.", submission_id)
            )
            db_conn.commit()
            cur.close()
            db_conn.close()
            send_notification_email(
                config,
                f"[Egon Brand Flash] Diagnostic effectué (#{submission_id})",
                f"Le diagnostic a été réalisé mais la génération du PPTX a échoué"
            )
            sys.exit(1)

        if container_id:
            download_url = f"{API_BASE}/containers/{container_id}/files/{file_id}/content"
        else:
            download_url = f"{API_BASE}/files/{file_id}/content"

        dl_req = urllib.request.Request(
            download_url,
            headers={
                "Authorization": f"Bearer {config['OPENAI_API_KEY']}",
                "User-Agent": "EgonBrandFlash/1.0"
            },
            method="GET"
        )

        os.makedirs(PRESENTATIONS_DIR, exist_ok=True)
        safe_brand = "".join(c for c in brand_name if c.isalnum() or c in ("-", "_")).strip() or "Brand"
        safe_lang = "".join(c for c in full_language if c.isalnum()).strip() or "FR"
        filename = f"EGON_BRAND_FLASH_{safe_brand}_{safe_lang}_{uuid.uuid4().hex[:6]}.pptx"
        local_filepath = os.path.join(PRESENTATIONS_DIR, filename)

        with urllib.request.urlopen(dl_req, timeout=60) as file_resp:
            # Verify the downloaded bytes start with b"PK" (valid .pptx ZIP archive)
            file_bytes = file_resp.read()
            if not file_bytes.startswith(b"PK"):
                mark_failed("Downloaded file from OpenAI is not a valid .pptx archive.")
            with open(local_filepath, "wb") as out_file:
                out_file.write(file_bytes)

        base_url = (site_url or config["SITE_URL"]).rstrip("/")
        pptx_url = f"{base_url}/presentations/{filename}"

        cur.execute(
            """
            UPDATE submissions
            SET openai_response_id = %s,
                pptx_filename = %s,
                pptx_url = %s,
                status = 'completed',
                error_message = NULL
            WHERE id = %s
            """,
            (response_id, filename, pptx_url, submission_id)
        )
        db_conn.commit()
        cur.close()
        db_conn.close()

        try:
            send_notification_email(
                config,
                f"[Egon Brand Flash] Nouveau diagnostic prêt : {brand_name}",
                (
                    f"Un nouveau diagnostic Egon Brand Flash est prêt pour validation.\n\n"
                    f"- Marque : {brand_name}\n"
                    f"- Nom : {first_name} {last_name}\n"
                    f"- Fonction : {job_title}\n"
                    f"- Site web : {website_url}\n"
                    f"- Compte Instagram : {instagram_url}\n"
                    f"- Secteur : {industry}\n"
                    f"- Prospect : {email}\n"
                    f"- Langue : {full_language}\n"
                    f"- Modèle : {active_model}\n\n"
                    f"Télécharger la présentation (.pptx) :\n{pptx_url}"
                )
            )
        except Exception:
            pass

    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        if e.code == 429 and "insufficient_quota" in err_body:
            # Flag quota exhaustion in secrets.json so new visitors get a polite maintenance message
            try:
                config["QUOTA_EXCEEDED"] = True
                tmp_path = f"{SECRETS_PATH}.tmp"
                with open(tmp_path, "w", encoding="utf-8") as tf:
                    json.dump(config, tf, indent=2, ensure_ascii=False)
                os.chmod(tmp_path, 0o600)
                os.replace(tmp_path, SECRETS_PATH)
            except Exception:
                pass
            mark_failed(
                "BUDGET OPENAI ATTEINT (HTTP 429 insufficient_quota) — "
                "Rechargez les crédits OpenAI puis cliquez sur « Réactiver le service » dans le dashboard admin."
            )
        mark_failed(f"OpenAI HTTP {e.code}: {err_body}")
    except Exception as e:
        mark_failed(f"Worker error: {str(e)}")


# ==============================================================
# CGI ENTRY POINT (Validates, Inserts 'pending', Spawns Worker)
# ==============================================================
if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--worker":
        arg_site_url = sys.argv[3] if len(sys.argv) >= 4 else None
        arg_secondary_prompt = sys.argv[4] if len(sys.argv) >= 5 else None
        run_background_worker(int(sys.argv[2]), arg_site_url, arg_secondary_prompt)
        sys.exit(0)

    if os.environ.get("REQUEST_METHOD") == "OPTIONS":
        send_json(200, {"status": "ok"})

    if os.environ.get("REQUEST_METHOD") != "POST":
        send_json(405, {"error": "Method not allowed. Use POST."})

    try:
        config = load_config()
    except Exception as e:
        send_json(500, {"error": f"Failed to load server config: {str(e)}"})

    if config.get("QUOTA_EXCEEDED"):
        send_json(503, {
            "error": "Le service Egon Brand Flash connaît actuellement une forte affluence. Merci de renouveler votre demande ultérieurement."
        })

    try:
        content_length = int(os.environ.get("CONTENT_LENGTH", 0))
        raw_body = sys.stdin.read(content_length)
        data = json.loads(raw_body)
    except Exception:
        send_json(400, {"error": "Invalid JSON payload from form."})

    # Honey pot check
    if str(data.get("fax", "")).strip():
        send_json(200, {"status": "queued", "submission_id": 0})

    # Speed check
    if data.get("elapsed_ms", 99999) < MIN_ELAPSED_MS:
        send_json(429, {"error": "Soumission trop rapide."})

    brand_name = data.get("brand_name", "").strip()
    email = data.get("email", "").strip()
    first_name = data.get("first_name", "").strip()
    last_name = data.get("last_name", "").strip()
    job_title = data.get("job_title", "").strip()
    instagram_url = data.get("instagram_url", "").strip()
    website_url = data.get("website_url", "").strip()
    instagram_url = normalize_instagram_url(instagram_url)
    website_url = normalize_website_url(website_url)
    industry = data.get("industry", "").strip()
    competitors = data.get("competitors", "").strip()
    strategic_challenge = data.get("strategic_challenge", "").strip()
    language = data.get("language", "Français").strip()

    if not all([brand_name, email, first_name, last_name, website_url, industry, competitors]):
        send_json(400, {"error": "Tous les champs obligatoires doivent être remplis."})

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        send_json(400, {"error": "Une adresse e-mail valide est requise."})

    try:
        db_conn = get_db(config)
        cursor = db_conn.cursor()
        client_ip = get_client_ip()
        active_model = config.get("MODEL", "gpt-6.1-sol")

        # 1. Per-IP Rate Limit (max 2 submissions per 24h)
        cursor.execute(
            "SELECT COUNT(*) FROM submissions WHERE ip_address = %s AND created_at >= NOW() - INTERVAL 1 DAY",
            (client_ip,)
        )
        if cursor.fetchone()[0] >= MAX_IP_24H:
            cursor.close()
            db_conn.close()
            send_json(429, {
                "error": "Limite quotidienne atteinte."
            })

        # 2. Global Daily Safety Cap (max 10 submissions per 24h)
        cursor.execute(
            "SELECT COUNT(*) FROM submissions WHERE created_at >= NOW() - INTERVAL 1 DAY"
        )
        if cursor.fetchone()[0] >= MAX_DAILY_TOTAL:
            cursor.close()
            db_conn.close()
            send_json(429, {
                "error": "Capacité quotidienne atteinte. Merci de renouveler votre demande demain."
            })

        insert_sql = """
            INSERT INTO submissions
            (brand_name, email, first_name, last_name, job_title, website_url, instagram_url,
            industry, competitors, strategic_challenge, language, ip_address, model, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'pending')
        """
        cursor.execute(insert_sql, (
            brand_name, email, first_name, last_name, job_title, website_url, instagram_url, industry, competitors, strategic_challenge, language, client_ip, active_model
        ))
        db_conn.commit()
        submission_id = cursor.lastrowid
        cursor.close()
        db_conn.close()
    except Exception as e:
        if "1062" in str(e) or "Duplicate entry" in str(e):
            send_json(409, {
                "error": "Un diagnostic Egon Brand Flash a déjà été demandé avec cette adresse e-mail."
            })
        send_json(500, {"error": f"Database insert error: {str(e)}"})

    host = os.environ.get("HTTP_HOST", "").strip()
    current_site_url = f"https://{host}" if host else config["SITE_URL"]

    # Launch detached background worker and immediately return 200 OK to React
    subprocess.Popen(
        [sys.executable, os.path.abspath(__file__), "--worker", str(submission_id), current_site_url],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        close_fds=True
    )

    send_json(200, {
        "status": "queued",
        "submission_id": submission_id
    })
