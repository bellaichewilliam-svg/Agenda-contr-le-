"""Promos et prix de Rami Lévy (magasin 037, Netanya Nord) refaits tout seuls chaque jour.

Source : fichiers officiels de la loi sur la transparence des prix (url.publishedprices.co.il, compte public « RamiLevi »).
Écrit :
  livraison/data/ramilevy-promos.json : les ~300 meilleures promos pour tous les clients (boutique « HOP! chez Rami Lévy »)
  livraison/data/ramilevy-prix.json   : tout le magasin (recherche « dans tout le magasin »), sans alcool ni tabac
La base lit ensuite ces fichiers (ramilevy_fetch / ramilevy_import, rami_items_fetch / rami_items_import).

Règles gardées de la version faite à la main (10/11/2026) :
  - promos pour tout le monde : pas de carte club, pas de coupon, pas d'achat minimum, pas de cadeau ;
  - prix normal = prix du même magasin, le même jour ; réduction réelle entre 12 % et 75 % ;
  - une promo déjà en boutique y reste tant qu'elle existe (son nom français est gardé) ;
  - une nouvelle promo arrive avec son nom hébreu ; le français est ajouté ensuite par la base (shop_translate_tick).
En cas de doute (site injoignable, trop peu de promos), le script ne touche à rien.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import requests

BASE = "https://url.publishedprices.co.il"
USER = "RamiLevi"
CHAIN = "7290058140886"
STORE = "037"
KEEP = 300
MIN_OK = 150  # en dessous, on considère que le fichier du jour est cassé : on ne change rien

CATS = {
    "fruits": "🍎 Fruits & légumes · פירות וירקות",
    "viande": "🥩 Viandes & poissons · בשר ודגים",
    "laitier": "🧀 Laitiers & œufs · מוצרי חלב",
    "pain": "🍞 Pain & gâteaux · לחם ומאפים",
    "epicerie": "🥫 Épicerie · מזווה",
    "snacks": "🍫 Snacks & douceurs · חטיפים ומתוקים",
    "boissons": "🥤 Boissons & café · משקאות וקפה",
    "surgeles": "❄️ Surgelés · קפואים",
    "hygiene": "🧴 Hygiène & beauté · טיפוח",
    "maison": "🧽 Maison & ménage · ניקיון ובית",
    "bebe": "👶 Bébé · תינוקות",
}
# Part maximale de chaque rayon parmi les nouvelles promos (pour garder une boutique variée)
CAP = {"epicerie": 80, "snacks": 55, "maison": 40, "boissons": 32, "hygiene": 32, "laitier": 28,
       "surgeles": 18, "pain": 16, "viande": 14, "bebe": 12, "fruits": 12}

# Jamais vendus par HOP! : alcool et tabac
BANNED = re.compile(
    r"יין|בירה|וויסקי|ויסקי|וודקה|ליקר|ערק|מרטיני|טקילה|קוניאק|ברנדי|שמפניה|קאווה|למברוסקו|פרוסקו|ורמוט|סנגריה|"
    r"אלכוהול|רום |ג'ין|סיידר|קמפרי|אפרול|בקרדי|סמירנוף|סיגר|טבק|נרגילה|מעשנים|אייקוס|וויפ|מצית")
# Promos avec condition (achat minimum, cadeau, carte, coupon)
COND = re.compile(r"מעל|בקני|מתנה|חינם|קופון|מועדון|אשראי|חבר |שובר|תו ")

RULES = [  # ordre = priorité ; premier rayon dont un mot est trouvé
    ("bebe", r"חיתול|האגיס|פמפרס|טיטולים|מטרנה|סימילאק|נוטרילון|תינוק|מוצץ|גרבר|גונסון בייבי|ג'ונסון בייבי"),
    ("maison", r"סכום|סכו\"ם|צלחות|כוסות|קערות|מרקיה|נרות|נר |נייר|קופס|מצעים|שמיכ|גרבי|סיר |קנקן|מטלי|כיסוי|אחסנה|מגבונים לחים לניקוי|"
               r"אקונומיקה|מרכך מ|מרכך כביסה|כביסה|נוזל כלים|כלים|מדיח|טבליות|ריצפ|רצפות|חלונות|מסיר|שומנים|אסלה|טואלט|מגבות|מפיות|ממחטות|"
               r"שקיות|אשפה|רדיד|ניילון|חד פעמי|מפות|ספוג|סקוטש|מטהר|אירוויק|גפרורים|סוללות|נורה|קוטל|דזיטול|ווניש|וניש|פיניש|פיירי|פרסיל|אריאל|"
               r"טייד|בדין|לנור|סוד |קלגון|סיף|סיליט|אסטוניש|אוקסיגן|מרסס|יעה|מטאטא|מגב |סמרטוט|כפפות|אטבים|קולב|חנוכי|סביבון|סנו |מחבת|תבנית|"
               r"כרית|מגבת|שטיח|צעצוע|עט |מחברת|דבק|סלוטייפ|טישו|להבונים|חתולים|כלבים|פילטר"),
    ("hygiene", r"מברשות שיניים|קרם לחות|שמפו|מרכך|סבון|דאודורנט|דאו |משחת שיניים|מברשת שיניים|תחליב|רחצה|טמפונים|תחבושות|מגן תחתון|סכיני|גילוח|שפתון|לבלו|קולגייט|"
                r"אורל|הד אנד|פנטן|דאב |ניוואה|אקס |ספיד סטיק|מי פה|ליסטרין|צמר|צמרונים|מקלוני|אולוויז|קוטקס|קרליין|ג'ונסון|גונסון|שיער|מסכת|"
                r"איפור|בושם|קרם ידיים|קרם גוף|קרם פנים|שמן גוף|הוואי|קרמה|פינוק|סנסודיין|אלמקס|גילט|ג'ילט|וזלין|דר גראד|פלמוליב|סטיץ"),
    ("surgeles", r"קפוא|מוקפא|גלידה|גלידת|ארטיק|קרטיב|שלגון|שלוקים|מגנום|האגן|פיצה|מלוואח|ג'חנון|בורקס|טבעול|זוגלובק|אדממה"),
    ("snacks", r"שוקולד|חטיף|חטיפי|במבה|ביסלי|צ'יפס|צ יפס|תפוציפס|דוריטוס|פרינגלס|וופל|עוגיות|עוגיה|ביסקוויט|סוכריות|מסטיק|גומי|מרשמלו|קינדר|"
               r"מילקה|קליק|טוויקס|סניקרס|מארס |באונטי|מלטיזרס|אוראו|לוטוס|פופקורן|בייגלה|נשנושי|קרקר|פיצוח|גרעיני חמ|בוטנים קלויים|שקדים|קשיו|"
               r"פיסטוק|אגוזי|חלווה|ממתק|טופי|מנטוס|נוטלה|ממרח עוגיות|פסק זמן|פשקז|כיף כף|אפרופו|צ'יטוס|פתי בר|לקקן|טיק טק|רבע לשבע|טורטית|נטיפים|"
               r"חמצוצים|יוגטה|גרנד פטיסרי"),
    ("epicerie", r"רסק|מרוסק|פסטה|אטריות|פתיתי|נודלס|קמח|ריבת|ריבה|קוקוס|תבלינ|קטשופ|מיונז|חרדל|אורז|שמן |טונה|שימורי|רוטב|מרק|דגני|קוואקר|"
                r"קורנפלקס|סוכר|מלח|דבש|חומוס|תירס|זיתים|חמוצים|מלפפונים ב|קטניות|עדשים|שעועית|גריסים|בורגול|קוסקוס|פירורי|אבקת|שמרים|וניל|"
                r"פודינג|ג'לי|טחינה|חמאת בוטנים|חמאה בוטנים|סילאן|חומץ|סויה רוטב|ספגטי|מקרוני|לבבות דקל|אפרסקים|אננס|פטריות ב|גוסטו|מנה חמה|אנדיב"),
    ("boissons", r"קולה|ספרייט|פאנטה|מים |מי עדן|נביעות|סודה|מיץ|נקטר|משקה|שוופס|פריגת|תה |קפה|נספרסו|קפסולות|טרופית|ספרינג|פיוז|רד בול|מונסטר|"
                 r"XL |תרכיז|זירו|פפסי|סבן אפ|חליטה|תפוזינה|ג'אמפ"),
    ("pain", r"לחם|לחמני|פיתות|פיתה|בגט|חלה |עוגה|עוגת|עוגות|קרואסון|מאפה|מאפים|טורטיה|לאפה|בייגל|רוגלך|בראוניז|מאפינס"),
    ("viande", r"עוף|הודו|בקר|בשר|נקניק|פסטרמה|קבב|המבורגר|שניצל|כרעיים|פרגית|דג |דגים|סלמון|פילה|כבד|שווארמה|סלמי|קציצות"),
    ("laitier", r"חלב|גבינ|יוגורט|שמנת|חמאה|קוטג|מעדן|דנונה|מילקי|אקטימל|יופלה|ביצים|מוצרלה|צהובה|לבנה|לאבנה|שוקו |אלפרו|טופו|מרגרינה|ריקוטה|"
                r"קממבר|פרמזן|בולגרית|פטה |צפתית|מסקרפונה|גמדים|שמינייה"),
    ("fruits", r"תפוח|בננה|עגבני|מלפפון|חסה|גזר|בצל|תפוז|לימון|אבוקדו|ענבים|אבטיח|ירק "),
]
RULES_RX = [(k, re.compile(rx)) for k, rx in RULES]


def classify(he: str) -> str:
    for k, rx in RULES_RX:
        if rx.search(he):
            return k
    return "epicerie"


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def login() -> tuple[requests.Session, str]:
    s = requests.Session()
    s.headers["User-Agent"] = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
    r = s.get(BASE + "/login", timeout=40)
    r.raise_for_status()
    tok = _csrf(r.text)
    r = s.post(BASE + "/login/user", data={"username": USER, "password": "", "csrftoken": tok, "r": ""}, timeout=40)
    r.raise_for_status()
    return s, (_csrf(r.text) or tok)


def _csrf(html: str) -> str:
    m = re.search(r'csrftoken"[^>]*?(?:content|value)="([^"]+)"', html)
    return m.group(1) if m else ""


def latest(s: requests.Session, tok: str, kind: str) -> str:
    """Nom du dernier fichier <kind> (PromoFull / PriceFull) du magasin."""
    r = s.post(BASE + "/file/json/dir", timeout=90, data={
        "sEcho": 1, "iColumns": 5, "iDisplayStart": 0, "iDisplayLength": 1000, "sSearch": kind, "cd": "/", "csrftoken": tok})
    r.raise_for_status()
    pref = f"{kind}{CHAIN}-"
    names = sorted(x.get("fname") or x.get("name") or "" for x in r.json().get("aaData", []))
    names = [n for n in names if n.startswith(pref) and f"-{STORE}-" in n and n.endswith(".gz")]
    if not names:
        raise RuntimeError(f"aucun fichier {kind} pour le magasin {STORE}")
    return sorted(names, key=lambda n: n.split(f"-{STORE}-")[1])[-1]


def download(s: requests.Session, name: str) -> ET.Element:
    r = s.get(f"{BASE}/file/d/{name}", timeout=300)
    r.raise_for_status()
    return ET.fromstring(gzip.decompress(r.content).lstrip(b"\xef\xbb\xbf"))


def num(x) -> float:
    try:
        return float(str(x).strip() or 0)
    except ValueError:
        return 0.0


def fr_num(v: float) -> str:
    return (f"{v:.2f}".replace(".", ",")) if abs(v - round(v)) > 0.004 else str(int(round(v)))


def fr_price(v: float) -> str:  # 6,50 mais 10
    return f"{v:.2f}".replace(".", ",") if abs(v - round(v)) > 0.004 else str(int(round(v)))


def clean_he(desc: str) -> str:
    """Nom hébreu d'une nouvelle promo : la description sans le prix ni la limite."""
    t = re.sub(r"\s*מו\s?\d+", "", desc)
    t = re.sub(r"\s*נקודתי", "", t)
    t = re.sub(r"\s*\d+\s?ב\s?[\d.]+\s*$", "", t)
    t = re.sub(r"\s*ב\s?[\d.]+\s*$", "", t)
    t = re.sub(r"\s+[\d.]+\s*$", "", t) if re.search(r"\d\.\d0\s*$", t) else t
    return re.sub(r"\s+", " ", t).strip(" -*")


def build_prices(root: ET.Element) -> tuple[dict, list]:
    prices, rows = {}, []
    for it in root.iter("Item"):
        code = (it.findtext("ItemCode") or "").strip()
        name = re.sub(r"\s+", " ", (it.findtext("ItemName") or "").strip())
        price = num(it.findtext("ItemPrice"))
        if not code or not name or price <= 0:
            continue
        w = 1 if (it.findtext("bIsWeighted") or "").strip() == "1" else 0
        prices[code] = (price, name, w)
        if not BANNED.search(name + " ") and price <= 5000:
            rows.append([code, name, round(price, 2), w])
    rows.sort(key=lambda r: (r[1], r[0]))
    return prices, rows


def candidates(root: ET.Element, prices: dict, today: dt.date) -> dict:
    out, why = {}, {}
    def no(k):  # noqa: E306  (compteur des promos écartées, affiché à la fin)
        why[k] = why.get(k, 0) + 1
    for pr in root.iter("Promotion"):
        g = lambda n: (pr.findtext(n) or "").strip()  # noqa: E731
        pid, desc = g("PromotionID"), re.sub(r"\s+", " ", g("PromotionDescription"))
        if not pid or not desc or (g("ClubID").split(" ")[0] or "0") != "0" or g("AdditionalIsCoupon") not in ("", "0"):   # (Yohananof : « 0 - כלל הלקוחות »)
            no("club/coupon"); continue
        if g("AdditionalRestrictions") or BANNED.search(desc + " ") or COND.search(desc + " "):
            no("condition"); continue
        if any(num(x.text) > 0 for x in pr.iter("MinPurchaseAmount")):
            no("achat min"); continue
        try:
            start = dt.date.fromisoformat(g("PromotionStartDateTime")[:10])
            end = dt.date.fromisoformat(g("PromotionEndDateTime")[:10])
        except ValueError:
            no("date illisible"); continue
        if start > today or end <= today:
            no("dates"); continue
        items = [{c.tag: (c.text or "").strip() for c in it} for it in pr.iter("PromotionItem")]
        if not items:
            no("sans article"); continue
        qty, lot = int(num(items[0].get("MinQty")) or 1), num(items[0].get("DiscountedPrice"))
        if lot <= 0 or qty < 1 or qty > 12 or items[0].get("RewardType") not in ("1", "3", "10"):
            no(f"type {items[0].get('RewardType')} prix {lot} qte {qty}"[:40]); continue
        if any(int(num(i.get("MinQty")) or 1) != qty or abs(num(i.get("DiscountedPrice")) - lot) > 0.01
               or i.get("bIsWeighted") == "1" for i in items):
            no("articles differents"); continue
        codes = [i["ItemCode"] for i in items
                 if i.get("ItemCode") in prices and re.fullmatch(r"\d{8,14}", i["ItemCode"]) and not prices[i["ItemCode"]][2]]
        if not codes:
            no("code hors magasin"); continue
        m = re.search(r"מו\s?(\d+)", desc)
        out[pid] = {"desc": desc, "end": end, "qty": qty, "lot": lot, "codes": codes, "max": int(m.group(1)) if m else 0}
    log("promos écartées :", dict(sorted(why.items(), key=lambda kv: -kv[1])[:12]))
    return out


def make(c: dict, code: str, prices: dict) -> dict | None:
    normal = prices[code][0] * c["qty"]
    if normal <= 0:
        return None
    disc = 1 - c["lot"] / normal
    if disc < 0.12 or disc > 0.75:
        return None
    end = c["end"].strftime("%d/%m")
    # Fin dans plus de 6 mois (« 28/12 » de l'année d'après) : sans date, sinon la promo a l'air finie
    long = (c["end"] - dt.date.today()).days > 180
    fin_fr = "" if long else f" · jusqu'au {end}"
    d = (f"{c['qty']} pour {fr_price(c['lot'])} ₪" if c["qty"] > 1 else f"{fr_price(c['lot'])} ₪") + f" au lieu de {fr_price(normal)} ₪{fin_fr}"
    if c["max"]:
        d += f" · max {c['max']} par client"
    if not long:
        d += f" · מבצע עד {end}"
    return {"c": code, "p": round(c["lot"], 2), "d": d, "disc": disc}


PHOTO_REP: dict[str, int] = {}  # réponses du site des photos (pour le journal)
# (29/12) Réponses déjà obtenues, gardées d'un jour à l'autre : {code: [1 photo / 0 absente, date]}. Sans ça, chaque boutique
# redemandait 300 photos, le site freinait, et le robot était coupé avant d'enregistrer (promos figées du 24 au 29/12).
PHOTO_MEM: dict[str, list] = {}
PHOTO_DAYS = {1: 60, 0: 10}  # on revérifie une photo connue après 60 jours, une photo absente après 10
PHOTO_BUDGET = 60  # secondes de vérification par boutique, pas plus
PHOTO_END = [0.0]


def photo_mem_load(out: Path, today: dt.date) -> None:
    try:
        known = json.loads((out / "photos-connues.json").read_text(encoding="utf-8"))
        PHOTO_MEM.update({str(c): [1, known["at"]] for c in known["codes"]})
    except (OSError, ValueError, KeyError):
        pass
    try:
        PHOTO_MEM.update(json.loads((out / "photos-robot.json").read_text(encoding="utf-8")))
    except (OSError, ValueError):
        pass
    for c, (ok, at) in list(PHOTO_MEM.items()):
        if (today - dt.date.fromisoformat(at)).days > PHOTO_DAYS[ok]:
            del PHOTO_MEM[c]


def photo_mem_save(out: Path) -> None:
    (out / "photos-robot.json").write_text(json.dumps(dict(sorted(PHOTO_MEM.items())), separators=(",", ":")), encoding="utf-8")


def photo_known(sess: requests.Session, code: str, today: dt.date) -> bool:
    if code in PHOTO_MEM:
        PHOTO_REP["déjà connue"] = PHOTO_REP.get("déjà connue", 0) + 1
        return bool(PHOTO_MEM[code][0])
    if time.monotonic() > PHOTO_END[0]:
        PHOTO_REP["remise à demain"] = PHOTO_REP.get("remise à demain", 0) + 1
        return False  # pas eu le temps : jamais vue, donc sans photo pour aujourd'hui (non retenu, revérifiée demain)
    ok = photo_ok(sess, code)
    if ok is not None:
        PHOTO_MEM[code] = [int(ok), today.isoformat()]
    # Pas de réponse claire : les photos déjà vues sont en mémoire, donc une boutique ne peut plus se vider (24/12) ;
    # une photo jamais confirmée est absente dans 98 % des cas (29/12), l'article attend demain
    return bool(ok)


def photo_ok(sess: requests.Session, code: str) -> bool | None:
    """La photo Rami Lévy du produit existe-t-elle ? (sinon le client voit une image cassée)
    Absente = le stockage répond « AccessDenied » ou 404. Toute autre réponse (site qui freine nos demandes, panne) ne prouve
    rien : on réessaie, puis on rend None (le 23/12, un site qui freinait avait vidé la boutique Mahsanei Lahav)."""
    for k in range(3):
        try:
            r = sess.get(f"https://img.rami-levy.co.il/product/{code}/small.jpg", timeout=20)
            absent = r.status_code == 404 or (r.status_code == 403 and "AccessDenied" in r.text[:600])
            key = f"{r.status_code}{' absente' if absent else ''}"
            PHOTO_REP[key] = PHOTO_REP.get(key, 0) + 1
            if r.status_code == 200:
                return "image" in r.headers.get("content-type", "") and len(r.content) > 1500
            if absent:
                return False
        except requests.RequestException:
            PHOTO_REP["injoignable"] = PHOTO_REP.get("injoignable", 0) + 1
        time.sleep(1 + 2 * k)
    return None  # pas de réponse claire : on ne le retient pas


# --- Shufersal (et Universe, qui lui appartient) : site prices.shufersal.co.il, sans compte, autre rangement des promos ---
SHUF = "https://prices.shufersal.co.il"
CANON = {t.lower(): t for t in ("Item", "Items", "ItemCode", "ItemName", "ItemPrice", "bIsWeighted", "Promotion", "PromotionID", "PromotionDescription",
         "PromotionStartDateTime", "PromotionEndDateTime", "ClubID", "AdditionalIsCoupon", "AdditionalRestrictions", "MinPurchaseAmount",
         "PromotionItem", "MinQty", "DiscountedPrice", "RewardType")}


def _shuf_root(sess: requests.Session, cat: int, store: str) -> ET.Element:
    r = sess.get(f"{SHUF}/FileObject/UpdateCategory?catID={cat}&storeId={int(store)}", timeout=60)
    r.raise_for_status()
    links = [x.replace("&amp;", "&") for x in re.findall(r'href="(https?://[^"]+\.gz[^"]*)"', r.text)]
    if not links:
        raise RuntimeError(f"Shufersal : aucun fichier (cat {cat}, magasin {store})")
    log("fichier :", re.sub(r"\?.*", "", links[0]))
    root = ET.fromstring(gzip.decompress(sess.get(links[0], timeout=300).content).lstrip(b"\xef\xbb\xbf"))
    for el in root.iter():
        el.tag = CANON.get(el.tag.lower(), el.tag)
    return root


def shufersal_roots(store: str):
    """Prix et promos d'un magasin Shufersal, les promos remises au même format que les autres enseignes."""
    sess = requests.Session()
    sess.headers["User-Agent"] = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
    price_root = _shuf_root(sess, 2, store)
    raw = _shuf_root(sess, 4, store)
    if next(raw.iter("PromotionItem"), None) is not None:
        # (22/11) Shufersal range déjà comme les autres enseignes (Groups > PromotionItems > PromotionItem) :
        # on garde le fichier tel quel, sans les promos à plusieurs groupes (achète ceci, reçois cela).
        out = ET.Element("Root")
        for pr in raw.iter("Promotion"):
            if sum(1 for _ in pr.iter("Group")) <= 1:
                out.append(pr)
        log(f"Shufersal : {sum(1 for _ in out.iter('Promotion'))} promos lues")
        return out, price_root
    out = ET.Element("Root")
    for pr in raw.iter("Promotion"):
        g = lambda *ns: next(((pr.findtext(n) or "").strip() for n in ns if (pr.findtext(n) or "").strip()), "")  # noqa: E731
        p = ET.SubElement(out, "Promotion")
        clubs = [(c.text or "").strip() for c in pr.iter() if c.tag.lower() == "clubid"]
        for tag, val in (("PromotionID", g("PromotionID", "PromotionId")), ("PromotionDescription", g("PromotionDescription")),
                         ("PromotionStartDateTime", g("PromotionStartDateTime") or (g("PromotionStartDate") + "T" + (g("PromotionStartHour") or "00:00"))),
                         ("PromotionEndDateTime", g("PromotionEndDateTime") or (g("PromotionEndDate") + "T" + (g("PromotionEndHour") or "23:59"))),
                         ("ClubID", (clubs[0] if clubs else "0").split(" ")[0]), ("AdditionalIsCoupon", g("AdditionalIsCoupon") or "0"),
                         ("AdditionalRestrictions", g("AdditionalRestrictions")), ("MinPurchaseAmount", g("MinPurchaseAmount", "MinPurchaseAmnt"))):
            ET.SubElement(p, tag).text = val
        qty, disc, rew = g("MinQty"), g("DiscountedPrice"), g("RewardType")
        for it in pr.iter():
            if it.tag.lower() != "item":
                continue
            code = (it.findtext("ItemCode") or "").strip()
            if not code:
                continue
            pi = ET.SubElement(p, "PromotionItem")
            for tag, val in (("ItemCode", code), ("MinQty", (it.findtext("MinQty") or qty or "1").strip()),
                             ("DiscountedPrice", (it.findtext("DiscountedPrice") or disc or "").strip()),
                             ("RewardType", (it.findtext("RewardType") or rew or "1").strip()), ("bIsWeighted", "0")):
                ET.SubElement(pi, tag).text = val
    log(f"Shufersal : {sum(1 for _ in out.iter('Promotion'))} promos lues")
    return out, price_root


def base_fr(fr: str) -> str:
    return re.sub(r"\s*\(lot de \d+\)\s*$", "", fr or "").strip()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "livraison" / "data"))
    ap.add_argument("--promo-xml", help="fichier PromoFull déjà téléchargé (essais)")
    ap.add_argument("--price-xml", help="fichier PriceFull déjà téléchargé (essais)")
    ap.add_argument("--no-photo-check", action="store_true", help="ne pas vérifier les photos (essais hors ligne)")
    # (22/11) même robot pour d'autres magasins : Mahsanei Lahav Netanya = --user freshmarket --chain 7290876100000 --store 022 --prefix lahav
    ap.add_argument("--user", default="RamiLevi")
    ap.add_argument("--chain", default="7290058140886")
    ap.add_argument("--store", default="037")
    ap.add_argument("--prefix", default="ramilevy")
    ap.add_argument("--source", default="publishedprices", choices=["publishedprices", "shufersal"], help="site des fichiers officiels")
    ap.add_argument("--min-rows", type=int, default=8000, help="nombre minimum de produits dans le magasin (fichier cassé en dessous)")
    a = ap.parse_args()
    globals().update(USER=a.user, CHAIN=a.chain, STORE=a.store)
    out = Path(a.out)
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=2))).date()

    if a.promo_xml and a.price_xml:
        promo_root = ET.fromstring(Path(a.promo_xml).read_bytes().lstrip(b"\xef\xbb\xbf"))
        price_root = ET.fromstring(Path(a.price_xml).read_bytes().lstrip(b"\xef\xbb\xbf"))
    elif a.source == "shufersal":
        promo_root, price_root = shufersal_roots(a.store)
    else:
        s, tok = login()
        fp, fx = latest(s, tok, "PromoFull"), latest(s, tok, "PriceFull")
        log("fichiers :", fp, fx)
        promo_root, price_root = download(s, fp), download(s, fx)

    prices, rows = build_prices(price_root)
    cands = candidates(promo_root, prices, today)
    log(f"{len(prices)} prix, {len(cands)} promos possibles")

    old_path = out / f"{a.prefix}-promos.json"
    old = json.loads(old_path.read_text(encoding="utf-8")) if old_path.exists() else {"items": []}
    fr_by_code = {i["c"]: (base_fr(i.get("fr", "")), i.get("cat")) for i in old["items"] if i.get("fr")}

    items, used_codes, per_cat = [], set(), {}

    def add(pid: str, c: dict, code: str, m: dict, fr: str, he: str, cat: str):
        if c["qty"] > 1 and fr:
            fr = f"{fr} (lot de {c['qty']})"
        items.append({"id": pid, "c": code, "fr": fr, "he": he, "cat": cat, "p": m["p"], "d": m["d"], "_disc": m["disc"]})
        used_codes.add(code)
        per_cat[cat] = per_cat.get(cat, 0) + 1

    # (23/11, patron : « on n'a pas leurs plus grosses promos ») Avant, les promos déjà en boutique passaient toutes en
    # premier : la boutique restait pleine (300 / 300) et les grosses promos de la semaine n'entraient jamais.
    # Maintenant anciennes et nouvelles sont classées ensemble par réduction (une ancienne garde son nom français
    # et a un petit avantage de 3 points pour ne pas tout changer chaque jour).
    pool = []  # (réduction pour le classement, ancienne ?, id, promo, code, calcul, fr, he, rayon)
    have = set()
    for i in old["items"]:
        c = cands.get(i["id"])
        if not c or i["c"] not in c["codes"] or i["id"] in have:
            continue
        m = make(c, i["c"], prices)
        if m:
            have.add(i["id"])
            cat = i.get("cat") if i.get("cat") in CATS else classify(c["desc"])
            pool.append((m["disc"] + 0.03, 1, i["id"], c, i["c"], m, base_fr(i.get("fr", "")), i.get("he") or c["desc"], cat))
    for pid, c in cands.items():
        if pid in have:
            continue
        best = None
        for code in c["codes"]:
            m = make(c, code, prices)
            if m and (best is None or (code in fr_by_code) > (best[0] in fr_by_code)):
                best = (code, m)
                if code in fr_by_code:
                    break
        if best:
            code, m = best
            fr, cat = fr_by_code.get(code, ("", None))
            cat = cat if cat in CATS else classify(c["desc"] + " " + prices[code][1])
            pool.append((m["disc"], 0, pid, c, code, m, fr, c["desc"] if fr else (clean_he(c["desc"]) or prices[code][1]), cat))
    pool.sort(key=lambda t: (-t[0], t[2]))
    kept = 0
    for _, is_old, pid, c, code, m, fr, he, cat in pool:
        if len(items) >= KEEP:
            break
        if code in used_codes or per_cat.get(cat, 0) >= CAP.get(cat, 30):
            continue
        add(pid, c, code, m, fr, he, cat)
        kept += is_old

    log(f"{len(items)} promos gardées ({kept} déjà en boutique, {len(items) - kept} nouvelles, "
        f"{sum(1 for i in items if not i['fr'])} à traduire) ; rayons : {per_cat}")
    if len(items) < MIN_OK or len(rows) < a.min_rows:
        log("trop peu de données : on ne touche à rien")
        return 1

    # Photos : un produit sans photo chez Rami Lévy prend, si possible, un autre produit de la même promo qui en a une ;
    # sinon il est marqué « noph » (la base ne met pas de photo, l'appli dessine un panier)
    if not a.no_photo_check:
        import concurrent.futures
        ps = requests.Session()
        photo_mem_load(out, today)
        PHOTO_END[0] = time.monotonic() + PHOTO_BUDGET
        with concurrent.futures.ThreadPoolExecutor(4) as ex:
            ok = dict(zip([i["c"] for i in items], ex.map(lambda c: photo_known(ps, c, today), [i["c"] for i in items])))
        for i in items:
            if ok.get(i["c"], True):
                continue
            c = cands.get(i["id"])
            alt = next((x for x in (c["codes"] if c else []) if x != i["c"] and x not in used_codes and make(c, x, prices) and photo_known(ps, x, today)), None)
            if alt and not i["fr"]:
                m = make(c, alt, prices)
                used_codes.add(alt)
                i.update({"c": alt, "p": m["p"], "d": m["d"]})
            else:
                i["noph"] = 1
        log(f"photos : {sum(1 for i in items if i.get('noph'))} produits sans photo ; réponses {PHOTO_REP}")
        out.mkdir(parents=True, exist_ok=True)
        photo_mem_save(out)
    items.sort(key=lambda i: (-i["_disc"], i["id"]))
    for pos, i in enumerate(items):
        i.pop("_disc")
        i["pos"] = pos
    at = today.isoformat()
    out.mkdir(parents=True, exist_ok=True)
    if items == old.get("items"):
        log("promos : rien de nouveau")
    else:
        promos = {"store": STORE, "at": at, "cats": CATS, "items": items}
        old_path.write_text(json.dumps(promos, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        log("écrit :", old_path, f"({old_path.stat().st_size // 1024} Ko)")
    # Tout le magasin : gros fichier, refait une fois par semaine seulement
    prix_path = out / f"{a.prefix}-prix.json"
    try:
        last = dt.date.fromisoformat(json.loads(prix_path.read_text(encoding="utf-8")).get("at", "2000-01-01"))
    except (OSError, ValueError):
        last = dt.date(2000, 1, 1)
    if (today - last).days >= 7:
        prix_path.write_text(json.dumps({"store": STORE, "at": at, "items": rows}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        log("écrit :", prix_path, f"({len(rows)} produits)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
