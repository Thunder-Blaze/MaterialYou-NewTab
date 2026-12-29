// Material You New Tab · GPL-3.0
const zones = ["UTC", ...(Intl.supportedValuesOf?.("timeZone") ?? [
    "America/Los_Angeles", "America/New_York", "Europe/London", "Europe/Paris",
    "Africa/Johannesburg", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"
])];

const styles = `
    .world-clock {
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --hand: color-mix(in srgb, var(--ink) 22%, var(--accent));
        container: clock / size;
        height: 100%;
        display: flex;
        flex-direction: column;
        gap: .45rem;
        font-variant-numeric: tabular-nums;
    }
    .world-clock > * { flex: none; }
    .world-clock .local {
        flex: 1 0 auto;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: .45rem;
        text-align: center;
    }
    .world-clock .readout { width: 100%; }
    .world-clock .local time {
        display: block;
        font-size: clamp(1.8rem, min(31cqi, 39cqb), 7rem);
        line-height: 1.15;
        font-weight: 600;
        letter-spacing: -.065em;
        white-space: nowrap;
    }
    .world-clock .twelve time { font-size: clamp(1.55rem, min(26cqi, 37cqb), 6rem); }
    .world-clock .minute { color: var(--hand); }
    .world-clock .period {
        display: inline-block;
        font-size: max(.74rem, .26em);
        letter-spacing: normal;
        vertical-align: .35em;
        padding: .45em .5em;
        line-height: 1;
        border-radius: 2em;
        background: var(--tint);
    }
    .world-clock .date { margin-block-start: .3rem; text-wrap: balance; font-size: .94em; }
    .world-clock .minute-scale {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 1.65rem;
        width: min(100%, 26rem);
        margin: 1.25rem auto 0;
        direction: ltr;
    }
    .world-clock .minute-scale i {
        width: clamp(1px, .68cqi, 3px);
        height: 25%;
        background: currentColor;
        border-radius: 1rem;
        opacity: .22;
    }
    .world-clock .minute-scale i:nth-child(5n+1) { height: 56%; }
    .world-clock .minute-scale i.elapsed { color: var(--hand); opacity: .95; }
    .world-clock .minute-scale i.current {
        height: 100%;
        width: clamp(4px, 2cqi, 7px);
        color: var(--hand);
        opacity: 1;
    }
    .world-clock .local svg { width: min(82cqi, max(7rem, 100cqb - 6.9rem), 19rem); }
    .world-clock .dial time { font-size: clamp(1.3rem, 10cqi, 2.4rem); letter-spacing: -.035em; }
    .world-clock .dial .period { padding: 0; vertical-align: .12em; font-size: .6em; background: none; }
    .world-clock .dial .date { margin-block-start: .1rem; font-size: .87em; }
    .world-clock .compact { flex-direction: row; }
    .world-clock .compact svg { flex: none; width: min(39%, 7rem); }
    .world-clock:has(.zones > :nth-child(3)) .compact svg { width: min(28%, 6rem); }
    .world-clock .compact:not(.dial) time { font-size: clamp(1.7rem, min(19cqi, 18cqb), 3.6rem); }
    .world-clock .compact.dial time { font-size: clamp(1rem, 8cqi, 2rem); }
    .world-clock .compact .minute-scale, .world-clock .dial .minute-scale { display: none; }
    .world-clock .zones:empty { display: none; }
    .world-clock .zones .row {
        gap: .4rem;
        padding: .3rem 0;
        border-block-start: 1px solid var(--line, color-mix(in srgb, var(--ink) 14%, transparent));
    }
    .world-clock .city { flex: 1; overflow-wrap: anywhere; line-height: 1.3; }
    .world-clock .city small { display: block; }
    .world-clock .zones time { font-weight: 600; }
    .world-clock .zones button {
        display: grid;
        place-items: center;
        width: 2rem;
        height: 2rem;
        padding: 0;
        font-size: 1.25rem;
        line-height: 1;
    }
    .world-clock summary {
        padding-block: .42rem;
        list-style: none;
        cursor: pointer;
        text-align: center;
        border-radius: 2rem;
        font-size: .91em;
    }
    .world-clock summary:hover { background: var(--tint); }
    .world-clock summary::after {
        content: "";
        display: inline-block;
        width: .42em;
        height: .42em;
        border: solid currentColor;
        border-width: 0 1.5px 1.5px 0;
        transform: rotate(45deg);
        vertical-align: .2em;
        margin-inline-start: .7em;
    }
    .world-clock details[open] summary::after { transform: rotate(225deg); vertical-align: 0; }
    .world-clock .controls { margin-block-start: .4rem; }
    .world-clock select { flex: 1 1 5rem; }
    .world-clock select:last-child { flex-basis: 100%; }
    @container clock (min-width: 24rem) and (max-height: 23rem) {
        .world-clock .dial { flex-direction: row; }
        .world-clock .dial:not(.compact) svg { flex: none; width: min(42%, 100cqb - 3.4rem); }
    }
    @container clock (max-height: 23rem) {
        .world-clock:has(details[open]) .minute-scale { display: none; }
        .world-clock:has(details[open]) .local:not(.dial) time { font-size: clamp(1.7rem, 20cqi, 3rem); }
        .world-clock:has(details[open]) .dial { flex-direction: row; }
        .world-clock:has(details[open]) .dial svg { flex: none; width: min(36%, 6rem); }
        .world-clock:has(details[open]) .dial time { font-size: clamp(1rem, 8cqi, 1.8rem); }
    }
    @container clock (width < 10rem) {
        .world-clock .compact { flex-direction: column; }
        .world-clock .period { padding-inline: .25em; }
    }
    @media (forced-colors: active) {
        .world-clock .minute-scale i { background: CanvasText; }
        .world-clock .minute-scale i.current { background: Highlight; }
        .world-clock .zones button { border: 1px solid ButtonText; }
        .world-clock .local svg { --tint: Canvas; --ink: CanvasText; --hand: Highlight; --surface: Canvas; }
        .world-clock .local svg path { stroke: CanvasText; }
    }
`;

function analogFace(locale) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "-50 -50 100 100");
    svg.setAttribute("aria-hidden", "true");
    function shape(tag, attrs) {
        const node = document.createElementNS(svg.namespaceURI, tag);
        for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
        svg.append(node);
        return node;
    }
    // Smooth the alternating radii into a twelve-petal clock face.
    const point = (i, r) => [Math.sin(i * Math.PI / 12) * r, -Math.cos(i * Math.PI / 12) * r];
    const vertices = Array.from({ length: 24 }, (_, i) => point(i, i % 2 ? 40 : 53));
    const outline = vertices.map(([x, y], i) => {
        const [u, v] = vertices[(i + 1) % vertices.length];
        return `Q${x} ${y} ${(x + u) / 2} ${(y + v) / 2}`;
    });
    const [x, y] = vertices.at(-1);
    shape("path", { d: `M${x / 2} ${(y - 53) / 2} ${outline.join(" ")} Z`, fill: "var(--tint)" });
    const number = new Intl.NumberFormat(locale);
    for (let i = 0; i < 12; i++) {
        const [x, y] = point(i * 2, 37);
        if (i % 3) {
            shape("circle", { cx: x, cy: y, r: 1.35, fill: "var(--hand)" });
        } else {
            shape("text", { x, y, "font-size": 8.6, "font-weight": 600, fill: "var(--ink)",
                "text-anchor": "middle", "dominant-baseline": "central" }).textContent = number.format(i || 12);
        }
    }
    function hand(length, width, stroke) {
        return shape("line", { y2: -length, stroke, "stroke-width": width, "stroke-linecap": "round" });
    }
    const hour = hand(18, 5.5, "var(--ink)");
    const minute = hand(29, 3.5, "var(--hand)");
    const second = hand(28, 1, "var(--ink)");
    const tip = shape("circle", { cy: -28, r: 2.4, fill: "var(--ink)" });
    shape("circle", { r: 3.4, fill: "var(--ink)" });
    shape("circle", { r: 1.5, fill: "var(--surface)" });
    return {
        svg,
        update(date) {
            const minutes = date.getMinutes() + date.getSeconds() / 60;
            hour.setAttribute("transform", `rotate(${date.getHours() * 30 + minutes / 2})`);
            minute.setAttribute("transform", `rotate(${minutes * 6})`);
            second.setAttribute("transform", `rotate(${date.getSeconds() * 6})`);
            tip.setAttribute("transform", second.getAttribute("transform"));
        }
    };
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    let settings = {
        analog: saved?.analog === true,
        hour12: typeof saved?.hour12 === "boolean" ? saved.hour12 :
            new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hour12,
        zones: Array.isArray(saved?.zones) ? [...new Set(saved.zones.filter(z => zones.includes(z)))].slice(0, 6) : []
    };
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "world-clock";
    const local = document.createElement("div");
    local.className = "local";
    const readout = document.createElement("div");
    readout.className = "readout";
    const digital = document.createElement("time");
    const date = document.createElement("div");
    date.className = "date";
    const scale = document.createElement("div");
    scale.className = "minute-scale";
    scale.setAttribute("aria-hidden", "true");
    const marks = Array.from({ length: 60 }, () => document.createElement("i"));
    scale.append(...marks);
    readout.append(digital, date, scale);
    const world = document.createElement("div");
    world.className = "zones";
    const options = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Display and time zones";
    const controls = document.createElement("div");
    controls.className = "row controls";
    function select(label, items) {
        const input = document.createElement("select");
        input.setAttribute("aria-label", label);
        for (const [key, name] of items) input.add(new Option(name, key));
        controls.append(input);
        return input;
    }
    const face = select("Clock face", [["digital", "Digital"], ["analog", "Analog"]]);
    const format = select("Hour format", [["12", "12-hour"], ["24", "24-hour"]]);
    const zone = select("Add a time zone", [["", "Add a time zone…"]]);
    const warning = document.createElement("div");
    warning.setAttribute("role", "status");
    options.append(summary, controls);
    panel.append(local, world, options);
    panel.append(warning);
    warning.hidden = true;
    root.replaceChildren(panel, style);

    const longDate = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
    const shortDate = { weekday: "short", day: "numeric", month: "short" };
    const localDay = new Intl.DateTimeFormat(locale, shortDate);
    let analog, timer, localTime, rows, lastMinute;

    function tick() {
        clearTimeout(timer);
        const now = new Date();
        if (settings.analog) analog.update(now);
        const minute = Math.floor(now.getTime() / 60000);
        if (minute !== lastMinute) {
            lastMinute = minute;
            digital.dateTime = now.toISOString();
            digital.replaceChildren(...localTime.formatToParts(now).map(({ type, value }) => {
                if (type !== "dayPeriod" && type !== "minute") return value;
                const part = document.createElement("span");
                part.className = type === "dayPeriod" ? "period" : "minute";
                part.textContent = value;
                return part;
            }));
            date.textContent = longDate.format(now);
            if (!settings.analog && !rows.length) {
                const current = now.getMinutes();
                marks.forEach((mark, i) => mark.className = i < current ? "elapsed" : i === current ? "current" : "");
            }
            for (const row of rows) {
                const day = row.day.format(now);
                row.value.textContent = row.time.format(now);
                row.offset.textContent = day === localDay.format(now) ? "" : day;
            }
        }
        if (!document.hidden && !signal.aborted) {
            const interval = settings.analog ? 1000 : 60000;
            timer = setTimeout(tick, interval - Date.now() % interval);
        }
    }

    function render() {
        face.value = settings.analog ? "analog" : "digital";
        format.value = settings.hour12 ? "12" : "24";
        zone.value = "";
        zone.disabled = settings.zones.length >= 6;
        for (const item of zone.options) item.disabled = settings.zones.includes(item.value);
        const time = { hour: "2-digit", minute: "2-digit", hour12: settings.hour12 };
        localTime = new Intl.DateTimeFormat(locale, time);
        local.classList.toggle("dial", settings.analog);
        local.classList.toggle("twelve", settings.hour12);
        local.classList.toggle("compact", !!settings.zones.length);
        local.replaceChildren(readout);
        if (settings.analog) {
            analog ??= analogFace(locale);
            local.prepend(analog.svg);
        }

        world.replaceChildren();
        rows = settings.zones.map(timeZone => {
            const row = document.createElement("div");
            row.className = "row";
            const name = document.createElement("div");
            name.className = "city";
            name.textContent = timeZone.split("/").pop().replaceAll("_", " ");
            name.title = timeZone;
            const offset = document.createElement("small");
            offset.className = "muted";
            name.append(offset);
            const value = document.createElement("time");
            const remove = document.createElement("button");
            remove.type = "button";
            remove.textContent = "×";
            remove.setAttribute("aria-label", "Remove " + timeZone.replaceAll("_", " "));
            remove.dataset.zone = timeZone;
            row.append(name, value, remove);
            world.append(row);
            return {
                value, offset,
                time: new Intl.DateTimeFormat(locale, { ...time, timeZone }),
                day: new Intl.DateTimeFormat(locale, { ...shortDate, timeZone })
            };
        });
        lastMinute = undefined;
        tick();
    }

    function save(changes) {
        const next = { ...settings, ...changes };
        const ok = write(next);
        if (ok) settings = next;
        warning.hidden = ok;
        warning.textContent = ok ? "" : "Couldn’t save the clock settings.";
        render();
    }
    // Avoid creating hundreds of options until the settings are actually opened.
    options.addEventListener("toggle", () => {
        if (!options.open || zone.length > 1) return;
        for (const key of zones) {
            const item = new Option(key.replaceAll("_", " "), key);
            item.disabled = settings.zones.includes(key);
            zone.add(item);
        }
    }, { signal });
    face.addEventListener("change", () => save({ analog: face.value === "analog" }), { signal });
    format.addEventListener("change", () => save({ hour12: format.value === "12" }), { signal });
    zone.addEventListener("change", () => {
        if (zone.value) save({ zones: [...settings.zones, zone.value] });
    }, { signal });
    world.addEventListener("click", event => {
        const key = event.target.dataset.zone;
        if (key) {
            save({ zones: settings.zones.filter(z => z !== key) });
            (world.querySelector("button") ?? summary).focus();
        }
    }, { signal });
    document.addEventListener("visibilitychange", tick, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    render();
}
