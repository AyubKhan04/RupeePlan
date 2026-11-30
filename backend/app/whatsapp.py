"""WhatsApp bot (Meta WhatsApp Cloud API).

Off unless WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN and
WHATSAPP_APP_SECRET are all set; until then the webhook answers 404.

What it does, by numbered replies so it works on any phone:
  1. A quick plan (monthly or one time, amount, years, comfort with ups and downs) using the
     same engine as the website, with the normal-year value of each of the three plans.
  2. Scam check of a forwarded message, using the website's rules.
  3. Help opening a plan code on the website.
English, Hindi and Tamil, chosen from the script the person writes in (or "lang" to switch).

Privacy: phone numbers are used only to reply. Conversation state is kept in memory for
30 minutes under a hash of the number, never written to disk.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request
from collections import OrderedDict

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from fastapi.responses import PlainTextResponse

from .engine import scam
from .engine.planner import build_all
from .schemas import PlanRequest
from .security import SlidingWindowLimiter

log = logging.getLogger(__name__)

GRAPH_URL = "https://graph.facebook.com/v21.0/{phone_id}/messages"
STATE_TTL = 30 * 60
MAX_STATES = 5000


def settings() -> dict | None:
    keys = {
        "token": os.environ.get("WHATSAPP_TOKEN"),
        "phone_id": os.environ.get("WHATSAPP_PHONE_NUMBER_ID"),
        "verify": os.environ.get("WHATSAPP_VERIFY_TOKEN"),
        "secret": os.environ.get("WHATSAPP_APP_SECRET"),
    }
    return keys if all(keys.values()) else None


def site_url() -> str:
    return os.environ.get("PUBLIC_SITE_URL", "https://rupee-route.vercel.app").rstrip("/")


# ------------------------------------------------------------------ text

T = {
    "en": {
        "menu": "Namaste! I'm RupeePlan. Reply with a number:\n1. Make an investment plan\n2. Check a message for scams\n3. Open a plan code\n\nReply \"lang\" to change language. For education only, not investment advice.",
        "type": "How would you like to invest?\n1. Every month\n2. One time",
        "amount_m": "How much can you put in every month? (for example 5000 or 2 lakh)",
        "amount_o": "How much would you like to invest? (for example 50000 or 2 lakh)",
        "amount_bad": "Please send an amount between ₹100 and ₹100 crore, for example 5000.",
        "years": "For how long can you leave this money?\n1. 1 year\n2. 3 years\n3. 5 years\n4. 10 years or more",
        "risk": "How do you feel about ups and downs?\n1. I can't lose money\n2. Small ups and downs are OK\n3. Big ups and downs are OK for more growth",
        "pick": "Please reply with one of the numbers.",
        "result_head": "Your plans: {amount} {how} for {years} years (before tax, normal market years):",
        "monthly": "a month",
        "onetime": "one time",
        "safe": "🟢 Safe",
        "balanced": "🟡 Balanced",
        "growth": "🔴 Growth",
        "line": "{name}: about {value} from {invested} put in",
        "range": " (bad years {bad}, good years {good})",
        "best": "⭐ Recommended for you: {name}",
        "result_tail": "See the full split, after-tax amounts and what to ask your bank: {site}\n\nFor education only. Not personalised investment advice. Consult a SEBI-registered adviser before investing.\n\nReply \"menu\" to start again.",
        "scam_ask": "Paste or forward the message or offer you received.",
        "scam_red": "🔴 High risk: this has clear signs of a scam.",
        "scam_yellow": "🟡 Be careful: some things need checking.",
        "scam_green": "🟢 We didn't find common warning signs. That doesn't make it safe. Never share an OTP or PIN.",
        "scam_signs": "Warning signs found: {n}. See details: {site}/scam-check",
        "scam_help": "If you already paid or shared details, call 1930 (National Cyber Crime Helpline) now, or report at cybercrime.gov.in.\n\nReply \"menu\" to start again.",
        "code_ask": "Send your plan code (for example RR-7K2M9Q).",
        "code_open": "Open {site}/my-plans on a computer or phone, choose \"Open a plan code\" and type {code}.\n\nReply \"menu\" to start again.",
        "code_bad": "That doesn't look like a plan code. It starts with RR- (for example RR-7K2M9Q).",
        "lang": "Choose a language:\n1. English\n2. हिन्दी\n3. தமிழ்",
        "slow": "You've sent many messages. Please try again in a little while.",
    },
    "hi": {
        "menu": "नमस्ते! मैं RupeePlan हूँ। एक नंबर भेजें:\n1. निवेश योजना बनाएँ\n2. किसी संदेश में धोखा जाँचें\n3. प्लान कोड खोलें\n\nभाषा बदलने के लिए \"lang\" भेजें। केवल जानकारी के लिए, निवेश सलाह नहीं।",
        "type": "आप कैसे निवेश करना चाहेंगे?\n1. हर महीने\n2. एक बार",
        "amount_m": "आप हर महीने कितना लगा सकते हैं? (जैसे 5000 या 2 लाख)",
        "amount_o": "आप कितना निवेश करना चाहेंगे? (जैसे 50000 या 2 लाख)",
        "amount_bad": "कृपया ₹100 से ₹100 करोड़ के बीच राशि भेजें, जैसे 5000।",
        "years": "यह पैसा आप कितने समय तक लगा रहने दे सकते हैं?\n1. 1 साल\n2. 3 साल\n3. 5 साल\n4. 10 साल या ज़्यादा",
        "risk": "उतार-चढ़ाव के बारे में आप क्या सोचते हैं?\n1. मैं पैसा नहीं खो सकता\n2. थोड़ा उतार-चढ़ाव ठीक है\n3. ज़्यादा बढ़त के लिए बड़ा उतार-चढ़ाव ठीक है",
        "pick": "कृपया दिए गए नंबरों में से एक भेजें।",
        "result_head": "आपकी योजनाएँ: {years} साल के लिए {how} {amount} (टैक्स से पहले, सामान्य बाज़ार वर्ष):",
        "monthly": "हर महीने",
        "onetime": "एक बार",
        "safe": "🟢 सुरक्षित",
        "balanced": "🟡 संतुलित",
        "growth": "🔴 बढ़त",
        "line": "{name}: {invested} लगाने पर लगभग {value}",
        "range": " (बुरे वर्ष {bad}, अच्छे वर्ष {good})",
        "best": "⭐ आपके लिए सुझाई गई: {name}",
        "result_tail": "पूरा बँटवारा, टैक्स के बाद की राशि और बैंक से पूछने के सवाल: {site}\n\nकेवल जानकारी के लिए। व्यक्तिगत निवेश सलाह नहीं। निवेश से पहले SEBI-पंजीकृत सलाहकार से सलाह लें।\n\nफिर से शुरू करने के लिए \"menu\" भेजें।",
        "scam_ask": "आपको मिला संदेश या ऑफ़र यहाँ चिपकाएँ या फ़ॉरवर्ड करें।",
        "scam_red": "🔴 ज़्यादा खतरा: इसमें धोखे के साफ़ संकेत हैं।",
        "scam_yellow": "🟡 सावधान: कुछ बातों की जाँच ज़रूरी है।",
        "scam_green": "🟢 हमें आम चेतावनी संकेत नहीं मिले। इसका मतलब यह नहीं कि यह सुरक्षित है। OTP या PIN कभी न बताएँ।",
        "scam_signs": "चेतावनी संकेत मिले: {n}। विवरण: {site}/scam-check",
        "scam_help": "अगर आपने पैसे दे दिए या जानकारी बता दी है, तो अभी 1930 (राष्ट्रीय साइबर अपराध हेल्पलाइन) पर कॉल करें, या cybercrime.gov.in पर शिकायत करें।\n\nफिर से शुरू करने के लिए \"menu\" भेजें।",
        "code_ask": "अपना प्लान कोड भेजें (जैसे RR-7K2M9Q)।",
        "code_open": "कंप्यूटर या फ़ोन पर {site}/my-plans खोलें, \"प्लान कोड खोलें\" चुनें और {code} लिखें।\n\nफिर से शुरू करने के लिए \"menu\" भेजें।",
        "code_bad": "यह प्लान कोड नहीं लगता। यह RR- से शुरू होता है (जैसे RR-7K2M9Q)।",
        "lang": "भाषा चुनें:\n1. English\n2. हिन्दी\n3. தமிழ்",
        "slow": "आपने बहुत संदेश भेजे हैं। कृपया थोड़ी देर बाद कोशिश करें।",
    },
    "ta": {
        "menu": "வணக்கம்! நான் RupeePlan. ஒரு எண்ணை அனுப்புங்கள்:\n1. முதலீட்டுத் திட்டம் உருவாக்க\n2. ஒரு செய்தியில் மோசடி சரிபார்க்க\n3. திட்டக் குறியீட்டைத் திறக்க\n\nமொழியை மாற்ற \"lang\" அனுப்புங்கள். கல்விக்காக மட்டும், முதலீட்டு ஆலோசனை அல்ல.",
        "type": "எப்படி முதலீடு செய்ய விரும்புகிறீர்கள்?\n1. ஒவ்வொரு மாதமும்\n2. ஒரு முறை",
        "amount_m": "ஒவ்வொரு மாதமும் எவ்வளவு போட முடியும்? (எ.கா. 5000 அல்லது 2 லட்சம்)",
        "amount_o": "எவ்வளவு முதலீடு செய்ய விரும்புகிறீர்கள்? (எ.கா. 50000 அல்லது 2 லட்சம்)",
        "amount_bad": "₹100 முதல் ₹100 கோடி வரை ஒரு தொகையை அனுப்புங்கள், எ.கா. 5000.",
        "years": "இந்தப் பணத்தை எவ்வளவு காலம் விட்டு வைக்க முடியும்?\n1. 1 ஆண்டு\n2. 3 ஆண்டுகள்\n3. 5 ஆண்டுகள்\n4. 10 ஆண்டுகள் அல்லது அதற்கு மேல்",
        "risk": "ஏற்ற இறக்கங்கள் பற்றி எப்படி உணர்கிறீர்கள்?\n1. பணத்தை இழக்க முடியாது\n2. சிறிய ஏற்ற இறக்கங்கள் சரி\n3. அதிக வளர்ச்சிக்காக பெரிய ஏற்ற இறக்கங்கள் சரி",
        "pick": "கொடுக்கப்பட்ட எண்களில் ஒன்றை அனுப்புங்கள்.",
        "result_head": "உங்கள் திட்டங்கள்: {years} ஆண்டுகளுக்கு {how} {amount} (வரிக்கு முன், சாதாரண சந்தை ஆண்டுகள்):",
        "monthly": "மாதம்",
        "onetime": "ஒரு முறை",
        "safe": "🟢 பாதுகாப்பானது",
        "balanced": "🟡 சமநிலை",
        "growth": "🔴 வளர்ச்சி",
        "line": "{name}: {invested} போட்டால் சுமார் {value}",
        "range": " (மோசமான ஆண்டுகள் {bad}, நல்ல ஆண்டுகள் {good})",
        "best": "⭐ உங்களுக்குப் பரிந்துரைக்கப்பட்டது: {name}",
        "result_tail": "முழுப் பிரிவு, வரிக்குப் பின் தொகை மற்றும் வங்கியில் கேட்க வேண்டிய கேள்விகள்: {site}\n\nகல்விக்காக மட்டும். தனிப்பட்ட முதலீட்டு ஆலோசனை அல்ல. முதலீட்டுக்கு முன் SEBI-பதிவுபெற்ற ஆலோசகரை அணுகுங்கள்.\n\nமீண்டும் தொடங்க \"menu\" அனுப்புங்கள்.",
        "scam_ask": "உங்களுக்கு வந்த செய்தி அல்லது சலுகையை இங்கே ஒட்டுங்கள் அல்லது ஃபார்வர்டு செய்யுங்கள்.",
        "scam_red": "🔴 அதிக ஆபத்து: இதில் மோசடியின் தெளிவான அறிகுறிகள் உள்ளன.",
        "scam_yellow": "🟡 கவனம்: சில விஷயங்களைச் சரிபார்க்க வேண்டும்.",
        "scam_green": "🟢 பொதுவான எச்சரிக்கை அறிகுறிகள் இல்லை. அதனால் இது பாதுகாப்பானது என்று அர்த்தமில்லை. OTP அல்லது PIN-ஐ ஒருபோதும் பகிர வேண்டாம்.",
        "scam_signs": "கண்ட எச்சரிக்கை அறிகுறிகள்: {n}. விவரம்: {site}/scam-check",
        "scam_help": "ஏற்கனவே பணம் செலுத்தியிருந்தால் அல்லது விவரங்களைப் பகிர்ந்திருந்தால், இப்போதே 1930 (தேசிய சைபர் குற்ற உதவி எண்) அழையுங்கள், அல்லது cybercrime.gov.in-ல் புகார் செய்யுங்கள்.\n\nமீண்டும் தொடங்க \"menu\" அனுப்புங்கள்.",
        "code_ask": "உங்கள் திட்டக் குறியீட்டை அனுப்புங்கள் (எ.கா. RR-7K2M9Q).",
        "code_open": "கணினி அல்லது போனில் {site}/my-plans திறந்து, \"திட்டக் குறியீட்டைத் திற\" என்பதைத் தேர்ந்தெடுத்து {code} என தட்டச்சு செய்யுங்கள்.\n\nமீண்டும் தொடங்க \"menu\" அனுப்புங்கள்.",
        "code_bad": "இது திட்டக் குறியீடு போல் இல்லை. இது RR- என்று தொடங்கும் (எ.கா. RR-7K2M9Q).",
        "lang": "மொழியைத் தேர்ந்தெடுங்கள்:\n1. English\n2. हिन्दी\n3. தமிழ்",
        "slow": "நீங்கள் பல செய்திகளை அனுப்பியுள்ளீர்கள். சிறிது நேரம் கழித்து முயலுங்கள்.",
    },
}

YEARS = {"1": 1, "2": 3, "3": 5, "4": 10}
RESTART = {"hi", "hello", "hey", "menu", "start", "namaste", "नमस्ते", "मेनू", "வணக்கம்", "மெனு", "0"}
CODE_RE = re.compile(r"\bRR-[A-Z0-9]{4,10}\b", re.IGNORECASE)


def detect_lang(text: str) -> str | None:
    if re.search(r"[ऀ-ॿ]", text):
        return "hi"
    if re.search(r"[஀-௿]", text):
        return "ta"
    return None


def inr(amount: float) -> str:
    """₹1,23,456 in Indian digit grouping."""
    n = int(round(amount))
    sign = "-" if n < 0 else ""
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return f"{sign}₹{s}"


UNITS = [
    (("crore", "cr", "करोड़", "करोड", "கோடி"), 1_00_00_000),
    (("lakh", "lakhs", "lac", "lacs", "l", "लाख", "லட்சம்"), 1_00_000),
    (("thousand", "k", "हज़ार", "हजार", "ஆயிரம்"), 1000),
]


def parse_amount(text: str) -> int | None:
    s = text.lower().replace(",", "").replace("₹", "")
    s = re.sub(r"\b(rs\.?|rupees?|inr)\b|रुपये|रुपए|ரூபாய்", " ", s).strip()
    m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*(\S*)", s)
    if not m:
        return None
    num, unit = float(m.group(1)), m.group(2)
    mult = 1
    if unit:
        for words, value in UNITS:
            if unit in words:
                mult = value
                break
        else:
            return None
    value = round(num * mult)
    return value if 100 <= value <= 100_00_00_000 else None


# ------------------------------------------------------------------ conversation


class Conversations:
    """Per-person state in memory, forgotten after 30 minutes."""

    def __init__(self) -> None:
        self._data: OrderedDict[str, tuple[float, dict]] = OrderedDict()
        self._lock = threading.Lock()

    @staticmethod
    def key(phone: str) -> str:
        return hashlib.sha256(phone.encode()).hexdigest()

    def get(self, phone: str) -> dict:
        k, now = self.key(phone), time.monotonic()
        with self._lock:
            item = self._data.get(k)
            if item and now - item[0] < STATE_TTL:
                return dict(item[1])
            return {}

    def put(self, phone: str, state: dict) -> None:
        k = self.key(phone)
        with self._lock:
            self._data[k] = (time.monotonic(), state)
            self._data.move_to_end(k)
            while len(self._data) > MAX_STATES:
                self._data.popitem(last=False)


def _plan_reply(state: dict, rates, lang: str) -> str:  # noqa: ANN001
    t = T[lang]
    req = PlanRequest(stage="early", invest_type=state["type"], amount=state["amount"], years=state["years"], risk=state["risk"])
    res = build_all(req, rates)
    how = t["monthly"] if state["type"] == "monthly" else t["onetime"]
    lines = [t["result_head"].format(amount=inr(state["amount"]), how=how, years=state["years"]), ""]
    for plan in res["plans"]:
        totals = plan["totals"]
        value = totals.get("fixed", totals.get("normal", 0))
        line = t["line"].format(name=t[plan["id"]], value=inr(value), invested=inr(plan["total_invested"]))
        if plan["has_market"]:
            line += t["range"].format(bad=inr(totals["bad"]), good=inr(totals["good"]))
        lines.append(line)
    lines += ["", t["best"].format(name=t[res["recommended"]]), "", t["result_tail"].format(site=site_url())]
    return "\n".join(lines)


def _scam_reply(text: str, lang: str) -> str:
    t = T[lang]
    out = scam.check_rules(text[:4000])
    parts = [t[f"scam_{out['level']}"]]
    if out["flags"]:
        parts.append(t["scam_signs"].format(n=len(out["flags"]), site=site_url()))
    parts.append(t["scam_help"])
    return "\n\n".join(parts)


def reply(state: dict, text: str, rates) -> tuple[str, dict]:  # noqa: ANN001
    """Work out the answer to one message. Returns (reply text, new state)."""
    text = (text or "").strip()
    low = text.lower()
    lang = state.get("lang") or detect_lang(text) or "en"
    step = state.get("step")

    if step == "lang" and low in {"1", "2", "3"}:
        lang = {"1": "en", "2": "hi", "3": "ta"}[low]
        return T[lang]["menu"], {"lang": lang}
    if low in {"lang", "language", "भाषा", "மொழி"}:
        return T[lang]["lang"], {"lang": lang, "step": "lang"}
    if not step or low in RESTART:
        if low in {"1", "2", "3"} and not step:
            return reply({"lang": lang, "step": "menu"}, low, rates)
        if not step and CODE_RE.search(text):
            return reply({"lang": lang, "step": "code"}, text, rates)
        return T[lang]["menu"], {"lang": lang, "step": "menu"}

    t = T[lang]
    if step == "menu":
        if low == "1":
            return t["type"], {"lang": lang, "step": "type"}
        if low == "2":
            return t["scam_ask"], {"lang": lang, "step": "scam"}
        if low == "3":
            return t["code_ask"], {"lang": lang, "step": "code"}
        return t["menu"], {"lang": lang, "step": "menu"}
    if step == "type":
        if low not in {"1", "2"}:
            return t["pick"] + "\n\n" + t["type"], state
        kind = "monthly" if low == "1" else "onetime"
        return t["amount_m" if kind == "monthly" else "amount_o"], {**state, "lang": lang, "step": "amount", "type": kind}
    if step == "amount":
        amount = parse_amount(text)
        if amount is None:
            return t["amount_bad"], state
        return t["years"], {**state, "step": "years", "amount": amount}
    if step == "years":
        if low not in YEARS:
            return t["pick"] + "\n\n" + t["years"], state
        return t["risk"], {**state, "step": "risk", "years": YEARS[low]}
    if step == "risk":
        if low not in {"1", "2", "3"}:
            return t["pick"] + "\n\n" + t["risk"], state
        done = {**state, "risk": int(low) - 1}
        return _plan_reply(done, rates, lang), {"lang": lang}
    if step == "scam":
        return _scam_reply(text, lang), {"lang": lang}
    if step == "code":
        m = CODE_RE.search(text)
        if not m:
            return t["code_bad"], state
        return t["code_open"].format(site=site_url(), code=m.group(0).upper()), {"lang": lang}
    return t["menu"], {"lang": lang, "step": "menu"}


# ------------------------------------------------------------------ WhatsApp transport


def valid_signature(body: bytes, header: str | None, secret: str) -> bool:
    if not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header[7:])


def incoming_texts(payload: dict) -> list[tuple[str, str]]:
    """(sender phone, text) for each text message in a webhook payload."""
    out = []
    for entry in payload.get("entry", []) or []:
        for change in entry.get("changes", []) or []:
            for msg in (change.get("value") or {}).get("messages", []) or []:
                if msg.get("type") == "text" and msg.get("from"):
                    out.append((str(msg["from"]), str((msg.get("text") or {}).get("body", ""))[:4000]))
    return out


def send_text(to: str, body: str, conf: dict) -> bool:
    data = json.dumps({"messaging_product": "whatsapp", "to": to, "type": "text", "text": {"body": body[:4096], "preview_url": False}}).encode()
    req = urllib.request.Request(
        GRAPH_URL.format(phone_id=conf["phone_id"]),
        data=data,
        headers={"Authorization": f"Bearer {conf['token']}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as res:  # noqa: S310 (fixed https URL)
            return 200 <= res.status < 300
    except (urllib.error.URLError, TimeoutError) as exc:
        log.warning("WhatsApp send failed: %s", exc)
        return False


router = APIRouter()
conversations = Conversations()
sender_limiter = SlidingWindowLimiter(limit=40, window=60 * 60)


@router.get("/api/whatsapp/webhook")
def verify(request: Request):  # noqa: ANN201
    conf = settings()
    if not conf:
        raise HTTPException(status_code=404)
    q = request.query_params
    if q.get("hub.mode") == "subscribe" and hmac.compare_digest(q.get("hub.verify_token", ""), conf["verify"]):
        return PlainTextResponse(q.get("hub.challenge", ""))
    raise HTTPException(status_code=403)


@router.post("/api/whatsapp/webhook")
async def webhook(request: Request, background: BackgroundTasks) -> dict:
    conf = settings()
    if not conf:
        raise HTTPException(status_code=404)
    body = await request.body()
    if len(body) > 200_000 or not valid_signature(body, request.headers.get("x-hub-signature-256"), conf["secret"]):
        raise HTTPException(status_code=403)
    try:
        payload = json.loads(body)
    except ValueError:
        raise HTTPException(status_code=400) from None
    rates = request.app.state.rates_store.current()
    for phone, text in incoming_texts(payload):
        if not sender_limiter.hit(Conversations.key(phone)):
            state = conversations.get(phone)
            if not state.get("slowed"):  # say it once, then stay quiet until the limit clears
                conversations.put(phone, {**state, "slowed": True})
                background.add_task(send_text, phone, T[state.get("lang", "en")]["slow"], conf)
            continue
        answer, state = reply(conversations.get(phone), text, rates)
        conversations.put(phone, state)
        background.add_task(send_text, phone, answer, conf)
    return {"ok": True}
