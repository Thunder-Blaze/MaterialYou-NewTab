// Material You New Tab · GPL-3.0
const styles = `
    .countdown {
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        container: countdown / size;
        height: 100%;
        display: flex;
        flex-direction: column;
        text-align: center;
    }
    .countdown .stack {
        flex: none;
        width: min(100%, 34rem);
        margin: auto;
        gap: .7rem;
    }
    .countdown .event {
        overflow-wrap: anywhere;
        font-size: clamp(1.08rem, 8.5cqi, 1.8rem);
        line-height: 1.22;
        text-wrap: balance;
    }
    .countdown time { font-size: .93em; margin-block-start: -.35rem; }
    .countdown [role=timer] {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: clamp(.22rem, 2cqi, .6rem);
        margin-block: .35rem;
        font-variant-numeric: tabular-nums;
    }
    .countdown [role=timer] > div {
        background: var(--tint);
        border-radius: clamp(1.1rem, 10cqi, 2.6rem);
        display: grid;
        place-content: center;
        gap: .18rem;
        padding-block: clamp(.67rem, min(8cqi, 6cqb), 2rem);
    }
    .countdown [role=timer] .leading { background: var(--ink); color: var(--surface); }
    .countdown [role=timer] strong {
        font-size: clamp(1.2rem, min(12cqi, 20cqb), 3.9rem);
        letter-spacing: -.045em;
        line-height: 1.1;
    }
    .countdown [role=timer] small { opacity: .9; font-size: clamp(.72rem, 5cqi, .93rem); }
    .countdown [role=timer].long { grid-template-columns: repeat(3, minmax(0, 1fr)); margin-block: 0; }
    .countdown .long > div { padding-block: .33rem; }
    .countdown [role=timer].long strong { font-size: clamp(1.2rem, min(12cqi, 12cqb), 3rem); }
    .countdown .long > div:first-child {
        display: flex;
        align-items: center;
        grid-column: 1 / -1;
        gap: .55rem;
    }
    .countdown .row { justify-content: center; gap: .45rem; }
    .countdown button { min-height: 2.5rem; padding: .43rem .9rem; font-size: .94em; }
    .countdown .actions button { flex: 1; max-width: 9rem; }
    .countdown .actions button:first-child:not(:hover) { background: var(--tint); }
    .countdown .actions button:last-child {
        background: none;
        border: 1px solid var(--line, color-mix(in srgb, var(--ink) 22%, transparent));
    }
    .countdown .actions button:last-child:hover { background: var(--tint); }
    .countdown form.stack { width: min(100%, 25rem); gap: .6rem; }
    .countdown form button { flex: auto; padding-inline: .6rem; }
    .countdown button[type=submit] { flex-grow: 2; color: var(--surface); background: var(--ink); font-weight: 600; }
    .countdown button[type=submit]:hover { background: color-mix(in srgb, var(--ink) 62%, var(--accent)); }
    .countdown label { display: grid; gap: .25rem; text-align: start; font-size: .91em; }
    .countdown input {
        width: 100%;
        min-height: 2.5rem;
        padding: .4rem .65rem;
        border: 1px solid var(--line, color-mix(in srgb, var(--ink) 22%, transparent));
    }
    .countdown .hourglass {
        width: 100%;
        height: clamp(1.8rem, 100cqb - 12.75rem, 5.5rem);
        color: color-mix(in srgb, var(--ink) 30%, var(--accent));
    }
    .countdown [role=status]:not(:empty) {
        margin-block-start: .5rem;
        font-weight: 600;
        font-size: .9em;
        text-wrap: balance;
    }
    .countdown:has([role=status]:not(:empty)) .hourglass { display: none; }
    @container countdown (width < 13.5rem) {
        .countdown input { padding-inline: .3rem; font-size: .96em; }
        .countdown form button { font-size: .86em; }
    }
    @media (forced-colors: active) {
        .countdown [role=timer] .leading { outline: 2px solid Highlight; outline-offset: -2px; }
        .countdown button { border: 1px solid ButtonText; }
    }
`;

function hourglass() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 120 56");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "hourglass");
    function path(d, fill) {
        const node = document.createElementNS(svg.namespaceURI, "path");
        node.setAttribute("fill", fill);
        node.setAttribute("d", d);
        svg.append(node);
        return node;
    }
    path("M26 30 Q22 12 47 6 T86 12 Q106 31 81 45 T39 50 Q28 46 26 30", "var(--tint)");
    path("M21 8 Q21 16 28 17 Q21 18 21 26 Q20 18 13 17 Q20 16 21 8 M95 32 Q96 38 101 39 Q96 40 95 46 Q94 40 89 39 Q94 38 95 32",
        "currentColor");
    const frame = path("M48 11 H72 C72 23 63 23 63 28 C63 33 72 33 72 45 H48 C48 33 57 33 57 28 C57 23 48 23 48 11 Z", "var(--surface)");
    frame.setAttribute("stroke", "currentColor");
    frame.setAttribute("stroke-width", "3");
    frame.setAttribute("stroke-linejoin", "round");
    path("M53 17 H67 L60 25 Z M52 43 Q60 31 68 43 Z", "currentColor");
    return svg;
}

function localInput(date) {
    // datetime-local is a wall time. Use the offset at the target, including DST.
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    let event = Number.isSafeInteger(saved?.target) && saved.target > 0 && new Date(saved.target).getFullYear() <= 9999
        ? { target: saved.target, title: typeof saved.title === "string" ? saved.title.slice(0, 100) : "" }
        : null;
    let timer;
    const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "countdown";
    root.replaceChildren(panel, style);
    const output = document.createElement("div");
    output.className = "stack";
    const name = document.createElement("strong");
    name.dir = "auto";
    name.className = "event";
    const display = document.createElement("div");
    display.setAttribute("role", "timer");
    const parts = ["Days", "Hours", "Min", "Sec"].map(unit => {
        const part = document.createElement("div");
        const value = document.createElement("strong");
        const label = document.createElement("small");
        label.className = "muted";
        label.textContent = unit;
        part.append(value, label);
        display.append(part);
        return value;
    });
    const stamp = document.createElement("time");
    stamp.className = "muted";
    const message = document.createElement("div");
    message.setAttribute("role", "status");

    function button(label, action) {
        const node = document.createElement("button");
        node.textContent = label;
        node.type = action ? "button" : "submit";
        if (action) node.addEventListener("click", action, { signal });
        return node;
    }
    const actions = document.createElement("div");
    actions.className = "row actions";
    const edit = button("Edit", () => showEditor(true));
    actions.append(edit, button("Clear", () => {
        if (!write(null)) {
            message.textContent = "Couldn’t clear this countdown.";
            return;
        }
        event = null;
        showEditor(true);
    }));
    output.append(name, stamp, display, actions);

    const form = document.createElement("form");
    form.className = "stack";
    const art = hourglass();
    form.append(art);
    function field(label, type) {
        const wrapper = document.createElement("label");
        wrapper.textContent = label;
        const input = document.createElement("input");
        input.type = type;
        wrapper.append(input);
        form.append(wrapper);
        return input;
    }
    const title = field("Event name", "text");
    title.maxLength = 100;
    title.placeholder = "Countdown";
    title.dir = "auto";
    const target = field("Local date and time", "datetime-local");
    target.required = true;
    target.max = "9999-12-31T23:59";
    const buttons = document.createElement("div");
    buttons.className = "row";
    const cancel = button("Cancel", () => {
        showCountdown();
        edit.focus();
    });
    buttons.append(button("Set countdown"), cancel);
    form.append(buttons);
    form.addEventListener("submit", e => {
        e.preventDefault();
        const date = new Date(target.value);
        if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || localInput(date) !== target.value) {
            message.textContent = "Choose a valid future date and time.";
            target.focus();
            return;
        }
        const next = { title: title.value.trim(), target: date.getTime() };
        if (!write(next)) {
            message.textContent = "Couldn’t save this countdown.";
            return;
        }
        event = next;
        showCountdown();
        edit.focus();
    }, { signal });

    function tick() {
        clearTimeout(timer);
        if (!event || !root.contains(output)) return;
        const ms = Math.max(0, event.target - Date.now());
        const seconds = Math.ceil(ms / 1000);
        const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
        const leading = values.findIndex(value => value > 0);
        display.classList.toggle("long", values[0] >= 100);
        values.forEach((value, index) => {
            const text = digits.format(value);
            parts[index].parentElement.classList.toggle("leading", index === leading);
            if (parts[index].textContent !== text) parts[index].textContent = text;
        });
        if (ms === 0) {
            message.textContent = "Time’s up!";
        } else if (!document.hidden && !signal.aborted) {
            timer = setTimeout(tick, ms % 1000 || 1000);
        }
    }

    function showCountdown() {
        name.textContent = event.title || "Countdown";
        stamp.dateTime = new Date(event.target).toISOString();
        stamp.textContent = dateFormat.format(event.target);
        message.textContent = "";
        panel.replaceChildren(output, message);
        tick();
    }

    function showEditor(focus) {
        clearTimeout(timer);
        title.value = event?.title ?? "";
        target.value = event ? localInput(new Date(event.target)) : "";
        cancel.hidden = !event;
        art.toggleAttribute("hidden", !!event);
        message.textContent = "";
        panel.replaceChildren(form, message);
        if (focus) title.focus();
    }

    document.addEventListener("visibilitychange", tick, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    if (event) showCountdown();
    else showEditor(false);
}
