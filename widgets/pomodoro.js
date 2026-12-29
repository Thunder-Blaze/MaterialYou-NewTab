// Material You New Tab · GPL-3.0
import {restore, nextPhase, toggleTimer, timerText} from "../dashboard/focus-timer.js";

const styles = `
    .pomodoro {
        container: pomodoro / size;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: .44rem;
        text-align: center;
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --arc: color-mix(in srgb, var(--ink) 16%, var(--accent));
    }
    .pomodoro > * { flex: none; }
    .pomodoro .gauge {
        position: relative;
        container-type: inline-size;
        width: min(100%, max(8rem, 115cqb - 6.75rem), 24rem);
        aspect-ratio: 180 / 156;
        margin-block: auto;
    }
    .pomodoro svg { display: block; width: 100%; }
    .pomodoro .gauge strong, .pomodoro [role=timer] {
        position: absolute;
        inset-inline: 0;
        line-height: 1.1;
    }
    .pomodoro .gauge strong { bottom: 3%; font-size: clamp(.78rem, 8.6cqi, 1.4rem); }
    .pomodoro [role=timer] {
        top: 59%;
        transform: translateY(-50%);
        font-size: 24cqi;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: -.055em;
    }
    .pomodoro [role=timer].long { font-size: 20cqi; }
    .pomodoro progress {
        position: absolute;
        width: 1px;
        height: 1px;
        clip-path: inset(50%);
    }
    .pomodoro .actions, .pomodoro details { width: min(100%, 24rem); }
    .pomodoro .actions { gap: .35rem; }
    .pomodoro button { flex: auto; min-height: 2.48rem; padding: .4rem .55em; font-size: .94em; }
    .pomodoro .toggle {
        background: var(--ink);
        color: var(--surface);
        font-weight: 600;
    }
    .pomodoro .toggle:hover { background: var(--arc); }
    .pomodoro .toggle::before {
        content: "";
        display: inline-block;
        border-block: .37em solid transparent;
        border-left: .6em solid currentColor;
        margin-inline-end: .5em;
    }
    .pomodoro .running::before {
        border: solid currentColor;
        border-width: 0 .19em;
        height: .72em;
        width: .18em;
    }
    .pomodoro summary {
        list-style: none;
        cursor: pointer;
        font-size: .91em;
        padding-block: .42rem;
        border-radius: 2rem;
    }
    .pomodoro summary:hover { background: var(--tint); }
    .pomodoro summary::after {
        content: "";
        display: inline-block;
        width: .42em;
        height: .42em;
        border: solid currentColor;
        border-width: 0 1.5px 1.5px 0;
        transform: rotate(45deg);
        vertical-align: .2em;
        margin-inline-start: .7em;
    }
    .pomodoro details[open] summary::after { transform: rotate(225deg); vertical-align: 0; }
    .pomodoro form { justify-content: center; margin-block-start: .45rem; }
    .pomodoro label { flex: 1 1 5rem; font-size: .91em; text-align: start; }
    .pomodoro input { display: block; width: 100%; margin-block-start: .2rem; }
    .pomodoro [role=status] { font-size: .92em; text-wrap: balance; }
    .pomodoro [role=status]:empty { display: none; }
    .pomodoro:has(details[open], [role=status]:not(:empty)) .gauge { width: min(69%, 8rem); }
    @container pomodoro (max-height: 22rem) {
        .pomodoro:has(details[open]) .gauge {
            display: flex;
            width: 100%;
            aspect-ratio: auto;
            align-items: center;
            justify-content: center;
            gap: .65rem;
        }
        .pomodoro:has(details[open]) .gauge svg { display: none; }
        .pomodoro:has(details[open]) .gauge strong { position: static; font-size: 1em; }
        .pomodoro:has(details[open]) [role=timer] {
            position: static;
            transform: none;
            font-size: clamp(1.3rem, 12cqi, 2rem);
        }
    }
    @container pomodoro (width < 13.5rem) {
        .pomodoro .actions { gap: .22rem; }
        .pomodoro .actions button { padding-inline: .38em; font-size: .86em; }
        .pomodoro .toggle::before { display: none; }
    }
    @media (forced-colors: active) {
        .pomodoro button { border: 1px solid ButtonText; }
        .pomodoro .toggle::before { forced-color-adjust: none; color: ButtonText; }
        .pomodoro .remaining { stroke: Highlight; }
        .pomodoro .track { stroke: GrayText; }
    }
`;

function createGauge() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 180 156");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke-linecap", "round");
    function path(d, stroke, width, name) {
        const node = document.createElementNS(svg.namespaceURI, "path");
        node.setAttribute("d", d);
        node.setAttribute("stroke", stroke);
        node.setAttribute("stroke-width", width);
        node.setAttribute("pathLength", "100");
        node.setAttribute("class", name);
        svg.append(node);
        return node;
    }
    // The open quarter of the dial leaves room for the phase name.
    const arc = "M34 146 A79.196 79.196 0 1 1 146 146";
    path(arc, "var(--tint)", 11, "track");
    const remaining = path(arc, "var(--arc)", 11, "remaining");
    const ticks = path("M43 137 A66.47 66.47 0 1 1 137 137", "var(--arc)", 2.4, "ticks");
    ticks.setAttribute("stroke-dasharray", ".1 4.895");
    ticks.setAttribute("opacity", ".6");
    const symbol = path("", "var(--arc)", 2.5, "symbol");
    symbol.setAttribute("stroke-linejoin", "round");
    return { svg, remaining, symbol };
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    let saved = restore(read());
    let state = saved;
    let timer;
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "pomodoro";
    const gauge = document.createElement("div");
    gauge.className = "gauge";
    const { svg, remaining, symbol } = createGauge();
    const heading = document.createElement("strong");
    const clock = document.createElement("div");
    clock.dir = "ltr";
    clock.setAttribute("role", "timer");
    const progress = document.createElement("progress");
    progress.setAttribute("aria-label", "Elapsed time");
    gauge.append(svg, heading, clock, progress);
    const actions = document.createElement("div");
    actions.className = "row actions";
    const message = document.createElement("div");
    message.setAttribute("role", "status");

    function button(label, action) {
        const node = document.createElement("button");
        node.type = "button";
        node.textContent = label;
        node.addEventListener("click", action, { signal });
        actions.append(node);
        return node;
    }
    const toggle = button("Start", () => save(toggleTimer(state)));
    toggle.className = "toggle";
    const reset = button("Reset", () => save(restore({ focus: state.focus, rest: state.rest, phase: state.phase })));
    const skip = button("Skip", () => save(nextPhase(state)));

    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Session lengths";
    const form = document.createElement("form");
    form.className = "row";
    function minutes(label) {
        const wrapper = document.createElement("label");
        wrapper.textContent = label;
        const input = document.createElement("input");
        input.type = "number";
        input.required = true;
        input.min = "1";
        input.max = "180";
        wrapper.append(input);
        form.append(wrapper);
        return input;
    }
    const focus = minutes("Focus (min)");
    const rest = minutes("Break (min)");
    const apply = document.createElement("button");
    apply.type = "submit";
    apply.textContent = "Save and reset";
    form.append(apply);
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (state.end !== null) return;
        if (save(restore({ focus: focus.valueAsNumber, rest: rest.valueAsNumber, phase: state.phase }))) {
            details.open = false;
            toggle.focus();
        }
    }, { signal });
    const hint = document.createElement("small");
    hint.textContent = "Pause to change session lengths.";
    details.append(summary, hint, form);
    panel.append(gauge, actions, details, message);
    root.replaceChildren(panel, style);

    function save(next) {
        if (!write(next)) {
            message.textContent = "Couldn’t save the timer.";
            return false;
        }
        message.textContent = "";
        state = saved = next;
        render();
        return true;
    }

    function tick() {
        clearTimeout(timer);
        const ms = state.end === null ? state.remaining : state.end - Date.now();
        if (ms <= 0) return render();
        const seconds = Math.ceil(ms / 1000);
        clock.classList.toggle("long", seconds >= 6000);
        clock.textContent = timerText(ms, digits);
        progress.value = Math.max(0, progress.max - ms);
        remaining.setAttribute("stroke-dasharray", `${100 * (1 - progress.position)} 100`);
        if (state.end !== null && !document.hidden && !signal.aborted) {
            timer = setTimeout(tick, ms % 1000 || 1000);
        }
    }

    function render() {
        // Derive completion from the stored deadline. Only user actions write,
        // so a sleeping tab cannot overwrite another tab's pause or reset.
        if (state.end !== null && state.end <= Date.now()) {
            state = nextPhase(state);
            message.textContent = state.phase === "rest" ? "Focus complete. Take a break!" : "Break complete. Ready to focus.";
        }
        const running = state.end !== null;
        heading.textContent = state.phase === "focus" ? "Focus" : "Break";
        clock.setAttribute("aria-label", heading.textContent + " time remaining");
        symbol.setAttribute("d", state.phase === "focus"
            ? "M90 60 V52 Q80 52 80 42 Q90 42 90 52 Q90 40 101 40 Q101 52 90 52"
            : "M80 47 H97 V52 Q97 60 88 60 Q80 60 80 52 Z M97 48 Q106 48 101 54 L97 55 M86 42 V39 M92 42 V39");
        progress.max = state[state.phase] * 60000;
        toggle.textContent = running ? "Pause" : state.remaining < progress.max ? "Resume" : "Start";
        toggle.classList.toggle("running", running);
        reset.disabled = !running && state.remaining === progress.max;
        skip.textContent = state.phase === "focus" ? "Break" : "Focus";
        skip.title = "Switch to " + skip.textContent.toLowerCase();
        focus.value = state.focus;
        rest.value = state.rest;
        focus.disabled = rest.disabled = apply.disabled = running;
        hint.hidden = !running;
        if (running) details.open = false;
        tick();
    }

    window.addEventListener("storage", () => {
        const updated = restore(read());
        if (JSON.stringify(updated) === JSON.stringify(saved)) return;
        state = saved = updated;
        message.textContent = "";
        render();
    }, { signal });
    document.addEventListener("visibilitychange", tick, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    render();
}
