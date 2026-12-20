#!/usr/bin/env python3

import hashlib
import hmac
import json
import os
import site
import subprocess
import sys
import time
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


def load_config():
    with open(SECRETS_PATH, "r", encoding="utf-8") as secrets_file:
        return json.load(secrets_file)


def send_json(status_code, payload, extra_headers=None):
    status_text = {
        200: "200 OK",
        401: "401 Unauthorized",
        405: "405 Method Not Allowed",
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

    db_connection = None
    try:
        db_connection = get_db(config)
        cursor = db_connection.cursor()
        cursor.execute(
            """
            SELECT id, created_at, brand_name, email, status,
                   pptx_url, internal_report, error_message
            FROM submissions
            ORDER BY created_at DESC
            """
        )
        columns = [description[0] for description in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
        cursor.close()
        send_json(200, {"submissions": rows})
    except Exception:
        send_json(500, {"error": "Erreur base de données."})
    finally:
        if db_connection:
            db_connection.close()


def handle_action(config, body):
    cookie_value = get_cookie_value()
    if not verify_cookie(cookie_value, str(config["BO_SECRET"])):
        send_json(401, {"error": "Authentification requise."})

    action = str(body.get("action") or "")
    submission_id = body.get("id")
    try:
        submission_id = int(submission_id)
    except (TypeError, ValueError):
        send_json(400, {"error": "Identifiant invalide."})

    db_connection = None
    try:
        db_connection = get_db(config)
        cursor = db_connection.cursor()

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

        if action == "retry":
            cursor.execute(
                "SELECT pptx_filename FROM submissions "
                "WHERE id=%s AND status='failed'",
                (submission_id,),
            )
            presentation_row = cursor.fetchone()
            presentation_filename = presentation_row[0] if presentation_row else None
            cursor.execute(
                "UPDATE submissions SET status='pending', error_message=NULL, "
                "pptx_url=NULL, pptx_filename=NULL, internal_report=NULL "
                "WHERE id=%s AND status='failed'",
                (submission_id,),
            )
            db_connection.commit()
            retried = cursor.rowcount > 0
            cursor.close()
            if not retried:
                send_json(409, {"error": "Cette entrée ne peut pas être relancée."})
            delete_presentation(presentation_filename)

            host = os.environ.get("HTTP_HOST", "").strip()
            site_url = f"https://{host}" if host else str(config.get("SITE_URL", ""))
            generate_script = os.path.abspath(os.path.join(BASE_DIR, "cgi-bin", "generate.py"))
            subprocess.Popen(
                [sys.executable, generate_script, "--worker", str(submission_id), site_url],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
                close_fds=True,
            )
            send_json(200, {"retried": True, "id": submission_id})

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
        if body.get("action") in ("delete", "retry"):
            handle_action(config, body)
        handle_login(config, body)
    if method == "GET":
        handle_fetch(config)
    send_json(405, {"error": "Méthode non autorisée."})


if __name__ == "__main__":
    main()
