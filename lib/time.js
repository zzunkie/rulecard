// Deadline helpers. Official values stay in the organizer's time zone; the
// viewer's local time is computed here, never by the model.

export function wallClock(at, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(at)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

// True when the offset written in `at` matches the IANA zone at that instant.
export function offsetMatchesZone(at, timeZone) {
  return wallClock(at, timeZone) === at.slice(0, 16).replace("T", " ");
}

export function describeDeadline(deadline, viewerZone, now = new Date()) {
  const ms = new Date(deadline.at) - now;
  return {
    id: deadline.id,
    label: deadline.label,
    official: `${wallClock(deadline.at, deadline.tz)} (${deadline.tz})`,
    local: `${wallClock(deadline.at, viewerZone)} (${viewerZone})`,
    passed: ms <= 0,
    days_left: ms > 0 ? Math.floor(ms / 86400000) : 0,
    source: deadline.source,
  };
}

// "2027-02-01T17:00" in "America/New_York" → "2027-02-01T17:00:00-05:00".
// Throws on an unknown zone, a malformed value, or a wall-clock time that does not
// exist in that zone (a daylight-saving gap).
export function zonedToISO(local, timeZone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(local || ""));
  if (!m) throw new Error(`Expected YYYY-MM-DDTHH:MM, got "${local}"`);
  new Intl.DateTimeFormat("en-US", { timeZone }); // throws RangeError on an unknown zone
  const [, y, mo, d, h, mi] = m.map(Number);
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (ms) => {
    const [date, time] = wallClock(new Date(ms).toISOString(), timeZone).split(" ");
    const [yy, mm, dd] = date.split("-").map(Number);
    const [hh, mn] = time.split(":").map(Number);
    return Date.UTC(yy, mm - 1, dd, hh, mn) - ms;
  };
  // Two passes settle the offset, including near a daylight-saving change.
  let offset = offsetAt(wanted);
  offset = offsetAt(wanted - offset);
  const instant = wanted - offset;
  if (offsetAt(instant) !== offset || wallClock(new Date(instant).toISOString(), timeZone) !== `${local.slice(0, 10)} ${local.slice(11)}`) {
    throw new Error(`${local} does not exist in ${timeZone}`);
  }
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset) / 60000;
  return `${local}:00${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
