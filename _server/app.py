"""Same-origin WSGI application. Serve the static site separately, behind TLS."""
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
import uuid
from contextlib import closing
from datetime import date, datetime, timezone
from email.message import EmailMessage
from http.cookies import SimpleCookie
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
OPTIONS = json.loads((ROOT / "assets/options.json").read_text())
TO = "wawi.kd@yandex.ru"
LIMIT = 32768
RETENTION = 30 * 86400
LABELS = {"type":"Тип видео","duration":"Хронометраж","format":"Формат","purpose":"Назначение","materials":"Материалы","volume":"Объём исходников","date":"Желаемая дата","graphics":"Графика","ai":"ИИ-сцены","urgent":"Срочность"}
os.umask(0o077)


def configured():
    required = ("TABEL_ORIGIN","TABEL_DB","TABEL_SMTP_HOST","TABEL_SMTP_USER","TABEL_SMTP_PASSWORD","TABEL_FROM","TABEL_VERSION","TABEL_LEGAL_SHA256","TABEL_POLICY_SHA256")
    if os.getenv("TABEL_LIVE") != "1" or not all(os.getenv(k) for k in required):
        return False
    if not os.environ["TABEL_ORIGIN"].startswith("https://") or os.environ["TABEL_VERSION"].startswith("draft"):
        return False
    db = Path(os.environ["TABEL_DB"])
    if not db.is_absolute() or db.resolve().is_relative_to(ROOT):
        return False
    for name,key in [("consent","TABEL_LEGAL_SHA256"),("privacy","TABEL_POLICY_SHA256")]:
        raw = (ROOT / "legal" / (name+".html")).read_bytes()
        if "Иванов Иван Иванович".encode() in raw or hashlib.sha256(raw).hexdigest()!=os.environ[key]:
            return False
    return True


def database():
    conn = sqlite3.connect(os.environ["TABEL_DB"],timeout=6,isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA secure_delete=ON")
    conn.execute("""CREATE TABLE IF NOT EXISTS orders
        (token TEXT PRIMARY KEY, digest TEXT NOT NULL, number TEXT UNIQUE NOT NULL, data TEXT NOT NULL,
         created INTEGER NOT NULL, state TEXT NOT NULL, sent TEXT, consent_sha TEXT NOT NULL)""")
    return conn


def validate(data):
    if not isinstance(data,dict):
        raise ValueError("Неверный формат заявки.")
    d = {}
    for key, choices in OPTIONS.items():
        value = data.get(key)
        if key == "materials":
            if not isinstance(value,list) or not 1<=len(value)<=len(choices) or any(v not in choices for v in value) or len(set(value))!=len(value) or ("Только идея" in value and len(value)>1):
                raise ValueError("Проверьте исходные материалы.")
        elif value not in choices:
            raise ValueError("Проверьте обязательные параметры брифа.")
        d[key]=value
    for key,size in {"name":100,"email":200,"contact":150,"links":2000,"description":3000,"date":10}.items():
        value=data.get(key,"")
        if not isinstance(value,str) or len(value)>size or any(ord(c)<32 and c not in '\r\n\t' for c in value):
            raise ValueError("Проверьте текстовые поля и их длину.")
        d[key]=value.strip()
    if not d["name"] or not d["description"] or not (d["email"] or d["contact"]):
        raise ValueError("Нужны имя, описание и способ связи.")
    if d["email"] and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",d["email"]):
        raise ValueError("Проверьте email.")
    contact=d["contact"]
    if contact and not (re.fullmatch(r"@[A-Za-z0-9_]{3,32}",contact) or
                        (re.fullmatch(r"\+?[\d\s()\-]{7,25}",contact) and 7<=len(re.sub(r"\D","",contact))<=15)):
        raise ValueError("Проверьте телефон или Telegram.")
    if d["date"] and date.fromisoformat(d["date"])<datetime.now(ZoneInfo("Europe/Moscow")).date():
        raise ValueError("Желаемая дата уже прошла.")
    for item in d["links"].split():
        u=urlsplit(item)
        if u.scheme not in ("https","http") or not u.hostname or u.username or u.password:
            raise ValueError("Проверьте ссылки на файлы.")
    for key in ("graphics","ai","urgent"):
        if not isinstance(data.get(key,False),bool):
            raise ValueError("Проверьте опции.")
        d[key]=data.get(key,False)
    if data.get("consent") is not True or data.get("consentVersion")!=os.environ["TABEL_VERSION"]:
        raise ValueError("Откройте актуальное согласие и подтвердите выбор.")
    d.update(consent=True,consentVersion=data["consentVersion"])
    return d


def summary(d):
    def display(value):
        if isinstance(value,bool): return "Да" if value else "Нет"
        if isinstance(value,list): return ", ".join(value)
        return value or "По согласованию"
    return {label:display(d[key]) for key,label in LABELS.items()}


def build_message(row):
    d=json.loads(row["data"])
    created=datetime.fromtimestamp(row["created"],ZoneInfo("Europe/Moscow")).isoformat(timespec="seconds")
    msg=EmailMessage()
    msg["From"]=os.environ["TABEL_FROM"]
    msg["To"]=TO
    msg["Subject"]=f"ТАБЕЛЬ — новая заявка № {row['number']} — {d['type']}"
    msg["Message-ID"]=f"<{row['number']}@{os.environ['TABEL_FROM'].rsplit('@',1)[-1]}>"
    lines={"Номер заявки":row["number"],"Дата оформления":created,"Дата передачи в почту":datetime.now(ZoneInfo("Europe/Moscow")).isoformat(timespec="seconds"),"Имя":d["name"],"Email":d["email"],"Телефон или Telegram":d["contact"],"Задача":d["description"],"Ссылки":d["links"],**summary(d),"Согласие":d["consentVersion"],"SHA-256 документа":row["consent_sha"]}
    msg.set_content("\n".join(f"{key}: {value or '—'}" for key,value in lines.items()))
    return msg


class DeliveryError(Exception):
    def __init__(self, uncertain=False):
        self.uncertain=uncertain


def notify(message):
    smtp=None
    submitting=False
    try:
        smtp=smtplib.SMTP_SSL(os.environ["TABEL_SMTP_HOST"],int(os.getenv("TABEL_SMTP_PORT","465")),timeout=12,context=ssl.create_default_context())
        smtp.login(os.environ["TABEL_SMTP_USER"],os.environ["TABEL_SMTP_PASSWORD"])
        submitting=True
        smtp.send_message(message,from_addr=os.environ["TABEL_FROM"],to_addrs=[TO])
    except (smtplib.SMTPResponseException,smtplib.SMTPRecipientsRefused) as exc:
        raise DeliveryError() from exc
    except (OSError,smtplib.SMTPException) as exc:
        raise DeliveryError(submitting) from exc
    finally:
        if smtp:
            try: smtp.close()
            except OSError: pass


def order(conn,key,d):
    token=hashlib.sha256(key.encode()).hexdigest()
    data=json.dumps(d,ensure_ascii=False,sort_keys=True)
    digest=hashlib.sha256(data.encode()).hexdigest()
    created=int(time.time())
    conn.execute("BEGIN IMMEDIATE")
    row=conn.execute("SELECT * FROM orders WHERE token=?",(token,)).fetchone()
    if row and row["digest"]!=digest:
        conn.rollback()
        return 409,{"error":"Параметры запроса изменились."}
    if row and row["state"]!="retry":
        conn.commit()
        if row["state"]=="sent": return 200,{"status":"sent","number":row["number"]}
        return 409,{"error":f"Заявка № {row['number']} ожидает подтверждения почты. Повторите проверку позже."}
    if not row:
        number="ТБ-"+secrets.token_hex(8).upper()
        conn.execute("INSERT INTO orders VALUES (?,?,?,?,?,'sending',NULL,?)",(token,digest,number,data,created,os.environ["TABEL_LEGAL_SHA256"]))
    else:
        conn.execute("UPDATE orders SET state='sending' WHERE token=?",(token,))
    conn.commit()
    row=conn.execute("SELECT * FROM orders WHERE token=?",(token,)).fetchone()
    try: notify(build_message(row))
    except DeliveryError as exc:
        state="uncertain" if exc.uncertain else "retry"
        conn.execute("UPDATE orders SET state=? WHERE token=?",(state,token))
        return 503,{"error":"Почтовый сервер не подтвердил отправку заявки № "+row["number"]+"."}
    conn.execute("UPDATE orders SET state='sent', sent=? WHERE token=?",(datetime.now(timezone.utc).isoformat(),token))
    return 201,{"status":"sent","number":row["number"]}


def dispatch(env):
    path=env["PATH_INFO"].rstrip("/")
    method=env["REQUEST_METHOD"]
    enabled=configured()
    if path=="/api/status" and method=="GET":
        return 200,{"enabled":enabled,"version":os.getenv("TABEL_VERSION") if enabled else None},[]
    if not enabled: return 503,{"error":"Приём заявок закрыт."},[]
    if path=="/api/receipt" and method=="GET":
        cookie=SimpleCookie(env.get("HTTP_COOKIE","")).get("tabel_receipt")
        if cookie:
            token=hashlib.sha256(cookie.value.encode()).hexdigest()
            with closing(database()) as conn:
                row=conn.execute("SELECT * FROM orders WHERE token=? AND state='sent' AND created>?",(token,time.time()-RETENTION)).fetchone()
                if row: return 200,{"status":"sent","number":row["number"],"sent":row["sent"],"summary":summary(json.loads(row["data"]))},[]
        return 404,{"error":"Подтверждение не найдено."},[]
    if path!="/api/orders" or method!="POST": return 404,{},[]
    if env.get("HTTP_ORIGIN")!=os.environ["TABEL_ORIGIN"]: return 403,{},[]
    if env.get("CONTENT_TYPE","").split(";")[0]!="application/json": return 415,{},[]
    size=int(env.get("CONTENT_LENGTH") or 0)
    if not 0<size<=LIMIT: return 413,{},[]
    key=env.get("HTTP_IDEMPOTENCY_KEY","")
    if len(key)!=36 or str(uuid.UUID(key))!=key or uuid.UUID(key).version!=4:
        raise ValueError("Некорректный номер попытки.")
    data=validate(json.loads(env["wsgi.input"].read(size)))
    with closing(database()) as conn:
        code,res=order(conn,key,data)
    headers=[("Set-Cookie",f"tabel_receipt={key}; Path=/api/receipt; HttpOnly; Secure; SameSite=Strict; Max-Age=86400")] if code in (200,201) else []
    return code,res,headers


def application(env,start_response):
    from http import HTTPStatus
    try: code,body,headers=dispatch(env)
    except (ValueError,TypeError,UnicodeError):
        code,body,headers=422,{"error":"Проверьте поля и версию согласия."},[]
    except Exception:
        code,body,headers=503,{"error":"Сервис временно недоступен. Повторите запрос позже."},[]
    raw=json.dumps(body,ensure_ascii=False).encode()
    start_response(f"{code} {HTTPStatus(code).phrase}",[("Content-Type","application/json; charset=utf-8"),("Content-Length",str(len(raw))),("Cache-Control","no-store"),("X-Content-Type-Options","nosniff"),*headers])
    return [raw]


if __name__=="__main__":
    import sys
    if sys.argv[1:]!=["purge"]: raise SystemExit("Используйте WSGI-сервер или команду purge")
    with closing(database()) as conn:
        conn.execute("DELETE FROM orders WHERE created<=?",(time.time()-RETENTION,))
