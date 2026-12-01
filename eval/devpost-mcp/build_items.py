# Turns the Devpost MCP results into the two documents the builder reads for each call:
# "Overview" (what Devpost's structured fields and the host's description say, as on the
# overview page) and "Official Rules" (the terms and conditions text).
import json
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).parent
# Rails time zone names used by Devpost, mapped to IANA names.
ZONES = {
    "Eastern Time (US & Canada)": "America/New_York", "Central Time (US & Canada)": "America/Chicago",
    "Mountain Time (US & Canada)": "America/Denver", "Pacific Time (US & Canada)": "America/Los_Angeles",
    "Arizona": "America/Phoenix", "Indiana (East)": "America/Indiana/Indianapolis", "Hawaii": "Pacific/Honolulu", "Alaska": "America/Juneau",
    "Atlantic Time (Canada)": "America/Halifax", "Newfoundland": "America/St_Johns",
    "Islamabad": "Asia/Karachi", "Karachi": "Asia/Karachi", "Mumbai": "Asia/Kolkata", "New Delhi": "Asia/Kolkata",
    "Chennai": "Asia/Kolkata", "Kolkata": "Asia/Kolkata", "Dhaka": "Asia/Dhaka", "Kathmandu": "Asia/Kathmandu",
    "London": "Europe/London", "Edinburgh": "Europe/London", "Dublin": "Europe/Dublin", "Lisbon": "Europe/Lisbon",
    "UTC": "Etc/UTC", "Paris": "Europe/Paris", "Berlin": "Europe/Berlin", "Amsterdam": "Europe/Amsterdam",
    "Madrid": "Europe/Madrid", "Rome": "Europe/Rome", "Brussels": "Europe/Brussels", "Vienna": "Europe/Vienna",
    "Stockholm": "Europe/Stockholm", "Warsaw": "Europe/Warsaw", "Prague": "Europe/Prague", "Athens": "Europe/Athens",
    "Istanbul": "Europe/Istanbul", "Moscow": "Europe/Moscow", "Cairo": "Africa/Cairo", "Nairobi": "Africa/Nairobi",
    "West Central Africa": "Africa/Algiers", "Casablanca": "Africa/Casablanca", "Pretoria": "Africa/Johannesburg",
    "Harare": "Africa/Harare", "Abu Dhabi": "Asia/Dubai", "Muscat": "Asia/Muscat", "Riyadh": "Asia/Riyadh",
    "Singapore": "Asia/Singapore", "Kuala Lumpur": "Asia/Kuala_Lumpur", "Jakarta": "Asia/Jakarta",
    "Bangkok": "Asia/Bangkok", "Hanoi": "Asia/Bangkok", "Hong Kong": "Asia/Hong_Kong", "Beijing": "Asia/Shanghai",
    "Taipei": "Asia/Taipei", "Tokyo": "Asia/Tokyo", "Osaka": "Asia/Tokyo", "Seoul": "Asia/Seoul",
    "Sydney": "Australia/Sydney", "Melbourne": "Australia/Melbourne", "Brisbane": "Australia/Brisbane",
    "Perth": "Australia/Perth", "Auckland": "Pacific/Auckland", "Wellington": "Pacific/Auckland",
    "Brasilia": "America/Sao_Paulo", "Buenos Aires": "America/Argentina/Buenos_Aires", "Bogota": "America/Bogota",
    "Lima": "America/Lima", "Santiago": "America/Santiago", "Mexico City": "America/Mexico_City",
    "Lagos": "Africa/Lagos", "Accra": "Africa/Accra", "Manila": "Asia/Manila", "Colombo": "Asia/Colombo",
}


def local(iso, zone):
    if not iso:
        return None
    tz = ZoneInfo(ZONES[zone])
    t = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(tz)
    return t.strftime("%b %-d, %Y @ %-I:%M%p").replace("AM", "am").replace("PM", "pm") + " " + t.strftime("%Z")


def data(raw, tool):
    v = raw.get(tool) or {}
    return v.get("data") if isinstance(v, dict) else None


def build(raw):
    ov, dates, rules, sub = (data(raw, t) for t in ["get_hackathon_overview", "get_key_dates", "get_hackathon_rules", "get_submission_requirements"])
    missing = [t for t, d in [("overview", ov), ("dates", dates), ("rules", rules), ("submission", sub)] if d is None]
    if missing:
        return None, f"missing {missing}"
    zone = dates.get("time_zone") or "UTC"
    if zone not in ZONES:
        return None, f"unknown zone {zone}"
    d = dates.get("dates") or {}
    lines = [ov["title"], ov.get("summary_text") or "", ""]
    if d.get("submissions_start_at"):
        lines.append(f"Submissions open: {local(d['submissions_start_at'], zone)}")
    lines.append(f"Deadline: {local(d.get('submissions_end_at'), zone)}")
    lines.append(f"Time zone set for this hackathon: {zone}")
    elig = rules.get("eligibility") or {}
    if elig.get("summary_lines"):
        lines += ["", "Who can participate"] + [f"- {s}" for s in elig["summary_lines"]]
    if elig.get("description_text"):
        lines += ["", elig["description_text"]]
    lines += ["", ov.get("description_text") or ""]
    if sub.get("description_text"):
        lines += ["", "What to submit", sub["description_text"]]
    if rules.get("how_to_enter_text"):
        lines += ["", "How to enter", rules["how_to_enter_text"]]
    overview = "\n".join(lines).strip()
    terms = (rules.get("terms_and_conditions_text") or "").strip()
    if len(terms) < 200:
        return None, f"rules text {len(terms)} chars"
    return [{"title": "Overview", "text": overview}, {"title": "Official Rules", "text": terms}], None


ids = [l.strip() for l in open(sys.argv[1]) if l.strip()]
items, skipped = [], {}
for i in ids:
    f = HERE / "raw" / f"{i}.json"
    if not f.exists():
        skipped[i] = "not fetched"
        continue
    docs, why = build(json.loads(f.read_text()))
    if docs:
        items.append({"id": i, "documents": docs})
    else:
        skipped[i] = why
(HERE / "items.json").write_text(json.dumps(items, ensure_ascii=False))
print(len(items), "items;", "skipped:", skipped)
print("chars per item (overview+rules):", sorted(sum(len(d["text"]) for d in it["documents"]) for it in items)[-5:])
