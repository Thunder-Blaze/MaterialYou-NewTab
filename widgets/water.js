// Material You New Tab · GPL-3.0
const defaultGoal = 8;
const maxGoal = 24;
const maxCount = 999;

function dayKey(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(n => String(n).padStart(2, "0")).join("-");
}

export function mount({ root, read, write, signal, locale }) {
    if (signal.aborted) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const number = new Intl.NumberFormat(locale);
    root.innerHTML = `
        <style>
            .water {
                --tone: color-mix(in srgb, var(--accent) 65%, var(--ink));
                --tint: color-mix(in srgb, var(--accent) 22%, var(--surface));
                container: water / size;
                display: flex;
                flex-direction: column;
                align-items: center;
                height: 100%;
                gap: 9px;
            }
            .reading, .controls, .actions { width: min(100%, 25rem); }
            .reading {
                flex: 1;
                display: grid;
                grid-template-columns: 51% 1fr;
                align-items: center;
                gap: 3%;
                min-height: 0;
            }
            .glass {
                color: var(--accent);
                display: block;
                justify-self: center;
                width: 100%;
                height: 100%;
                min-height: 0;
            }
            .liquid { transform: translateY(var(--level)); }
            .glass:not(.full) .check, .glass:not(.empty) .drop { display: none; }
            .amount { display: grid; gap: 5px; justify-items: start; line-height: 1.2; }
            .amount > span { font-size: clamp(.82rem, 5.7cqi, 1rem); font-weight: 500; }
            .amount bdi {
                display: flex;
                align-items: baseline;
                gap: .12em;
                font-size: clamp(1.7rem, 21cqi, 4.75rem);
                font-weight: 600;
                line-height: 1;
                letter-spacing: -.06em;
            }
            .amount bdi.long { font-size: clamp(1.35rem, 15cqi, 3.4rem); }
            .amount small { color: var(--tone); font-size: .48em; letter-spacing: -.025em; opacity: 1; }
            .marks { display: flex; width: 100%; gap: 3px; margin-block-start: 7px; }
            .marks i { flex: 1; border-radius: 5px; height: 7px; background: var(--tint); }
            .marks .filled { background: var(--tone); }
            .marks.dense { gap: 1px; }
            .controls {
                display: flex;
                align-items: center;
                gap: 8px;
                justify-content: space-between;
                padding-inline-start: .5em;
                font-weight: 500;
                font-size: .94em;
            }
            .controls select {
                min-height: 36px;
                border-radius: 20px;
                padding: .22em .65em;
                font-weight: 600;
                min-width: 4.7em;
                text-align: center;
            }
            .actions { display: flex; flex-wrap: wrap; gap: 8px; }
            .actions button {
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: .4rem .75rem;
                min-height: 44px;
                font-weight: 600;
            }
            .actions svg {
                width: 20px; fill: none; stroke: currentColor; stroke-width: 2.2;
                stroke-linecap: round; stroke-linejoin: round; flex: none;
            }
            .add { background: var(--tone); color: var(--surface); flex: 1 1 0; }
            .add:hover { background: var(--ink); }
            .undo:dir(rtl) svg { transform: scaleX(-1); }
            .actions small { flex-basis: 100%; text-align: center; }
            @container water (width < 20rem) {
                .actions .undo { width: 44px; }
                .undo span { display: none; }
            }
            @container water (width < 13.5rem) {
                .actions button { padding-inline: .5rem; font-size: .91em; }
                .amount { gap: 3px; }
            }
            .water:has(small[role=alert]:not([hidden])) .marks { display: none; }
            @media (prefers-reduced-motion: no-preference) {
                .liquid { transition: transform .48s cubic-bezier(.22,.75,.26,1); }
            }
            @media (forced-colors: active) {
                .actions button { border: 1px solid ButtonText; }
                .glass { forced-color-adjust: none; color: Highlight; --tone: CanvasText; --surface: Canvas; --tint: Canvas; }
                .marks i { border: 1px solid CanvasText; }
                .marks .filled { background: CanvasText; }
            }
        </style>
        <div class="water">
            <div class="reading">
                <svg class="glass" viewBox="0 0 160 160" aria-hidden="true" fill="currentColor">
                    <defs>
                        <clipPath id="vessel"><path d="M33 24h94l-13 105q-1 9-10 9H56q-9 0-10-9Z"/></clipPath>
                    </defs>
                    <path fill="var(--soft)" d="M6 73Q-1 33 42 18T117 13Q154 25 154 72T132 136Q104 157 60 150T6 73Z"/>
                    <ellipse cx="80" cy="140" rx="45" ry="7" fill="var(--tint)"/>
                    <path fill="var(--surface)" d="M33 24h94l-13 105q-1 9-10 9H56q-9 0-10-9Z"/>
                    <g clip-path="url(#vessel)">
                        <g class="liquid">
                            <path opacity=".55" d="M25 0Q48-10 79 0t56 0v130H25Z"/>
                            <path d="M25 0Q51 12 81 0t54 0v130H25Z"/>
                            <path fill="var(--tone)" opacity=".42" d="M25 17q26-8 55 0t55 0v116H25Z"/>
                            <g fill="var(--surface)" opacity=".7">
                                <circle cx="65" cy="14" r="3.8"/><circle cx="59" cy="25" r="2.2"/>
                                <circle cx="94" cy="34" r="3"/><circle cx="103" cy="17" r="2.3"/>
                            </g>
                        </g>
                        <path d="m47 40 7 58" stroke="var(--surface)" opacity=".75" stroke-width="5" stroke-linecap="round"/>
                    </g>
                    <g fill="none" stroke="var(--tone)" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M33 24h94l-13 105q-1 9-10 9H56q-9 0-10-9Z" stroke-width="5"/>
                        <path d="M114 48h-10m7 20h-5m2 20H98m7 20h-5" stroke-width="3.5"/>
                    </g>
                    <path class="drop" fill="var(--tone)" d="M79 51C75 61 62 72 62 82a17 17 0 0 0 34 0c0-10-13-21-17-31Z"/>
                    <path class="drop" fill="none" stroke="var(--surface)" stroke-linecap="round" stroke-width="3.4" d="M69 81q0 7 6 9"/>
                    <path class="check" fill="none" stroke="var(--surface)" stroke-linecap="round" stroke-linejoin="round" stroke-width="6" d="m62 79 11 11 22-26"/>
                    <path d="M18 46q2 11 10 12-8 1-10 12-2-11-10-12 8-1 10-12Zm120 30q2 13 12 14-10 1-12 14-2-13-12-14 10-1 12-14Z"/>
                    <circle cx="138" cy="61" r="4"/><circle cx="28" cy="108" r="3.5"/>
                </svg>
                <div class="amount" role="status" aria-atomic="true">
                    <span>Glasses today</span>
                    <bdi dir="ltr"><strong></strong><small></small></bdi>
                    <div class="marks" aria-hidden="true"></div>
                </div>
            </div>
            <label class="controls">Daily goal<select></select></label>
            <div class="actions">
                <button class="add" type="button">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    Add glass
                </button>
                <button class="undo" type="button" aria-label="Undo" title="Undo">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 3 10l5 5M3 10h10a7 7 0 0 1 7 7v2"/></svg>
                    <span>Undo</span>
                </button>
                <small role="alert" hidden>Couldn’t save. Try again.</small>
            </div>
        </div>`;
    const glass = root.querySelector(".glass");
    const count = root.querySelector("strong");
    const target = root.querySelector(".amount small");
    const marks = root.querySelector(".marks");
    const goal = root.querySelector("select");
    const add = root.querySelector(".add");
    const undo = root.querySelector(".undo");
    const error = root.querySelector("[role=alert]");
    for (let i = 1; i <= maxGoal; i++) goal.add(new Option(number.format(i), String(i)));

    function load() {
        const day = dayKey(new Date());
        const data = read();
        return {
            day,
            goal: Number.isInteger(data?.goal) && data.goal >= 1 && data.goal <= maxGoal ? data.goal : defaultGoal,
            count: data?.day === day && Number.isInteger(data.count) && data.count >= 0 && data.count <= maxCount
                ? data.count : 0
        };
    }

    let shown;
    function render(state) {
        const { count: glasses, goal: limit } = state;
        if (goal.value !== String(limit)) goal.value = String(limit);
        // Ignore unrelated storage events without re-announcing the same total.
        if (shown?.count === glasses && shown.goal === limit) return;
        shown = state;
        count.textContent = number.format(glasses);
        count.parentElement.classList.toggle("long", glasses >= 100 || (glasses >= 10 && limit >= 10));
        target.textContent = " / " + number.format(limit);
        const focused = root.getRootNode().activeElement;
        add.disabled = glasses >= maxCount;
        undo.disabled = glasses === 0;
        if (undo.disabled && focused === undo) add.focus({ preventScroll: true });
        if (add.disabled && focused === add) undo.focus({ preventScroll: true });
        glass.classList.toggle("empty", !glasses);
        glass.classList.toggle("full", glasses >= limit);
        // The rim and base are at 24 and 138. Move the crests out of sight
        // when the glass is completely full or empty.
        const level = !glasses ? 145 : glasses >= limit ? 17 : 138 - glasses / limit * 114;
        glass.style.setProperty("--level", level + "px");
        marks.classList.toggle("dense", limit > 12);
        marks.replaceChildren(...Array.from({ length: limit }, (_, i) => {
            const mark = doc.createElement("i");
            if (i < glasses) mark.className = "filled";
            return mark;
        }));
    }

    // Read on each edit so a suspended tab cannot apply a change to yesterday's
    // count, or replace more recent entries made in another tab.
    function update(changes) {
        const previous = load();
        const next = changes(previous);
        const saved = write(next);
        error.hidden = saved;
        render(saved ? next : previous);
    }
    add.addEventListener("click", () => update(state => ({ ...state, count: Math.min(maxCount, state.count + 1) })), { signal });
    undo.addEventListener("click", () => update(state => ({ ...state, count: Math.max(0, state.count - 1) })), { signal });
    goal.addEventListener("change", () => update(state => ({ ...state, goal: Number(goal.value) })), { signal });

    let timer;
    function refresh() {
        win.clearTimeout(timer);
        // Construct the next local midnight, including on 23- and 25-hour days.
        const midnight = new Date();
        midnight.setHours(24, 0, 0, 0);
        render(load());
        timer = win.setTimeout(refresh, Math.max(0, midnight.getTime() - Date.now()));
    }
    win.addEventListener("storage", refresh, { signal });
    doc.addEventListener("visibilitychange", refresh, { signal });
    signal.addEventListener("abort", () => win.clearTimeout(timer), { once: true });
    refresh();
}
