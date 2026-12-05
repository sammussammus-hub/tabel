#!/usr/bin/env python3
"""Проверка редактируемых публичных данных ТАБЕЛЬ (без клиентских ПДн)."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse
import yaml

root=Path(__file__).resolve().parents[1]
errors=[]
def ok(value,message):
    if not value: errors.append(message)
def read(path):
    try:return json.loads((root/path).read_text(encoding="utf-8"))
    except (OSError,ValueError) as err: errors.append(str(err));return None
def pathcheck(value,label):
    if not value:return
    if not isinstance(value,str):errors.append(label+": не строка");return
    if value.startswith("https://"):
        url=urlparse(value);ok(bool(url.hostname) and not url.username,label+": некорректный HTTPS");return
    ok(bool(re.fullmatch(r"/?assets/[a-zA-Z0-9._/-]+",value)) and ".." not in value,label+": неверный путь")
    ok((root/value.lstrip("/")).exists() or value.lstrip("/").startswith("assets/uploads/"),label+": файл не найден")
try:
    conf=yaml.safe_load((root/".pages.yml").read_text(encoding="utf-8"))
    ok(isinstance(conf,dict),".pages.yml: неверный корень")
    for group in conf.get("content",[]):
        for entry in group.get("items",[group]):
            if entry.get("type")=="file":
                ok((root/entry["path"]).is_file(),"CMS: файл отсутствует "+entry["path"])
                ok(isinstance(entry.get("operations",{}),dict),"CMS: operations должен быть объектом")
except Exception as err:errors.append(".pages.yml: "+str(err))
site=read("content/site.json");home=read("content/home.json");services=read("content/services.json")
team=read("content/team.json");cases=read("content/cases.json");brief=read("content/brief.json")
sections=read("content/sections.json");contacts=read("content/contacts.json");opts=read("assets/options.json")
if isinstance(site,dict):
    ok(bool(site.get("email")) and "@" in site["email"],"site.email")
    ok(isinstance(site.get("navigation"),list),"site.navigation")
    for field in ("logo","favicon","ogImage"):pathcheck(site.get(field),"site."+field)
if isinstance(home,dict):
    for field in ("headlineFirst","headlineSecond","description"):ok(bool(home.get(field)),"home."+field)
    for field in ("showreelVideo","showreelGif","showreelPoster"):pathcheck(home.get(field),"home."+field)
    ok(isinstance(home.get("autoplay"),bool),"home.autoplay")
if isinstance(services,list):
    ok(bool(services),"Услуги пустые")
    for x in services:ok(x.get("id") in ("presentation","event","creator"),"Услуга: неверная категория")
else:errors.append("Услуги: нужен список")
if isinstance(team,list):
    for x in team:
        ok(bool(x.get("id")) and bool(x.get("role")),"Команда: id/role")
        ok(isinstance(x.get("visible"),bool),"Команда: visible")
        pathcheck(x.get("photo"),"team.photo")
else:errors.append("Команда: нужен список")
if isinstance(cases,list):
    ids=set()
    for x in cases:
        slug=x.get("id","")
        ok(isinstance(slug,str) and bool(re.fullmatch("[a-z0-9-]+",slug)),str(slug)+": id")
        ok(slug not in ids,str(slug)+": повторяющийся id");ids.add(slug)
        ok(x.get("category") in ("presentation","event","creator","longform"),str(slug)+": category")
        ok(isinstance(x.get("published"),bool),str(slug)+": published")
        ok(bool(x.get("title")) and bool(x.get("subtitle")),str(slug)+": title")
        for field in ("cover","video","gif"):pathcheck(x.get(field),str(slug)+"."+field)
        ok(isinstance(x.get("gallery"),list),str(slug)+": gallery")
        for media in x.get("gallery",[]):pathcheck(media,str(slug)+".gallery")
else:errors.append("Кейсы: нужен список")
for name,value in (("brief",brief),("sections",sections),("contacts",contacts)):
    ok(isinstance(value,dict),name+": нужен объект")
if isinstance(brief,dict):ok(len(brief.get("stageTitles",[]))==5,"Бриф: необходимо пять этапов")
if isinstance(opts,dict):
    ok(opts.get("type")==["Презентация","Отчёт","Мероприятие","Reels / Shorts","Большой выпуск"],"Не менять порядок типов")
    ok(opts.get("duration")==["До 1 минуты","От 1 до 5 минут","Более 5 минут"],"Не менять порядок длительности")
    ok(opts.get("volume")==["До 30 минут","От 30 минут до 2 часов","Более 2 часов"],"Не менять порядок объёма")
    ok("Только идея" in opts.get("materials",[]),"Нет варианта Только идея")
for filename in ("index.html","cases.html","case.html","team.html","brief.html","contacts.html","success.html"):
    ok((root/filename).is_file(),"Отсутствует "+filename)
if errors:
    print("ОШИБКИ:\n"+"\n".join(" - "+x for x in errors));sys.exit(1)
print("CMS / JSON / медиапути / страницы: ОК.")
