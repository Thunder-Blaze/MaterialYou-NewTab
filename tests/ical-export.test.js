import { expect, test } from "vitest";
import { readCalendar, uniqueEvents, writeCalendar } from "../widgets/ical.js";

const now = new Date("2024-02-29T23:59:58.765-05:00");
const meeting = { id: "lunch", title: "Lunch", date: "2024-02-29", time: "13:15" };

test("weekly copies keep separate identities, gaps, edits and local times across DST", () => {
    const events = [
        { ...meeting, id: "leap-day", time: "" },
        { ...meeting, id: "week-1", date: "2024-03-03" },
        { ...meeting, id: "week-2", date: "2024-03-10" },
        { ...meeting, id: "week-4", date: "2024-03-24", time: "00:00", title: "Moved" },
    ];
    const { text, exported, skipped } = writeCalendar(events, now);
    expect([exported, skipped]).toEqual([4, 0]);
    expect(text).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:.*Skylight/);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(text.match(/^DTSTAMP:.*$/gm)).toEqual(Array(4).fill("DTSTAMP:20240301T045958Z"));
    expect(text.match(/^DTSTART.*$/gm)).toEqual([
        "DTSTART;VALUE=DATE:20240229", "DTSTART:20240303T131500",
        "DTSTART:20240310T131500", "DTSTART:20240324T000000",
    ]);
    expect(text).not.toMatch(/RRULE|TZID|20240317/);
    const uids = text.match(/^UID:.*$/gm);
    expect(new Set(uids).size).toBe(4);
    const revised = writeCalendar([{ ...events[1], title: "Changed", time: "23:59" }]);
    expect(revised.text.match(/^UID:.*$/gm)).toEqual([uids[1]]);
    const parsed = readCalendar(text);
    expect(parsed).toEqual({ events: events.map(({ title, date, time }) => ({ title, date, time })), skipped: 0 });
    expect(uniqueEvents(events, parsed.events)).toEqual([]);
});

test("folding counts UTF-8 octets and keeps literal escapes, spaces and punctuation intact", () => {
    const title = "a".repeat(66) + "🌞 é日न".repeat(17) + "  \\n; West, East: <em>abc</em> \\";
    const { text } = writeCalendar([{ ...meeting, id: "u".repeat(80), title }], now);
    const lines = text.split("\r\n");
    expect(lines.filter(line => line.startsWith(" ")).length).toBeGreaterThan(2);
    for (const line of lines) {
        expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
        expect(line).not.toMatch(/[\uD800-\uDFFF]/u);
    }
    expect(text.replaceAll("\r\n ", "")).toContain("\\\\n\\; West\\, East: <em>abc</em> \\\\");
    expect(readCalendar(text).events[0].title).toBe(title);
});

test("newlines and controls in a title cannot introduce properties or components", () => {
    const title = "Plan\u0000\u001f\u007f\r\nEND:VEVENT\nBEGIN:VALARM\rURL:example";
    const { text } = writeCalendar([{ ...meeting, title }], now);
    expect(text).toContain("SUMMARY:Plan\\nEND:VEVENT\\nBEGIN:VALARM\\nURL:example\r\n");
    expect(text.match(/^END:VEVENT$/gm)).toHaveLength(1);
    expect(text).not.toMatch(/^(?:BEGIN:VALARM|URL:)/m);
    expect(readCalendar(text).events[0].title).toBe("Plan END:VEVENT BEGIN:VALARM URL:example");
});

test("invalid stored dates, times and identifiers are reported without rolling into other days", () => {
    const invalid = [
        { date: "2023-02-29" }, { date: "2100-02-29" }, { date: "2024-04-31" }, { date: "2024-00-10" },
        { date: "2024-2-09" }, { date: "2024-01-01\nATTACH:test" }, { time: "24:00" }, { time: "01:60" },
        { time: "12:34:56" }, { time: null }, { id: "local\r\nATTACH:bad" }, { title: "  " },
    ].map(fields => ({ ...meeting, ...fields }));
    const { text, exported, skipped } = writeCalendar([null, ...invalid, meeting], now);
    expect([exported, skipped]).toEqual([1, invalid.length + 1]);
    expect(text).not.toContain("ATTACH");
    expect(readCalendar(text).events).toEqual([{ date: "2024-02-29", time: "13:15", title: "Lunch" }]);
});
