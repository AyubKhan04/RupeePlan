"""Scam checker: look for common warning signs in a message or offer.

Rule based, so it works without any API key. Each rule has a reason code
that the website explains in the person's language. Keywords cover English,
Hindi and Tamil, plus a few common Hinglish / Tanglish spellings.

This never says a message is "safe". Green only means none of the common
warning signs were found.
"""

from __future__ import annotations

import re
import unicodedata

HIGH = "high"
MEDIUM = "medium"

# code -> (severity, list of regex patterns). Patterns are matched on lower-cased, NFC text.
RULES: dict[str, tuple[str, list[str]]] = {
    "guaranteed_returns": (HIGH, [
        r"guarant(?:ee|eed)\w*\s+(?:return|profit|income|interest)", r"assured\s+(?:return|profit|income)",
        r"\bsure[\s-]?shot\b", r"\bno\s+risk\b", r"\brisk[\s-]?free\b", r"\bzero\s+risk\b", r"100\s*%\s*(?:safe|profit|return)",
        r"fixed\s+(?:daily|weekly|monthly)\s+(?:profit|income|return)",
        r"गारंटी", r"पक्का\s*(?:मुनाफा|रिटर्न|फायदा)", r"बिना\s*(?:किसी\s*)?(?:जोखिम|रिस्क)",
        r"உத்தரவாத", r"நிச்சயமான\s*(?:லாபம்|வருமானம்)", r"ரிஸ்க்\s*இல்லை",
    ]),
    "doubling": (HIGH, [
        r"double\s+(?:your|the)?\s*(?:money|investment|amount)", r"money\s+doubl", r"\b(?:2|3|5|10)\s*x\s+(?:return|profit|in\s+\d+)",
        r"\btriple\s+(?:your|the)?\s*money",
        r"(?:पैसा|पैसे|रकम)\s*(?:\S+\s+){0,3}(?:दोगुना|दुगना|डबल)", r"दोगुना", r"दुगना",
        r"இரட்டிப்பு", r"டபுள்",
    ]),
    "otp_pin": (HIGH, [
        r"\botp\b", r"\bupi\s*pin\b", r"\batm\s*pin\b", r"\bcvv\b", r"\bpin\s*(?:number|code)?\s*(?:share|send|tell|bata)",
        r"(?:share|send|tell)\s+(?:me\s+)?(?:your\s+)?(?:password|pin|otp)", r"\banydesk\b", r"\bteamviewer\b", r"\bquick\s*support\b",
        r"screen\s*shar", r"ओटीपी", r"पिन\s*(?:नंबर|बताएं|बताओ|भेजें)", r"ஓடிபி", r"பின்\s*(?:நம்பர்|எண்)",
    ]),
    "advance_fee": (HIGH, [
        r"(?:processing|registration|joining|activation|release|clearance|gst|tds|insurance)\s+(?:fee|charge|amount)",
        r"pay\s+(?:a\s+)?(?:small\s+)?(?:fee|amount|deposit)\s+(?:to|for|first)", r"refundable\s+(?:deposit|fee|amount)",
        r"pay\s+(?:tax|charges)\s+(?:to|before)\s+(?:release|receive|withdraw|get)", r"to\s+unlock\s+(?:your\s+)?(?:withdrawal|money|funds)",
        r"(?:रजिस्ट्रेशन|प्रोसेसिंग|जॉइनिंग)\s*(?:फीस|शुल्क|चार्ज)", r"पहले\s*(?:\S+\s+){0,2}(?:जमा|भुगतान)",
        r"(?:பதிவு|செயலாக்க)\s*கட்டணம்", r"முன்பணம்",
    ]),
    "digital_arrest": (HIGH, [
        r"digital\s*arrest", r"\b(?:cbi|ncb|ed|customs|cyber\s*crime|police|rbi|trai|income\s*tax)\s+(?:officer|department|case|notice|inquiry|verification)",
        r"(?:parcel|courier)\s+(?:with|containing|has)\s+(?:drugs|narcotics|passports|illegal)", r"money\s*laundering\s+(?:case|charges)",
        r"arrest\s+warrant", r"video\s+call\s+(?:verification|statement|with\s+(?:police|officer))",
        r"डिजिटल\s*अरेस्ट", r"गिरफ्तार", r"मनी\s*लॉन्ड्रिंग", r"டிஜிட்டல்\s*அரெஸ்ட்", r"கைது",
    ]),
    "task_job": (HIGH, [
        r"(?:like|subscribe\s+to|rate|review)\s+(?:youtube\s+)?(?:videos|hotels|products|restaurants|movies)\s*(?:and|to|&)?\s*(?:earn|get\s+paid)",
        r"part[\s-]?time\s+(?:job|work)\s*.{0,40}(?:earn|daily|per\s+day|₹|rs)", r"work\s+from\s+home\s*.{0,40}(?:earn|daily\s+payment)",
        r"(?:prepaid|merchant|premium)\s+task", r"earn\s+(?:₹|rs\.?|inr)?\s*\d[\d,]*\s*(?:per|a|/)\s*day",
        r"घर\s*बैठे\s*(?:कमाएं|कमाई|पैसे)", r"वीडियो\s*लाइक", r"வீட்டிலிருந்தே\s*(?:சம்பாதி|வருமானம்)", r"பார்ட்\s*டைம்\s*வேலை",
    ]),
    "lottery_prize": (HIGH, [
        r"\blottery\b", r"you\s+(?:have\s+)?won", r"\bwinner\b", r"lucky\s+draw", r"\bkbc\b", r"claim\s+(?:your\s+)?(?:prize|reward|gift)",
        r"cash\s*back\s+of\s+₹?\s*\d{4,}", r"लॉटरी", r"इनाम", r"आपने\s*(?:\S+\s+){0,2}जीता", r"லாட்டரி", r"பரிசு\s*(?:வென்ற|விழுந்த)",
    ]),
    "kyc_link": (HIGH, [
        r"kyc\s+(?:update|expired|pending|verification|not\s+updated)", r"(?:account|card|sim|pan|wallet)\s+(?:will\s+be\s+)?(?:blocked|suspended|deactivated|closed)",
        r"electricity\s+(?:bill|connection)\s+.{0,40}(?:disconnect|cut)", r"click\s+(?:on\s+)?(?:this|the|below)?\s*link",
        r"\b(?:bit\.ly|tinyurl\.com|t\.me|cutt\.ly|is\.gd|rb\.gy)/", r"केवाईसी", r"खाता\s*(?:बंद|ब्लॉक)", r"கேஒய்சி", r"கணக்கு\s*(?:முடக்க|நிறுத்த)",
    ]),
    "high_return": (HIGH, []),  # found by number parsing below: a daily / weekly / monthly promise, or over 50% a year
    "unusual_return": (MEDIUM, []),  # over 20% a year: possible, but not something anyone can promise
    "urgency": (MEDIUM, [
        r"\burgent", r"\btoday\s+only\b", r"limited\s+(?:slots|seats|time|offer|period)", r"\bact\s+(?:now|fast)\b", r"last\s+chance",
        r"within\s+\d+\s*(?:hours?|hrs?|minutes?|mins?)", r"\bhurry\b", r"offer\s+ends", r"\bimmediately\b",
        r"तुरंत", r"जल्दी\s*करें", r"आज\s*ही", r"सिर्फ\s*आज", r"உடனே", r"இன்று\s*மட்டும்", r"அவசரம்",
    ]),
    "secrecy": (MEDIUM, [
        r"(?:don'?t|do\s+not)\s+(?:tell|inform|share\s+(?:this\s+)?with)\s+(?:anyone|family|bank|police)", r"keep\s+(?:it|this)\s+(?:secret|confidential)",
        r"किसी\s*को\s*(?:मत|न)\s*बता", r"யாரிடமும்\s*சொல்ல\s*வேண்டாம்",
    ]),
    "crypto_forex": (MEDIUM, [
        r"\bcrypto", r"\bbitcoin\b", r"\busdt\b", r"\bforex\b", r"\bbinary\s+option", r"\bmt[45]\b", r"\btrading\s+bot\b", r"\bai\s+trading\b",
        r"\bnft\b", r"\bairdrop\b", r"क्रिप्टो", r"फॉरेक्स", r"கிரிப்டோ", r"பிட்காயின்",
    ]),
    "referral_mlm": (MEDIUM, [
        r"refer\s+(?:\d+\s+)?(?:friends|people|members)", r"\bdownline\b", r"level\s+income", r"network\s+marketing", r"join\s+(?:my|our)\s+team",
        r"chain\s+(?:system|scheme)", r"\bmlm\b", r"binary\s+plan", r"रेफर\s*कर", r"चेन\s*सिस्टम", r"ரெஃபர்", r"சங்கிலி\s*திட்ட",
    ]),
    "tips_group": (MEDIUM, [
        r"(?:telegram|whatsapp)\s+(?:group|channel)", r"(?:stock|share|intraday|option|f&o|ipo)\s+tips", r"upper\s+circuit",
        r"insider\s+(?:info|tip|news)", r"ipo\s+allotment\s+guarante", r"jackpot\s+(?:stock|call)", r"multibagger",
        r"टिप्स", r"शेयर\s*टिप", r"டிப்ஸ்", r"பங்கு\s*டிப்",
    ]),
    "unknown_app": (MEDIUM, [
        r"\.apk\b", r"download\s+(?:this|our|the)\s+app", r"install\s+(?:this|our|the)\s+app", r"ऐप\s*डाउनलोड", r"ஆப்\s*டவுன்லோட்",
    ]),
    "pay_personal": (MEDIUM, [
        r"send\s+(?:the\s+)?money\s+to", r"pay\s+(?:to\s+)?(?:this|my|the\s+below)\s+(?:upi|number|account|qr)", r"scan\s+(?:this\s+)?qr\s+(?:code\s+)?to\s+receive",
        r"\b[\w.\-]{2,}@(?:ybl|okaxis|oksbi|okhdfcbank|okicici|paytm|upi|ibl|axl)\b", r"पैसे\s*भेज", r"பணம்\s*அனுப்ப",
    ]),
}

SEVERITY = {code: sev for code, (sev, _) in RULES.items()}
CODES = tuple(RULES)
_COMPILED = {code: [re.compile(p, re.IGNORECASE) for p in pats] for code, (_, pats) in RULES.items()}

_PERIODS = (
    r"per\s+day|daily|a\s+day|/\s*day|per\s+week|weekly|a\s+week|per\s+month|monthly|a\s+month|every\s+month|/\s*month|p\.?\s*m\.?|"
    r"per\s+(?:year|annum)|yearly|annual(?:ly)?|p\.?\s*a\.?|a\s+year|"
    r"रोज|रोजाना|प्रति\s*दिन|हर\s*महीने|प्रति\s*माह|महीना|सालाना|प्रति\s*वर्ष|"
    r"தினமும்|மாதம்|மாதந்தோறும்|ஆண்டுக்கு|வருடத்திற்கு"
)
_NUM = r"(\d+(?:\.\d+)?)\s*(?:%|percent|प्रतिशत|சதவீத)"
# "5% per month", "2 % daily returns", "36% p.a."
_PCT = re.compile(_NUM + r"\s*(?:\w+\s+){0,3}?(" + _PERIODS + r")", re.IGNORECASE)
# "हर महीने 10%", "monthly 4%"
_PCT_BEFORE = re.compile(r"(" + _PERIODS + r")\s*(?:\S+\s+){0,2}?" + _NUM, re.IGNORECASE)
# A yearly return above this is far beyond what any regulated product reliably pays.
YEARLY_LIMIT = 20.0


def _yearly_equivalent(pct: float, period: str) -> float:
    p = period.lower()
    if any(k in p for k in ("day", "daily", "रोज", "दिन", "தினம")):
        return pct * 365
    if any(k in p for k in ("week",)):
        return pct * 52
    if any(k in p for k in ("month", "p.m", "pm", "महीन", "माह", "மாத")):
        return pct * 12
    return pct


def _short_period(period: str) -> bool:
    p = period.lower()
    return not any(k in p for k in ("year", "annum", "annual", "p.a", "pa", "साल", "वर्ष", "ஆண்டு", "வருட"))


def high_return_found(text: str) -> float | None:
    """Highest yearly-equivalent return promised in the text, if it is above YEARLY_LIMIT."""
    return _returns(text)[0]


def _returns(text: str) -> tuple[float | None, bool]:
    """(highest yearly-equivalent return above the limit, whether it was promised per day/week/month)."""
    best = None
    short = False
    found = [(m.group(1), m.group(2)) for m in _PCT.finditer(text)]
    found += [(m.group(2), m.group(1)) for m in _PCT_BEFORE.finditer(text)]
    for num, period in found:
        try:
            pct = float(num)
        except ValueError:
            continue
        yearly = _yearly_equivalent(pct, period)
        if yearly > YEARLY_LIMIT:
            short = short or _short_period(period)
            if best is None or yearly > best:
                best = yearly
    return best, short


def normalise(text: str) -> str:
    return unicodedata.normalize("NFC", text).lower()


def check_rules(text: str) -> dict:
    """Return level (green / yellow / red) and the warning signs found, most serious first."""
    t = normalise(text)
    flags: list[str] = []
    for code, pats in _COMPILED.items():
        if any(p.search(t) for p in pats):
            flags.append(code)
    yearly, short = _returns(t)
    if yearly is not None:
        flags.append("high_return" if short or yearly > 50 else "unusual_return")
    flags.sort(key=lambda c: (SEVERITY[c] != HIGH, CODES.index(c)))
    return {"level": level_for(flags), "flags": flags, "promised_yearly_pct": round(yearly) if yearly else None}


def level_for(flags: list[str]) -> str:
    high = sum(1 for f in flags if SEVERITY.get(f) == HIGH)
    medium = sum(1 for f in flags if SEVERITY.get(f) == MEDIUM)
    if high or medium >= 3:
        return "red"
    if medium:
        return "yellow"
    return "green"


LEVEL_ORDER = {"green": 0, "yellow": 1, "red": 2}


def higher(a: str, b: str) -> str:
    return a if LEVEL_ORDER[a] >= LEVEL_ORDER[b] else b
