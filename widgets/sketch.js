// Four-digit coordinates keep even a full sketch below 64 KiB of JSON.
// History shares immutable strokes and stays in memory for the life of the card.
const UNITS = 4095, MAX_POINTS = 4800, MAX_STROKES = 180, HISTORY = 50;
const validColor = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const clamp = value => Math.max(0, Math.min(UNITS, Math.round(value)));
const blank = () => ({ aspect: 0, strokes: [] });

function restore(data) {
    if (!Array.isArray(data?.strokes) || !data.strokes.length || data.strokes.length > MAX_STROKES ||
        !Number.isFinite(data.aspect) || data.aspect < .02 || data.aspect > 50) return blank();
    let count = 0;
    const strokes = [];
    for (const stroke of data.strokes) {
        if (!validColor(stroke?.color) || !integer(stroke.size, 1, UNITS) ||
            !Array.isArray(stroke.points) || !stroke.points.length || stroke.points.length % 2) return blank();
        count += stroke.points.length / 2;
        if (count > MAX_POINTS || !stroke.points.every(n => integer(n, 0, UNITS))) return blank();
        strokes.push({ color: stroke.color, size: stroke.size, points: stroke.points });
    }
    return { aspect: data.aspect, strokes };
}

function draw(ctx, { color, size, points }) {
    const x = ctx.canvas.width / UNITS, y = ctx.canvas.height / UNITS;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = size * x;
    ctx.beginPath();
    if (points.length === 2) {
        ctx.arc(points[0] * x, points[1] * y, ctx.lineWidth / 2, 0, 2 * Math.PI);
        ctx.fill();
        return;
    }
    ctx.moveTo(points[0] * x, points[1] * y);
    for (let i = 2; i < points.length - 2; i += 2) {
        ctx.quadraticCurveTo(points[i] * x, points[i + 1] * y,
            (points[i] + points[i + 2]) * x / 2, (points[i + 1] + points[i + 3]) * y / 2);
    }
    ctx.lineTo(points.at(-2) * x, points.at(-1) * y);
    ctx.stroke();
}

export function mount({ root, read, write, signal }) {
    if (signal.aborted) return;
    root.innerHTML = `
        <style>
            .sketch { display: grid; height: 100%; grid-template-rows: minmax(88px, 1fr) auto;
                gap: 8px; container-type: inline-size; --tone: color-mix(in srgb, var(--accent) 72%, var(--ink)); }
            .sketch .paper { display: grid; place-items: center; position: relative; background: var(--soft);
                overflow: hidden; border-radius: 18px; border: 1px solid var(--line); }
            .sketch .sheet { position: absolute; filter: var(--photo-correction, none);
                color: #4d4861; background: white; forced-color-adjust: none; }
            .sketch canvas { display: block; width: 100%; height: 100%; touch-action: none; user-select: none;
                cursor: crosshair; -webkit-touch-callout: none; }
            .sketch canvas:focus-visible { outline: 2px dashed #6750a4; outline-offset: -5px; }
            .sketch .guide { position: absolute; inset: 0; pointer-events: none; display: flex; align-items: center;
                justify-content: center; flex-direction: column; gap: 6px; text-align: center; }
            .sketch .guide svg { width: min(52%, 170px); max-height: 46%; fill: none; }
            .sketch .guide small { font-size: 1em; }
            .sketch .cursor { display: none; position: absolute; pointer-events: none; transform: translate(-50%, -50%);
                border-radius: 50%; box-shadow: 0 0 0 1px white, 0 0 0 2px #222; }
            .sketch canvas:focus-visible ~ .guide[hidden] + .cursor { display: block; }
            .sketch .guide .keys { padding-inline: 12px; max-width: 300px; font-size: .92em; line-height: 1.3; }
            .sketch canvas:focus-visible ~ .guide :is(svg, .prompt),
            .sketch canvas:not(:focus-visible) ~ .guide .keys { display: none; }
            .sketch .toolbar, .sketch .pen, .sketch .tools, .sketch .actions {
                display: flex; align-items: center; gap: 6px; }
            .sketch .pen { flex: 1; border-radius: 24px; padding: 4px; background: var(--soft); }
            .sketch input { padding: 0; border: 0; background: none; cursor: pointer; }
            .sketch input[type=color] { flex: none; border-radius: 50%; width: 34px; height: 34px;
                filter: var(--photo-correction, none); forced-color-adjust: none; }
            .sketch input::-webkit-color-swatch-wrapper { padding: 0; }
            .sketch input::-webkit-color-swatch { border-radius: 50%; border: 1px solid #7776; }
            .sketch input::-moz-color-swatch { border-radius: 50%; border: 1px solid #7776; }
            .sketch input[type=range] { flex: 1; margin: 0; height: 32px; accent-color: var(--tone); }
            .sketch .tip { display: grid; place-items: center; width: 30px; height: 30px; flex: none;
                background: white; border-radius: 50%; filter: var(--photo-correction, none); forced-color-adjust: none; }
            .sketch .tip span, .sketch .cursor { background: var(--pen); width: var(--size); height: var(--size);
                border-radius: 50%; }
            .sketch button { display: inline-flex; align-items: center; justify-content: center; gap: 6px;
                background: var(--soft); color: var(--tone); width: 40px; min-height: 40px; padding: 0; }
            .sketch button:enabled:hover { background: color-mix(in srgb, var(--accent) 22%, var(--surface)); }
            .sketch button svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.9;
                stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
            .sketch .history:dir(rtl) svg { transform: scaleX(-1); }
            .sketch .download { background: var(--tone); color: var(--surface); }
            .sketch .download:enabled:hover { background: var(--ink); }
            .sketch .download span { display: none; }
            .sketch .actions { line-height: 1.25; justify-content: space-between; }
            .sketch .actions button { width: auto; padding-inline: 10px; min-height: 32px; }
            .sketch :focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
            .sketch input[type=color]:focus-visible { outline: 3px double #fff; box-shadow: 0 0 0 2px #111; }
            @container (max-width: 336px) {
                .sketch .toolbar { display: grid; gap: 5px; }
                .sketch .tools { justify-content: space-between; }
                .sketch .tools button { flex: 1; }
            }
            @container (min-width: 410px) {
                .sketch .toolbar { gap: 14px; }
                .sketch .pen { padding-inline-end: 8px; gap: 10px; }
                .sketch .download { width: auto; padding-inline: 14px; }
                .sketch .download span { display: inline; font-weight: 600; font-size: .92em; }
            }
        </style>
        <div class="sketch">
            <div class="paper">
                <div class="sheet">
                    <canvas tabindex="0" aria-label="Drawing canvas" aria-describedby="keys"></canvas>
                    <div class="guide">
                        <svg aria-hidden="true" viewBox="0 0 166 76">
                            <path d="M13 54C33 17 59 32 50 50S73 68 83 42s23-12 18 8 12 16 22 6"
                                stroke="#d8ccff" stroke-width="15" stroke-linecap="round"/>
                            <path d="M8 48C33 12 58 26 47 46S69 62 80 36 104 27 99 44s9 18 23 7"
                                stroke="#594682" stroke-width="3.5" stroke-linecap="round"/>
                            <g stroke="#594682" stroke-width="2.5" stroke-linejoin="round">
                                <path d="m122 51 4-14 24-28q3-3 6 0l4 3q3 3 0 6l-25 28Z" fill="#ffdbbc"/>
                                <path d="m126 37 9 9m9-30 10 9m-31 21 4 3" />
                            </g>
                        </svg>
                        <small class="prompt">Draw here</small>
                        <small class="keys" id="keys">Move with arrow keys. Press Space to start or stop drawing.</small>
                    </div>
                    <span class="cursor"></span>
                </div>
            </div>
            <div class="toolbar">
                <div class="pen">
                    <input type="color" aria-label="Pen color" title="Pen color">
                    <input type="range" min="1" max="24" step="1" aria-label="Pen size" title="Pen size">
                    <span class="tip" aria-hidden="true"><span></span></span>
                </div>
                <div class="tools">
                    <button class="history undo" type="button" aria-label="Undo" title="Undo (Ctrl/⌘ + Z)">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5-6 6 6 6M3 11h10q8 0 8 8"/></svg>
                    </button>
                    <button class="history redo" type="button" aria-label="Redo" title="Redo (Ctrl/⌘ + Shift + Z)">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 6 6-6 6M21 11H11q-8 0-8 8"/></svg>
                    </button>
                    <button class="clear" type="button" aria-label="Clear" title="Clear">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>
                        </svg>
                    </button>
                    <button class="download" type="button" aria-label="Download PNG" title="Download PNG">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>
                        <span>PNG</span>
                    </button>
                </div>
            </div>
            <div class="actions" hidden>
                <small role="status"></small>
                <button type="button" hidden>Retry save</button>
            </div>
        </div>`;
    const find = selector => root.querySelector(selector);
    const pad = find(".sketch"), paper = find(".paper"), sheet = find(".sheet"), canvas = find("canvas");
    const guide = find(".guide"), cursor = find(".cursor");
    const color = find("input[type=color]"), size = find("input[type=range]");
    const undo = find(".undo"), redo = find(".redo"), clear = find(".clear"), download = find(".download");
    const status = find("[role=status]"), retry = find(".actions button");
    const ctx = canvas.getContext("2d", { alpha: false });
    const saved = read();
    color.value = validColor(saved?.color) ? saved.color : "#342D4A";
    size.value = integer(saved?.size, 1, 24) ? saved.size : 4;
    let page = restore(saved);
    const past = [], future = [];
    // Rebuild stroke-level undo on reload without persisting duplicate snapshots.
    for (let i = Math.max(0, page.strokes.length - HISTORY); i < page.strokes.length; i++) {
        past.push(i ? { aspect: page.aspect, strokes: page.strokes.slice(0, i) } : blank());
    }
    const downloads = new Map();
    let pen = null, pointer = null, frame = 0, pointCount = 0;
    let cursorX = 2048, cursorY = 2048;

    function preview() {
        pad.style.setProperty("--pen", color.value);
        pad.style.setProperty("--size", size.value + "px");
        cursor.style.left = cursorX / UNITS * 100 + "%";
        cursor.style.top = cursorY / UNITS * 100 + "%";
    }

    function paint() {
        cancelAnimationFrame(frame);
        frame = 0;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.lineCap = ctx.lineJoin = "round";
        for (const stroke of page.strokes) draw(ctx, stroke);
        if (pen) draw(ctx, pen);
        guide.hidden = !!pen || !!page.strokes.length;
    }

    // The first stroke fixes the paper's aspect ratio. Fit the whole drawing
    // inside later card sizes without stretching it or losing its edges.
    function resize() {
        if (signal.aborted || !paper.clientWidth || !paper.clientHeight) return;
        const aspect = page.aspect || pen?.aspect || paper.clientWidth / paper.clientHeight;
        const w = Math.min(paper.clientWidth, paper.clientHeight * aspect), h = w / aspect;
        sheet.style.width = w + "px";
        sheet.style.height = h + "px";
        const scale = Math.min(Math.max(2, devicePixelRatio), 3072 / Math.max(w, h));
        const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        paint();
    }

    function full() {
        return page.strokes.length >= MAX_STROKES || pointCount >= MAX_POINTS;
    }

    function message(text = "") {
        status.textContent = text || (!retry.hidden ? "Not saved" : full() ? "Sketch full. Undo or clear to draw again." : "");
        find(".actions").hidden = !status.textContent;
    }

    function save() {
        const retrying = root.getRootNode().activeElement === retry;
        retry.hidden = write({ ...page, color: color.value, size: size.valueAsNumber });
        message();
        if (retrying && retry.hidden) canvas.focus({ preventScroll: true });
    }

    function refresh() {
        const focused = root.getRootNode().activeElement;
        pointCount = page.strokes.reduce((n, stroke) => n + stroke.points.length / 2, 0);
        undo.disabled = !past.length;
        redo.disabled = !future.length;
        clear.disabled = download.disabled = !page.strokes.length;
        if (focused?.disabled) (undo.disabled ? redo : undo).focus({ preventScroll: true });
        message();
        resize();
    }

    function change(next) {
        past.push(page);
        if (past.length > HISTORY) past.shift();
        future.length = 0;
        page = next;
        refresh();
        save();
    }

    function step(from, to) {
        if (pen) finish();
        if (!from.length) return;
        to.push(page);
        page = from.pop();
        refresh();
        save();
    }

    function begin(id) {
        if (pen || full()) return false;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        pointer = id;
        const width = Math.max(1, clamp(size.valueAsNumber * UNITS / rect.width));
        pen = { color: color.value, size: width, points: [], aspect: page.aspect || rect.width / rect.height };
        guide.hidden = true;
        return true;
    }

    function add(x, y, final = false) {
        const points = pen.points;
        if (pointCount + points.length / 2 >= MAX_POINTS) return;
        if (points.length) {
            const dx = (points.at(-2) - x) * canvas.clientWidth / UNITS;
            const dy = (points.at(-1) - y) * canvas.clientHeight / UNITS;
            if ((!dx && !dy) || (!final && dx * dx + dy * dy < 4)) return;
        }
        points.push(x, y);
        if (!frame) frame = requestAnimationFrame(paint);
    }

    function sample(event, final = false) {
        const rect = canvas.getBoundingClientRect();
        const events = event.getCoalescedEvents?.();
        for (const point of events?.length ? events : [event]) {
            cursorX = clamp((point.clientX - rect.left) * UNITS / rect.width);
            cursorY = clamp((point.clientY - rect.top) * UNITS / rect.height);
            add(cursorX, cursorY, final);
        }
    }

    function finish(cancel = false) {
        if (!pen) return;
        const { aspect, ...stroke } = pen;
        const id = pointer;
        pen = pointer = null;
        if (id !== "keyboard" && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        if (!cancel && stroke.points.length) change({ aspect, strokes: [...page.strokes, stroke] });
        else resize();
        preview();
    }

    canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0 || event.isPrimary === false) return;
        if (pointer === "keyboard") finish();
        if (!begin(event.pointerId)) return;
        event.preventDefault();
        canvas.focus({ preventScroll: true });
        if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
        sample(event);
    }, { signal });
    canvas.addEventListener("pointermove", event => {
        if (pointer === event.pointerId) sample(event);
    }, { signal });
    canvas.addEventListener("pointerup", event => {
        if (pointer !== event.pointerId) return;
        sample(event, true);
        finish();
    }, { signal });
    for (const type of ["pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(type, event => {
            if (pointer === event.pointerId) finish();
        }, { signal });
    }
    canvas.addEventListener("blur", () => {
        finish();
        guide.hidden = !!page.strokes.length;
    }, { signal });
    canvas.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Escape") return finish(true);
        if (pointer !== null && pointer !== "keyboard") return;
        if (event.key === " ") {
            event.preventDefault();
            if (event.repeat) return;
            if (pen) finish();
            else if (begin("keyboard")) add(cursorX, cursorY);
            return;
        }
        if (!event.key.startsWith("Arrow")) return;
        event.preventDefault();
        guide.hidden = true;
        const step = (event.shiftKey ? 1 : 6) * UNITS;
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        cursorX = clamp(cursorX + dx * step / canvas.clientWidth);
        cursorY = clamp(cursorY + dy * step / canvas.clientHeight);
        preview();
        if (pen) add(cursorX, cursorY, true);
    }, { signal });
    root.addEventListener("keydown", event => {
        if (event.altKey || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        event.preventDefault();
        if (key === "y" || event.shiftKey) step(future, past);
        else step(past, future);
    }, { signal });
    for (const input of [color, size]) {
        input.addEventListener("input", preview, { signal });
        input.addEventListener("change", save, { signal });
    }
    undo.addEventListener("click", () => step(past, future), { signal });
    redo.addEventListener("click", () => step(future, past), { signal });
    clear.addEventListener("click", () => change(blank()), { signal });
    retry.addEventListener("click", save, { signal });

    function release(url) {
        clearTimeout(downloads.get(url));
        downloads.delete(url);
        URL.revokeObjectURL(url);
    }
    function image() {
        const filter = getComputedStyle(sheet).filter;
        if (filter === "none") return canvas;
        // The sheet's photo correction and the page's inverse filter can clip
        // saturated channels between passes. Reproduce both for the PNG only.
        const output = root.ownerDocument.createElement("canvas");
        output.width = canvas.width;
        output.height = canvas.height;
        const copy = output.getContext("2d");
        copy.filter = filter;
        copy.drawImage(canvas, 0, 0);
        copy.drawImage(output, 0, 0);
        return output;
    }
    download.addEventListener("click", () => {
        image().toBlob(blob => {
            if (signal.aborted) return;
            if (!blob) return message("Could not create PNG.");
            const link = root.ownerDocument.createElement("a");
            const url = URL.createObjectURL(blob);
            downloads.set(url, setTimeout(() => release(url), 30000));
            link.href = url;
            link.download = "sketch.png";
            link.click();
        }, "image/png");
    }, { signal });

    const observer = new ResizeObserver(resize);
    observer.observe(paper);
    window.addEventListener("resize", resize, { signal });
    signal.addEventListener("abort", () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
        if (typeof pointer === "number" && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
        for (const url of downloads.keys()) release(url);
    }, { once: true });
    preview();
    refresh();
}
