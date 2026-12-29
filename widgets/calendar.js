export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const language = new Intl.Locale(locale || win.navigator.language);
    const firstDay = (language.getWeekInfo?.() ?? language.weekInfo)?.firstDay ?? 1;
    const format = options => new Intl.DateTimeFormat(locale, { calendar: "gregory", ...options });
    const monthName = format({ month: "long", year: "numeric" });
    const weekday = format({ weekday: "narrow" });
    const dateLabel = format({ dateStyle: "full" });
    const dayLabel = format({ month: "short", day: "numeric", weekday: "short" });
    const timeLabel = format({ timeStyle: "short" });
    const number = new Intl.NumberFormat(locale);
    const pad = n => String(n).padStart(2, "0");
    const key = date => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
    // Calendar days are local. Noon also avoids DST transitions at midnight.
    const date = (year, month, day) => new Date(year, month, day, 12);
    let selected = new Date();
    let today = key(selected);
    let editing = null;

    function load() {
        const data = read();
        return Array.isArray(data?.events) ? data.events.filter(item =>
            typeof item?.id === "string" && typeof item.title === "string" &&
            typeof item.date === "string" && (item.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))) : [];
    }
    let events = load();

    function make(tag, text, className) {
        const node = doc.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function icon(d) {
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("viewBox", "0 0 24 24");
        const path = doc.createElementNS(svg.namespaceURI, "path");
        path.setAttribute("d", d);
        svg.append(path);
        return svg;
    }

    function button(text, label, glyph) {
        const node = make("button", text);
        node.type = "button";
        node.setAttribute("aria-label", label);
        if (glyph) {
            node.prepend(icon(glyph));
            node.title = label;
        }
        return node;
    }

    const style = make("style", `
        .calendar {
            --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
            --tone: color-mix(in srgb, var(--accent) 80%, var(--ink));
            --edge: var(--line, color-mix(in srgb, var(--ink) 18%, transparent));
            container-type: inline-size; display: grid; grid-template-columns: minmax(0, 1fr);
            gap: 7px; line-height: 1.4; color: var(--ink); overflow-wrap: anywhere;
        }
        .calendar svg { pointer-events: none; flex: none; width: 19px; height: 19px; fill: none;
            stroke: currentColor; stroke-width: 1.85; stroke-linecap: round; stroke-linejoin: round }
        .calendar button, .calendar summary { cursor: pointer; display: inline-flex; align-items: center;
            justify-content: center; gap: 5px; padding: 0 10px; min-height: 34px; font-size: .9em;
            border: 0; border-radius: 24px; color: var(--tone); background: var(--tint) }
        .calendar button:hover, .calendar summary:hover {
            background: color-mix(in srgb, var(--accent) 20%, var(--surface)) }
        .calendar :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px }
        .calendar .months, .calendar .heading, .calendar [data-event] { display: flex; align-items: center; gap: 4px }
        .calendar .months button, .calendar [data-event] button { flex: none; width: 34px; padding: 0 }
        .calendar .months:dir(rtl) svg { transform: scaleX(-1) }
        .calendar .months strong { flex: 1; min-width: 0; text-align: center; font-size: clamp(1em, 6.6cqi, 1.3em);
            letter-spacing: -.02em }
        .calendar .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));
            text-align: center; gap: 2px; font-variant-numeric: tabular-nums }
        .calendar .days small { font-size: .8em; font-weight: 600; padding-block-end: 3px }
        .calendar .days button { position: relative; padding: 0; min-width: 0; min-height: clamp(24px, 12cqi, 34px);
            border-radius: 32px; background: transparent; color: var(--ink); line-height: 1 }
        .calendar .days button:hover { background: var(--tint) }
        .calendar .days [aria-current] { box-shadow: inset 0 0 0 1.5px var(--tone); font-weight: 600 }
        .calendar .days [aria-pressed=true], .calendar .days [aria-pressed=true]:hover,
        .calendar .primary { background: var(--tone); color: var(--surface); font-weight: 600 }
        .calendar .days [aria-pressed=true]:focus-visible, .calendar .primary:focus-visible {
            outline-color: var(--surface); outline-offset: -4px }
        .calendar .days [data-marked]::after { content: ""; position: absolute; bottom: 2px;
            width: 4px; height: 4px; background: currentColor; border-radius: 100% }
        .calendar .days [data-marked] { padding-bottom: 3px }
        .calendar .heading { border-top: 1px solid var(--edge); padding-top: 8px }
        .calendar .heading strong { flex: 1; min-width: 0; font-size: 1.02em }
        .calendar .heading button { min-height: 30px; font-weight: 600 }
        .calendar .agenda { display: grid; grid-template-columns: minmax(0, 1fr); gap: 5px }
        .calendar .empty { display: flex; gap: 10px; align-items: center; justify-content: center;
            padding: 9px; background: var(--tint); border-radius: 16px }
        .calendar .empty svg { color: var(--tone); width: 28px; height: 28px; stroke-width: 1.4 }
        .calendar [data-event] { padding-block: 6px; padding-inline: 8px 4px;
            gap: 1px; background: var(--tint); border-radius: 15px }
        .calendar [data-event] > div { flex: 1; min-width: 0; border-inline-start: 3px solid var(--accent);
            padding-inline-start: 8px; font-size: .95em }
        .calendar [data-event] small { display: block; font-size: .85em; font-variant-numeric: tabular-nums }
        .calendar [data-event] button { background: transparent; width: 32px; min-height: 32px }
        .calendar [data-event] button:hover { background: var(--surface) }
        .calendar form { display: grid; grid-template-columns: minmax(0, 1.14fr) minmax(0, 1fr); gap: 6px }
        .calendar input, .calendar select { min-width: 0; width: 100%; padding: 6px; color: inherit;
            min-height: 36px; font-size: .87em; border: 1px solid var(--edge); border-radius: 13px;
            background: var(--surface) }
        .calendar form input:first-child { font-size: .95em; padding-inline: 11px }
        .calendar input::placeholder { color: inherit; opacity: .72 }
        .calendar form input:first-child, .calendar .actions, .calendar form:has(select[hidden]) input {
            grid-column: 1 / -1 }
        .calendar .actions { display: flex; gap: 6px }
        .calendar .primary { flex: 1; min-height: 36px }
        .calendar .primary:hover { background: var(--ink) }
        .calendar summary { width: 100%; padding-inline: 6px; gap: 8px; background: transparent; justify-content: start }
        .calendar summary::-webkit-details-marker { display: none }
        .calendar summary svg:last-child { margin-inline-start: auto }
        .calendar details[open] summary svg:last-child { transform: rotate(180deg) }
        .calendar details > div { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin-top: 6px }
        .calendar details p { margin: 0 }
        .calendar details p:empty { display: none }
        @container (max-width: 212px) {
            .calendar form { grid-template-columns: minmax(0, 1fr) }
            .calendar .heading { font-size: .92em }
            .calendar .days button { font-size: .83em }
        }
        @container (min-width: 420px) {
            .calendar .days button { font-size: 1em }
            .calendar .heading strong { font-size: 1.1em }
            .calendar [data-event] { padding-inline: 12px 8px; gap: 6px; min-height: 48px }
            .calendar [data-event] > div { display: grid; align-items: center; grid-template-columns: 6.5em 1fr; gap: 6px }
            .calendar form { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.25fr) }
            .calendar .actions { grid-column: auto }
            .calendar form:has(select[hidden]) { grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) }
            .calendar form:has(select[hidden]) input[type=time] { grid-column: auto }
        }
        @media (forced-colors: active) {
            .calendar .days [aria-current] { text-decoration: underline }
            .calendar .days [aria-pressed=true] { border: 2px solid Highlight }
            .calendar .days [data-marked]::after { background: ButtonText }
        }
    `);
    const panel = make("div", "", "calendar");
    const nav = make("div", "", "months");
    const previous = button("", "Previous month", "m15 6-6 6 6 6");
    const next = button("", "Next month", "m9 6 6 6-6 6");
    const month = make("strong");
    month.setAttribute("aria-live", "polite");
    nav.append(previous, month, next);
    const grid = make("div", "", "days");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Calendar days");
    const heading = make("div", "", "heading");
    const chosen = make("strong");
    const jump = button("Today", "Go to today");
    heading.append(chosen, jump);
    const agenda = make("div", "", "agenda");
    agenda.setAttribute("aria-live", "polite");
    const empty = make("div", "", "empty");
    empty.append(icon("M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm4 10 2 2 4-4"),
        make("span", "No events"));
    const form = make("form");
    const title = make("input");
    title.dir = "auto";
    title.placeholder = "Event title";
    title.setAttribute("aria-label", "Event title");
    const time = make("input");
    time.type = "time";
    time.setAttribute("aria-label", "Event time (optional)");
    time.title = "Leave blank for an all-day event";
    const submit = make("button", "", "primary");
    const submitLabel = make("span", "Add event");
    const plus = icon("M5 12h14M12 5v14");
    submit.append(plus, submitLabel);
    const cancel = button("Cancel", "Cancel edit");
    cancel.hidden = true;
    const weeks = make("select");
    weeks.setAttribute("aria-label","Weekly schedule");
    weeks.add(new Option("Once","1"));
    for (const count of [2,4,8,12,16]) weeks.add(new Option("Weekly × " + count,count));
    const actions = make("div", "", "actions");
    actions.append(submit, cancel);
    form.append(title, time, weeks, actions);
    const status = make("small", "", "muted");
    status.setAttribute("role", "alert");
    status.hidden = true;
    const exchange = make("details");
    const picker = make("input");
    picker.type = "file";
    picker.accept = ".ics,text/calendar";
    picker.setAttribute("aria-label","Open calendar file");
    const report = make("p","","muted");
    report.role = "status";
    const apply = button("Import events","Import events");
    apply.hidden = true;
    const box = make("div");
    box.append(make("small","Import one-time event titles and start times from an .ics file. All-day, local and UTC starts are supported. Recurring events and named time zones are skipped. Imported events are local copies."),
        picker,report,apply);
    const summary = make("summary");
    summary.append(icon("M12 3v12m-5-5 5 5 5-5M4 15v4q0 1 1 1h14q1 0 1-1v-4"), "Import calendar", icon("m6 9 6 6 6-6"));
    exchange.append(summary, box);
    let pending, revision = 0;
    picker.addEventListener("change", async () => {
        const ticket = ++revision;
        const file = picker.files[0];
        apply.hidden = true;
        pending = null;
        report.textContent = "";
        if (!file) return;
        if (file.size > 1024 * 1024) {
            report.textContent = "Choose a file up to 1 MB.";
            return;
        }
        try {
            const [{readCalendar,uniqueEvents},text] = await Promise.all([import("./ical.js"),file.text()]);
            if (signal.aborted || revision !== ticket) return;
            const {events:parsed,skipped} = readCalendar(text);
            const fresh = uniqueEvents(load(),parsed);
            pending = () => uniqueEvents(load(),fresh);
            report.textContent = fresh.length + " new · " + (parsed.length - fresh.length) + " duplicates · " + skipped + " skipped";
            apply.hidden = !fresh.length;
        } catch (error) {
            if (revision === ticket && !signal.aborted) report.textContent = error.message;
        }
    }, {signal});
    apply.addEventListener("click", () => {
        if (!pending) return;
        const imported = pending().map(entry => ({...entry,id: win.crypto.randomUUID()}));
        if (!commit([...load(),...imported])) return;
        report.textContent = imported.length + " events imported.";
        picker.value = "";
        apply.hidden = true;
        pending = null;
    }, {signal});
    panel.append(nav, grid, heading, agenda, form, status,exchange);
    root.append(style, panel);

    function render(focusDay = false) {
        const year = selected.getFullYear();
        const m = selected.getMonth();
        const offset = (date(year, m, 1).getDay() - firstDay + 7) % 7;
        const days = date(year, m + 1, 0).getDate();
        const marked = new Set(events.map(item => item.date));
        month.textContent = monthName.format(selected);
        chosen.textContent = dayLabel.format(selected);
        const cells = [];
        for (let i = 0; i < 7; i++) {
            cells.push(make("small", weekday.format(date(year, m, 1 - offset + i)), "muted"));
        }
        for (let i = 0; i < offset; i++) cells.push(make("span"));
        for (let day = 1; day <= days; day++) {
            const value = date(year, m, day);
            const dayKey = key(value);
            const active = day === selected.getDate();
            const hasEvents = marked.has(dayKey);
            const cell = button(number.format(day), dateLabel.format(value) + (hasEvents ? ", has events" : ""));
            cell.dataset.day = day;
            cell.tabIndex = active ? 0 : -1;
            cell.setAttribute("aria-pressed", active);
            if (dayKey === today) cell.setAttribute("aria-current", "date");
            if (hasEvents) cell.dataset.marked = "";
            cells.push(cell);
        }
        grid.replaceChildren(...cells);
        if (focusDay) grid.querySelector('[aria-pressed="true"]').focus();

        const items = events.filter(item => item.date === key(selected)).sort((a, b) => a.time.localeCompare(b.time));
        agenda.replaceChildren();
        if (!items.length) agenda.append(empty);
        for (const item of items) {
            const row = make("div");
            row.dataset.event = item.id;
            const info = make("div");
            const localTime = new Date(selected);
            if (item.time) localTime.setHours(...item.time.split(":").map(Number));
            const name = make("div", item.title);
            name.dir = "auto";
            info.append(make("small", item.time ? timeLabel.format(localTime) : "All day", "muted"), name);
            const edit = button("", "Edit " + item.title,
                "m15 5 4 4M4 20l4.5-1L20 7.5a2 2 0 0 0 0-3L19.5 4a2 2 0 0 0-3 0L5 15.5z");
            edit.dataset.action = "edit";
            const remove = button("", "Delete " + item.title, "M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6");
            remove.dataset.action = "remove";
            row.append(info, edit, remove);
            agenda.append(row);
        }
    }

    function moveMonth(delta, focusDay = false) {
        const y = selected.getFullYear();
        const m = selected.getMonth() + delta;
        selected = date(y, m, Math.min(selected.getDate(), date(y, m + 1, 0).getDate()));
        render(focusDay);
    }

    previous.addEventListener("click", () => moveMonth(-1), { signal });
    next.addEventListener("click", () => moveMonth(1), { signal });
    jump.addEventListener("click", () => {
        selected = new Date();
        render(true);
    }, { signal });
    grid.addEventListener("click", event => {
        if (!event.target.dataset.day) return;
        selected = date(selected.getFullYear(), selected.getMonth(), Number(event.target.dataset.day));
        render(true);
    }, { signal });
    grid.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "PageUp" || event.key === "PageDown") {
            event.preventDefault();
            moveMonth(event.key === "PageUp" ? -1 : 1, true);
            return;
        }
        const right = win.getComputedStyle(grid).direction === "rtl" ? -1 : 1;
        const column = (selected.getDay() - firstDay + 7) % 7;
        const delta = { ArrowRight: right, ArrowLeft: -right, ArrowDown: 7, ArrowUp: -7,
            Home: -column, End: 6 - column }[event.key];
        if (delta === undefined) return;
        event.preventDefault();
        selected = date(selected.getFullYear(), selected.getMonth(), selected.getDate() + delta);
        render(true);
    }, { signal });

    function resetForm() {
        editing = null;
        weeks.hidden = false;
        weeks.value = "1";
        title.value = time.value = "";
        submitLabel.textContent = "Add event";
        plus.toggleAttribute("hidden", false);
        cancel.hidden = true;
    }

    function commit(nextEvents) {
        if (!write({ events: nextEvents })) {
            status.textContent = "Couldn’t save events. Try again.";
            status.hidden = false;
            return false;
        }
        status.hidden = true;
        events = nextEvents;
        render();
        return true;
    }

    agenda.addEventListener("click", event => {
        const action = event.target.closest("button")?.dataset.action;
        if (!action) return;
        const id = event.target.closest("[data-event]").dataset.event;
        if (action === "remove") {
            if (commit(load().filter(item => item.id !== id)) && editing === id) resetForm();
        } else {
            const item = events.find(item => item.id === id);
            editing = id;
            weeks.hidden = true;
            title.value = item.title;
            time.value = item.time;
            submitLabel.textContent = "Save event";
            plus.toggleAttribute("hidden", true);
            cancel.hidden = false;
        }
        title.focus();
    }, { signal });
    function cancelEdit() {
        resetForm();
        title.focus();
    }
    cancel.addEventListener("click", cancelEdit, { signal });
    form.addEventListener("keydown", event => {
        if (event.key === "Escape" && editing) cancelEdit();
    }, { signal });
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (!title.value.trim()) return;
        const item = { id: editing || win.crypto.randomUUID(), date: key(selected), time: time.value, title: title.value.trim() };
        const nextEvents = load().filter(entry => entry.id !== editing);
        nextEvents.push(item);
        // Generate independent local dates so a class keeps its wall-clock
        // start through daylight saving changes. A single edit affects one date.
        if (!editing) for (let i = 1; i < Number(weeks.value); i++) {
            const later = date(selected.getFullYear(),selected.getMonth(),selected.getDate()+7*i);
            nextEvents.push({...item,id:win.crypto.randomUUID(),date:key(later)});
        }
        if (commit(nextEvents)) resetForm();
        title.focus();
    }, { signal });

    let timer;
    function checkDate() {
        const now = new Date();
        if (today !== key(now) && key(selected) === today && !editing && !title.value) selected = now;
        today = key(now);
        events = load();
        render();
        win.clearTimeout(timer);
        timer = win.setTimeout(checkDate, date(now.getFullYear(), now.getMonth(), now.getDate() + 1).setHours(0) - now);
    }
    doc.addEventListener("visibilitychange", () => {
        if (!doc.hidden) checkDate();
    }, { signal });
    signal.addEventListener("abort", () => win.clearTimeout(timer), { once: true });
    checkDate();
}
