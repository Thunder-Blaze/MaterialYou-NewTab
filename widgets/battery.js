const styles = `
    .battery {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        container-type: size;
        height: 100%;
        min-height: 210px;
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --charge: color-mix(in srgb, var(--accent) 80%, var(--ink));
    }
    .battery-dial {
        display: grid;
        justify-items: center;
        align-content: center;
        gap: 3px;
        position: relative;
        flex: none;
        width: min(65cqh, 81cqw, 270px);
        aspect-ratio: 1;
        margin-bottom: clamp(10px, 5cqh, 22px);
        border-radius: 50%;
        background: var(--tint);
    }
    .battery-ring { position: absolute; inset: 0; width: 100%; height: 100%; }
    .battery-ring circle { fill: none; stroke-width: 9; stroke: var(--line, var(--outline)); }
    .battery-ring .charge { stroke: var(--charge); stroke-linecap: round; }
    .battery-symbol { width: 23%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .battery-dial strong {
        font: 600 min(15cqh, 19cqw, 62px)/1.12 system-ui, sans-serif;
        letter-spacing: -.055em;
        font-variant-numeric: tabular-nums;
    }
    .battery meter { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
    .battery .state { font-size: 1.05rem; font-weight: 600; }
    .battery .estimate { font-size: .85rem; max-width: 26ch; line-height: 1.4; opacity: .82; }
    .battery.idle .battery-dial { width: min(38cqh, 48cqw, 124px); }
    .battery.idle .battery-symbol { width: 48%; }
    @media (forced-colors: active) {
        .battery-ring circle { stroke: GrayText; }
        .battery-ring .charge { stroke: Highlight; }
    }
`;

function shape(tag, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
}

export function mount({ root, signal, locale }) {
    if (signal.aborted) return;

    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "battery";
    panel.setAttribute("role", "status");
    const dial = document.createElement("div");
    dial.className = "battery-dial";
    const symbol = shape("svg", { class: "battery-symbol", viewBox: "0 0 32 24", "aria-hidden": true });
    const outline = shape("rect", { x: 2, y: 5, width: 25, height: 14, rx: 3 });
    const terminal = shape("path", { d: "M30 10v4" });
    const fill = shape("rect", { x: 5, y: 8, height: 8, rx: 1, fill: "currentColor", stroke: "none" });
    const bolt = shape("path", { d: "M18 2 9 14h6l-1 8 9-12h-6z", fill: "currentColor" });
    const state = document.createElement("div");
    state.className = "state";
    const estimate = document.createElement("div");
    estimate.className = "estimate";
    panel.append(dial, state, estimate);
    root.append(style, panel);

    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    const hours = new Intl.NumberFormat(locale, { style: "unit", unit: "hour" });
    const minutes = new Intl.NumberFormat(locale, { style: "unit", unit: "minute" });

    function idle(title, detail = "") {
        panel.classList.add("idle");
        symbol.replaceChildren(outline, terminal, shape("path", { d: "M7 2l16 20" }));
        dial.replaceChildren(symbol);
        state.textContent = title;
        estimate.textContent = detail;
    }

    function showBattery(battery) {
        if (signal.aborted) return;

        const ring = shape("svg", { class: "battery-ring", viewBox: "0 0 120 120", "aria-hidden": true });
        const track = shape("circle", { cx: 60, cy: 60, r: 54, pathLength: 100 });
        const charge = track.cloneNode();
        charge.setAttribute("class", "charge");
        charge.setAttribute("transform", "rotate(-90 60 60)");
        ring.append(track, charge);
        const level = document.createElement("strong");
        const meter = document.createElement("meter");
        meter.setAttribute("aria-label", "Battery level");

        function update() {
            const { charging, level: fraction, chargingTime, dischargingTime } = battery;
            if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) {
                idle("Battery level unavailable", "Waiting for a reading.");
                return;
            }
            panel.classList.remove("idle");
            if (!dial.contains(ring)) dial.replaceChildren(ring, symbol, level, meter);
            const full = charging && fraction === 1;
            if (charging && !full) symbol.replaceChildren(bolt);
            else symbol.replaceChildren(outline, terminal, fill);
            fill.setAttribute("width", 19 * fraction);
            charge.setAttribute("stroke-dasharray", `${fraction * 100} 100`);
            charge.style.visibility = fraction ? "visible" : "hidden";
            level.textContent = percent.format(fraction);
            state.textContent = full ? "Fully charged" : charging ? "Charging" : fraction <= .15 ? "Low battery" : "On battery";
            meter.value = fraction;

            const seconds = charging ? chargingTime : dischargingTime;
            estimate.textContent = "";
            if (full || !Number.isFinite(seconds) || seconds <= 0) return;
            const total = Math.ceil(seconds / 60);
            const parts = [];
            if (total >= 60) parts.push(hours.format(Math.floor(total / 60)));
            if (total % 60) parts.push(minutes.format(total % 60));
            estimate.textContent = `${parts.join(" ")} ${charging ? "until full" : "remaining"}`;
        }

        for (const event of ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"]) {
            battery.addEventListener(event, update, { signal });
        }
        update();
    }

    async function connect() {
        try {
            if (typeof navigator.getBattery !== "function") {
                idle("Battery unavailable", "This browser doesn’t share battery information.");
                return;
            }
            showBattery(await navigator.getBattery());
        } catch {
            if (!signal.aborted) idle("Battery unavailable", "Could not access battery information.");
        }
    }

    idle("Checking battery…");
    connect();
}
