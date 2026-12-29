export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const stages = ["To do", "In progress", "Done"];
    const number = new Intl.NumberFormat(locale);

    function make(tag, text, className) {
        const node = doc.createElement(tag);
        if (text) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function load() {
        const data = read();
        return Array.isArray(data?.cards) ? data.cards.filter(card =>
            typeof card?.id === "string" && typeof card.title === "string" && stages.includes(card.stage)) : [];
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

    const stageIcons = [
        "M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18Z",
        "M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18Zm0 4v5l3 2",
        "M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18ZM8 12l3 3 5-6"
    ];
    const style = make("style", `
        .kanban {
            --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
            --tone: color-mix(in srgb, var(--accent) 80%, var(--ink));
            container-type: inline-size; min-height: 100%; display: flex; flex-direction: column; gap: 10px;
            line-height: 1.4; color: var(--ink); overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
        }
        .kanban svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.85;
            stroke-linecap: round; stroke-linejoin: round; pointer-events: none; flex: none }
        .kanban button { display: inline-flex; align-items: center; justify-content: center; padding: 0;
            border: 0; border-radius: 22px; background: transparent; color: var(--tone);
            min-width: 32px; min-height: 32px; cursor: pointer }
        .kanban button:hover, .kanban .undo { background: var(--tint) }
        .kanban :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px }
        .kanban form, .kanban .summary, .kanban .controls, .kanban header { display: flex; align-items: center }
        .kanban form { padding: 4px; gap: 3px; border-radius: 24px; background: var(--tint) }
        .kanban form input { flex: 1; min-width: 0; border: 0; padding: 6px 10px; background: transparent; color: inherit }
        .kanban form input::placeholder { color: inherit; opacity: .74 }
        .kanban form:focus-within { box-shadow: inset 0 0 0 2px var(--tone) }
        .kanban form input:focus-visible { outline: none }
        .kanban form .submit { min-width: 36px; min-height: 36px; background: var(--tone); color: var(--surface) }
        .kanban form .submit:hover { background: var(--ink) }
        .kanban form .submit:focus-visible { outline-color: var(--surface); outline-offset: -4px }
        .kanban .undo { align-self: start; padding-inline: 14px; font-size: .9em }
        .kanban .blank { margin-block-start: auto; display: grid; justify-items: center; text-align: center;
            gap: 3px; padding-block: 8px }
        .kanban .blank:not([hidden]) + form { margin-block-end: auto }
        .kanban .blank svg { width: clamp(96px, 46cqi, 164px); height: auto; margin-bottom: 6px; color: var(--tone) }
        .kanban:dir(rtl) .blank svg { transform: scaleX(-1) }
        .kanban .blank path:first-child { fill: var(--tint); stroke: none }
        .kanban .blank path:nth-child(2) { fill: var(--surface) }
        .kanban .blank path:last-child { fill: var(--tone) }
        .kanban .blank strong { font-size: 1.08em; letter-spacing: -.02em }
        .kanban .summary { gap: 10px; font-weight: 600; font-size: .88em }
        .kanban .track { flex: 1; height: 7px; border-radius: 10px; background: var(--tint); overflow: hidden }
        .kanban .track span { display: block; height: 100%; border-radius: inherit; background: var(--accent) }
        .kanban-board { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px }
        .kanban-board section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px;
            align-content: start; border-radius: 18px; padding: 8px; background: var(--tint) }
        .kanban-board header { padding-inline: 3px; gap: 6px; font-size: .92em }
        .kanban-board header svg { color: var(--tone) }
        .kanban-board header strong { flex: 1; min-width: 0 }
        .kanban-board header span { border-radius: 14px; padding: 3px 6px; background: var(--surface);
            min-width: 24px; text-align: center; font-size: .9em; font-weight: 600 }
        .kanban-board section[data-over] { outline: 2px dashed var(--tone); outline-offset: -2px;
            background: color-mix(in srgb, var(--accent) 18%, var(--surface)) }
        .kanban-board article { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 7px;
            min-width: 0; border-radius: 13px; background: var(--surface); cursor: grab }
        .kanban-board article:active { cursor: grabbing }
        .kanban .card-title { color: var(--ink); justify-content: start; gap: 4px; text-align: start;
            overflow-wrap: anywhere; border-radius: 7px; padding: 3px; font-size: .96em }
        .kanban .card-title svg { stroke-width: 3.5; width: 13px; height: 17px; color: var(--tone) }
        .kanban .card-title:hover { text-decoration: underline; text-underline-offset: 3px }
        .kanban .controls { gap: 4px }
        .kanban .move { position: relative; flex: 1; min-width: 0 }
        .kanban .move svg { position: absolute; width: 16px; inset-inline-end: 3px; top: 50%; transform: translateY(-50%) }
        .kanban select { appearance: none; width: 100%; min-width: 0; min-height: 32px; font-size: .86em;
            padding: 4px; padding-inline: 9px 18px; background: var(--tint); color: var(--ink);
            cursor: pointer; border-radius: 18px; border: 0 }
        .kanban select:hover { background: color-mix(in srgb, var(--accent) 19%, var(--surface)) }
        @container (min-width: 465px) {
            .kanban-board { grid-template-columns: repeat(3, minmax(0, 1fr)) }
            .kanban-board section { min-height: 152px }
            .kanban-board article { padding: 6px }
        }
        @container (min-width: 465px) and (max-width: 539px) {
            .kanban-board section { padding: 6px }
            .kanban-board header { gap: 4px; font-size: .85em }
            .kanban select { font-size: .81em; padding-inline-start: 6px }
            .kanban .controls { gap: 1px }
        }
        @media (forced-colors: active) {
            .kanban form, .kanban-board section, .kanban select { border: 1px solid }
            .kanban .track span { background: Highlight }
        }
    `);
    const panel = make("div", "", "kanban");
    const blank = make("div", "", "blank");
    blank.dir = "auto";
    const sketch = icon(
        "M5 42Q0 23 24 17T58 7Q88 4 104 20T109 52Q94 69 66 66T27 67Q6 64 5 42Z",
        "M14 22h23v36H14zM47 15h23v36H47zM80 22h23v36H80z",
        "M19 29h13m-13 6h9m24-13h13m-13 6h8m25 11 5 5 8-10",
        "M25 46h8v6h-8ZM51 35h15v10H51ZM92 5q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6Z"
    );
    sketch.setAttribute("viewBox", "0 0 116 76");
    blank.append(sketch, make("strong", "Start with a card"), make("small", "Move it from To do to Done."));
    const form = make("form");
    const input = make("input");
    input.placeholder = "New card…";
    input.setAttribute("aria-label", "Card title");
    input.dir = "auto";
    const submit = make("button", "", "submit");
    function setEditing(value) {
        submit.title = value ? "Save" : "Add";
        submit.setAttribute("aria-label", submit.title);
        submit.replaceChildren(icon(value ? "m5 12 4.5 4.5L19 7" : "M5 12h14M12 5v14"));
        cancel.hidden = !value;
    }
    const cancel = make("button");
    cancel.append(icon("m6 6 12 12M18 6 6 18"));
    cancel.type = "button";
    cancel.title = "Cancel";
    cancel.setAttribute("aria-label", "Cancel");
    setEditing(false);
    form.append(input, submit, cancel);
    const summary = make("div", "", "summary");
    const count = make("bdi");
    const track = make("div", "", "track");
    const fill = make("span");
    track.append(fill);
    summary.append(count, track);
    const board = make("div", "", "kanban-board");
    const status = make("small", "", "muted");
    status.setAttribute("role", "status");
    status.hidden = true;
    const undo = make("button", "Undo delete", "undo");
    undo.hidden = true;
    panel.append(blank, form, status, summary, board, undo);
    root.append(style, panel);
    let editing = null;
    let deleted;
    let dragged;

    function render(cards) {
        blank.hidden = !!cards.length;
        board.hidden = summary.hidden = !cards.length;
        const done = cards.filter(card => card.stage === stages[2]).length;
        count.textContent = number.format(done) + " of " + number.format(cards.length) + " done";
        fill.style.width = 100 * done / (cards.length || 1) + "%";
        board.replaceChildren();
        for (const [index, stage] of stages.entries()) {
            const column = make("section");
            column.dataset.stage = stage;
            column.setAttribute("aria-label", stage);
            const items = cards.filter(card => card.stage === stage);
            const heading = make("header");
            heading.append(icon(stageIcons[index]), make("strong", stage), make("span", number.format(items.length)));
            column.append(heading);
            for (const card of items) {
                const article = make("article");
                article.draggable = true;
                article.dataset.card = card.id;
                const title = make("button", "", "card-title");
                title.append(icon("M7 4h.1M7 12h.1M7 20h.1M17 4h.1M17 12h.1M17 20h.1"), make("bdi", card.title));
                title.setAttribute("aria-label", "Edit " + card.title);
                title.title = "Click to edit or drag to another column";
                const controls = make("div", "", "controls");
                const move = make("div", "", "move");
                const select = make("select");
                select.setAttribute("aria-label", "Move " + card.title);
                for (const name of stages) {
                    const option = make("option", name);
                    option.selected = name === stage;
                    select.append(option);
                }
                move.append(select, icon("m6 9 6 6 6-6"));
                const remove = make("button");
                remove.append(icon("M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"));
                remove.title = "Delete card";
                remove.dataset.remove = "";
                remove.setAttribute("aria-label", "Delete " + card.title);
                controls.append(move, remove);
                article.append(title, controls);
                column.append(article);
            }
            board.append(column);
        }
    }

    function commit(cards, message = "") {
        const saved = write({ cards });
        status.textContent = saved ? message : "Couldn’t save this board. Try again.";
        status.hidden = !status.textContent;
        render(saved ? cards : load());
        return saved;
    }

    function reset() {
        editing = null;
        setEditing(false);
        input.value = "";
        input.focus();
    }

    function move(id, stage) {
        const cards = load();
        const card = cards.find(item => item.id === id);
        if (!card || card.stage === stage) return;
        card.stage = stage;
        commit(cards, "Moved to " + stage);
        const article = Array.from(board.querySelectorAll("article")).find(node => node.dataset.card === id);
        article?.querySelector("select").focus();
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        const title = input.value.trim();
        if (!title) return;
        const cards = load();
        const card = cards.find(item => item.id === editing);
        if (card) card.title = title;
        else cards.push({ id: doc.defaultView.crypto.randomUUID(), title, stage: stages[0] });
        if (commit(cards)) reset();
    }, { signal });
    cancel.addEventListener("click", reset, { signal });
    input.addEventListener("keydown", event => {
        if (event.key === "Escape" && editing) reset();
    }, { signal });
    board.addEventListener("click", event => {
        const action = event.target.closest("button");
        if (!action) return;
        const id = event.target.closest("article").dataset.card;
        const cards = load();
        const card = cards.find(item => item.id === id);
        if (!card) return render(cards);
        if (action.hasAttribute("data-remove")) {
            if (!commit(cards.filter(item => item.id !== id))) return;
            if (editing === id) reset();
            deleted = card;
            undo.hidden = false;
            undo.focus();
        } else {
            editing = id;
            input.value = card.title;
            input.focus();
            input.select();
            setEditing(true);
        }
    }, { signal });
    undo.addEventListener("click", () => {
        if (deleted && commit([...load(), deleted])) {
            deleted = null;
            undo.hidden = true;
            input.focus();
        }
    }, { signal });
    board.addEventListener("change", event => {
        move(event.target.closest("article").dataset.card, event.target.value);
    }, { signal });

    // Only drags that start on this board can move cards. The select offers
    // the same action with a keyboard or touch screen.
    board.addEventListener("dragstart", event => {
        dragged = event.target.closest("article")?.dataset.card;
        if (!dragged) return;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", dragged);
    }, { signal });
    board.addEventListener("dragover", event => {
        const column = event.target.closest("section");
        if (!dragged || !column) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        column.setAttribute("data-over", "");
    }, { signal });
    board.addEventListener("dragleave", event => {
        const column = event.target.closest("section");
        if (!column?.contains(event.relatedTarget)) column?.removeAttribute("data-over");
    }, { signal });
    function endDrag() {
        dragged = null;
        for (const column of board.children) column.removeAttribute("data-over");
    }
    board.addEventListener("dragend", endDrag, { signal });
    board.addEventListener("drop", event => {
        const column = event.target.closest("section");
        if (!dragged || !column) return;
        event.preventDefault();
        move(dragged, column.dataset.stage);
        endDrag();
    }, { signal });
    render(load());
}
