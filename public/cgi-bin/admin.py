#!/usr/bin/env python3

import hashlib
import hmac
import json
import datetime
import os
import re
import site
import subprocess
import sys
import time
import urllib.request
from http.cookies import SimpleCookie
import traceback

sys.path.append(site.getusersitepackages())

mysql_driver = None
try:
    import mysql.connector as mysql_driver
except ImportError:
    try:
        import pymysql as mysql_driver
    except ImportError:
        pass

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SECRETS_PATH = os.path.join(BASE_DIR, "secrets.json")
COOKIE_NAME = "egon_admin_session"
# 24 hours in seconds
COOKIE_MAX_AGE = 24 * 60 * 60
PRESENTATIONS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "presentations"))
MODELS_CACHE_PATH = os.path.join("/tmp", "egon_models_cache.json")
MODELS_CACHE_TTL = 24 * 60 * 60


def load_config():
    with open(SECRETS_PATH, "r", encoding="utf-8") as secrets_file:
        return json.load(secrets_file)


def save_config(config):
    tmp_path = f"{SECRETS_PATH}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as tmp_file:
        json.dump(config, tmp_file, indent=2, ensure_ascii=False)
    os.chmod(tmp_path, 0o600)
    os.replace(tmp_path, SECRETS_PATH)


def is_ai_enabled(config):
    value = config.get("AI_DISABLED", False)
    if isinstance(value, str):
        disabled = value.strip().lower() in ("true", "1", "yes", "on", "disabled")
    else:
        disabled = bool(value)
    return not disabled


def send_json(status_code, payload, extra_headers=None):
    status_text = {
        200: "200 OK",
        400: "400 Bad Request",
        401: "401 Unauthorized",
        404: "404 Not Found",
        405: "405 Method Not Allowed",
        409: "409 Conflict",
        500: "500 Internal Server Error",
    }.get(status_code, f"{status_code} Error")
    print(f"Status: {status_text}")
    print("Content-Type: application/json; charset=utf-8")
    print("Cache-Control: no-store")
    print("X-Content-Type-Options: nosniff")
    if extra_headers:
        for header in extra_headers:
            print(header)
    print()
    print(json.dumps(payload, ensure_ascii=False, default=json_default))
    sys.stdout.flush()
    sys.exit(0)


def json_default(value):
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def read_json_body():
    content_length = int(os.environ.get("CONTENT_LENGTH", "0") or "0")
    if content_length <= 0:
        return {}
    raw_body = sys.stdin.buffer.read(content_length)
    try:
        return json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return {}


def get_db(config):
    return mysql_driver.connect(
        host=config["DB_HOST"],
        user=config["DB_USER"],
        password=config["DB_PASSWORD"],
        database=config["DB_NAME"],
        charset="utf8mb4",
    )


def get_available_models(api_key, current_model):
    # 1. Return cached list if fresh (< 24h old)
    if os.path.exists(MODELS_CACHE_PATH):
        try:
            with open(MODELS_CACHE_PATH, "r", encoding="utf-8") as cache_file:
                cached = json.load(cache_file)
            if time.time() - cached.get("timestamp", 0) < MODELS_CACHE_TTL and cached.get("models"):
                models = cached["models"]
                if current_model and current_model not in models:
                    models = [current_model] + models
                return models
        except Exception:
            pass

    # 2. Fetch live models from OpenAI
    api_base = "https://" + "api" + "." + "openai" + ".com/v1"
    blocked_keywords = (
        "audio", "realtime", "transcribe", "tts", "whisper",
        "dall-e", "image", "embedding", "moderation", "search",
        "codex", "health", "med", "live", "ft:", "instruct", "nano"
    )
    date_suffix_re = re.compile(r"-\d{4}(-\d{2}-\d{2}|\d{4})$")

    try:
        req = urllib.request.Request(
            f"{api_base}/models",
            headers={
                "Authorization": f"Bearer {api_key}",
                "User-Agent": "EgonBrandFlash/1.0",
            },
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))

        filtered = []
        for item in data.get("data", []):
            mid = item.get("id", "")
            if not mid.startswith(("gpt-", "o3", "o4")):
                continue
            if mid.startswith(("gpt-3", "gpt-4")):
                continue
            if any(kw in mid.lower() for kw in blocked_keywords):
                continue
            if date_suffix_re.search(mid):
                continue
            filtered.append(mid)

        models = sorted(set(filtered), reverse=True)
        if current_model and current_model not in models:
            models.insert(0, current_model)

        try:
            with open(MODELS_CACHE_PATH, "w", encoding="utf-8") as cache_file:
                json.dump({"timestamp": time.time(), "models": models}, cache_file)
        except Exception:
            pass

        return models
    except Exception:
        # Fallback if OpenAI /models is temporarily unreachable
        return [current_model] if current_model else ["gpt-6.1-sol"]


def delete_presentation(presentation_filename, presentation_url=None):
    if presentation_filename:
        filename = os.path.basename(str(presentation_filename))
        if filename != str(presentation_filename):
            return
    elif presentation_url:
        filename = os.path.basename(str(presentation_url).split("?", 1)[0])
    else:
        return
    if not filename:
        return
    presentation_path = os.path.abspath(os.path.join(PRESENTATIONS_DIR, filename))
    if os.path.dirname(presentation_path) != PRESENTATIONS_DIR:
        return
    try:
        if os.path.isfile(presentation_path):
            os.remove(presentation_path)
    except OSError:
        pass


def sign_expiration(expiration, secret):
    payload = str(expiration).encode("ascii")
    signature = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return f"{expiration}.{signature}"


def verify_cookie(cookie_value, secret):
    if not cookie_value or "." not in cookie_value:
        return False
    expiration_text, supplied_signature = cookie_value.rsplit(".", 1)
    try:
        expiration = int(expiration_text)
    except ValueError:
        return False
    expected_signature = hmac.new(
        secret.encode("utf-8"),
        expiration_text.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(supplied_signature, expected_signature):
        return False
    return expiration > int(time.time())


def get_cookie_value():
    raw_cookie = os.environ.get("HTTP_COOKIE", "")
    cookie = SimpleCookie()
    try:
        cookie.load(raw_cookie)
    except Exception:
        return None
    morsel = cookie.get(COOKIE_NAME)
    return morsel.value if morsel else None


def session_cookie(value, max_age):
    expires = int(time.time()) + max_age
    expires_text = time.strftime(
        "%a, %d-%b-%Y %H:%M:%S GMT",
        time.gmtime(expires),
    )
    return (
        f"{COOKIE_NAME}={value}; "
        f"Max-Age={max_age}; "
        f"Expires={expires_text}; "
        "Path=/; HttpOnly; Secure; SameSite=Strict"
    )


def handle_login(config, body=None):
    if body is None:
        body = read_json_body()
    username = str(body.get("username") or "")
    password = str(body.get("password") or "")
    submitted_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()

    username_valid = hmac.compare_digest(username, str(config["BO_USER"]))
    password_valid = hmac.compare_digest(submitted_hash, str(config["BO_PASS_HASH"]).lower())

    if not (username_valid and password_valid):
        time.sleep(1)
        send_json(401, {"error": "Identifiants incorrects."})

    try:
        secret = str(config["BO_SECRET"])
        expiration = int(time.time()) + COOKIE_MAX_AGE
        cookie_value = sign_expiration(expiration, secret)
        cookie_header = session_cookie(cookie_value, COOKIE_MAX_AGE)
    except Exception:
        traceback.print_exc(file=sys.stderr)
        send_json(500, {"error": "Impossible de créer la session."})
    send_json(
        200,
        {"authenticated": True},
        [f"Set-Cookie: {cookie_header}"],
    )


def handle_logout():
    send_json(
        200,
        {"authenticated": False},
        [f"Set-Cookie: {session_cookie('', 0)}"],
    )


def handle_fetch(config):
    cookie_value = get_cookie_value()
    if not verify_cookie(cookie_value, str(config["BO_SECRET"])):
        send_json(401, {"error": "Authentification requise."})

    current_model = str(config.get("MODEL", "gpt-6.1-sol"))
    available_models = get_available_models(str(config.get("OPENAI_API_KEY", "")), current_model)

    db_connection = None
    try:
        db_connection = get_db(config)
        cursor = db_connection.cursor()
        cursor.execute("SHOW COLUMNS FROM submissions")
        available_columns = {row[0] for row in cursor.fetchall()}
        core_columns = [
            "id",
            "UNIX_TIMESTAMP(created_at) AS created_at",
            "brand_name",
            "email",
            "status",
            "pptx_url",
            "error_message",
        ]
        optional_columns = [
            "model",
            "first_name",
            "last_name",
            "job_title",
            "instagram_url",
            "website_url",
        ]
        selected_columns = core_columns + [
            column for column in optional_columns if column in available_columns
        ]
        cursor.execute(
            f"SELECT {', '.join(selected_columns)} "
            "FROM submissions ORDER BY created_at DESC"
        )
        columns = [description[0] for description in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
        answer_duration = float(config.get("ANSWER_DURATION", 0))
        for row in rows:
            created_at_epoch = row.get("created_at")
            try:
                if created_at_epoch is None:
                    continue
                created_at_epoch = float(created_at_epoch)
                row["created_at"] = datetime.datetime.fromtimestamp(
                    created_at_epoch,
                    tz=datetime.timezone.utc,
                ).isoformat(timespec="seconds").replace("+00:00", "Z")
                row["answer_deadline"] = datetime.datetime.fromtimestamp(
                    created_at_epoch + answer_duration * 60 * 60,
                    tz=datetime.timezone.utc,
                ).isoformat(timespec="seconds").replace("+00:00", "Z")
            except (OverflowError, TypeError, ValueError):
                pass
        cursor.close()
        send_json(
            200,
            {
                "submissions": rows,
                "current_model": current_model,
                "available_models": available_models,
                "ai_enabled": is_ai_enabled(config),
                "quota_exceeded": bool(config.get("QUOTA_EXCEEDED", False)),
                "answer_duration": answer_duration,
            },
        )
    except Exception as error:
        send_json(
            500,
            {
                "error": "Erreur base de données.",
                "details": f"{type(error).__name__}: {error}",
            },
        )
    finally:
        if db_connection:
            db_connection.close()


def handle_action(config, body):
    cookie_value = get_cookie_value()
    if not verify_cookie(cookie_value, str(config["BO_SECRET"])):
        send_json(401, {"error": "Authentification requise."})

    action = str(body.get("action") or "")

    # Action 1: Reset quota exceeded flag in secrets.json
    if action == "reset_quota":
        try:
            config["QUOTA_EXCEEDED"] = False
            save_config(config)
            send_json(200, {"quota_exceeded": False})
        except Exception:
            send_json(500, {"error": "Impossible de réactiver le service."})

    # Action 2: Enable or disable AI generation in secrets.json
    if action == "set_ai_enabled":
        if "enabled" not in body:
            send_json(400, {"error": "Valeur IA invalide."})
        enabled = body.get("enabled")
        if not isinstance(enabled, bool):
            send_json(400, {"error": "Valeur IA invalide."})
        try:
            config["AI_DISABLED"] = not enabled
            config.pop("AI_ENABLED", None)
            save_config(config)
            send_json(200, {"updated": True, "ai_enabled": enabled})
        except Exception:
            send_json(500, {"error": "Impossible de sauvegarder le réglage IA."})

    # Action 3: Update default active model in secrets.json
    if action == "set_model":
        new_model = str(body.get("model") or "").strip()
        if not new_model or not re.fullmatch(r"[a-zA-Z0-9._-]+", new_model):
            send_json(400, {"error": "Nom de modèle invalide."})
        try:
            config["MODEL"] = new_model
            save_config(config)
            send_json(200, {"updated": True, "current_model": new_model})
        except Exception:
            send_json(500, {"error": "Impossible de sauvegarder le modèle."})

    submission_id = body.get("id")
    try:
        submission_id = int(submission_id)
    except (TypeError, ValueError):
        send_json(400, {"error": "Identifiant invalide."})

    db_connection = None
    try:
        db_connection = get_db(config)
        cursor = db_connection.cursor()

        # Action 3: Toggle between completed and sent statuses
        if action == "toggle_sent":
            cursor.execute(
                "UPDATE submissions SET status=CASE "
                "WHEN status='completed' THEN 'sent' "
                "WHEN status='sent' THEN 'completed' "
                "ELSE status END "
                "WHERE id=%s AND status IN ('completed', 'sent')",
                (submission_id,),
            )
            db_connection.commit()
            toggled = cursor.rowcount > 0
            cursor.close()
            if not toggled:
                send_json(409, {"error": "Cette entrée ne peut pas être marquée comme envoyée."})
            send_json(200, {"toggled": True, "id": submission_id})

        # Action 4: Delete a submission entry from the database and remove its presentation file
        if action == "delete":
            cursor.execute(
                "SELECT pptx_filename, pptx_url FROM submissions WHERE id=%s",
                (submission_id,),
            )
            presentation_row = cursor.fetchone()
            presentation_filename = presentation_row[0] if presentation_row else None
            presentation_url = presentation_row[1] if presentation_row else None
            cursor.execute("DELETE FROM submissions WHERE id=%s", (submission_id,))
            db_connection.commit()
            deleted = cursor.rowcount > 0
            cursor.close()
            if not deleted:
                send_json(404, {"error": "Entrée introuvable."})
            delete_presentation(presentation_filename, presentation_url)
            send_json(200, {"deleted": True, "id": submission_id})

        # Action 5: Retry a failed or completed submission by resetting its status and re-queuing it for processing
        if action == "retry":
            chosen_model = str(body.get("model") or config.get("MODEL", "gpt-6.1-sol")).strip()
            if not re.fullmatch(r"[a-zA-Z0-9._-]+", chosen_model):
                send_json(400, {"error": "Nom de modèle invalide."})
            secondary_prompt = str(body.get("secondary_prompt") or "").strip()
            if len(secondary_prompt) > 4000:
                send_json(400, {"error": "Le prompt secondaire est trop long."})

            cursor.execute(
                "SELECT pptx_filename FROM submissions "
                "WHERE id=%s AND status IN ('failed', 'completed')",
                (submission_id,),
            )
            presentation_row = cursor.fetchone()
            if not presentation_row:
                cursor.close()
                send_json(409, {"error": "Cette entrée ne peut pas être relancée."})

            presentation_filename = presentation_row[0]
            cursor.execute(
                "UPDATE submissions SET status='pending', model=%s, error_message=NULL, "
                "pptx_url=NULL, pptx_filename=NULL "
                "WHERE id=%s AND status IN ('failed', 'completed')",
                (chosen_model, submission_id),
            )
            db_connection.commit()
            retried = cursor.rowcount > 0
            cursor.close()
            if not retried:
                send_json(409, {"error": "Cette entrée ne peut pas être relancée."})
            delete_presentation(presentation_filename)

            host = os.environ.get("HTTP_HOST", "").strip()
            site_url = f"https://{host}" if host else str(config.get("SITE_URL", ""))
            generate_script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "generate.py")
            subprocess.Popen(
                [sys.executable, generate_script, "--worker", str(submission_id), site_url, secondary_prompt],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
                close_fds=True,
            )
            send_json(200, {"retried": True, "id": submission_id, "model": chosen_model})

        cursor.close()
        send_json(400, {"error": "Action invalide."})
    except Exception:
        send_json(500, {"error": "Erreur base de données."})
    finally:
        if db_connection:
            db_connection.close()


def main():
    if mysql_driver is None:
        send_json(500, {"error": "Pilote de base de données indisponible."})

    try:
        config = load_config()
    except Exception:
        send_json(500, {"error": "Configuration indisponible."})

    method = os.environ.get("REQUEST_METHOD", "GET").upper()
    if method == "POST":
        body = read_json_body()
        if body.get("action") == "logout":
            handle_logout()
        if body.get("action") in ("delete", "retry", "toggle_sent", "set_model", "set_ai_enabled", "reset_quota"):
            handle_action(config, body)
        handle_login(config, body)
    if method == "GET":
        handle_fetch(config)
    send_json(405, {"error": "Méthode non autorisée."})


if __name__ == "__main__":
    main()
