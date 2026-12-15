"""Canonical entity normalization for Indian engineering and medical counselling datasets."""

from __future__ import annotations

import re

STATE_ALIASES: dict[str, tuple[str, str]] = {
    "andhra pradesh": ("Andhra Pradesh", "AP"),
    "arunachal pradesh": ("Arunachal Pradesh", "AR"),
    "assam": ("Assam", "AS"),
    "bihar": ("Bihar", "BR"),
    "chandigarh": ("Chandigarh", "CH"),
    "chhattisgarh": ("Chhattisgarh", "CG"),
    "chattisgarh": ("Chhattisgarh", "CG"),
    "dadra and nagar haveli": ("Dadra and Nagar Haveli and Daman and Diu", "DN"),
    "daman and diu": ("Dadra and Nagar Haveli and Daman and Diu", "DN"),
    "dadra & nagar haveli": ("Dadra and Nagar Haveli and Daman and Diu", "DN"),
    "delhi": ("Delhi (NCT)", "DL"),
    "new delhi": ("Delhi (NCT)", "DL"),
    "delhi (nct)": ("Delhi (NCT)", "DL"),
    "nct of delhi": ("Delhi (NCT)", "DL"),
    "goa": ("Goa", "GA"),
    "gujarat": ("Gujarat", "GJ"),
    "haryana": ("Haryana", "HR"),
    "himachal pradesh": ("Himachal Pradesh", "HP"),
    "jammu & kashmir": ("Jammu and Kashmir", "JK"),
    "jammu and kashmir": ("Jammu and Kashmir", "JK"),
    "jharkhand": ("Jharkhand", "JH"),
    "karnataka": ("Karnataka", "KA"),
    "kerala": ("Kerala", "KL"),
    "ladakh": ("Ladakh", "LA"),
    "lakshadweep": ("Lakshadweep", "LD"),
    "madhya pradesh": ("Madhya Pradesh", "MP"),
    "maharashtra": ("Maharashtra", "MH"),
    "manipur": ("Manipur", "MN"),
    "meghalaya": ("Meghalaya", "ML"),
    "mizoram": ("Mizoram", "MZ"),
    "nagaland": ("Nagaland", "NL"),
    "odisha": ("Odisha", "OD"),
    "orissa": ("Odisha", "OD"),
    "puducherry": ("Puducherry", "PY"),
    "pondicherry": ("Puducherry", "PY"),
    "punjab": ("Punjab", "PB"),
    "rajasthan": ("Rajasthan", "RJ"),
    "sikkim": ("Sikkim", "SK"),
    "tamil nadu": ("Tamil Nadu", "TN"),
    "telangana": ("Telangana", "TS"),
    "tripura": ("Tripura", "TR"),
    "uttar pradesh": ("Uttar Pradesh", "UP"),
    "uttarakhand": ("Uttarakhand", "UK"),
    "uttaranchal": ("Uttarakhand", "UK"),
    "west bengal": ("West Bengal", "WB"),
    "andaman and nicobar": ("Andaman and Nicobar Islands", "AN"),
    "andaman and nicobar islands": ("Andaman and Nicobar Islands", "AN"),
}

STATE_CODES = {code: (name, code) for name, code in STATE_ALIASES.values()}

# Official JoSAA state-to-NIT Home State mappings for UTs without an independent NIT
HOME_STATE_NIT_FALLBACK: dict[str, str] = {
    "DN": "GJ",  # Daman & Diu / Dadra & Nagar Haveli -> SVNIT Surat (Gujarat) / HS
    "LD": "KL",  # Lakshadweep -> NIT Calicut
    "AN": "PY",  # Andaman & Nicobar -> NIT Puducherry (historically West Bengal/Puducherry pools)
}


def slugify_code(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", value.strip().lower()).strip("_")
    return cleaned[:96] or "unknown"


def normalize_state(raw_state: str | None) -> tuple[str | None, str | None]:
    if not raw_state:
        return None, None
    cleaned = re.sub(r"\s+", " ", raw_state.strip())
    upper = cleaned.upper()
    if upper in STATE_CODES:
        return STATE_CODES[upper]
    low = cleaned.lower()
    if low in STATE_ALIASES:
        return STATE_ALIASES[low]
    for key, pair in STATE_ALIASES.items():
        if key in low:
            return pair
    return cleaned, None


def extract_city_state_from_address(address: str | None) -> tuple[str | None, str | None, str | None]:
    if not address:
        return None, None, None
    state_name, state_code = normalize_state(address)
    if state_code is None:
        state_name = None
    parts = [p.strip() for p in re.split(r"[,\n]+", address) if p.strip()]
    filtered = [
        p
        for p in parts
        if not re.search(r"pin\b|\b\d{6}\b|^india$", p, re.I)
        and (not state_name or state_name.lower() not in p.lower())
    ]
    city = None
    if filtered:
        candidate = filtered[-1]
        candidate = re.sub(r"\b(Dist\.?|District)\b[:\-]?\s*", "", candidate, flags=re.I).strip()
        if len(candidate) >= 2 and not candidate.isdigit():
            city = candidate[:64]
    return city, state_name, state_code


def classify_college_type(name: str, explicit_type: str | None = None, quota_hint: str | None = None) -> str:
    if explicit_type:
        low = explicit_type.strip().lower()
        if "indian institute of technology" in low or low == "iit":
            return "IIT"
        if "national institute of technology" in low or low == "nit":
            return "NIT"
        if "indian institute of information technology" in low or low in ("iiit", "3it"):
            return "IIIT"
        if "gfti" in low or "cfi" in low or "government funded" in low:
            return "GFTI"
        if explicit_type.strip() in {
            "IIT",
            "NIT",
            "IIIT",
            "GFTI",
            "AIIMS",
            "JIPMER",
            "Government Medical",
            "Private Medical",
            "Deemed University",
            "Central University",
            "Dental College",
            "ESIC Medical",
        }:
            return explicit_type.strip()

    low_name = name.strip().lower()
    if low_name.startswith("indian institute of technology") or " iit " in f" {low_name} ":
        if "iiit" not in low_name and "information technology" not in low_name:
            return "IIT"
    if (
        "national institute of technology" in low_name
        or "vnit" in low_name
        or "mnnit" in low_name
        or "manit" in low_name
        or "svnit" in low_name
        or "iiest" in low_name
    ):
        return "NIT"
    if (
        "indian institute of information technology" in low_name
        or "international institute of information technology" in low_name
        or low_name.startswith("iiit")
    ):
        return "IIIT"
    if "aiims" in low_name or "all india institute of medical sciences" in low_name:
        return "AIIMS"
    if "jipmer" in low_name or "jawaharlal institute of postgraduate medical" in low_name:
        return "JIPMER"
    if "dental" in low_name or "bds" in (quota_hint or "").lower():
        if "deemed" in low_name or (quota_hint or "").lower().startswith("deemed"):
            return "Deemed University"
        return "Dental College"
    if quota_hint:
        qh = quota_hint.lower()
        if "deemed" in qh or "paid seats" in qh or "self-financed" in qh:
            return "Deemed University"
        if any(k in qh for k in ("delhi university", "ip university", "amu", "jamia", "bhu")):
            return "Central University"
        if "esi" in qh:
            return "ESIC Medical"
    if any(k in low_name for k in ("bhu", "banaras hindu university", "aligarh muslim university", "lady hardinge", "maulana azad", "university college of medical", "vardhman mahavir")):
        return "Central University"
    if "esic" in low_name or "employees state insurance" in low_name:
        return "ESIC Medical"
    if "medical" in low_name or "hospital" in low_name or "mbbs" in low_name:
        return "Government Medical"
    return "GFTI"


def normalize_branch_group(programme_name: str) -> tuple[str, str | None, int | None]:
    low = programme_name.lower()
    degree: str | None = None
    duration: int | None = None

    if "mbbs" in low:
        return "MBBS", "MBBS", 5
    if "bds" in low:
        return "BDS", "BDS", 5
    if "b.sc" in low and "nursing" in low:
        return "B.Sc Nursing", "B.Sc Nursing", 4

    dur_m = re.search(r"(\d+)\s*years?", low)
    if dur_m:
        duration = int(dur_m.group(1))

    if "bachelor of technology" in low and "master" in low:
        degree = "B.Tech + M.Tech (Dual)"
    elif "dual degree" in low:
        degree = "Dual Degree"
    elif "bachelor of architecture" in low or "b.arch" in low:
        degree = "B.Arch"
    elif "bachelor of planning" in low or "b.plan" in low:
        degree = "B.Plan"
    elif "bachelor of science" in low or "b.s" in low:
        degree = "B.S."
    elif "integrated" in low:
        degree = "Integrated M.Sc / M.Tech"
    elif "bachelor of technology" in low or "b.tech" in low or "b.e" in low:
        degree = "B.Tech"

    if "artificial intelligence" in low or "a.i." in low or "ai and" in low or "ai &" in low or "(ai" in low:
        return "AI", degree, duration
    if "data science" in low or "data analytics" in low or "machine learning" in low:
        return "Data Science", degree, duration
    if "information technology" in low or "i.t." in low or "software engineering" in low:
        return "IT", degree, duration
    if "computer science" in low or "computer engineering" in low or "computing" in low or "mathematics and computing" in low:
        return "CSE", degree, duration
    if "electronics" in low or "communication" in low or "vlsi" in low or "telecommunication" in low:
        return "ECE", degree, duration
    if "electrical" in low or "instrumentation" in low:
        return "Electrical", degree, duration
    if "mechanical" in low or "mechatronics" in low or "manufacturing" in low or "industrial" in low or "production" in low:
        return "Mechanical", degree, duration
    if "civil" in low or "architecture" in low or "planning" in low:
        return "Civil", degree, duration
    if "chemical" in low or "biochemical" in low or "polymer" in low:
        return "Chemical", degree, duration
    if "aerospace" in low or "aeronautical" in low:
        return "Aerospace", degree, duration
    if "biotech" in low or "bioengineering" in low or "biosciences" in low:
        return "Biotech", degree, duration
    if "metallurg" in low or "materials" in low or "mining" in low or "ceramic" in low:
        return "Metallurgy", degree, duration
    if "physics" in low or "chemistry" in low or "mathematics" in low or "economics" in low:
        return "Sciences & Humanities", degree, duration
    return "Other Engineering", degree, duration


def normalize_category(raw_cat: str) -> tuple[str, str, int]:
    cleaned = re.sub(r"\s+", " ", raw_cat.strip())
    upper = cleaned.upper()
    is_pwd = 1 if ("PWD" in upper or "PH" in upper or "DISABILITY" in upper) else 0

    if upper.startswith("GN") or "OPEN" in upper or upper in {"UR", "GEN", "GENERAL"}:
        base = "OPEN"
    elif upper.startswith("EW") or "EWS" in upper:
        base = "EWS"
    elif upper.startswith("BC") or "OBC" in upper:
        base = "OBC-NCL"
    elif upper.startswith("SC"):
        base = "SC"
    elif upper.startswith("ST"):
        base = "ST"
    else:
        base = "OPEN"

    canonical = f"{base} (PwD)" if is_pwd else base
    return canonical, base, is_pwd


def normalize_quota(raw_quota: str, college_name: str = "", examination_code: str = "") -> str:
    cleaned = re.sub(r"\s+", " ", raw_quota.strip())
    low = cleaned.lower()

    if cleaned.upper() in {"AI", "ALL INDIA"} or low == "all india":
        if examination_code == "neet_ug" or any(
            k in college_name.lower() for k in ("medical", "dental", "hospital", "mbbs", "bds", "aiims", "jipmer", "institute of medical")
        ):
            return "AIQ"
        return "AI"
    if cleaned.upper() in {"HS", "HOME STATE"} or "home state" in low:
        return "HS"
    if cleaned.upper() in {"OS", "OTHER STATE"} or "other state" in low:
        return "OS"
    if cleaned.upper() == "GO":
        return "GO"
    if cleaned.upper() == "JK":
        return "JK"
    if cleaned.upper() == "LA":
        return "LA"

    # MCC NEET UG Official Quota Strings
    if "open seat" in low or cleaned.upper() == "SO":
        return "OPEN_SEAT"
    if "puducherry" in low or cleaned.upper() == "JP":
        return "JIPMER_PUDUCHERRY"
    if "delhi university" in low or cleaned.upper() == "DU" or "(cw) du" in low:
        return "CENTRAL_DU"
    if "ip university" in low or cleaned.upper() == "IP" or "(cw) ip" in low:
        return "CENTRAL_IP"
    if "aligarh muslim" in low or "(amu)" in low or cleaned.upper() in {"AM", "SA", "SI"}:
        return "CENTRAL_AMU"
    if "jamia" in low or cleaned.upper() in {"JI", "JN"}:
        return "CENTRAL_JAMIA"
    if "employee" in low and "insurance" in low or cleaned.upper() in {"ES", "EN"}:
        return "ESIC_IP"
    if "deemed" in low or "paid seats" in low or "self-financed" in low or cleaned.upper() == "PS":
        return "DEEMED_PAID"
    if "non-resident" in low or "nri" in low or "foreign" in low or cleaned.upper() in {"NR", "FQ", "AN"}:
        return "NRI"
    if "minority" in low or "muslim" in low or "jain" in low or cleaned.upper() in {"MM", "JM", "JO", "MJ", "JS", "MW"}:
        return "MINORITY"
    if "all india" in low or cleaned.upper() == "AIQ":
        return "AIQ"
    if "state" in low:
        return "STATE"
    return cleaned.upper()[:24]


def normalize_seat_pool(raw_gender: str | None) -> str:
    if not raw_gender:
        return "All"
    low = raw_gender.strip().lower()
    if "female" in low:
        return "Female-only"
    if "neutral" in low or "male" in low:
        return "Gender-Neutral"
    return "All"


def parse_rank_value(raw: str | int | float) -> tuple[int | None, int]:
    """Parse rank string such as '10752' or '123P' (preparatory) -> (rank_int, is_preparatory)."""
    if isinstance(raw, (int, float)):
        val = int(raw)
        return (val if val >= 1 else None), 0
    s = str(raw).strip().replace(",", "")
    if not s:
        return None, 0
    is_prep = 1 if s.upper().endswith("P") else 0
    digits = re.sub(r"[^0-9]", "", s)
    if not digits:
        return None, is_prep
    val = int(digits)
    return (val if val >= 1 else None), is_prep
