// Material You New Tab · GPL-3.0
const minute = 60000;
const day = 1440 * minute;
const fallbackZones = [
    "America/Los_Angeles", "America/New_York", "America/Sao_Paulo", "Europe/London",
    "Europe/Paris", "Africa/Johannesburg", "Asia/Dubai", "Asia/Kolkata", "Asia/Tokyo",
    "Asia/Singapore", "Asia/Kathmandu", "Australia/Sydney", "Pacific/Auckland"
];
const locations = [...new Set(["UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? fallbackZones)])];
const cityNames = new Map([
    ["Asia/Calcutta", "Kolkata"], ["Asia/Katmandu", "Kathmandu"], ["Europe/Kiev", "Kyiv"], ["Asia/Rangoon", "Yangon"]
]);
const city = zone => cityNames.get(zone) ?? zone.split("/").pop().replaceAll("_", " ");
// Keep the IANA identifier as the value, with the city first for type-ahead.
const choices = locations.map(zone => {
    const region = zone.slice(0, zone.lastIndexOf("/")).replaceAll("_", " ");
    return [zone, zone === "UTC" ? zone : city(zone) + " · " + region];
}).sort((a, b) => a[1].localeCompare(b[1]));

const styles = `
    .meeting {
        container: meeting / size;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: .85rem;
        --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
        --work: color-mix(in srgb, var(--accent) 54%, var(--surface));
        --hand: color-mix(in srgb, var(--accent) 76%, var(--ink));
    }
    .meeting > * { width: min(100%, 52rem); flex: none; }
    .meeting .inputs { align-items: end; gap: .65rem; flex-wrap: nowrap; }
    .meeting .inputs label {
        flex: 1 1 9rem;
        display: grid;
        gap: .3rem;
        font-size: .87em;
        font-weight: 500;
    }
    .meeting .inputs label:first-child { flex-grow: 1.5; flex-basis: 11rem; }
    .meeting .inputs input, .meeting .inputs button {
        height: 2.8rem;
        border: 0;
        background: var(--tint);
        padding: .4rem .75rem;
        font-size: 1rem;
        font-weight: 500;
        width: 100%;
    }
    .meeting .inputs button {
        width: auto;
        flex: none;
        background: var(--ink);
        color: var(--surface);
        padding-inline: 1.2rem;
    }
    .meeting .inputs button:hover { background: var(--hand); }
    .meeting [role=status] { font-size: .9em; }
    .meeting [role=status]:empty { display: none; }
    .meeting .scale { padding-inline: .6rem; }
    .meeting input[type=range] {
        cursor: pointer;
        display: block;
        margin: 0 -.6rem;
        width: calc(100% + 1.2rem);
        max-width: none;
        appearance: none;
        border: 0;
        padding: 0;
        height: 1.85rem;
        background: linear-gradient(90deg, var(--hand) var(--cursor), var(--tint) 0)
            center / calc(100% - 1.2rem) .4rem no-repeat;
    }
    .meeting input[type=range]::-webkit-slider-thumb {
        appearance: none;
        width: 1.2rem;
        height: 1.2rem;
        background: var(--hand);
        border: 3px solid var(--surface);
        box-shadow: 0 0 0 1.5px var(--hand);
        border-radius: 50%;
    }
    .meeting input[type=range]::-moz-range-thumb {
        width: 1.2rem;
        height: 1.2rem;
        background: var(--hand);
        border: 3px solid var(--surface);
        box-sizing: border-box;
        box-shadow: 0 0 0 1.5px var(--hand);
        border-radius: 50%;
    }
    .meeting .hours { height: 1.25rem; position: relative; font-size: .78em; opacity: .8; }
    .meeting .hours span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
    .meeting .zones { display: grid; grid-auto-rows: 1fr; flex: auto; min-height: min-content; }
    .meeting .zone {
        display: flex;
        justify-content: center;
        flex-direction: column;
        gap: .9rem;
        padding-block: .85rem;
    }
    .meeting .zone + .zone { border-block-start: 1px solid var(--line); }
    .meeting .place { display: flex; align-items: center; gap: .8rem; }
    .meeting .sky {
        flex: none;
        display: grid;
        place-items: center;
        background: var(--tint);
        border-radius: 50%;
        width: 2.85rem;
        height: 2.85rem;
        color: var(--hand);
    }
    .meeting .sky svg { width: 55%; }
    .meeting .city { flex: auto; }
    .meeting .name {
        position: relative;
        display: flex;
        align-items: center;
        gap: .5em;
        font-size: clamp(1rem, 3.4cqi, 1.22rem);
        font-weight: 600;
        width: fit-content;
        max-width: 100%;
        min-height: 1.75rem;
    }
    .meeting .name span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meeting label.name { cursor: pointer; border-radius: .5rem; padding-inline-end: .32em; }
    .meeting label.name::after {
        content: "";
        width: .4em;
        height: .4em;
        flex: none;
        border: solid currentColor;
        border-width: 0 .12em .12em 0;
        transform: translateY(-.12em) rotate(45deg);
    }
    .meeting label.name:hover { color: var(--hand); }
    .meeting label.name:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
    .meeting select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
    .meeting .when { flex: none; text-align: end; }
    .meeting time { font-weight: 600; font-size: clamp(1.35rem, 5.3cqi, 2.15rem); letter-spacing: -.04em; line-height: 1.12; }
    .meeting .sub { display: flex; align-items: center; gap: .45em; font-size: .88em; margin-block-start: .15rem; }
    .meeting .sub > span { opacity: .85; }
    .meeting .when .sub { justify-content: end; }
    .meeting .delta { border-radius: 1rem; padding: 0 .45em; background: var(--tint); color: var(--hand); }
    .meeting .track {
        position: relative;
        margin-inline: .6rem;
        height: .95rem;
    }
    .meeting .bar {
        position: absolute;
        inset: 0;
        background: var(--tint);
        border-radius: 1rem;
        overflow: hidden;
        mask-image: repeating-linear-gradient(90deg, black 0 calc(var(--hour) - 2px), transparent 0 var(--hour));
    }
    .meeting .bar i { position: absolute; inset-block: 0; background: var(--work); }
    .meeting .bar .common { background: var(--hand); }
    .meeting .track::after {
        content: "";
        position: absolute;
        inset-block: -.3rem;
        left: var(--cursor);
        transform: translateX(-50%);
        background: var(--ink);
        width: .27rem;
        border-radius: 1rem;
        box-shadow: 0 0 0 2px var(--surface);
    }
    .meeting .overlap {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: .7rem;
        padding: .85rem 1rem;
        background: var(--tint);
        border-radius: 1.35rem;
    }
    .meeting .overlap strong { font-weight: 600; }
    .meeting .overlap small { display: block; margin-block-start: .2rem; }
    .meeting .overlap button {
        background: var(--hand);
        color: var(--surface);
        padding: .7em 1em;
        font-weight: 600;
        flex: none;
        font-size: .96em;
    }
    .meeting .overlap button:hover { background: var(--ink); }
    .meeting .overlap button::after { content: "↗"; margin-inline-start: .5em; }
    .meeting .overlap button:disabled { background: var(--surface); color: var(--ink); opacity: 1; }
    .meeting .overlap button:disabled::after { content: none; }
    @container meeting (width < 26rem) {
        .meeting .inputs { flex-wrap: wrap; gap: .5rem; }
        .meeting .inputs label:first-child { flex-basis: 100%; }
        .meeting .inputs label { flex-basis: 7.5rem; }
        .meeting .inputs input, .meeting .inputs button { height: 2.45rem; padding-inline: .45rem; font-size: .92rem; }
        .meeting .inputs button { font-size: .86rem; padding-inline: .68rem; }
        .meeting .place { gap: .4rem; }
        .meeting .zone { padding-block: .4rem; gap: .68rem; }
        .meeting .sub { font-size: .78em; }
        .meeting .overlap { flex-wrap: wrap; padding: .7rem .9rem; gap: .45rem; }
        .meeting .overlap button { font-size: .85em; padding: .58em .9em; }
    }
    @container meeting (width < 20rem) {
        .meeting .sky { display: none; }
        .meeting .overlap { display: grid; justify-content: stretch; text-align: center; padding: .55rem; }
        .meeting .overlap small { margin: 0; }
        .meeting .sub { font-size: .75em; }
    }
    @media (forced-colors: active) {
        .meeting button, .meeting input { border: 1px solid ButtonText; }
        .meeting input[type=range] { appearance: auto; }
        .meeting .bar { background: Canvas; border: 1px solid GrayText; }
        .meeting .bar i { background: GrayText; }
        .meeting .bar .common { background: Highlight; }
        .meeting .track::after { background: CanvasText; }
    }
`;

function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

const pad = n => String(n).padStart(2, "0");
const localDate = d => `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
const now = () => Math.floor(Date.now() / minute) * minute;

// ICU versions disagree about some primary identifiers (for example
// Asia/Kolkata and Asia/Calcutta). Resolve saved aliases before deduplicating.
function knownZone(zone) {
    if (typeof zone !== "string" || zone.length > 100) return;
    if (locations.includes(zone)) return zone;
    try {
        const canonical = new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
        if (locations.includes(canonical)) return canonical;
    } catch { /* Invalid or unsupported zone in restored data. */ }
}

function restore(value, local) {
    const year = Number.isSafeInteger(value?.instant) ? new Date(value.instant).getFullYear() : NaN;
    const instant = year >= 1 && year <= 9999 ? Math.floor(value.instant / minute) * minute : now();
    const offset = -new Date(instant).getTimezoneOffset();
    const defaults = offset >= 300 ? ["Asia/Singapore", "Asia/Tokyo", "Australia/Sydney"]
        : offset <= -300 ? ["America/New_York", "America/Los_Angeles", "America/Sao_Paulo"]
        : ["Europe/London", "America/New_York", "Europe/Paris"];
    const saved = Array.isArray(value?.zones) ? value.zones.slice(0, 2).map(knownZone) : [];
    const zones = [...new Set([...saved, ...defaults].filter(zone => zone && zone !== local))];
    return { instant, zones: zones.slice(0, 2) };
}

function makeRow(index, locale) {
    const row = make("div", "zone");
    const place = make("div", "place");
    const sky = make("div", "sky");
    sky.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const icon = document.createElementNS(svg.namespaceURI, "path");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.8");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("fill", "none");
    svg.append(icon);
    sky.append(svg);
    const location = make("div", "city");
    const label = make(index ? "label" : "div", "name");
    const name = make("span");
    label.append(name);
    let select;
    if (index) {
        select = make("select");
        select.setAttribute("aria-label", "Time zone " + index);
        for (const [key, text] of choices) select.add(new Option(text, key));
        label.append(select);
    }
    const detail = make("div", "sub");
    const offset = make("span");
    offset.dir = "ltr";
    detail.append(offset);
    location.append(label, detail);
    const when = make("div", "when");
    const time = make("time");
    const date = make("div", "sub");
    const calendar = make("span");
    const delta = make("b", "delta");
    delta.dir = "ltr";
    date.append(calendar, delta);
    when.append(time, date);
    place.append(sky, location, when);
    const track = make("div", "track");
    track.setAttribute("aria-hidden", "true");
    const bar = make("div", "bar");
    track.append(bar);
    row.append(place, track);

    let clock, shortDate, parts;
    function setZone(timeZone, used) {
        if (select) {
            select.value = timeZone;
            for (const option of select.options) option.disabled = option.value !== timeZone && used.includes(option.value);
        }
        name.textContent = city(timeZone);
        label.title = timeZone;
        clock = new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
        shortDate = new Intl.DateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric", month: "short" });
        parts = new Intl.DateTimeFormat("en-GB", {
            timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        });
    }
    // Treat each location's wall-clock fields as UTC only to compare calendar
    // dates and offsets. The selected instant itself never changes zones.
    function wall(instant) {
        const fields = Object.fromEntries(parts.formatToParts(instant).map(p => [p.type, p.value]));
        const stamp = new Date(0);
        stamp.setUTCFullYear(+fields.year, fields.month - 1, +fields.day);
        stamp.setUTCHours(+fields.hour, +fields.minute);
        return stamp.getTime();
    }
    function show(instant, localDay) {
        const stamp = wall(instant);
        const hour = new Date(stamp).getUTCHours();
        const difference = Math.floor(stamp / day) - localDay;
        const shift = Math.round((stamp - instant) / minute);
        const distance = Math.abs(shift);
        offset.textContent = "UTC" + (shift < 0 ? "−" : "+") + pad(Math.floor(distance / 60)) + ":" + pad(distance % 60);
        icon.setAttribute("d", hour >= 6 && hour < 18
            ? "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"
            : "M21 14A9.5 9.5 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z");
        time.dateTime = new Date(instant).toISOString();
        time.textContent = clock.format(instant);
        calendar.textContent = shortDate.format(instant);
        delta.hidden = !difference;
        delta.textContent = (difference > 0 ? "+" : "−") + Math.abs(difference);
        return time.textContent + " " + offset.textContent;
    }
    return { row, select, bar, setZone, wall, show };
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const local = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    let state = restore(read(), local);
    const style = make("style", "", styles);
    const panel = make("div", "meeting");
    const inputs = make("div", "row inputs");
    function field(title, type) {
        const label = make("label", "", title);
        const input = make("input");
        input.type = type;
        input.required = true;
        label.append(input);
        inputs.append(label);
        return input;
    }
    const date = field("Local date", "date");
    date.min = "0001-01-01";
    date.max = "9999-12-31";
    const time = field("Local time", "time");
    const current = make("button", "", "Now");
    current.type = "button";
    inputs.append(current);
    const message = make("div");
    message.setAttribute("role", "status");
    const scale = make("div", "scale");
    scale.dir = "ltr";
    const slider = make("input");
    slider.type = "range";
    slider.min = "0";
    slider.setAttribute("aria-label", "Meeting time");
    const hours = make("div", "hours");
    hours.setAttribute("aria-hidden", "true");
    scale.append(slider, hours);
    const zones = make("div", "zones");
    const rows = [0, 1, 2].map(i => makeRow(i, locale));
    zones.append(...rows.map(item => item.row));
    const summary = make("div", "overlap");
    const text = make("div");
    text.append(make("strong", "", "Shared hours"), make("small", "", "09:00–17:00 in each time zone"));
    const jump = make("button");
    jump.type = "button";
    summary.append(text, jump);
    panel.append(inputs, message, scale, zones, summary);
    root.replaceChildren(panel, style);

    let start, length, shared, lastDate, lastZones;
    const percent = n => 100 * n / length + "%";
    const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    const clock = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

    function schedule(dateString, selected) {
        const used = [local, ...selected];
        if (lastZones !== selected) rows.forEach((row, i) => row.setZone(used[i], used));
        lastZones = selected;
        lastDate = dateString;
        // An elapsed-minute axis can include both occurrences of a repeated
        // hour and skips nonexistent times on a spring-forward day.
        start = new Date(dateString + "T00:00").getTime();
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        end.setHours(0, 0, 0, 0);
        length = (end - start) / minute;
        slider.max = length - 1;
        panel.style.setProperty("--hour", percent(60));
        hours.replaceChildren();
        for (const hour of [0, 6, 12, 18, 24]) {
            const label = make("span", "", digits.format(hour));
            const stamp = new Date(start);
            stamp.setHours(hour, 0, 0, 0);
            label.style.left = percent((stamp - start) / minute);
            hours.append(label);
        }
        // Check the actual local hours for each quarter of this day. A single
        // UTC offset can be wrong even a few hours from the chosen instant.
        const slots = Array.from({ length: Math.ceil(length / 15) }, (_, i) => start + i * 15 * minute);
        const shifts = rows.map(row => slots.map(instant => {
            const hour = new Date(row.wall(instant)).getUTCHours();
            return hour >= 9 && hour < 17;
        }));
        const common = slots.map((_, i) => shifts.every(shift => shift[i]));
        function paint(bar, enabled, className) {
            for (let i = 0; i < enabled.length;) {
                if (!enabled[i]) { i++; continue; }
                const from = i;
                while (enabled[i]) i++;
                const band = make("i", className);
                band.style.left = percent(from * 15);
                band.style.width = percent((i - from) * 15);
                bar.append(band);
            }
        }
        rows.forEach(({ bar }, i) => {
            bar.replaceChildren();
            paint(bar, shifts[i], "work");
            paint(bar, common, "common");
        });
        shared = slots[common.indexOf(true)];
        jump.disabled = shared === undefined;
        jump.dir = jump.disabled ? "auto" : "ltr";
        jump.textContent = jump.disabled ? "No overlap"
            : clock.format(shared) + " – " + clock.format(slots[common.lastIndexOf(true)] + 15 * minute);
    }

    function render({ instant, zones }) {
        const selected = new Date(instant);
        date.value = localDate(selected);
        time.value = localTime(selected);
        if (date.value !== lastDate || zones !== lastZones) schedule(date.value, zones);
        const position = (instant - start) / minute;
        slider.value = position;
        panel.style.setProperty("--cursor", percent(position));
        const localDay = Date.parse(date.value + "T00:00Z") / day;
        rows.forEach((row, index) => {
            const value = row.show(instant, localDay);
            if (!index) slider.setAttribute("aria-valuetext", value);
        });
    }

    function save(next) {
        const saved = write(next);
        if (saved) state = next;
        else lastZones = null;
        message.textContent = saved ? "" : "Couldn’t save the meeting.";
        render(state);
    }
    function edit() {
        if (!date.validity.valid || !time.validity.valid) {
            message.textContent = "Choose a date and time.";
            return;
        }
        const selected = new Date(date.value + "T" + time.value);
        if (localDate(selected) !== date.value || localTime(selected) !== time.value.slice(0, 5)) {
            message.textContent = "This local time is skipped. Choose another time.";
            return;
        }
        save({ ...state, instant: selected.getTime() });
    }
    rows.slice(1).forEach(({ select }, i) => {
        select.addEventListener("change", () => {
            const zones = [...state.zones];
            zones[i] = select.value;
            save({ ...state, zones });
        }, { signal });
    });
    date.addEventListener("change", edit, { signal });
    time.addEventListener("change", edit, { signal });
    current.addEventListener("click", () => save({ ...state, instant: now() }), { signal });
    jump.addEventListener("click", () => save({ ...state, instant: shared }), { signal });
    const preview = () => ({ ...state, instant: start + slider.valueAsNumber * minute });
    slider.addEventListener("input", () => render(preview()), { signal });
    slider.addEventListener("change", () => save(preview()), { signal });
    window.addEventListener("storage", () => {
        const updated = restore(read(), local);
        if (JSON.stringify(updated) === JSON.stringify(state)) return;
        state = updated;
        message.textContent = "";
        render(state);
    }, { signal });
    render(state);
}
