// Deliberately small offline subset. Import only a title and a single start.
// Ignore attachments, external references, attendees, alarm bodies and URLs.
function startDate(line) {
    const match = /^DTSTART(?:;VALUE=(DATE|DATE-TIME))?:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/i.exec(line);
    if (!match) return;
    const [,kind,year,month,day,hour,minute,second,utc] = match;
    if (kind && (kind.toUpperCase() === "DATE") !== !hour) return;
    if (+year < 1000 || +month < 1 || +month > 12 || +day < 1 ||
        +day > new Date(Date.UTC(+year,+month,0)).getUTCDate() || +hour > 23 || +minute > 59 || +second > 59) return;
    if (!utc) return {date: [year,month,day].join("-"),time: hour ? hour + ":" + minute : ""};
    const local = new Date(Date.UTC(+year,+month-1,+day,+hour,+minute,+second));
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
