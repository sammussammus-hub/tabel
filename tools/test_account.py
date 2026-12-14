"""Quick static checks for the educational TABEL account pages."""
from html.parser import HTMLParser
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
PAGES={"account.html":"overview","account-project.html":"project","account-settings.html":"settings"}
class Reader(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[];self.attrs=[]
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs);self.attrs.append((tag,attrs))
        if tag in ("a","link","script","img") and attrs.get("href",attrs.get("src")):
            self.links.append(attrs.get("href",attrs.get("src")))
errors=[]
for path,view in PAGES.items():
    text=(ROOT/path).read_text(encoding="utf-8")
    p=Reader();p.feed(text)
    if not any(tag=="body" and a.get("data-account-view")==view for tag,a in p.attrs):
        errors.append(path+": wrong demo view")
    for href in p.links:
        if href.startswith(("http:","https:","mailto:","#","data:")):continue
        target=href.split("#",1)[0].split("?",1)[0]
        if target and not (ROOT/target).is_file():
            errors.append(path+": missing "+target)
# Main navigation is intentionally simplified; account demo remains available via direct URL.
for path in ("index.html","cases.html","case.html","brief.html","request.html","team.html","success.html"):
    html=(ROOT/path).read_text(encoding="utf-8")
    if '<a href="brief.html">Бриф</a>' in html:
        errors.append(path+": obsolete brief link")
    if 'class="nav-cta" href="request.html"' not in html:
        errors.append(path+": application CTA missing")
    if '<a href="brief.html">Рассчитать стоимость</a>' not in html:
        errors.append(path+": independent calculator link missing")
js=(ROOT/"assets/account.js").read_text(encoding="utf-8")
for keyword in ("sessionStorage","downloadDemoBrief","resetDemo","reviewedCheck","reduceMotion"):
    if keyword not in js:errors.append("account.js: missing "+keyword)
if errors:
    print("FAILED:\n"+"\n".join(errors));sys.exit(1)
print("OK: 3 restored demo pages, correct links, simplified nav, demo actions.")
