export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const create = tag => doc.createElement(tag);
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

    const style = create("style");
    style.textContent = `
        .notes {
            --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
            --tone: color-mix(in srgb, var(--accent) 80%, var(--ink));
            display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr auto;
            height: 100%; gap: 8px; container-type: inline-size; color: var(--ink); line-height: 1.4;
        }
        .notes svg { flex: none; pointer-events: none; width: 19px; height: 19px; fill: none;
            stroke: currentColor; stroke-width: 1.85; stroke-linecap: round; stroke-linejoin: round }
        .notes .toolbar, .notes .actions, .notes .picker, .notes .query {
            display: flex; align-items: center; gap: 6px }
        .notes .picker { position: relative; flex: 1; min-width: 0 }
        .notes .picker svg { color: var(--tone); position: absolute; inset-inline-start: 6px }
        .notes select { width: 100%; min-width: 0; height: 38px; font-size: .94em; color: inherit;
            padding: 0; padding-inline-start: 30px; background: transparent; border: 0;
            text-overflow: ellipsis; cursor: pointer }
        .notes select:hover { background: var(--tint) }
        .notes option { background: var(--surface); color: var(--ink) }
        .notes button { display: inline-flex; padding: 0; gap: 4px; align-items: center; justify-content: center;
            min-width: 34px; min-height: 34px; border: 0; border-radius: 22px; background: transparent;
            color: var(--tone); font-size: .9em; cursor: pointer }
        .notes button:disabled { cursor: default; opacity: .45 }
        .notes button:enabled:hover, .notes button[aria-pressed=true] { background: var(--tint) }
        .notes button[aria-pressed=true] svg { fill: currentColor }
        .notes .toolbar .new { padding-inline: 10px 14px; min-height: 38px; font-weight: 600;
            color: var(--surface); background: var(--tone) }
        .notes .toolbar .new:hover { background: var(--ink) }
        .notes .finder { grid-row: 1 / -1; display: grid; gap: 6px; min-height: 190px;
            grid-template: auto auto minmax(0, 1fr) / minmax(0, 1fr) }
        .notes .query { gap: 0; background: var(--tint); border-radius: 20px; padding: 2px }
        .notes .query button:enabled:hover { background: var(--surface) }
        .notes .query:dir(rtl) button:first-child svg { transform: scaleX(-1) }
        .notes .query input { flex: 1; min-width: 0; padding: 5px; border: 0; background: transparent;
            color: inherit; font-size: max(1em, 16px) }
        .notes .query input::-webkit-search-cancel-button { display: none }
        .notes .finder > small { margin-inline: 10px }
        .notes .results { overflow: auto; overscroll-behavior: contain; scrollbar-width: thin }
        .notes .results button { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px;
            width: 100%; min-height: 42px; padding: 7px 10px; border-radius: 12px;
            color: inherit; text-align: start; font-size: .94em }
        .notes .results button[aria-current] { color: var(--tone); background: var(--tint) }
        .notes .results :is(strong, small) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
        .notes .paper { display: grid; grid-template-columns: minmax(0, 1fr); position: relative }
        .notes textarea { display: block; min-width: 0; width: 100%; min-height: 112px; resize: vertical;
            padding: .7em .9em; line-height: 1.8; border: 0; border-radius: 18px; color: inherit;
            background: linear-gradient(transparent calc(100% - 1px),
                color-mix(in srgb, var(--accent) 12%, transparent) 0) 0 .7em / 100% 1.8em local var(--tint);
            scrollbar-width: thin; caret-color: var(--tone) }
        .notes textarea::placeholder { opacity: .75; color: inherit }
        .notes .paper svg { position: absolute; inset-inline-end: 10%; bottom: 12%;
            height: auto; width: clamp(64px, 34cqi, 132px); max-height: 54%; color: var(--tone) }
        .notes .paper path:first-child { stroke: none; fill: var(--surface) }
        .notes .paper path:last-child { fill: var(--tone) }
        .notes textarea:not(:placeholder-shown) + svg, .notes textarea:focus + svg { display: none }
        .notes .actions { gap: 3px; flex-wrap: wrap }
        .notes [role=status] { flex: 1; min-width: 0; overflow-wrap: anywhere; line-height: 1.4 }
        .notes [aria-pressed] { margin-inline-start: auto }
        .notes .recovery:dir(rtl) svg { transform: scaleX(-1) }
        .notes .recovery { background: var(--tint); padding-inline: 10px }
        .notes .recovery:enabled:hover { background: color-mix(in srgb, var(--accent) 20%, var(--surface)) }
        .notes :focus-visible { outline: 2px solid var(--tone); outline-offset: -2px }
        .notes .toolbar .new:focus-visible { outline: 2px solid var(--surface); outline-offset: -4px }
        .notes [hidden] { display: none }
        @container (max-width: 340px) {
            .notes .actions:has(.recovery:not([hidden])) [role=status] { flex-basis: 100% }
        }
        @container (max-width: 240px) {
            .notes .recovery { padding-inline: 6px }
            .notes .recovery svg { display: none }
        }
        @container (max-width: 264px) {
            .notes .toolbar .new { min-width: 38px; padding: 0 }
            .notes .toolbar span { display: none }
        }
        @container (max-width: 212px) {
            .notes .picker svg { display: none }
            .notes select { padding-inline-start: 4px }
            .notes .actions { column-gap: 2px }
            .notes .recovery { padding-inline: 2px; font-size: .84em }
        }
        @container (min-width: 360px) {
            .notes textarea { font-size: 1.12em; padding-inline: 1.2em }
            .notes .actions { gap: 10px }
        }
    `;
    const panel = create("div");
    panel.className = "notes";
    const toolbar = create("div");
    toolbar.className = "toolbar";
    const choice = create("div");
    choice.className = "picker";
    const picker = create("select");
    picker.setAttribute("aria-label", "Choose note");
    choice.append(icon("M5 3h14a1 1 0 0 1 1 1v10l-7 7H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM13 21v-7h7M8 8h8m-8 4h3"), picker);
    const paper = create("div");
    paper.className = "paper";
    const editor = create("textarea");
    editor.setAttribute("aria-label", "Note text");
    editor.placeholder = "Write a note…";
    editor.dir = "auto";
    editor.rows = 3;
    editor.maxLength = 20000;
    const pencil = icon(
        "M10 30Q20 8 48 10T86 30Q98 47 70 52T20 55Q1 52 10 30Z",
        "M5 45Q28 25 24 44T41 48M47 46l3-11L75 10q3-3 6 0l3 3q3 3 0 6L59 43ZM50 35l9 8m11-28 9 9",
        "M47 46l1-5 4 4ZM32 8q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z"
    );
    pencil.setAttribute("viewBox", "0 0 96 64");
    paper.append(editor, pencil);
    const actions = create("div");
    actions.className = "actions";
    const status = create("small");
    status.dir = "auto";
    status.setAttribute("role", "status");

    function button(label, path, handler) {
        const button = create("button");
        button.type = "button";
        button.title = label;
        button.setAttribute("aria-label", label);
        button.append(icon(path));
        button.addEventListener("click", handler, { signal });
        return button;
    }

    const blank = () => ({ id: doc.defaultView.crypto.randomUUID(), text: "", pinned: false });
    function load() {
        const data = read();
        const notes = Array.isArray(data?.notes) ? data.notes.filter(note =>
            typeof note?.id === "string" && typeof note.text === "string") : [];
        return { notes, active: data?.active };
    }

    const initial = load();
    let notes = initial.notes;
    let current = notes.find(note => note.id === initial.active) || notes[0] || blank();
    let deleted;
    const limit = new Intl.NumberFormat(locale).format(editor.maxLength);

    function orderedNotes() {
        const choices = notes.slice();
        if (!choices.includes(current)) choices.unshift(current);
        return choices.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
    }

    const titleOf = text => text.trim().split("\n", 1)[0].slice(0, 60) || "Untitled note";
    const pinMark = note => note.pinned ? "★ " : "";

    function refreshPicker() {
        picker.replaceChildren(...orderedNotes().map(note => {
            const option = create("option");
            option.value = note.id;
            option.textContent = pinMark(note) + titleOf(note.text);
            return option;
        }));
        picker.value = current.id;
        pin.title = current.pinned ? "Unpin" : "Pin";
        pin.setAttribute("aria-label", pin.title);
        pin.setAttribute("aria-pressed", !!current.pinned);
        remove.disabled = !notes.includes(current);
        undo.hidden = !deleted;
    }

    function select(note) {
        current = note;
        editor.value = current.text;
        download.disabled = !editor.value;
        refreshPicker();
        retry.hidden = true;
        status.textContent = notes.includes(current) ? "Saved locally" : "Autosaves locally";
    }

    function commit(next, active) {
        if (!write({ notes: next, active: active.id })) {
            status.textContent = "Couldn’t save. Your edits are still here.";
            retry.hidden = editor.value === current.text;
            return false;
        }
        notes = next;
        current = active;
        retry.hidden = true;
        refreshPicker();
        return true;
    }

    // Synchronous autosave also covers a tab closing immediately after typing.
    // A second tab editing the same text keeps its version as a separate note.
    function save(pinned = current.pinned) {
        const next = load().notes;
        const index = next.findIndex(note => note.id === current.id);
        const conflict = notes.includes(current) && (index < 0 || next[index].text !== current.text);
        const note = { ...(conflict ? blank() : current), text: editor.value, pinned };
        if (index < 0 || conflict) next.unshift(note);
        else next[index] = note;
        if (!commit(next, note)) return false;
        status.textContent = conflict ? "Saved a copy after an edit in another tab" :
            note.text.length === editor.maxLength ? "Saved · " + limit + " character limit reached" : "Saved locally";
        return true;
    }

    const flush = () => editor.value === current.text || save();
    function switchTo(id) {
        if (id === current.id) return;
        if (flush()) select(notes.find(note => note.id === id) || current);
        else picker.value = current.id;
    }

    const add = button("New note", "M5 12h14M12 5v14", () => {
        if (!flush()) return;
        select(blank());
        editor.focus();
    });
    const label = create("span");
    label.textContent = "New";
    add.className = "new";
    add.append(label);
    const download = button("Download note as text", "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5", () => {
        // Export the draft even if storage is full. Never send note text off-device.
        const file = new Blob([editor.value], { type: "text/plain;charset=utf-8" });
        const link = create("a");
        link.download = "Note - " + titleOf(editor.value).replace(/[\\/:*?"<>|\x00-\x1f]/g, "-") + ".txt";
        link.href = URL.createObjectURL(file);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    const pin = button("Pin", "M8 4h8l-1 7 3 3v1H6v-1l3-3zM12 15v6", () => save(!current.pinned));
    const remove = button("Delete", "M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6", () => {
        if (!flush()) return;
        const latest = load().notes;
        const saved = latest.find(note => note.id === current.id);
        if (!saved || saved.text !== current.text) {
            notes = latest;
            select(saved || latest[0] || blank());
            status.textContent = saved ? "Changed in another tab. Review before deleting." : "Deleted in another tab.";
            return;
        }
        const next = latest.filter(note => note.id !== current.id);
        const previous = current;
        const active = next[0] || blank();
        if (!commit(next, active)) return;
        deleted = previous;
        select(active);
        status.textContent = "Note deleted";
        undo.focus();
    });
    const undo = button("Undo delete", "M3 10h11a7 7 0 0 1 7 7v1M8 5l-5 5 5 5", () => {
        if (!deleted || !flush()) return;
        const restored = { ...deleted, id: doc.defaultView.crypto.randomUUID() };
        if (!commit([restored, ...load().notes], restored)) return;
        deleted = null;
        select(restored);
        editor.focus();
    });
    const retry = button("Retry save", "M4 11a8 8 0 1 1 2 6M4 5v6h6", () => save());
    undo.className = retry.className = "recovery";
    undo.append("Undo");
    retry.append("Retry");
    picker.addEventListener("change", () => switchTo(picker.value), { signal });
    editor.addEventListener("input", () => {
        download.disabled = !editor.value;
        save();
    }, { signal });

    const finder = create("div");
    finder.className = "finder";
    finder.hidden = true;
    const query = create("div");
    query.className = "query";
    const search = create("input");
    search.type = "search";
    search.placeholder = "Search notes";
    search.setAttribute("aria-label", "Search notes");
    search.autocomplete = "off";
    search.spellcheck = false;
    search.dir = "auto";
    const count = create("small");
    count.setAttribute("aria-live", "polite");
    const results = create("div");
    results.className = "results";

    function renderResults() {
        const term = search.value.trim().toLocaleLowerCase(locale);
        clear.hidden = !search.value;
        const items = [];
        for (const note of orderedNotes()) {
            const text = (note === current ? editor.value : note.text).trim();
            if (!text && note === current && !notes.includes(note)) continue;
            const match = term ? text.toLocaleLowerCase(locale).indexOf(term) : 0;
            if (match < 0) continue;
            const item = create("button");
            item.type = "button";
            item.value = note.id;
            if (note === current) item.setAttribute("aria-current", "true");
            const heading = titleOf(text);
            const title = create("strong");
            title.dir = "auto";
            title.textContent = pinMark(note) + heading;
            item.append(title);
            // Preview the matching line, or the first body line for a title match.
            const line = Math.max(heading.length, text.lastIndexOf("\n", match) + 1);
            const start = Math.max(line, match - 12);
            const snippet = text.slice(start, start + 120).trim().split("\n", 1)[0];
            if (snippet) {
                const preview = create("small");
                preview.dir = "auto";
                preview.textContent = (start > line ? "…" : "") + snippet;
                item.append(preview);
            }
            items.push(item);
        }
        results.replaceChildren(...items);
        results.scrollTop = 0;
        count.textContent = items.length ? items.length + (items.length === 1 ? " note" : " notes") :
            term ? "No matching notes" : "No notes yet";
    }

    function showSearch(open) {
        finder.hidden = !open;
        toolbar.hidden = paper.hidden = actions.hidden = open;
        if (open) {
            renderResults();
            search.focus();
            search.select();
        } else {
            search.value = "";
            results.replaceChildren();
            editor.focus();
        }
    }

    const find = button("Search notes", "M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
        () => showSearch(true));
    find.title += " (Ctrl/⌘ + F)";
    find.setAttribute("aria-keyshortcuts", "Control+f Meta+f");
    const back = button("Close search", "M20 12H4m7-7-7 7 7 7", () => showSearch(false));
    const clear = button("Clear search", "M6 6l12 12M18 6 6 18", () => {
        search.value = "";
        renderResults();
        search.focus();
    });
    search.addEventListener("input", renderResults, { signal });
    results.addEventListener("click", event => {
        const item = event.target.closest("button");
        if (!item) return;
        switchTo(item.value);
        showSearch(false);
    }, { signal });
    panel.addEventListener("keydown", event => {
        if (event.isComposing || event.defaultPrevented || event.altKey || event.shiftKey) return;
        if (event.ctrlKey || event.metaKey) {
            if (event.key.toLowerCase() !== "f") return;
            event.preventDefault();
            showSearch(true);
        } else if (!finder.hidden && event.key === "Escape") {
            event.preventDefault();
            showSearch(false);
        } else if (event.target === search && event.key === "Enter") {
            event.preventDefault();
            results.firstElementChild?.click();
        } else if ((event.target === search || results.contains(event.target)) &&
            (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            const down = event.key === "ArrowDown";
            const next = event.target === search ? (down ? results.firstElementChild : results.lastElementChild) :
                (down ? event.target.nextElementSibling : event.target.previousElementSibling);
            (next || search).focus();
        }
    }, { signal });

    query.append(back, search, clear);
    finder.append(query, count, results);
    toolbar.append(choice, find, add);
    actions.append(status, undo, retry, download, pin, remove);
    panel.append(toolbar, paper, actions, finder);
    root.append(style, panel);
    select(current);
}
