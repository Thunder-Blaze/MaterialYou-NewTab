// Material You New Tab · GPL-3.0
const inhale = 4000;
const cycle = inhale + 6000;
const durations = [1, 2, 3, 5];

export function mount({ root, signal, locale, read, write }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const motion = win.matchMedia("(prefers-reduced-motion: no-preference)");
    const minutes = new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "short" });
    const number = new Intl.NumberFormat(locale);
    const seconds = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });

    root.innerHTML = `
        <style>
            .breathing {
                --tone: color-mix(in srgb, var(--accent) 65%, var(--ink));
                container: breathing / size;
                height: 100%;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 8px;
            }
            .stage {
                container-type: size;
                flex: 1;
                width: 100%;
                display: grid;
                place-items: center;
            }
            .gauge {
                display: grid;
                place-items: center;
                grid-template: 41% 21% 38% / 100%;
                width: min(100%, 100cqb, 23rem);
                aspect-ratio: 1;
                container-type: inline-size;
                text-align: center;
            }
            .flower { grid-area: 1 / 1 / -1; width: 100%; display: block; color: var(--accent); }
            .petals { transform-origin: center; fill: currentColor; fill-opacity: .18; }
            .inner { fill: var(--tone); fill-opacity: .22; }
            .gauge strong {
                grid-area: 1 / 1;
                align-self: end;
                color: var(--tone);
                background: var(--surface);
                font-size: clamp(.65rem, 7.25cqi, 1.3rem);
                line-height: 1.2;
                padding-inline: .4em;
                border-radius: 1em;
                max-width: 92%;
            }
            .wind { grid-area: 1 / 1; align-self: end; width: 16cqi; color: var(--tone); }
            .gauge:has(strong:not(:empty)) .wind { display: none; }
            [role=timer] {
                grid-area: 2 / 1;
                font-size: 17.5cqi;
                font-weight: 600;
                line-height: 1;
                letter-spacing: -.06em;
            }
            .beats {
                grid-area: 3 / 1;
                align-self: start;
                display: flex;
                gap: 1.7cqi;
                margin-block-start: 1.2cqi;
                color: var(--tone);
            }
            .beats i { width: 2.7cqi; aspect-ratio: 1; border-radius: 50%; background: currentColor; }
            .beats i.spent { opacity: .2; }
            .actions {
                display: flex;
                align-items: center;
                justify-content: center;
                width: min(100%, 23rem);
                gap: 8px;
                flex-wrap: wrap;
            }
            .actions button, .actions select {
                font-weight: 600;
                padding: .4rem .75rem;
                min-height: 44px;
                border-radius: 24px;
                text-align: center;
            }
            .actions select, .reset { flex: 1 1 0; }
            .reset { display: grid; place-items: center; }
            .reset svg { display: none; width: 21px; }
            .reset:dir(rtl) svg { transform: scaleX(-1); }
            .toggle {
                display: flex;
                align-items: center;
                justify-content: center;
                flex: 1.45 1 0;
                gap: 6px;
                background: var(--tone);
                color: var(--surface);
            }
            .toggle:hover { background: var(--ink); }
            .toggle svg { width: 20px; flex: none; fill: currentColor; }
            .actions small { flex-basis: 100%; text-align: center; }
            @container breathing (width < 18rem) {
                .actions .reset { flex: 0 0 44px; padding: 0; }
                .reset svg { display: block; }
                .reset span { display: none; }
            }
            @container breathing (width < 13.5rem) {
                .actions button, .actions select { padding-inline: .3rem; font-size: .91em; }
                .toggle svg { display: none; }
            }
            @media (forced-colors: active) {
                .actions button { border: 1px solid ButtonText; }
                .flower { forced-color-adjust: none; --tone: Highlight; --surface: Canvas; color: CanvasText; }
                .beats i { background: CanvasText; }
            }
        </style>
        <div class="breathing">
            <div class="stage"><div class="gauge">
                <svg class="flower" viewBox="0 0 208 208" aria-hidden="true">
                    <g class="petals">
                        <ellipse cx="104" cy="104" rx="59" ry="101"/>
                        <ellipse cx="104" cy="104" rx="59" ry="101" transform="rotate(45 104 104)"/>
                        <ellipse cx="104" cy="104" rx="101" ry="59"/>
                        <ellipse cx="104" cy="104" rx="59" ry="101" transform="rotate(-45 104 104)"/>
                    </g>
                    <g transform="rotate(22.5 104 104)">
                        <g class="petals inner">
                            <ellipse cx="104" cy="104" rx="55" ry="87"/>
                            <ellipse cx="104" cy="104" rx="55" ry="87" transform="rotate(45 104 104)"/>
                            <ellipse cx="104" cy="104" rx="87" ry="55"/>
                            <ellipse cx="104" cy="104" rx="55" ry="87" transform="rotate(-45 104 104)"/>
                        </g>
                    </g>
                    <circle cx="104" cy="104" r="54" fill="var(--surface)"/>
                </svg>
                <svg class="wind" viewBox="0 0 32 18" aria-hidden="true" fill="none" stroke="currentColor"
                     stroke-width="2.3" stroke-linecap="round">
                    <path d="M5 6h10a2.4 2.4 0 1 0-2.4-2.4M2 10h24a3.5 3.5 0 1 0-3.5-3.5M9 14h9a2.1 2.1 0 0 1 2.1 2.1"/>
                </svg>
                <strong role="status"></strong>
                <div role="timer" aria-label="Time remaining" dir="ltr"></div>
                <div class="beats" aria-hidden="true"></div>
            </div></div>
            <div class="actions">
                <select aria-label="Session duration"></select>
                <button type="button" class="reset" hidden aria-label="Reset" title="Reset">
                    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2"
                            stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/>
                    </svg>
                    <span>Reset</span>
                </button>
                <button type="button" class="toggle">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>
                    <span>Start</span>
                </button>
                <small role="alert" hidden>Couldn’t save. Try again.</small>
            </div>
        </div>`;
    const phase = root.querySelector("strong");
    const clock = root.querySelector("[role=timer]");
    const beats = root.querySelector(".beats");
    const duration = root.querySelector("select");
    const reset = root.querySelector(".reset");
    const toggle = root.querySelector(".toggle");
    const error = root.querySelector("[role=alert]");
    const saved = read();
    for (const value of durations) {
        duration.add(new Option(minutes.format(value), String(value), false, saved?.minutes === value));
    }

    // Only the length is a preference. Each new tab opens with a quiet, idle session.
    let mode = "idle";
    let elapsed = 0;
    let started;
    let timer;
    const animations = [];
    const total = () => Number(duration.value) * 60000;
    const position = () => mode === "running" ? Math.min(total(), win.performance.now() - started) : elapsed;

    function stopMotion() {
        for (const animation of animations) animation.cancel();
        animations.length = 0;
    }

    function syncMotion() {
        stopMotion();
        if (!motion.matches || doc.hidden || (mode !== "running" && mode !== "paused")) return;
        const time = position();
        for (const petals of root.querySelectorAll(".petals")) {
            const angle = petals.classList.contains("inner") ? -22.5 : 22.5;
            const closed = { transform: "scale(.72)", easing: "ease-in-out" };
            const open = { transform: `rotate(${angle}deg)`, easing: "ease-in-out", offset: inhale / cycle };
            const animation = petals.animate([closed, open, closed], { duration: cycle, iterations: Infinity });
            animation.currentTime = time;
            if (mode === "paused") animation.pause();
            animations.push(animation);
        }
    }

    function tick() {
        win.clearTimeout(timer);
        const time = position();
        if (mode === "running" && time >= total()) {
            elapsed = total();
            mode = "done";
            controls();
            stopMotion();
        }
        const left = Math.ceil((total() - time) / 1000);
        clock.textContent = number.format(Math.floor(left / 60)) + ":" + seconds.format(left % 60);
        const within = time % cycle;
        const breathingIn = within < inhale;
        // Announce phase changes, never the individual seconds.
        const cue = mode === "running" ? (breathingIn ? "Inhale" : "Exhale")
            : mode === "done" ? "Done" : mode === "paused" ? "Paused" : "";
        if (cue !== phase.dataset.cue) {
            phase.dataset.cue = cue;
            phase.textContent = cue;
        }
        const length = breathingIn ? inhale : cycle - inhale;
        const dots = reset.hidden ? 0 : length / 1000;
        if (beats.childElementCount !== dots) {
            beats.replaceChildren(...Array.from({ length: dots }, () => doc.createElement("i")));
        }
        const spent = Math.floor((within - (breathingIn ? 0 : inhale)) / 1000);
        Array.from(beats.children).forEach((dot, i) => dot.classList.toggle("spent", i < spent));
        if (mode === "running" && !doc.hidden) timer = win.setTimeout(tick, Math.ceil(1000 - time % 1000));
    }

    function controls() {
        const running = mode === "running";
        const active = running || mode === "paused";
        if (!active && reset.matches(":focus")) toggle.focus({ preventScroll: true });
        duration.hidden = active;
        reset.hidden = !active;
        toggle.querySelector("span").textContent = running ? "Pause" : active ? "Resume" : "Start";
        toggle.querySelector("path").setAttribute("d", running ? "M6 5h4v14H6Zm8 0h4v14h-4Z" : "M7 4v16l13-8Z");
    }

    function render() {
        controls();
        tick();
        syncMotion();
    }
    duration.addEventListener("change", () => {
        error.hidden = write({ minutes: Number(duration.value) });
        mode = "idle";
        elapsed = 0;
        render();
    }, { signal });
    toggle.addEventListener("click", () => {
        if (mode === "running") {
            elapsed = position();
            mode = elapsed === total() ? "done" : "paused";
        } else {
            if (mode !== "paused") elapsed = 0;
            started = win.performance.now() - elapsed;
            mode = "running";
        }
        render();
    }, { signal });
    reset.addEventListener("click", () => {
        mode = "idle";
        elapsed = 0;
        render();
        toggle.focus({ preventScroll: true });
    }, { signal });
    doc.addEventListener("visibilitychange", () => {
        tick();
        syncMotion();
    }, { signal });
    motion.addEventListener("change", syncMotion, { signal });
    signal.addEventListener("abort", () => {
        win.clearTimeout(timer);
        stopMotion();
    }, { once: true });
    render();
}
