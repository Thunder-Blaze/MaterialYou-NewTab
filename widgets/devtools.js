// Validate with the native parser, but preserve number literals, key order and escapes.
function formatJSON(source, pretty) {
    try {
        JSON.parse(source);
    } catch {
        throw new Error("Invalid JSON. Check the syntax and try again.");
    }
    const tokens = source.match(/"(?:\\.|[^"\\])*"|[^\s",:{}[\]]+|\S/g);
    if (!pretty) return tokens.join("");
    let depth = 0;
    let text = "";
    const indent = () => "\n" + "  ".repeat(depth);
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token === "[" || token === "{") {
            text += token;
            if (tokens[i + 1] !== "]" && tokens[i + 1] !== "}") {
                if (++depth > 128) throw new Error("JSON is too deeply nested to indent.");
                text += indent();
            }
        } else if (token === "]" || token === "}") {
            if (tokens[i - 1] !== "[" && tokens[i - 1] !== "{") {
                depth--;
                text += indent();
            }
            text += token;
        } else if (token === ",") text += "," + indent();
        else if (token === ":") text += ": ";
        else text += token;
    }
    return text;
}

function encodeBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 16384) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }
    return btoa(binary);
}

function decodeBase64(text) {
    try {
        const bytes = Uint8Array.from(atob(text), char => char.charCodeAt(0));
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
        throw new Error("Enter valid Base64 containing UTF-8 text.");
    }
}

const styles = `
    .devtools {
        container-type: size;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 246px;
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
    }
    .devtools .tools, .devtools .transforms {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .devtools .tools { margin-bottom: clamp(7px, 2.5cqh, 14px); }
    .devtools svg {
        width: 19px;
        height: 19px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .devtools label {
        display: flex;
        flex: 1;
        align-items: center;
        padding-inline: 12px 6px;
        border-radius: 24px;
        background: var(--tint);
    }
    .devtools select, .devtools button {
        border: 0;
        padding: 0 7px;
        height: clamp(36px, 8cqh, 44px);
        border-radius: 24px;
        background: transparent;
        cursor: pointer;
        font: 600 .875rem/1 system-ui, sans-serif;
    }
    .devtools select { flex: 1; }
    .devtools option { color: var(--ink); background: var(--surface); }
    .devtools .tools button {
        display: grid;
        place-items: center;
        aspect-ratio: 1;
        padding: 0;
        border: 1px solid var(--line, var(--outline));
    }
    .devtools .workbench {
        position: relative;
        flex: 1 1 0;
        min-height: 82px;
        display: grid;
        grid-template-rows: minmax(0, 1fr);
        border-radius: 18px;
        background: var(--tint);
    }
    .dev-prompt { display: none; pointer-events: none; }
    @container (height >= 340px) {
        .workbench:not(.uuid) textarea:placeholder-shown:not(:focus)::placeholder { opacity: 0; }
        .workbench:not(.uuid) textarea:placeholder-shown:not(:focus) + .dev-prompt {
            position: absolute;
            inset: 0;
            display: grid;
            place-content: center;
            justify-items: center;
            row-gap: 24px;
            font: 600 1rem/1.4 system-ui, sans-serif;
        }
        .dev-prompt::before, .dev-prompt::after {
            content: "";
            grid-area: 1 / 1;
            width: clamp(86px, 35cqw, 122px);
            aspect-ratio: 1.3;
            border-radius: 18px;
            transform: rotate(-12deg);
            background: color-mix(in srgb, var(--accent) 32%, var(--surface));
        }
        .dev-prompt::after {
            content: attr(data-symbol);
            display: grid;
            place-items: center;
            background: var(--surface);
            transform: rotate(6deg);
            font: 600 clamp(28px, 10cqw, 40px)/1 ui-monospace, Consolas, monospace;
        }
    }
    .devtools textarea {
        width: 100%;
        height: 100%;
        min-height: 0;
        border: 0;
        border-radius: inherit;
        background: transparent;
        padding: 12px;
        resize: vertical;
        font: 14px/1.5 ui-monospace, Consolas, monospace;
        tab-size: 2;
        scrollbar-width: thin;
    }
    .devtools textarea::placeholder { color: color-mix(in srgb, currentColor 68%, transparent); opacity: 1; }
    @media (pointer: coarse) { .devtools textarea:not([readonly]) { font-size: 16px; } }
    .devtools textarea[aria-invalid] { box-shadow: inset 0 0 0 2px var(--ink); }
    .devtools .uuid {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: clamp(6px, 3cqh, 24px);
    }
    .devtools .uuid svg { width: clamp(30px, 13cqh, 72px); height: auto; stroke-width: 1.4; }
    .devtools textarea[readonly] {
        height: 3em;
        padding: 0 8px;
        border-radius: 6px;
        resize: none;
        text-align: center;
        font-size: clamp(14px, 5.6cqw, 20px);
        font-weight: 600;
    }
    .devtools .transforms { margin-block: clamp(7px, 2.5cqh, 14px); }
    .devtools .transforms button { flex: 1; background: var(--tint); }
    .devtools .transforms button.primary { color: var(--surface); background: var(--ink); }
    .devtools button:is(:hover,:focus-visible) { box-shadow: inset 0 0 0 2px currentColor; }
    .devtools button:active { border-radius: 12px; }
    .devtools .notice {
        display: flex;
        gap: 7px;
        align-items: baseline;
        font-size: .8rem;
        line-height: 1.3;
        padding-inline: 4px;
    }
    .devtools .notice::before {
        content: "";
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex: none;
        background: var(--accent);
    }
    .devtools .notice.error::before { background: var(--ink); border-radius: 1px; transform: rotate(45deg); }
`;

function icon(d) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "devtools";
    const toolbar = document.createElement("div");
    toolbar.className = "tools";
    const label = document.createElement("label");
    const tool = document.createElement("select");
    tool.setAttribute("aria-label", "Tool");
    label.append(icon("M7 7l-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16"), tool);
    toolbar.append(label);
    const buffers = { JSON: "", Base64: "", UUID: "" };
    for (const name of Object.keys(buffers)) tool.add(new Option(name, name));
    const saved = read();
    if (typeof saved?.tool === "string" && Object.hasOwn(buffers, saved.tool)) tool.value = saved.tool;
    let current = tool.value;

    const workspace = document.createElement("div");
    workspace.className = "workbench";
    const identifier = icon("M10 3 6 21M18 3l-4 18M4 9h17M3 15h17");
    const editor = document.createElement("textarea");
    editor.dir = "ltr";
    editor.spellcheck = false;
    editor.autocomplete = "off";
    editor.autocapitalize = "off";
    editor.setAttribute("autocorrect", "off");
    const prompt = document.createElement("div");
    prompt.className = "dev-prompt";
    prompt.setAttribute("aria-hidden", "true");
    workspace.append(identifier, editor, prompt);
    const actions = document.createElement("div");
    actions.className = "transforms";
    const status = document.createElement("span");
    status.className = "notice";
    status.dir = "auto";
    status.setAttribute("role", "status");
    panel.append(toolbar, workspace, actions, status);
    root.append(style, panel);

    function button(label, action, shape) {
        const control = document.createElement("button");
        control.type = "button";
        if (shape) {
            control.setAttribute("aria-label", label);
            control.title = label;
            control.append(icon(shape));
            toolbar.append(control);
        } else {
            control.textContent = label;
            actions.append(control);
        }
        control.addEventListener("click", action, { signal });
        return control;
    }

    const hints = { JSON: "Preserves number precision.", Base64: "Supports UTF-8 text.", UUID: "Random version 4 identifier." };
    const size = new Intl.NumberFormat(locale, { style: "unit", unit: "byte" });
    function notify(message, error = false) {
        status.classList.toggle("error", error);
        // Byte counts change on every keystroke. Announce just the action results.
        status.setAttribute("aria-live", message ? "polite" : "off");
        status.textContent = message || (editor.value ? size.format(new Blob([editor.value]).size) : hints[current]);
    }

    function run(transform, message) {
        try {
            editor.value = transform(editor.value);
            editor.removeAttribute("aria-invalid");
            notify(message);
        } catch (error) {
            editor.setAttribute("aria-invalid", "true");
            notify(error.message, true);
        }
    }

    const format = button("Format", () => run(text => formatJSON(text, true), "Formatted JSON."));
    const minify = button("Minify", () => run(text => formatJSON(text, false), "Minified JSON."));
    const encode = button("Encode", () => run(encodeBase64, "Encoded as Base64."));
    const decode = button("Decode", () => run(decodeBase64, "Decoded UTF-8 text."));
    const generate = button("Generate UUID", () => {
        if (!globalThis.crypto?.randomUUID) {
            notify("UUID generation is unavailable in this browser.", true);
            return;
        }
        run(() => crypto.randomUUID(), "Generated a version 4 UUID.");
    });
    for (const control of [format, encode, generate]) {
        control.className = "primary";
        control.setAttribute("aria-keyshortcuts", "Control+Enter Meta+Enter");
        control.title = control.textContent + " (Ctrl/⌘ + Enter)";
    }
    for (const control of [minify, decode]) {
        control.setAttribute("aria-keyshortcuts", "Control+Shift+Enter Meta+Shift+Enter");
        control.title = control.textContent + " (Ctrl/⌘ + Shift + Enter)";
    }
    button("Copy", async () => {
        const value = editor.value;
        const source = current;
        if (!value) {
            notify("Nothing to copy.");
            return;
        }
        try {
            await navigator.clipboard.writeText(value);
            if (!signal.aborted && current === source && editor.value === value) notify("Copied.");
        } catch {
            if (signal.aborted || current !== source || editor.value !== value) return;
            editor.focus();
            editor.select();
            notify("Text selected. Use your device’s Copy command.");
        }
    }, "M9 9h12v12H9z M5 15H3V3h12v2");
    const clear = button("Clear", () => {
        editor.value = "";
        editor.removeAttribute("aria-invalid");
        notify();
        editor.focus();
    }, "M6 6l12 12M18 6 6 18");

    function showTool() {
        format.hidden = minify.hidden = current !== "JSON";
        encode.hidden = decode.hidden = current !== "Base64";
        generate.hidden = current !== "UUID";
        clear.hidden = editor.readOnly = current === "UUID";
        workspace.classList.toggle("uuid", editor.readOnly);
        identifier.style.display = editor.readOnly ? "" : "none";
        prompt.textContent = current === "JSON" ? "Paste or type JSON" : "Enter text or Base64";
        prompt.dataset.symbol = current === "JSON" ? "{ }" : "Aa";
        editor.placeholder = editor.readOnly ? "No UUID yet" : current === "JSON" ? '{\n  "key": "value"\n}' : "Text or Base64";
        editor.setAttribute("aria-label", current === "UUID" ? "UUID" : current + " text");
        editor.removeAttribute("aria-invalid");
        editor.value = buffers[current];
        notify();
    }
    editor.addEventListener("input", () => {
        editor.removeAttribute("aria-invalid");
        notify();
    }, { signal });
    editor.addEventListener("keydown", event => {
        if (event.isComposing || event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        if (current === "UUID") generate.click();
        else if (current === "JSON") (event.shiftKey ? minify : format).click();
        else (event.shiftKey ? decode : encode).click();
    }, { signal });
    tool.addEventListener("change", () => {
        buffers[current] = editor.value;
        current = tool.value;
        showTool();
        if (!write({ tool: current })) notify("Could not save tool preference.", true);
    }, { signal });
    showTool();
}
