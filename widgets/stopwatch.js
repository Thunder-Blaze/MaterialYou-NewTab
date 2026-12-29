// Material You New Tab · GPL-3.0
const styles = `
    .stopwatch {
        container: stopwatch / size;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: .65rem;
        --hand: color-mix(in srgb, var(--accent) 77%, var(--ink));
        --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
    }
    .stopwatch > * { width: min(100%, 28rem); flex: none; }
    .stopwatch .face {
        margin-block: auto;
        position: relative;
        display: grid;
        place-items: center;
        width: min(100%, max(11rem, 200cqb - 8rem), 28rem);
        aspect-ratio: 2;
        container-type: inline-size;
    }
    .stopwatch .face svg { position: absolute; inset: 0; width: 100%; }
    .stopwatch [role=timer] {
        position: relative;
        display: flex;
        align-items: baseline;
        line-height: 1.15;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        font-size: 17.5cqi;
        letter-spacing: -.055em;
        white-space: nowrap;
    }
    .stopwatch [role=timer].hours { font-size: 13cqi; }
    .stopwatch [role=timer].long { font-size: 9.2cqi; }
    .stopwatch .fraction { color: var(--hand); font-size: .66em; letter-spacing: -.025em; }
    .stopwatch .actions { display: flex; gap: .4rem; justify-content: center; flex-wrap: wrap; }
    .stopwatch button {
        flex: 1 0 22%;
        min-height: 2.6rem;
        padding: .4rem .45rem;
        font-size: .95em;
    }
    .stopwatch .toggle {
        background: var(--ink);
        color: var(--surface);
        font-weight: 600;
        flex-grow: 1.8;
        flex-basis: 35%;
    }
    .stopwatch .toggle:hover { background: var(--hand); }
    .stopwatch .toggle::before {
        content: "";
        display: inline-block;
        margin-inline-end: .5em;
        border-block: .39em solid transparent;
        border-left: .64em solid currentColor;
        vertical-align: -.03em;
    }
    .stopwatch .running::before { border: solid currentColor; border-width: 0 .2em; width: .19em; height: .76em; }
    .stopwatch .history {
        flex: auto;
        min-height: 4.15rem;
        overflow: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        border-radius: 1rem;
        background: var(--tint);
        font-size: clamp(.76rem, 5.7cqi, 1rem);
    }
    .stopwatch table { width: 100%; border-spacing: 0; text-align: center; line-height: 1.3; }
    .stopwatch th, .stopwatch td { padding: .4rem .22rem; }
    .stopwatch thead th {
        position: sticky;
        top: 0;
        background: color-mix(in srgb, var(--accent) 19%, var(--surface));
        font-size: .9em;
        font-weight: 500;
    }
    .stopwatch tbody th { font-weight: 600; }
    .stopwatch tbody tr:first-child { color: var(--hand); font-weight: 600; }
    .stopwatch tbody tr + tr > * { border-block-start: 1px solid var(--line); }
    .stopwatch [role=status] { text-align: center; font-size: .9em; }
    .stopwatch [role=status]:empty { display: none; }
    .stopwatch:has(.history:not([hidden])) .face { width: min(65%, 14rem); margin: 0; }
    @container stopwatch (max-height: 22rem) {
        .stopwatch:has(.history:not([hidden])) .face { width: min(100%, 17rem); aspect-ratio: auto; }
        .stopwatch:has(.history:not([hidden])) svg { display: none; }
    }
    @container stopwatch (width < 20rem) {
        .stopwatch .actions { gap: .25rem; }
        .stopwatch .actions button { flex-basis: auto; font-size: clamp(.78rem, 5.7cqi, .92rem); padding-inline: .3rem; }
        .stopwatch .toggle::before { display: none; }
    }
    @media (forced-colors: active) {
        .stopwatch button { border: 1px solid ButtonText; }
        .stopwatch .toggle::before { display: none; }
        .stopwatch svg { forced-color-adjust: none; }
        .stopwatch .track { stroke: GrayText; fill: Canvas; }
        .stopwatch .ticks { stroke: CanvasText; }
        .stopwatch .sweep, .stopwatch .marker { stroke: Highlight; }
    }
`;

// A minute around the perimeter. Use normalized path lengths so the major
// marks, minor marks and elapsed arc all share the same starting point.
function makeFace() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 300 150");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("stroke-linecap", "round");
    function track(inset, width, stroke, dash, name) {
        const path = document.createElementNS(ns, "path");
        const r = 75 - inset;
        path.setAttribute("d", `M150 ${inset}H225a${r} ${r} 0 0 1 0 ${2 * r}H75a${r} ${r} 0 0 1 0 ${-2 * r}Z`);
        path.setAttribute("pathLength", "60");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", stroke);
        path.setAttribute("stroke-width", width);
        path.setAttribute("stroke-dasharray", dash);
        path.setAttribute("class", name);
        svg.append(path);
        return path;
    }
    track(8, 6, "var(--tint)", "none", "track").setAttribute("fill", "var(--tint)");
    const sweep = track(8, 5, "var(--hand)", "0 60", "sweep");
    const marker = track(8, 13, "var(--hand)", "0 60", "marker");
    track(21, 2, "var(--hand)", ".015 .985", "ticks").setAttribute("opacity", ".5");
    track(21, 4, "var(--hand)", ".015 4.985", "ticks");
    return { svg, sweep, marker };
}

function restore(value) {
    const elapsed = Number.isSafeInteger(value?.elapsed) && value.elapsed >= 0 ? value.elapsed : 0;
    const startedAt = Number.isSafeInteger(value?.startedAt) && value.startedAt >= 0 && value.startedAt <= Date.now()
        ? value.startedAt : null;
    const laps = [];
    if (Array.isArray(value?.laps)) {
        for (const split of value.laps) {
            if (Number.isSafeInteger(split) && split >= (laps.at(-1) ?? 0) && split <= elapsed) laps.push(split);
        }
    }
    return { elapsed, startedAt, laps };
}

export function mount({ root, signal, locale, read, write }) {
    if (signal.aborted) return;
    let state, timer, lastSecond;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    const pairs = Array.from({ length: 100 }, (_, n) => digits.format(n));
    const numbers = new Intl.NumberFormat(locale, { useGrouping: false });
    const decimal = numbers.formatToParts(1.1).find(part => part.type === "decimal").value;
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "stopwatch";
    const face = document.createElement("div");
    face.className = "face";
    const { svg, sweep, marker } = makeFace();
    const clock = document.createElement("div");
    clock.dir = "ltr";
    clock.setAttribute("role", "timer");
    clock.setAttribute("aria-label", "Elapsed time");
    const whole = document.createElement("span");
    const fraction = document.createElement("span");
    fraction.className = "fraction";
    clock.append(whole, fraction);
    face.append(svg, clock);
    const actions = document.createElement("div");
    actions.className = "actions";

    function button(label, action) {
        const control = document.createElement("button");
        control.type = "button";
        control.textContent = label;
        control.addEventListener("click", action, { signal });
        actions.append(control);
        return control;
    }
    const toggle = button("Start", () => {
        const now = Date.now();
        save({ ...state, elapsed: elapsedAt(now), startedAt: state.startedAt === null ? now : null });
    });
    toggle.className = "toggle";
    const lap = button("Lap", () => {
        const now = Date.now();
        const elapsed = elapsedAt(now);
        save({ elapsed, startedAt: now, laps: [...state.laps, elapsed] });
    });
    const reset = button("Reset", () => {
        if (save(restore(null))) toggle.focus();
    });
    const message = document.createElement("div");
    message.setAttribute("role", "status");
    const history = document.createElement("div");
    history.className = "history";
    history.tabIndex = 0;
    history.setAttribute("role", "region");
    history.setAttribute("aria-label", "Laps");
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const label of ["Lap", "Lap time", "Split"]) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        head.append(th);
    }
    const body = table.createTBody();
    history.append(table);
    panel.append(face, actions, message, history);
    root.replaceChildren(panel, style);

    function elapsedAt(now) {
        return state.elapsed + (state.startedAt === null ? 0 : Math.max(0, now - state.startedAt));
    }

    function duration(ms) {
        const hours = Math.floor(ms / 3600000);
        const time = pairs[Math.floor(ms / 60000) % 60] + ":" + pairs[Math.floor(ms / 1000) % 60];
        return (hours ? numbers.format(hours) + ":" : "") + time;
    }

    const hundredths = ms => decimal + pairs[Math.floor(ms / 10) % 100];

    function tick() {
        clearTimeout(timer);
        const ms = elapsedAt(Date.now());
        const seconds = Math.floor(ms / 1000);
        if (lastSecond !== seconds) {
            lastSecond = seconds;
            whole.textContent = duration(ms);
            clock.classList.toggle("hours", ms >= 3600000);
            clock.classList.toggle("long", ms >= 360000000);
        }
        fraction.textContent = hundredths(ms);
        const position = (reducedMotion.matches ? seconds : ms / 1000) % 60;
        sweep.setAttribute("stroke-dasharray", position + " 60");
        marker.setAttribute("stroke-dashoffset", -position);
        if (state.startedAt !== null && !document.hidden && !signal.aborted) {
            const step = reducedMotion.matches ? 200 : 40;
            timer = setTimeout(tick, step - ms % step);
        }
    }

    function save(next) {
        if (!write(next)) {
            message.textContent = "Couldn’t save the stopwatch.";
            return false;
        }
        render(next);
        return true;
    }

    function render(next) {
        const running = next.startedAt !== null;
        message.textContent = "";
        toggle.textContent = running ? "Pause" : next.elapsed || next.laps.length ? "Resume" : "Start";
        toggle.classList.toggle("running", running);
        lap.disabled = !running;
        reset.disabled = !running && !next.elapsed && !next.laps.length;
        if (state?.laps !== next.laps) {
            // Keep existing rows when appending a new lap. A reset or a
            // different history from another tab replaces the table instead.
            if (!state || next.laps.length !== state.laps.length + 1 ||
                !state.laps.every((ms, i) => ms === next.laps[i])) body.replaceChildren();
            for (let index = body.rows.length; index < next.laps.length; index++) {
                const split = next.laps[index];
                const row = body.insertRow(0);
                const number = document.createElement("th");
                number.scope = "row";
                number.textContent = numbers.format(index + 1);
                row.append(number);
                for (const ms of [split - (next.laps[index - 1] ?? 0), split]) {
                    const cell = row.insertCell();
                    cell.dir = "ltr";
                    cell.textContent = duration(ms) + hundredths(ms);
                }
            }
            history.hidden = !next.laps.length;
            history.scrollTop = 0;
        }
        state = next;
        tick();
    }

    window.addEventListener("storage", () => {
        const updated = restore(read());
        if (JSON.stringify(updated) !== JSON.stringify(state)) render(updated);
    }, { signal });
    document.addEventListener("visibilitychange", tick, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    render(restore(read()));
}
