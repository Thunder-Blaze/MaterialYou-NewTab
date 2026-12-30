function validDay(value) {
    const parts = /^([1-9]\d{3})-(\d{2})-(\d{2})$/.exec(value);
    if (!parts) return false;
    const [, year, month, day] = parts;
    return +month >= 1 && +month <= 12 && +day >= 1 &&
        +day <= new Date(Date.UTC(+year, +month, 0)).getUTCDate();
}

// RFC 5545 folds at 75 octets, including the space starting a continuation.
// Iterating by Unicode code point keeps every UTF-8 sequence on one line.
function fold(line) {
    let result = "", bytes = 0;
    for (const char of line) {
        const code = char.codePointAt(0);
        const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
        if (bytes + size > 75) {
            result += "\r\n ";
            bytes = 1;
        }
        result += char;
        bytes += size;
    }
    return result;
}

function escapeText(value) {
    return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
        .replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
}

export function writeCalendar(events, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Skylight//Calendar//EN", "CALSCALE:GREGORIAN"];
    let exported = 0;
    // Weekly schedules are stored as independent dates. Preserve each occurrence
    // and its identity, including single-date edits and gaps left by deletions.
    for (const event of events) {
        if (typeof event?.id !== "string" || !/^[\w-]{1,80}$/.test(event.id) ||
            typeof event.title !== "string" || typeof event.date !== "string" || !validDay(event.date) ||
            typeof event.time !== "string" || (event.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time))) continue;
        const summary = escapeText(event.title.trim());
        if (!summary) continue;
        // Floating wall-clock starts retain the local hour across DST. A DATE
        // with no explicit end represents one whole calendar day.
        const day = event.date.replaceAll("-", "");
        const start = event.time ? "DTSTART:" + day + "T" + event.time.replace(":", "") + "00"
            : "DTSTART;VALUE=DATE:" + day;
        lines.push("BEGIN:VEVENT", fold("UID:" + event.id + "@skylight.local"), "DTSTAMP:" + stamp,
            start, fold("SUMMARY:" + summary), "END:VEVENT");
        exported++;
    }
    lines.push("END:VCALENDAR", "");
    return { text: lines.join("\r\n"), exported, skipped: events.length - exported };
}

// Deliberately small offline subset. Import only a title and a single start.
// Ignore attachments, external references, attendees, alarm bodies and URLs.
function startDate(line) {
    const match = /^DTSTART(?:;VALUE=(DATE|DATE-TIME))?:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/i.exec(line);
    if (!match) return;
    const [,kind,year,month,day,hour,minute,second,utc] = match;
    if (kind && (kind.toUpperCase() === "DATE") !== !hour) return;
    const date = [year,month,day].join("-");
    if (!validDay(date) || +hour > 23 || +minute > 59 || +second > 59) return;
    if (!utc) return {date,time: hour ? hour + ":" + minute : ""};
    const local = new Date(Date.UTC(+year,+month-1,+day,+hour,+minute,+second));
    if (local.getFullYear() < 1000 || local.getFullYear() > 9999) return;
    const pad = n => String(n).padStart(2,"0");
    return {date:[local.getFullYear(),pad(local.getMonth()+1),pad(local.getDate())].join("-"),
        time:pad(local.getHours()) + ":" + pad(local.getMinutes())};
}

export function readCalendar(text) {
    const lines = text.trim().replace(/\r?\n[ \t]/g,"").split(/\r?\n/);
    if (lines.shift()?.toUpperCase() !== "BEGIN:VCALENDAR" || lines.pop()?.toUpperCase() !== "END:VCALENDAR") {
        throw new Error("Choose an iCalendar file.");
    }
    const events = [];
    let skipped = 0;
    let item, nested = 0;
    for (const line of lines) {
        if (!item) {
            if (/^BEGIN:VEVENT$/i.test(line)) item = {};
        } else if (/^BEGIN:/i.test(line)) nested++;
        else if (nested) {
            if (/^END:/i.test(line)) nested--;
        } else if (/^END:VEVENT$/i.test(line)) {
            if (!item.invalid && item.title && item.start) events.push({title:item.title,...item.start});
            else skipped++;
            item = null;
        } else if (/^DTSTART[:;]/i.test(line)) item.start = startDate(line);
        else if (/^SUMMARY:/i.test(line)) {
            item.title = line.slice(8).replace(/\\([nN,;\\])/g,(_,c) => /[nN]/.test(c) ? " " : c).trim();
            if (item.title.length > 240) item.invalid = true;
        } else if (/^(?:RRULE|RDATE|EXDATE|RECURRENCE-ID)[:;]|^STATUS:CANCELLED$/i.test(line)) item.invalid = true;
        if (events.length + skipped > 1000) throw new Error("Choose a calendar with at most 1,000 events.");
    }
    if (item) throw new Error("Incomplete calendar event.");
    return {events,skipped};
}

export function uniqueEvents(current, incoming) {
    const key = item => JSON.stringify([item.date,item.time,item.title]);
    const seen = new Set(current.map(key));
    return incoming.filter(item => {
        if (seen.has(key(item))) return false;
        seen.add(key(item));
        return true;
    });
}
