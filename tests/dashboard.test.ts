import {expect, test} from "vitest";
import {readCalendar, uniqueEvents} from "../widgets/ical.js";
import {catalog, install, parseState, preset, presets, share, tile, validatePack} from "../dashboard/catalog.js";

test("every preset is reversible and installations have isolated identities", () => {
    for (const name of presets.keys()) {
        const pack = preset(name);
        const first = install(pack), second = install(pack);
        expect(share(first)).toEqual(pack);
        expect(share(second)).toEqual(pack);
        const state = {active:first.id, boards:[first,second], library:[pack]};
        expect(parseState(JSON.stringify(state))).toEqual(state);
        second.id = first.id;
        expect(() => parseState(JSON.stringify(state))).toThrow();
    }
});

test("packs have a closed schema and cannot supply code, private data, destinations or IDs", () => {
    const pack = preset("Today");
    for (const change of [
        {type:"../scripts/search"}, {type:"constructor"}, {id:crypto.randomUUID()}, {url:"https://example.org"},
        {permissions:["tabs"]}, {css:"body{}"}, {module:"data:,"}, {read:"key"}, {width:1.1}, {height:0},
        {opacity:5}, {blur:-1}, {radius:1000}, {entries:[["title","content"],["title","content"]]}
    ]) {
        const item = {...tile("today"), ...change};
        expect(() => validatePack({...pack,tiles:[item]})).toThrow();
    }
    expect(() => validatePack({...pack,version:2})).toThrow();
    expect(() => validatePack({...pack,font:"url()"})).toThrow();
    expect(() => validatePack({...pack,tiles:Array(33).fill(tile("clock"))})).toThrow();
    expect(() => validatePack(JSON.parse(JSON.stringify(pack).replace('{"format"', '{"__proto__":{},"format"')))).toThrow();
});

test("only bounded reading collections are accepted", () => {
    const pack = preset("Custom");
    for (const [type,length] of [["facts",2],["quotes",3],["vocabulary",4]] as const) {
        const entry = Array(length).fill("Hello");
        const card = {...tile(type),entries:[entry,entry]};
        expect(validatePack({...pack,tiles:[card]})).toBeTruthy();
        for (const entries of [[entry],Array(33).fill(entry),[entry,[]],[entry,Array(length).fill("x".repeat(201))]]) {
            expect(() => validatePack({...pack,tiles:[{...card,entries}]})).toThrow();
        }
    }
});

test("each registered widget resolves to a local module with a mount function", async () => {
    for (const [id,definition] of catalog) {
        expect(typeof (await definition.load()).mount,id).toBe("function");
    }
});

test("calendar import preserves local dates, skips unsupported events and ignores alarms", () => {
    const event = (start:string,summary:string) => [
        "BEGIN:VEVENT", "DTSTART"+start, "SUMMARY:"+summary, "BEGIN:VALARM",
        "SUMMARY:Alarm","END:VALARM","END:VEVENT"
    ].join("\r\n");
    const parsed = readCalendar([
        "BEGIN:VCALENDAR",event(";VALUE=DATE:20240229","Leap day"),
        event(":20240301T130000","One\\, two\r\n  and three"),
        event(":20240301T140000Z","UTC"),
        event(";TZID=Europe/London:20240301T130000","Named zone"),
        event(":20240231T130000","Invalid date"),
        event(":20240229T150000","Class\r\nRRULE:FREQ=WEEKLY"),
        "END:VCALENDAR"
    ].join("\r\n"));
    expect(parsed.skipped).toBe(3);
    expect(parsed.events).toHaveLength(3);
    expect(parsed.events[0]).toEqual({date:"2024-02-29",time:"",title:"Leap day"});
    expect(parsed.events[1]).toEqual({date:"2024-03-01",time:"13:00",title:"One, two and three"});
    expect(uniqueEvents(parsed.events,parsed.events)).toEqual([]);
    expect(() => readCalendar("BEGIN:VCALENDAR\nBEGIN:VEVENT\nEND:VCALENDAR")).toThrow();
});
