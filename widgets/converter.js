// [symbol, name, scale, zero point]. Subtract the zero point before scaling to the base unit.
const measurements = {
    Length: [
        ["m", "Metres", 1], ["ft", "Feet", 0.3048], ["km", "Kilometres", 1000], ["mi", "Miles", 1609.344],
        ["cm", "Centimetres", 0.01], ["mm", "Millimetres", 0.001], ["in", "Inches", 0.0254], ["yd", "Yards", 0.9144],
    ],
    Temperature: [
        ["°C", "Celsius", 1], ["°F", "Fahrenheit", 5 / 9, 32], ["K", "Kelvin", 1, 273.15],
    ],
    Mass: [
        ["kg", "Kilograms", 1], ["lb", "Pounds", 0.45359237], ["g", "Grams", 0.001],
        ["mg", "Milligrams", 0.000001], ["oz", "Ounces", 0.45359237 / 16], ["t", "Tonnes", 1000],
    ],
    Volume: [
        ["L", "Litres", 1], ["US gal", "US gallons", 3.785411784], ["mL", "Millilitres", 0.001],
        ["m³", "Cubic metres", 1000], ["US fl oz", "US fluid ounces", 3.785411784 / 128],
        ["imp gal", "Imperial gallons", 4.54609],
    ],
    Area: [
        ["m²", "Square metres", 1], ["ft²", "Square feet", 0.3048 ** 2], ["km²", "Square kilometres", 1e6],
        ["mi²", "Square miles", 1609.344 ** 2], ["ha", "Hectares", 10000], ["ac", "Acres", 43560 * 0.3048 ** 2],
    ],
    Speed: [
        ["km/h", "Kilometres per hour", 1], ["mph", "Miles per hour", 1.609344],
        ["m/s", "Metres per second", 3.6], ["kn", "Knots", 1.852],
    ],
    Time: [
        ["h", "Hours", 3600], ["min", "Minutes", 60], ["s", "Seconds", 1],
        ["ms", "Milliseconds", 0.001], ["d", "Days", 86400], ["wk", "Weeks", 604800],
    ],
    Data: [
        ["MB", "Megabytes", 1e6], ["MiB", "Mebibytes", 2 ** 20], ["bit", "Bits", 1 / 8], ["B", "Bytes", 1],
        ["kB", "Kilobytes", 1e3], ["GB", "Gigabytes", 1e9], ["TB", "Terabytes", 1e12],
        ["KiB", "Kibibytes", 2 ** 10], ["GiB", "Gibibytes", 2 ** 30], ["TiB", "Tebibytes", 2 ** 40],
    ],
};

const symbols = {
    Length: "M2 6h20v12H2z M6 6v5m4-5v3m4-3v5m4-5v3",
    Temperature: "M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0 M12 8v10 M18 5h3m-3 4h2",
    Mass: "M6 8h12l3 13H3z M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
    Volume: "m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10",
    Area: "M3 3h18v18H3z M7 17 17 7 M7 12v5h5 M12 7h5v5",
    Speed: "M4 19a10 10 0 1 1 16 0z M12 15l5-6 M6 12h1m5-6v1m5 5h1",
    Time: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20 M12 6v6l4 2",
    Data: "M3 4h18v7H3z M3 13h18v7H3z M7 7.5h1M7 16.5h1",
};

function icon(shape) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", shape);
    svg.append(path);
    return svg;
}

const styles = `
    .converter {
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --border: 1px solid var(--line, var(--outline));
        container-type: size;
        height: 100%;
        min-height: 246px;
        display: flex;
        flex-direction: column;
        font-variant-numeric: tabular-nums;
    }
    .converter svg {
        width: 21px;
        height: 21px;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.8;
        pointer-events: none;
    }
    .converter select {
        flex: 1;
        cursor: pointer;
        background-color: transparent;
        border: none;
        font: 600 13px/1.1 system-ui, sans-serif;
        text-overflow: ellipsis;
        padding: 0 4px;
        height: clamp(29px, 7cqh, 38px);
    }
    .converter option { background: var(--surface); color: var(--ink); }
    .converter label { display: flex; align-items: center; gap: 6px; font-size: .84rem; }
    .converter .measurement {
        background: var(--tint);
        border-radius: 24px;
        padding-inline: 14px 8px;
        margin-bottom: clamp(8px, 3cqh, 18px);
    }
    .measurement select { font-size: .94rem; height: clamp(36px, 8cqh, 46px); }
    .conversion {
        flex: 1 0 auto;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: clamp(2px, 1cqh, 8px);
        padding: 6px clamp(10px, 5cqw, 20px);
        border-radius: clamp(18px, 4cqh, 26px);
    }
    .conversion.source { border: var(--border); padding-bottom: 15px; }
    .conversion.target { background: var(--tint); padding-top: 15px; }
    .conversion select { text-align: end; }
    .conversion input, .conversion output {
        width: 100%;
        border: 0;
        background: transparent;
        padding: 2px 3px;
        border-radius: 6px;
        font: 600 clamp(16px, 157cqw / var(--length, 1), min(14cqw, clamp(25px, 8cqh, 44px)))/1.15 system-ui, sans-serif;
        letter-spacing: -.025em;
        text-align: right;
    }
    .conversion input { appearance: textfield; }
    .conversion input::-webkit-inner-spin-button { appearance: none; }
    .conversion output.message { font: 500 .94rem/1.6 system-ui, sans-serif; letter-spacing: 0; }
    .converter .swap {
        position: relative;
        z-index: 1;
        height: clamp(36px, 9cqh, 46px);
        aspect-ratio: 1;
        margin: clamp(-17px, -3cqh, -14px) auto;
        border-radius: 50%;
        background: var(--ink);
        color: var(--surface);
        outline: 4px solid var(--surface);
        padding: 0;
        display: grid;
        place-items: center;
        flex: none;
    }
    .converter .swap:is(:hover,:focus-visible) { box-shadow: inset 0 0 0 3px currentColor; }
    .converter .swap:active { transform: rotate(180deg); }
    .converter .equivalents { display: none; margin: 0; }
    @container (height >= 420px) {
        .converter .equivalents { display: block; }
        .equivalents div {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            gap: 8px;
            padding: clamp(7px, 1.8cqh, 15px) 4px;
            font: 13px/1.4 system-ui, sans-serif;
            border-bottom: var(--border);
        }
        .equivalents div:last-child { border-bottom: 0; }
        .equivalents dt { text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
        .equivalents dd { flex: none; margin: 0; font-weight: 600; }
    }
    @container (height < 510px) { .equivalents div:nth-child(n+4) { display: none; } }
    @container (height < 710px) { .equivalents div:nth-child(n+6) { display: none; } }
`;

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 });
    const scientific = new Intl.NumberFormat(locale, { maximumSignificantDigits: 12, notation: "scientific" });
    const short = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 });
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "converter";

    function field(name, group) {
        const label = document.createElement("label");
        if (name !== "Measurement") label.textContent = name;
        const control = document.createElement("select");
        control.setAttribute("aria-label", name);
        label.append(control);
        group.append(label);
        return control;
    }

    const category = field("Measurement", panel);
    category.parentElement.className = "measurement";
    const mark = icon(symbols.Length);
    category.before(mark);
    for (const name of Object.keys(measurements)) category.add(new Option(name, name));
    if (typeof saved?.category === "string" && Object.hasOwn(measurements, saved.category)) {
        category.value = saved.category;
    }
    const source = document.createElement("div");
    source.className = "conversion source";
    const target = document.createElement("div");
    target.className = "conversion target";
    const from = field("From", source);
    const to = field("To", target);
    const amount = document.createElement("input");
    amount.setAttribute("aria-label", "Value");
    amount.dir = "ltr";
    amount.inputMode = "decimal";
    amount.type = "number";
    amount.step = "any";
    amount.value = "1";
    amount.placeholder = "0";
    source.append(amount);
    const swap = document.createElement("button");
    swap.type = "button";
    swap.className = "swap";
    swap.title = "Swap units";
    swap.setAttribute("aria-label", swap.title);
    swap.append(icon("M8 20V4L3 9 M16 4v16l5-5"));
    const result = document.createElement("output");
    result.setAttribute("aria-label", "Converted value");
    result.dir = "ltr";
    target.append(result);
    const others = document.createElement("dl");
    others.setAttribute("aria-label", "Other units");
    others.className = "equivalents";
    const warning = document.createElement("span");
    warning.setAttribute("role", "status");
    warning.className = "muted";
    warning.hidden = true;
    panel.append(source, swap, target, others, warning);
    root.append(style, panel);

    function loadUnits(source, target) {
        const units = measurements[category.value];
        mark.firstChild.setAttribute("d", symbols[category.value]);
        for (const select of [from, to]) {
            select.replaceChildren();
            for (const [symbol, name] of units) {
                const label = `${name} (${symbol})`;
                const option = new Option(label.length > 19 ? name : label, symbol);
                option.title = label;
                select.add(option);
            }
        }
        from.value = units.some(([key]) => key === source) ? source : units[0][0];
        to.value = units.some(([key]) => key === target) ? target : units[1][0];
    }

    function equivalent(value, [, , scale, zero = 0], [symbol, , targetScale, targetZero = 0], formatter) {
        let converted = value;
        if (from.value !== symbol) {
            converted = (value - zero) * (scale / targetScale) + targetZero;
            // Offset conversions such as −459.67 °F to kelvin can leave a rounding residue at zero.
            if (Math.abs(converted) <= targetZero * Number.EPSILON) converted = 0;
        }
        if (!Number.isFinite(converted)) return null;
        const size = Math.abs(converted);
        if (size >= 1e12 || (size && size < 1e-7)) formatter = scientific;
        return `${formatter.format(converted || 0)} ${symbol}`;
    }

    function convert() {
        const value = amount.valueAsNumber;
        amount.style.setProperty("--length", Math.max(1, amount.value.length));
        const units = measurements[category.value];
        const unit = units[from.selectedIndex];
        from.title = from.selectedOptions[0].title;
        to.title = to.selectedOptions[0].title;
        const text = equivalent(value, unit, units[to.selectedIndex], format);
        result.classList.toggle("message", !text);
        result.textContent = text ?? (Number.isFinite(value) ? "Value out of range" : "Enter a number");
        result.style.setProperty("--length", result.textContent.length);
        others.replaceChildren();
        if (!text) return;
        for (const other of units) {
            if (other[0] === from.value || other[0] === to.value) continue;
            const converted = equivalent(value, unit, other, short);
            if (!converted) continue;
            const row = document.createElement("div");
            const name = document.createElement("dt");
            name.textContent = name.title = other[1];
            const measurement = document.createElement("dd");
            measurement.dir = "ltr";
            measurement.textContent = converted;
            row.append(name, measurement);
            others.append(row);
        }
    }

    function changeUnits() {
        convert();
        warning.hidden = write({ category: category.value, from: from.value, to: to.value });
        warning.textContent = warning.hidden ? "" : "Could not save unit preferences.";
    }

    category.addEventListener("change", () => {
        loadUnits();
        changeUnits();
    }, { signal });
    from.addEventListener("change", changeUnits, { signal });
    to.addEventListener("change", changeUnits, { signal });
    amount.addEventListener("input", convert, { signal });
    swap.addEventListener("click", () => {
        [from.value, to.value] = [to.value, from.value];
        changeUnits();
    }, { signal });
    loadUnits(saved?.from, saved?.to);
    convert();
}
