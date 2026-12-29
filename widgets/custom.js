// Material You New Tab · GPL-3.0
import {validDesign} from "../dashboard/design.js";

const styles = `
    :host {
        display: grid;
        container-type: inline-size;
        min-block-size: 100%;
        color: var(--ink, CanvasText);
        font: inherit;
        overflow-wrap: anywhere;
    }
    * { box-sizing: border-box; min-inline-size: 0; }
    .design {
        --tone: var(--accent, #476cb0);
        --paper: var(--surface, Canvas);
        --text: var(--ink, CanvasText);
        --solid: color-mix(in srgb, var(--tone) 38%, var(--text));
        --tint: color-mix(in srgb, var(--tone) 12%, var(--paper));
        --raised: color-mix(in srgb, var(--tone) 23%, var(--paper));
        --position: start;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-content: center;
        gap: clamp(10px, 4cqi, 18px);
        text-align: var(--position);
        line-height: 1.4;
        padding-block: 3px;
    }
    .sage { --tone: #469768; }
    .ocean { --tone: #1898cb; }
    .plum { --tone: #ab69c2; }
    .sunset { --tone: #ed7846; }
    .center { --position: center; }
    h4, p { margin: 0; white-space: pre-wrap; unicode-bidi: plaintext; }
    h4 {
        font-size: clamp(1.25rem, 9cqi, 2.5rem);
        line-height: 1.12;
        letter-spacing: -.025em;
        color: var(--solid);
        text-wrap: balance;
    }
    p { line-height: 1.55; }
    .label { font-size: .9em; font-weight: 600; }
    .row {
        display: flex;
        align-items: center;
        gap: 10px;
        justify-content: var(--position);
    }
    .divider { gap: 12px; font-size: .85em; color: var(--solid); }
    .divider::before, .divider::after {
        content: "";
        flex: 1;
        border-block-start: 1px solid color-mix(in srgb, var(--solid) 30%, transparent);
    }
    .divider:empty { gap: 0; }
    .divider:empty::after { display: none; }
    .date { font-weight: 550; color: var(--solid); text-wrap: balance; }
    time, bdi { text-align: match-parent; }
    .date svg { flex: none; inline-size: 1.3em; }
    .clock, .link, .counter {
        padding: clamp(10px, 4.5cqi, 20px);
        background: var(--tint);
        border-radius: 24px;
    }
    .clock { gap: clamp(10px, 5cqi, 24px); }
    .dial {
        flex: none;
        width: clamp(36px, 19cqi, 5rem);
        aspect-ratio: 1;
        direction: ltr;
        color: var(--paper);
        --dot: color-mix(in srgb, currentColor 75%, transparent);
        background:
            radial-gradient(circle at 50% 9%, var(--dot) 2.1%, transparent 2.8%),
            radial-gradient(circle at 50% 91%, var(--dot) 2.1%, transparent 2.8%),
            radial-gradient(circle at 9% 50%, var(--dot) 2.1%, transparent 2.8%),
            radial-gradient(circle at 91% 50%, var(--dot) 2.1%, transparent 2.8%),
            radial-gradient(circle, currentColor 5%, transparent 6%) var(--solid);
        border-radius: 50%;
        display: grid;
        place-items: center;
    }
    .dial::before, .dial::after {
        content: "";
        grid-area: 1 / 1;
        background: currentColor;
        border-radius: 20px;
        inline-size: 6%;
        height: 28%;
        transform-origin: 50% 90%;
        transform: translateY(-40%) rotate(var(--hour));
    }
    .dial::after { height: 40%; transform: translateY(-40%) rotate(var(--minute)); }
    .clock time {
        display: block;
        font-size: clamp(1.65rem, 16.5cqi, 4.25rem);
        font-weight: 600;
        letter-spacing: -.05em;
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
        color: var(--solid);
    }
    .period { font-size: .42em; letter-spacing: normal; }
    .link { text-decoration: none; color: inherit; }
    .link .copy { flex: 1; }
    .link strong, .link bdi { display: block; }
    .link strong + bdi { font-size: .88em; color: var(--solid); }
    .link svg {
        flex: none;
        inline-size: 36px;
        padding: 7px;
        border-radius: 50%;
        color: var(--solid);
        background: var(--raised);
    }
    .link:dir(rtl) svg { transform: scaleX(-1); }
    .progress .row, .counter { flex-wrap: wrap; gap: 8px; }
    .start .progress .row, .start .counter { justify-content: space-between; }
    .progress strong { color: var(--solid); font-variant-numeric: tabular-nums; }
    progress {
        appearance: none;
        display: block;
        inline-size: 100%;
        height: 10px;
        margin-block-start: 7px;
        background: var(--raised);
        accent-color: var(--solid);
        border: none;
        border-radius: 10px;
    }
    progress::-webkit-progress-bar { background: transparent; }
    progress::-webkit-progress-value { background: var(--solid); border-radius: 10px; }
    progress::-moz-progress-bar { background: var(--solid); border-radius: 10px; }
    .counter { padding: 6px; }
    .counter > .label { flex: 1 1 4em; padding-inline: 6px 2px; }
    .center .counter > .label { flex-basis: 100%; padding-block-start: 5px; }
    .controls { gap: 0; max-inline-size: 100%; }
    output {
        min-inline-size: 3.5ch;
        text-align: center;
        font-size: clamp(1.15rem, 7cqi, 1.6rem);
        font-variant-numeric: tabular-nums;
        font-weight: 600;
    }
    button {
        font: inherit;
        font-size: 1.45rem;
        line-height: 1;
        inline-size: 42px;
        height: 42px;
        border: none;
        padding: 0;
        border-radius: 50%;
        color: var(--solid);
        background: var(--raised);
        cursor: pointer;
        touch-action: manipulation;
    }
    button:last-child { background: var(--solid); color: var(--paper); }
    button:disabled { cursor: default; }
    button[data-bound] { opacity: .5; }
    .preview button { pointer-events: none; }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
    a:focus-visible { outline-offset: -3px; }
    a:hover { background: var(--raised); }
    button:enabled:hover { box-shadow: inset 0 0 0 2px currentColor; }
    @media (prefers-reduced-motion: no-preference) {
        button, a { transition: transform .15s, border-radius .2s, background-color .2s; }
        button:enabled:active, a:active { transform: scale(.96); border-radius: 14px; }
    }
    @container (max-width: 226px) {
        .link { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 6px; }
        .link .copy { display: contents; }
        .link strong { grid-column: 1; }
        .link svg { grid-area: 1 / 2; inline-size: 28px; padding: 4px; }
        .link strong + bdi { grid-column: 1 / -1; }
        button { inline-size: 38px; height: 38px; }
    }
    @container (max-width: 215px) {
        .start .counter { justify-content: center; }
        .counter > .label { flex-basis: 100%; text-align: center; padding-block-start: 4px; }
    }
    @container (max-width: 190px) { .dial { display: none; } }
    @media (forced-colors: active) {
        button, .link { border: 1px solid; }
        progress { appearance: auto; }
        .dial { display: none; }
    }
`;

const renders = new WeakMap();

export function mount({root, design, read, write, signal, locale}) {
    renderDesign(root, design, {locale, signal, preview: false, read, write});
}

export function renderDesign(root, design, {locale, signal, preview = true, read, write} = {}) {
    if (signal?.aborted) return;
    // Studio may reuse a preview root for many edits during one dialog lifetime.
    renders.get(root)?.abort();
    if (!validDesign(design)) {
        root.replaceChildren();
        if (!preview) throw new TypeError("Invalid widget design.");
        return;
    }

    const life = new AbortController();
    renders.set(root, life);
    signal?.addEventListener("abort", () => life.abort(), {once: true, signal: life.signal});
    const doc = root.ownerDocument;
    function element(tag, className, text) {
        const node = doc.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function icon(path) {
        const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("aria-hidden", "true");
        const shape = doc.createElementNS(svg.namespaceURI, "path");
        shape.setAttribute("d", path);
        shape.setAttribute("fill", "none");
        shape.setAttribute("stroke", "currentColor");
        shape.setAttribute("stroke-width", "2");
        shape.setAttribute("stroke-linecap", "round");
        shape.setAttribute("stroke-linejoin", "round");
        svg.append(shape);
        return svg;
    }

    const host = element("div");
    const shadow = host.attachShadow({mode: "open"});
    const panel = element("div", "design " + design.tone + " " + design.align);
    if (preview) panel.classList.add("preview");
    shadow.append(element("style", "", styles), panel);
    const counters = [];
    const saved = !preview && design.blocks.some(block => block.kind === "counter") ? read()?.counters : null;
    const previous = Array.isArray(saved) ? saved.slice(0, 10) : [];
    const times = [];
    const formats = {};
    const number = new Intl.NumberFormat(locale);
    const percent = new Intl.NumberFormat(locale, {style: "percent"});

    function addCounter(block) {
        const label = block.text.trim() || "Counter " + number.format(counters.length + 1);
        const start = block.value ?? 0;
        // Match by label and starting value, consuming duplicates in order. Reordering
        // unrelated blocks keeps the counts, and editing the initial value resets it.
        const index = previous.findIndex(item => item?.text === block.text && item.start === start);
        const old = index < 0 ? null : previous.splice(index, 1)[0].value;
        const value = Number.isInteger(old) && old >= 0 && old <= 100 ? old : start;
        const state = {text: block.text, start, value};
        counters.push(state);
        const row = element("div", "row counter");
        if (block.text) row.append(element("span", "label", block.text));
        const controls = element("div", "row controls");
        const output = element("output");
        output.setAttribute("aria-label", label);
        const minus = element("button", "", "−");
        const plus = element("button", "", "+");
        function refresh() {
            output.textContent = number.format(state.value);
            minus.disabled = preview || state.value === 0;
            plus.disabled = preview || state.value === 100;
            minus.toggleAttribute("data-bound", state.value === 0);
            plus.toggleAttribute("data-bound", state.value === 100);
        }
        for (const [button, step] of [[minus, -1], [plus, 1]]) {
            button.type = "button";
            button.setAttribute("aria-label", (step < 0 ? "Decrease " : "Increase ") + label);
            if (!preview) button.addEventListener("click", () => {
                const next = state.value + step;
                if (next < 0 || next > 100) return;
                const updated = counters.map(item => item === state ? {...item, value: next} : item);
                if (write({counters: updated}) === false) return;
                state.value = next;
                refresh();
            }, {signal: life.signal});
        }
        refresh();
        controls.append(minus, output, plus);
        row.append(controls);
        panel.append(row);
    }

    function addTime(block) {
        const clock = block.kind === "clock";
        const row = element("div", "row " + block.kind);
        const copy = element("div", "copy");
        if (block.text) copy.append(element("div", "label", block.text));
        const time = element("time");
        time.dir = "auto";
        const dial = element("span", "dial");
        dial.setAttribute("aria-hidden", "true");
        row.append(clock ? dial : icon("M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18M8 15h2"), copy);
        copy.append(time);
        panel.append(row);
        const format = formats[block.kind] ??= new Intl.DateTimeFormat(locale,
            clock ? {timeStyle: "short"} : {dateStyle: "full"});
        times.push(now => {
            if (!clock) {
                time.textContent = format.format(now);
                return;
            }
            dial.style.setProperty("--hour", (now.getHours() * 30 + now.getMinutes() / 2) + "deg");
            dial.style.setProperty("--minute", now.getMinutes() * 6 + "deg");
            time.replaceChildren(...format.formatToParts(now).map(part => part.type === "dayPeriod"
                ? element("span", "period", part.value) : part.value));
        });
    }

    for (const block of design.blocks) {
        const {kind, text} = block;
        if (kind === "heading" || kind === "text") {
            if (text) panel.append(element(kind === "heading" ? "h4" : "p", "", text));
        } else if (kind === "divider") {
            const line = element("div", "row divider", text);
            line.setAttribute("role", "separator");
            panel.append(line);
        } else if (kind === "link") {
            const url = new URL(block.url);
            const link = element(preview ? "div" : "a", "row link");
            if (!preview) {
                link.href = url.href;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
            }
            const copy = element("div", "copy");
            if (text) copy.append(element("strong", "", text));
            const destination = element("bdi");
            destination.dir = "ltr";
            for (const part of url.host.split(".")) {
                if (destination.hasChildNodes()) destination.append(".", element("wbr"));
                destination.append(part);
            }
            copy.append(destination);
            link.append(copy, icon("M6 18 18 6M6 6h12v12"));
            panel.append(link);
        } else if (kind === "progress") {
            const value = block.value ?? 0;
            const group = element("div", "progress");
            const row = element("div", "row");
            if (text) row.append(element("span", "label", text));
            row.append(element("strong", "", percent.format(value / 100)));
            const bar = element("progress");
            bar.max = 100;
            bar.value = value;
            bar.setAttribute("aria-label", text.trim() || "Progress");
            group.append(row, bar);
            panel.append(group);
        } else if (kind === "counter") addCounter(block);
        else addTime(block);
    }

    root.replaceChildren(host);
    if (times.length) {
        let timer;
        function tick() {
            clearTimeout(timer);
            const now = new Date();
            for (const update of times) update(now);
            if (doc.hidden) return;
            // Date-only designs wake at the next local midnight, including on DST changes.
            const delay = formats.clock ? 60000 - now.getTime() % 60000
                : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
            timer = setTimeout(tick, delay);
        }
        doc.addEventListener("visibilitychange", tick, {signal: life.signal});
        life.signal.addEventListener("abort", () => clearTimeout(timer), {once: true});
        tick();
    }
}
