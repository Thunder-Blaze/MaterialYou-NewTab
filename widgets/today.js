// Tasks have one source of truth, even when several Today widgets are mounted.
export function mount({ root, signal, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const todos = doc.defaultView.myntTodos;
    if (!todos) {
        if (doc.readyState !== "complete") {
            doc.defaultView.addEventListener("load", () => mount({ root, signal, locale }), { once: true, signal });
        } else {
            root.textContent = "The to-do list is unavailable.";
        }
        return;
    }

    function element(tag, text, className) {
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

    const icons = {
        Add: "M5 12h14M12 5v14", Save: "m5 12 4.5 4.5L19 7", Cancel: "m6 6 12 12M18 6 6 18",
        undo: "M3 10h11a7 7 0 0 1 7 7v1M8 5l-5 5 5 5",
        pin: "M8 4h8l-1 7 3 3v1H6v-1l3-3zM12 15v6",
        edit: "m15 5 4 4M4 20l4.5-1L20 7.5a2 2 0 0 0 0-3L19.5 4a2 2 0 0 0-3 0L5 15.5z",
        remove: "M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"
    };
    function labelButton(button, label, glyph = label) {
        button.title = label;
        button.setAttribute("aria-label", label);
        button.replaceChildren(icon(icons[glyph]));
    }

    const style = element("style", `
        .today {
            --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
            --tone: color-mix(in srgb, var(--accent) 80%, var(--ink));
            container-type: inline-size; min-height: 100%; display: flex; flex-direction: column;
            gap: 8px; color: var(--ink); line-height: 1.4; overflow-wrap: anywhere;
        }
        .today svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.85;
            stroke-linecap: round; stroke-linejoin: round; pointer-events: none; flex: none }
        .today button { display: inline-flex; align-items: center; justify-content: center; padding: 0;
            border: 0; border-radius: 50%; background: transparent; color: var(--tone);
            min-width: 32px; min-height: 32px; cursor: pointer }
        .today button:hover, .today button[aria-pressed="true"] { background: var(--tint) }
        .today [aria-pressed="true"] svg { fill: currentColor }
        .today :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px }
        .today .summary, .today [role=listitem], .today label, .today form { display: flex; align-items: center }
        .today .summary { gap: 4px; font-size: .88em; font-variant-numeric: tabular-nums }
        .today [role=status] { flex: 1 }
        .today:dir(rtl) [role=status] { text-align: right }
        .today .toggle { border-radius: 18px; background: var(--tint); font-weight: 600; gap: 2px;
            padding-inline: 10px 6px; color: var(--ink) }
        .today .toggle:hover { background: color-mix(in srgb, var(--accent) 19%, var(--surface)) }
        .today .toggle svg { width: 16px }
        .today .toggle[aria-expanded=true] svg { transform: rotate(180deg) }
        .today .undo:dir(rtl) svg { transform: scaleX(-1) }
        .today progress { display: block; appearance: none; width: 100%; height: 7px;
            background: var(--tint); border-radius: 8px; border: 0; overflow: hidden; color: var(--accent);
            mask: linear-gradient(to right, #000 calc(100% - 2px), transparent 0) 0/var(--step) 100% }
        .today progress::-webkit-progress-bar { background: transparent }
        .today progress::-webkit-progress-value { background: var(--accent); border-radius: 8px }
        .today progress::-moz-progress-bar { background: var(--accent); border-radius: 8px }
        .today [role=listitem] { min-height: 42px; gap: 1px }
        .today [role=listitem] + [role=listitem] { border-top: 1px solid var(--line, var(--tint)) }
        .today label { min-width: 0; flex: 1; gap: 10px; padding-block: 9px; cursor: pointer }
        .today label input { appearance: none; display: grid; place-content: center; cursor: pointer;
            flex: none; width: 20px; height: 20px; border-radius: 50%; margin: 0; margin-inline-start: 4px; padding: 0;
            border: 2px solid var(--tone); background: transparent }
        .today label:hover input { box-shadow: 0 0 0 4px var(--tint) }
        .today label input:checked { background: var(--tone) }
        .today label input:checked::after { content: ""; width: 8px; height: 4px; margin-bottom: 2px;
            border: solid var(--surface); border-width: 0 0 2px 2px; transform: rotate(-45deg) }
        .today label input:focus-visible { outline-offset: 2px }
        .today label input:checked + span { text-decoration: line-through; opacity: .72 }
        .today .blank { flex: 1; text-align: center; display: grid; align-content: center; justify-items: center;
            gap: 3px; padding-block: 8px }
        .today .blank svg { width: clamp(82px, 38cqi, 126px); height: auto; margin-bottom: 5px; color: var(--tone) }
        .today .blank path:first-child { fill: var(--tint); stroke: none }
        .today .blank path:nth-child(2) { fill: var(--surface) }
        .today .blank path:last-child { fill: var(--tone); stroke-width: 1.2 }
        .today .blank strong { font-size: 1.08em; letter-spacing: -.02em }
        .today form { margin-top: auto; padding: 4px; gap: 3px; border-radius: 24px; background: var(--tint) }
        .today form input { flex: 1; min-width: 0; border: 0; padding: 6px 10px; background: transparent; color: inherit }
        .today form input::placeholder { color: inherit; opacity: .74 }
        .today form:focus-within { box-shadow: inset 0 0 0 2px var(--tone) }
        .today form input:focus-visible { outline: none }
        .today form .submit { min-width: 36px; min-height: 36px; background: var(--tone); color: var(--surface) }
        .today form .submit:hover { background: var(--ink) }
        .today form .submit:focus-visible { outline-color: var(--surface); outline-offset: -4px }
        @container (max-width: 212px) {
            .today .toggle { padding: 0 }
            .today .toggle span { display: none }
            .today .toggle svg { width: 20px }
            .today label { gap: 6px }
        }
        @container (min-width: 360px) {
            .today .summary { font-size: 1em; gap: 10px }
            .today [role=listitem] { min-height: 46px; gap: 6px }
        }
        @media (forced-colors: active) {
            .today label input, .today progress { appearance: auto; mask: none }
            .today label input:checked::after { content: none }
            .today form { border: 1px solid }
        }
    `);
    const panel = element("div", "", "today");
    const summary = element("div", "", "summary");
    const count = element("span");
    count.dir = "ltr";
    count.setAttribute("role", "status");
    const undo = element("button", "", "undo");
    labelButton(undo, "Undo completion", "undo");
    undo.hidden = true;
    const toggle = element("button", "", "toggle");
    const caption = element("span");
    toggle.append(caption, icon("m6 9 6 6 6-6"));
    summary.append(count, undo, toggle);
    const progress = element("progress");
    progress.setAttribute("aria-label", "Tasks completed");
    const list = element("div");
    list.setAttribute("role", "list");
    const blank = element("div", "", "blank");
    blank.dir = "auto";
    const sheet = icon(
        "M8 40Q3 25 22 15Q43 3 60 10T88 38Q94 57 73 65Q48 77 33 65T8 40",
        "M32 12h32q5 0 5 5v41q0 5-5 5H32q-5 0-5-5V17q0-5 5-5Z",
        "m35 27 3 3 6-7m-9 16 3 3 6-7m5-8h12m-12 12h12M36 52h19",
        "M76 10q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8ZM17 41q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6Z"
    );
    sheet.setAttribute("viewBox", "0 0 96 76");
    const prompt = element("strong");
    const tip = element("small", "Pin a task to repeat it daily.");
    blank.append(sheet, prompt, tip);
    const form = element("form");
    const input = element("input");
    input.placeholder = "Add a task…";
    input.setAttribute("aria-label", "Task title");
    input.dir = "auto";
    const submit = element("button", "", "submit");
    labelButton(submit, "Add");
    const cancel = element("button");
    labelButton(cancel, "Cancel");
    cancel.type = "button";
    cancel.hidden = true;
    form.append(input, submit, cancel);
    const error = element("span", "", "muted");
    error.setAttribute("role", "alert");
    error.hidden = true;
    panel.append(summary, progress, list, blank, form, error);
    root.append(style, panel);

    let entries = [];
    let expanded = false;
    let editing = null;
    let completed = null;
    const number = new Intl.NumberFormat(locale);

    function stopEditing() {
        editing = null;
        input.value = "";
        labelButton(submit, "Add");
        cancel.hidden = true;
    }

    function render(items) {
        entries = items;
        const pending = items.filter(([, task]) => task.status !== "completed");
        const done = items.length - pending.length;
        if (!items.length) expanded = false;
        if (editing && !items.some(([key]) => key === editing)) stopEditing();
        if (!items.some(([key, task]) => key === completed && task.status === "completed")) completed = null;
        undo.hidden = completed === null;
        count.replaceChildren(element("strong", number.format(pending.length) + " left"), " · " + number.format(done) + " done");
        summary.hidden = progress.hidden = !items.length;
        progress.max = items.length || 1;
        progress.value = done;
        progress.style.setProperty("--step", 100 / (items.length > 1 && items.length <= 12 ? items.length : 1) + "%");
        caption.textContent = expanded ? "Show less" : "All tasks";
        toggle.title = caption.textContent;
        toggle.setAttribute("aria-label", caption.textContent);
        toggle.setAttribute("aria-expanded", expanded);
        const rows = (expanded ? items : pending.slice(0, 3)).map(([key, task]) => {
            const row = element("div");
            row.dataset.key = key;
            row.setAttribute("role", "listitem");
            const label = element("label");
            const checkbox = element("input");
            checkbox.type = "checkbox";
            checkbox.checked = task.status === "completed";
            const text = element("span", task.title);
            text.dir = "auto";
            label.append(checkbox, text);
            row.append(label);
            function action(name, caption) {
                const button = element("button");
                button.dataset.action = name;
                labelButton(button, caption + " " + task.title, name);
                row.append(button);
                return button;
            }
            const pin = action("pin", task.pinned ? "Unpin" : "Pin");
            pin.setAttribute("aria-pressed", !!task.pinned);
            pin.title = "Pinned tasks reset to pending each day";
            if (expanded) {
                action("edit", "Edit");
                action("remove", "Delete");
            }
            return row;
        });
        list.hidden = !rows.length;
        blank.hidden = !!rows.length;
        prompt.textContent = items.length ? "All tasks complete" : "What’s on your list?";
        tip.hidden = !!items.length;
        list.replaceChildren(...rows);
    }

    function save(success) {
        error.hidden = success;
        error.textContent = success ? "" : "Couldn’t save tasks. Try again.";
        if (!success) render(entries);
        return success;
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        const title = input.value.trim();
        if (title && save(editing ? todos.update(editing, { title }) : todos.add(title))) stopEditing();
        input.focus();
    }, { signal });
    cancel.addEventListener("click", () => {
        stopEditing();
        input.focus();
    }, { signal });
    input.addEventListener("keydown", event => {
        if (event.key === "Escape" && editing) stopEditing();
    }, { signal });
    toggle.addEventListener("click", () => {
        expanded = !expanded;
        render(entries);
    }, { signal });
    list.addEventListener("click", event => {
        const target = event.target.closest("input,button");
        if (!target) return;
        const row = target.closest("[data-key]");
        const key = row.dataset.key;
        const task = entries.find(([id]) => id === key)[1];
        const index = Array.from(list.children).indexOf(row);
        const action = target.dataset.action;
        if (action === "edit") {
            editing = key;
            input.value = task.title;
            labelButton(submit, "Save");
            cancel.hidden = false;
            input.focus();
            input.select();
            return;
        }
        if (action === "remove") {
            save(todos.remove(key));
        } else if (action === "pin") {
            save(todos.update(key, { pinned: !task.pinned }));
        } else {
            completed = target.checked ? key : null;
            save(todos.update(key, { status: target.checked ? "completed" : "pending" }));
        }
        const next = list.children[Math.min(index, list.children.length - 1)];
        const selector = action === "pin" ? '[data-action="pin"]' : "input";
        (next?.querySelector(selector) || input).focus({ preventScroll: true });
    }, { signal });
    undo.addEventListener("click", () => {
        if (completed && save(todos.update(completed, { status: "pending" }))) input.focus();
    }, { signal });
    todos.subscribe(render, signal);
}
