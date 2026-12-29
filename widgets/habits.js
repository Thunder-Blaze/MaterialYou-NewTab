export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
    const number = new Intl.NumberFormat(locale);
    const key = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(n => String(n).padStart(2, "0")).join("-");

    function load() {
        const saved = read();
        return Array.isArray(saved?.habits) ? saved.habits.filter(habit =>
            typeof habit?.id === "string" && typeof habit.title === "string" && Array.isArray(habit.days)) : [];
    }

    function make(tag, text, className) {
        const node = doc.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function icon(...paths) {
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("viewBox", "0 0 24 24");
        for (const d of paths) {
            const path = doc.createElementNS(svg.namespaceURI, "path");
            path.setAttribute("d", d);
            svg.append(path);
        }
        return svg;
    }

    const style = make("style", `
        .habits {
            --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
            --tone: color-mix(in srgb, var(--accent) 80%, var(--ink));
            display: flex; flex-direction: column; gap: 10px; min-height: 100%; container-type: inline-size;
            color: var(--ink); line-height: 1.4; overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
        }
        .habits svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.85;
            stroke-linecap: round; stroke-linejoin: round; pointer-events: none; flex: none }
        .habits button { display: inline-grid; place-items: center; min-width: 34px; min-height: 34px;
            padding: 0; border: 0; border-radius: 20px; cursor: pointer; color: var(--tone); background: transparent }
        .habits button:hover { background: var(--surface) }
        .habits :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px }
        .habits form, .habits header, .habits .summary, .habits .streak { display: flex; align-items: center }
        .habits form { padding: 4px; border-radius: 24px; background: var(--tint) }
        .habits form input { flex: 1; min-width: 0; border: 0; padding: 6px 10px; background: transparent; color: inherit }
        .habits form input::placeholder { color: inherit; opacity: .74 }
        .habits form:focus-within { box-shadow: inset 0 0 0 2px var(--tone) }
        .habits form input:focus-visible { outline: none }
        .habits form button { min-width: 36px; min-height: 36px; background: var(--tone); color: var(--surface) }
        .habits form button:hover { background: var(--ink) }
        .habits form button:focus-visible { outline-color: var(--surface); outline-offset: -4px }
        .habits .blank { flex: 1; text-align: center; display: grid; align-content: center; justify-items: center;
            gap: 3px; padding-block: 8px }
        .habits .blank svg { width: clamp(82px, 38cqi, 126px); height: auto; margin-bottom: 5px; color: var(--tone) }
        .habits .blank path:first-child { fill: var(--tint); stroke: none }
        .habits .blank path:nth-child(2) { fill: var(--surface) }
        .habits .blank path:last-child { fill: var(--tone) }
        .habits .blank strong { font-size: 1.08em; letter-spacing: -.02em }
        .habits:has([role=alert]:not([hidden])) .blank small { display: none }
        .habits .summary { gap: 10px; font-size: .93em; font-weight: 600; padding-inline: 4px }
        .habits .ring { flex: none; border-radius: 50%; padding: 4px; color: var(--tone);
            background: conic-gradient(var(--tone) var(--done), var(--tint) 0) }
        .habits .ring svg { display: block; width: 26px; height: 26px; padding: 4px;
            border-radius: 50%; background: var(--surface); stroke-width: 2.5 }
        .habits .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px }
        .habits section { border-radius: 20px; padding: 10px 6px 8px; background: var(--tint) }
        .habits header { gap: 4px; padding-inline-start: 7px; margin-bottom: 6px }
        .habits header > div { flex: 1; min-width: 0 }
        .habits .streak { gap: 4px; font-size: .85em; margin-top: 2px }
        .habits .streak svg { width: 15px; height: 15px; color: var(--tone) }
        .habits .streak.active svg { fill: currentColor }
        .habits .week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px }
        .habits label { display: grid; justify-items: center; gap: 4px; padding: 4px 0 6px; border-radius: 16px;
            cursor: pointer; min-width: 0 }
        .habits label:hover, .habits label[aria-current] { background: var(--surface) }
        .habits label[aria-current] small { font-weight: 600; opacity: 1 }
        .habits label input { appearance: none; display: grid; place-content: center; cursor: pointer;
            margin: 0; padding: 0; width: clamp(18px, 9cqi, 28px); aspect-ratio: 1; border-radius: 8px;
            border: 1.5px solid color-mix(in srgb, var(--tone) 58%, transparent); background: var(--surface) }
        .habits label input:checked { border-color: var(--tone); background: var(--tone) }
        .habits label input:checked::after { content: ""; width: 8px; height: 4px; margin-bottom: 2px;
            border: solid var(--surface); border-width: 0 0 2px 2px; transform: rotate(-45deg) }
        .habits label input:focus-visible { outline-offset: 2px }
        .habits .undo { align-self: start; padding-inline: 14px; background: var(--tint) }
        @container (min-width: 360px) {
            .habits section { padding: 14px }
            .habits header { font-size: 1.08em }
            .habits label { border-radius: 22px; gap: 6px; padding-block: 7px }
        }
        @media (forced-colors: active) {
            .habits label input { appearance: auto }
            .habits label input:checked::after { content: none }
            .habits form, .habits label[aria-current] { outline: 1px solid }
        }
    `);
    const panel = make("div", "", "habits");
    const blank = make("div", "", "blank");
    blank.dir = "auto";
    const sprout = icon(
        "M11 42Q1 25 20 15T54 10Q82 7 88 30T72 61Q57 74 40 67T11 42",
        "M47 47Q22 48 21 25Q46 24 47 47ZM48 38Q48 13 76 13Q75 38 48 38Z",
        "M47 59V46L32 34M47 46q1-13 18-24M29 60q18-5 38 0",
        "M22 11q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6ZM76 40q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z"
    );
    sprout.setAttribute("viewBox", "0 0 96 76");
    blank.append(sprout, make("strong", "Choose a small habit"), make("small", "Check off each day to build a streak."));
    const form = make("form");
    const input = make("input");
    input.dir = "auto";
    input.placeholder = "New habit…";
    input.setAttribute("aria-label", "Habit name");
    const submit = make("button");
    submit.setAttribute("aria-label", "Add");
    submit.title = "Add habit";
    submit.append(icon("M5 12h14M12 5v14"));
    form.append(input, submit);
    const summary = make("div", "", "summary");
    const ring = make("span", "", "ring");
    const progress = make("bdi");
    progress.setAttribute("role", "status");
    summary.append(ring, progress);
    const list = make("div", "", "list");
    const undo = make("button", "Undo delete", "undo");
    undo.hidden = true;
    const error = make("small", "Couldn’t save habits. Try again.", "muted");
    error.setAttribute("role", "alert");
    error.hidden = true;
    panel.append(blank, form, error, summary, list, undo);
    root.append(style, panel);
    let deleted;

    function render(habits) {
        const now = new Date();
        // Step by local calendar dates, including on 23- and 25-hour days.
        const day = delta => new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, 12);
        const week = Array.from({ length: 7 }, (_, i) => day(i - 6));
        const today = key(now);
        const done = habits.filter(habit => habit.days.includes(today)).length;
        blank.hidden = !!habits.length;
        summary.hidden = list.hidden = !habits.length;
        ring.style.setProperty("--done", 100 * done / (habits.length || 1) + "%");
        ring.replaceChildren(icon(done === habits.length ? "m5 12 4.5 4.5L19 7" :
            "M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1M6 18l1-1M17 7l1-1M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0"));
        progress.textContent = number.format(done) + " of " + number.format(habits.length) + " done today";
        list.replaceChildren();
        for (const habit of habits) {
            const checked = new Set(habit.days);
            // Today's unfinished habit can still extend yesterday's streak.
            const end = checked.has(today) ? 0 : -1;
            let streak = 0;
            while (checked.has(key(day(end - streak)))) streak++;

            const section = make("section");
            section.dataset.habit = habit.id;
            const header = make("header");
            const info = make("div");
            const title = make("strong", habit.title);
            title.dir = "auto";
            const details = make("div", "", streak ? "streak active" : "streak");
            details.append(icon("M12 2c1 5-6 6-4 11-2-1-2-3-2-3a7 7 0 1 0 13 4c0-5-3-9-7-12Z"),
                make("bdi", number.format(streak) + "-day streak"));
            info.append(title, details);
            const remove = make("button");
            remove.title = "Delete habit";
            remove.append(icon("M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"));
            remove.setAttribute("aria-label", "Delete " + habit.title);
            header.append(info, remove);
            const checks = make("div", "", "week");
            for (const date of week) {
                const value = key(date);
                const label = make("label");
                label.title = fullDate.format(date);
                if (value === today) label.setAttribute("aria-current", "date");
                const box = make("input");
                box.type = "checkbox";
                box.checked = checked.has(value);
                box.dataset.day = value;
                box.setAttribute("aria-label", habit.title + ", " + (value === today ? "today" : label.title));
                label.append(make("small", weekday.format(date)), box);
                checks.append(label);
            }
            section.append(header, checks);
            list.append(section);
        }
    }

    function commit(habits) {
        const saved = write({ habits });
        error.hidden = saved;
        render(saved ? habits : load());
        return saved;
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        const title = input.value.trim();
        if (!title) return;
        if (commit([...load(), { id: win.crypto.randomUUID(), title, days: [] }])) input.value = "";
        input.focus();
    }, { signal });
    list.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (!event.target.matches("input") || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        const label = event.target.parentElement;
        const rtl = win.getComputedStyle(label).direction === "rtl";
        const forward = (event.key === "ArrowRight") !== rtl;
        const next = forward ? label.nextElementSibling : label.previousElementSibling;
        event.preventDefault();
        next?.querySelector("input").focus();
    }, { signal });
    list.addEventListener("change", event => {
        const box = event.target;
        const row = box.closest("[data-habit]");
        const habits = load();
        const habit = habits.find(item => item.id === row.dataset.habit);
        if (!habit) return render(habits);
        const days = new Set(habit.days);
        if (box.checked) days.add(box.dataset.day);
        else days.delete(box.dataset.day);
        habit.days = [...days].sort();
        commit(habits);
        const section = Array.from(list.children).find(node => node.dataset.habit === habit.id);
        section?.querySelector('[data-day="' + box.dataset.day + '"]')?.focus({ preventScroll: true });
    }, { signal });
    list.addEventListener("click", event => {
        if (!event.target.closest("button")) return;
        const id = event.target.closest("[data-habit]").dataset.habit;
        const habits = load();
        const habit = habits.find(item => item.id === id);
        if (habit && commit(habits.filter(item => item.id !== id))) {
            deleted = habit;
            undo.hidden = false;
            undo.focus();
        }
    }, { signal });
    undo.addEventListener("click", () => {
        if (deleted && commit([...load(), deleted])) {
            deleted = null;
            undo.hidden = true;
            input.focus();
        }
    }, { signal });

    let timer;
    function refresh() {
        render(load());
        win.clearTimeout(timer);
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        timer = win.setTimeout(refresh, midnight.getTime() - Date.now());
    }
    doc.addEventListener("visibilitychange", () => {
        if (!doc.hidden) refresh();
    }, { signal });
    signal.addEventListener("abort", () => win.clearTimeout(timer), { once: true });
    refresh();
}
