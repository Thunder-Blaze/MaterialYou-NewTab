const styles = `
    .snippets {
        container-type: size;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 246px;
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --border: 1px solid var(--line, var(--outline));
    }
    .snippet-library, .snippet-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: clamp(7px, 2.5cqh, 14px);
    }
    .snippets [hidden] { display: none; }
    .snippets :is(select, button) {
        border: 0;
        background: var(--tint);
        padding: 0 10px;
        height: clamp(36px, 8cqh, 44px);
        border-radius: 24px;
        font: 600 .86rem/1 system-ui, sans-serif;
        white-space: nowrap;
        cursor: pointer;
    }
    .snippets select { flex: 1; text-overflow: ellipsis; }
    .snippets option { background: var(--surface); color: var(--ink); }
    .snippets .new { display: flex; align-items: center; gap: 4px; }
    .snippets .new::before { content: "+"; font-size: 1.25rem; font-weight: 400; }
    .snippet-sheet {
        position: relative;
        flex: 1 1 0;
        min-height: 88px;
        display: grid;
        grid-template-rows: auto minmax(0, 1fr);
        background: var(--tint);
        border-radius: 18px;
        margin-bottom: clamp(7px, 2.5cqh, 14px);
    }
    .snippet-prompt { display: none; pointer-events: none; }
    @container (height >= 340px) {
        .snippet-sheet textarea:placeholder-shown:not(:focus)::placeholder { opacity: 0; }
        .snippet-sheet textarea:placeholder-shown:not(:focus) + .snippet-prompt {
            position: absolute;
            inset: 40px 0 0;
            display: grid;
            place-content: center;
            justify-items: center;
            row-gap: 20px;
            font: 600 .95rem/1.4 system-ui, sans-serif;
        }
        .snippet-prompt::before {
            content: "</>";
            grid-area: 1 / 1;
            direction: ltr;
            display: grid;
            place-items: center;
            width: 75px;
            height: 85px;
            background: var(--surface);
            border-radius: 14px;
            box-shadow: -7px 6px 0 color-mix(in srgb, var(--accent) 32%, var(--surface));
            transform: rotate(-6deg);
            font: 600 24px/1 ui-monospace, Consolas, monospace;
        }
        .snippet-prompt::after {
            content: "";
            grid-area: 1 / 1;
            width: 13px;
            height: 20px;
            transform: translate(17px, -2px) rotate(-6deg);
            background: var(--accent);
            clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 70%, 0 100%);
        }
    }
    .snippet-sheet input, .snippet-sheet textarea {
        width: 100%;
        border: 0;
        border-radius: 16px 16px 0 0;
        padding: 10px 12px;
        background: transparent;
        font: 600 1rem/1.2 system-ui, sans-serif;
    }
    .snippet-sheet input { border-bottom: var(--border); }
    .snippet-sheet textarea {
        height: 100%;
        min-height: 0;
        font: 14px/1.5 ui-monospace, Consolas, monospace;
        border-radius: 0 0 16px 16px;
        resize: vertical;
        tab-size: 4;
        scrollbar-width: thin;
    }
    .snippet-sheet ::placeholder { color: color-mix(in srgb, currentColor 68%, transparent); opacity: 1; }
    @media (pointer: coarse) { .snippet-sheet textarea { font-size: 16px; } }
    .snippet-sheet [aria-invalid] { box-shadow: inset 0 0 0 2px var(--ink); }
    .snippet-actions button { flex: 1; }
    .snippet-actions .primary { background: var(--ink); color: var(--surface); }
    .snippet-actions .secondary { background: transparent; border: var(--border); flex: 0 0 auto; }
    .snippet-actions .remove {
        display: grid;
        place-items: center;
        aspect-ratio: 1;
        padding: 0;
        flex: none;
        background: transparent;
        border: var(--border);
    }
    .snippet-actions svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
    .snippets button:enabled:is(:hover,:focus-visible) { box-shadow: inset 0 0 0 2px currentColor; }
    .snippets button:enabled:active { border-radius: 12px; }
    .snippet-status {
        display: flex;
        align-items: baseline;
        gap: 7px;
        padding-inline: 4px;
        font-size: .8rem;
        line-height: 1.3;
    }
    .snippet-status::before {
        content: "";
        flex: none;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--accent);
    }
    .snippet-status.pending::before { background: var(--ink); border-radius: 1px; transform: rotate(45deg); }
    @container (width < 260px) {
        .snippet-actions button { padding-inline: 7px; font-size: .81rem; }
        .snippet-actions .remove { padding: 0; }
    }
`;

export function mount({ root, signal, read, write }) {
    if (signal.aborted) return;
    const saved = read();
    let snippets = Array.isArray(saved?.snippets) ? saved.snippets.filter(item =>
        typeof item?.title === "string" && typeof item.code === "string"
    ) : [];
    let index = -1;
    let confirming = false;

    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "snippets";
    const library = document.createElement("div");
    library.className = "snippet-library";
    const picker = document.createElement("select");
    picker.setAttribute("aria-label", "Saved snippets");
    library.append(picker);
    const sheet = document.createElement("div");
    sheet.className = "snippet-sheet";
    const title = document.createElement("input");
    title.setAttribute("aria-label", "Snippet title");
    title.placeholder = "Snippet title";
    title.autocomplete = "off";
    title.dir = "auto";
    title.enterKeyHint = "next";
    const code = document.createElement("textarea");
    code.setAttribute("aria-label", "Code");
    code.placeholder = "Paste or type code";
    code.dir = "ltr";
    code.rows = 6;
    code.spellcheck = false;
    code.autocomplete = "off";
    code.autocapitalize = "off";
    code.setAttribute("autocorrect", "off");
    const prompt = document.createElement("div");
    prompt.className = "snippet-prompt";
    prompt.setAttribute("aria-hidden", "true");
    prompt.textContent = code.placeholder;
    sheet.append(title, code, prompt);
    const actions = document.createElement("div");
    actions.className = "snippet-actions";
    const status = document.createElement("span");
    status.className = "snippet-status";
    status.dir = "auto";
    status.setAttribute("role", "status");
    panel.append(library, sheet, actions, status);
    root.append(style, panel);

    const trash = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    trash.setAttribute("viewBox", "0 0 24 24");
    trash.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(trash.namespaceURI, "path");
    path.setAttribute("d", "M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7m4-7v7");
    trash.append(path);

    function button(label, action, group = actions) {
        const control = document.createElement("button");
        control.type = "button";
        control.textContent = label;
        control.addEventListener("click", action, { signal });
        group.append(control);
        return control;
    }

    function update(message = "") {
        const original = snippets[index];
        const dirty = title.value !== (original?.title ?? "") || code.value !== (original?.code ?? "");
        library.hidden = !snippets.length;
        picker.disabled = dirty || confirming || !snippets.length;
        create.disabled = dirty || confirming || !original;
        save.hidden = copy.hidden = confirming;
        save.disabled = !dirty;
        copy.disabled = !code.value || confirming;
        remove.hidden = remove.disabled = dirty || !original;
        remove.className = confirming ? "primary" : "remove";
        remove.title = confirming ? "Confirm delete" : "Delete";
        remove.setAttribute("aria-label", remove.title);
        remove.replaceChildren(confirming ? remove.title : trash);
        discard.hidden = !dirty && !confirming;
        discard.textContent = confirming ? "Cancel" : "Discard edits";
        status.classList.toggle("pending", dirty || confirming);
        status.textContent = message || (dirty ? "Unsaved changes" : "Snippets stay on this device.");
    }

    function openSnippet(next, message) {
        index = next;
        confirming = false;
        picker.replaceChildren();
        if (index === -1) picker.add(new Option("New snippet", "-1"));
        snippets.forEach((item, i) => picker.add(new Option(item.title, String(i))));
        picker.value = String(index);
        title.value = snippets[index]?.title ?? "";
        code.value = snippets[index]?.code ?? "";
        picker.title = snippets[index]?.title ?? "New snippet";
        title.removeAttribute("aria-invalid");
        code.removeAttribute("aria-invalid");
        update(message);
    }

    // Commit the list only after a successful write so a full store never loses an edit.
    function commit(next, selected, message) {
        confirming = false;
        if (!write({ snippets: next })) {
            update("Could not save changes. Check available storage and try again.");
            return;
        }
        snippets = next;
        openSnippet(selected, message);
    }

    const create = button("New", () => {
        openSnippet(-1);
        title.focus();
    }, library);
    create.className = "new";
    create.setAttribute("aria-label", "New");
    const save = button("Save", () => {
        if (!title.value.trim() || !code.value.trim()) {
            update("Enter a title and code.");
            const field = title.value.trim() ? code : title;
            field.setAttribute("aria-invalid", "true");
            field.focus();
            return;
        }
        const next = snippets.slice();
        const selected = index === -1 ? next.length : index;
        next[selected] = { title: title.value.trim(), code: code.value };
        commit(next, selected, "Snippet saved locally.");
    });
    save.className = "primary";
    save.title = "Save (Ctrl/⌘ + S)";
    save.setAttribute("aria-keyshortcuts", "Control+S Meta+S");
    const copy = button("Copy", async () => {
        const value = code.value;
        try {
            await navigator.clipboard.writeText(value);
            if (!signal.aborted && code.value === value && !confirming) status.textContent = "Copied.";
        } catch {
            if (signal.aborted || code.value !== value || confirming) return;
            code.focus();
            code.select();
            status.textContent = "Code selected. Use your device’s Copy command.";
        }
    });
    const remove = button("Delete", () => {
        if (!confirming) {
            confirming = true;
            update("Delete this snippet permanently?");
            return;
        }
        const next = snippets.filter((_, i) => i !== index);
        commit(next, Math.min(index, next.length - 1), "Snippet deleted.");
    });
    const discard = button("Discard edits", () => {
        openSnippet(index);
        title.focus();
    });
    discard.className = "secondary";
    picker.addEventListener("change", () => openSnippet(Number(picker.value)), { signal });
    for (const field of [title, code]) {
        field.addEventListener("input", () => {
            confirming = false;
            field.removeAttribute("aria-invalid");
            update();
        }, { signal });
    }
    panel.addEventListener("keydown", event => {
        if (event.isComposing || event.altKey) return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") save.click();
        else if (event.key === "Escape" && confirming) discard.click();
        else if (event.key === "Enter" && event.target === title) code.focus();
        else return;
        event.preventDefault();
    }, { signal });
    openSnippet(snippets.length ? 0 : -1);
}
