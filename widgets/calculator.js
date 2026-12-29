const maxLength = 256;

const styles = `
    .calculator {
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        container-type: size;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 246px;
        font-variant-numeric: tabular-nums;
    }
    .calc-display {
        display: grid;
        gap: clamp(0px, 1.4cqh - 4px, 8px);
        padding: clamp(4px, 3cqh - 4px, 14px) clamp(8px, 4cqw, 18px);
        border-radius: clamp(16px, 4cqh, 24px);
        background: var(--tint);
        margin-bottom: clamp(5px, 2cqh, 14px);
    }
    .calc-settings { display: flex; justify-content: space-between; gap: 4px; }
    .calc-settings select {
        min-width: 0;
        border: 0;
        padding: 0 5px;
        height: clamp(25px, 7cqh, 36px);
        border-radius: 20px;
        background-color: var(--surface);
        font: 600 clamp(12px, 2.7cqh, 14px)/1 system-ui, sans-serif;
        cursor: pointer;
    }
    .calc-display input {
        width: 100%;
        min-width: 0;
        height: clamp(24px, 6cqh, 38px);
        padding: 0 4px;
        border: none;
        border-radius: 6px;
        background: transparent;
        font-size: clamp(16px, 3.8cqh, 22px);
        text-align: right;
    }
    .calc-display input::placeholder { color: color-mix(in srgb, currentColor 68%, transparent); opacity: 1; }
    .calc-display output {
        padding-inline: 4px;
        text-align: right;
        overflow-wrap: anywhere;
        font: 600 min(clamp(23px, 9cqh, 44px), 142cqw / var(--digits, 1))/1.1 system-ui, sans-serif;
        letter-spacing: -.035em;
    }
    .calc-display input[aria-invalid] + output {
        font: 600 .82rem/1.2 system-ui, sans-serif;
        letter-spacing: 0;
    }
    .calc-pad {
        flex: 1 1 0;
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        grid-auto-rows: minmax(24px, 1fr);
        gap: clamp(3px, 1.2cqh, 9px);
    }
    .calc-pad button {
        border: 0;
        padding: 0;
        min-width: 0;
        border-radius: 99px;
        background: var(--tint);
        font: 500 clamp(16px, 4cqh, 24px)/1 system-ui, sans-serif;
        touch-action: manipulation;
    }
    .calc-pad .function {
        order: -1;
        background: transparent;
        box-shadow: inset 0 0 0 1px var(--line, var(--outline));
        font-size: clamp(12px, 3cqh, 16px);
    }
    .calc-pad .operator {
        background: color-mix(in srgb, var(--accent) 25%, var(--surface));
        font-weight: 600;
    }
    .calc-pad .equals {
        background: var(--ink);
        color: var(--surface);
        font-weight: 700;
    }
    .calculator :focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
    .calc-pad button:hover { box-shadow: inset 0 0 0 2px currentColor; }
    .calc-pad button:active { border-radius: 10px; box-shadow: inset 0 0 0 3px currentColor; }
    .calc-warning { font: 500 12px/15px system-ui, sans-serif; margin-top: 1px; }
    .calculator [hidden] { display: none; }
    @container (height < 280px) {
        .calculator.unsaved .calc-display { padding-block: 1px; margin-bottom: 3px; }
        .calculator.unsaved .calc-pad { gap: 2px; }
    }
    @container (height < 435px) or (width >= 390px) {
        .calc-pad.scientific { grid-template-columns: repeat(6, minmax(0, 1fr)); }
        .calc-pad .function { order: 0; }
    }
`;

// Parse a bounded arithmetic expression. Powers associate to the right, before unary signs.
function calculate(source, degrees) {
    if (source.length > maxLength) throw new Error("Expression too long");
    const tokens = source.toLowerCase().replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-")
        .match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+|\S/g) || [];
    let index = 0;
    const halfTurn = degrees ? 180 : Math.PI;
    const angle = Math.PI / halfTurn;
    // Use exact zeros on the axes, including at the poles of tangent.
    const sin = x => x % halfTurn === 0 ? 0 : Math.sin(x * angle);
    const cos = x => Math.abs(x % halfTurn) === halfTurn / 2 ? 0 : Math.cos(x * angle);
    const functions = {
        sin, cos, tan: x => sin(x) / cos(x),
        asin: x => Math.asin(x) / angle,
        acos: x => Math.acos(x) / angle,
        atan: x => Math.atan(x) / angle,
        sqrt: Math.sqrt, "√": Math.sqrt, log: Math.log10, ln: Math.log, abs: Math.abs,
    };

    function take(token) {
        if (tokens[index] !== token) return false;
        index++;
        return true;
    }

    function checked(value) {
        if (!Number.isFinite(value)) throw new Error("Result undefined or out of range");
        return value;
    }

    function primary() {
        const token = tokens[index++];
        if (token === "π" || token === "pi") return Math.PI;
        if (token === "e") return Math.E;
        if (token === "(" || Object.hasOwn(functions, token)) {
            if (token !== "(" && !take("(")) throw new Error("Expected opening parenthesis");
            const value = sum();
            if (!take(")")) throw new Error("Expected closing parenthesis");
            return token === "(" ? value : checked(functions[token](value));
        }
        if (!/^[\d.]/.test(token)) throw new Error("Expected a number");
        return checked(Number(token));
    }

    function factor() {
        if (take("-")) return -factor();
        if (take("+")) return factor();
        let value = primary();
        while (take("%")) value /= 100;
        if (take("^")) value = checked(value ** factor());
        return value;
    }

    function product() {
        let value = factor();
        while (true) {
            if (take("/")) {
                const divisor = factor();
                if (!divisor) throw new Error("Cannot divide by zero");
                value = checked(value / divisor);
            } else if (take("*") || ["(", "π", "pi", "e"].includes(tokens[index])
                || Object.hasOwn(functions, tokens[index])) {
                value = checked(value * factor());
            } else return value;
        }
    }

    function sum() {
        let value = product();
        while (true) {
            if (take("+")) value = checked(value + product());
            else if (take("-")) value = checked(value - product());
            else return value;
        }
    }

    const result = sum();
    if (index !== tokens.length) throw new Error("Check the expression");
    return result;
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "calculator";
    const display = document.createElement("div");
    display.className = "calc-display";
    const settings = document.createElement("div");
    settings.className = "calc-settings";
    const mode = document.createElement("select");
    mode.setAttribute("aria-label", "Calculator mode");
    mode.add(new Option("Basic", "basic"));
    mode.add(new Option("Scientific", "scientific"));
    if (saved?.mode === "scientific") mode.value = "scientific";
    const angle = document.createElement("select");
    angle.setAttribute("aria-label", "Angle unit");
    angle.add(new Option("Degrees", "deg"));
    angle.add(new Option("Radians", "rad"));
    if (saved?.angle === "rad") angle.value = "rad";
    settings.append(mode, angle);

    const entry = document.createElement("input");
    entry.setAttribute("aria-label", "Expression");
    entry.dir = "ltr";
    entry.autocomplete = "off";
    entry.autocapitalize = "off";
    entry.enterKeyHint = "done";
    entry.spellcheck = false;
    entry.maxLength = maxLength;
    entry.placeholder = "2 + 3 × 4";
    const result = document.createElement("output");
    result.setAttribute("aria-label", "Result");
    result.dir = "ltr";
    result.textContent = "0";
    const warning = document.createElement("span");
    warning.className = "calc-warning";
    warning.dir = "auto";
    warning.setAttribute("role", "status");
    warning.hidden = true;
    const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 14, useGrouping: false });
    const scientific = new Intl.NumberFormat(locale, { maximumSignificantDigits: 14, notation: "scientific" });
    const decimal = format.formatToParts(1.5).find(part => part.type === "decimal").value;
    const digits = Array.from({ length: 10 }, (_, digit) => format.format(digit));
    let answer = null;

    function resetResult() {
        answer = null;
        entry.removeAttribute("aria-invalid");
        result.style.removeProperty("--digits");
        result.textContent = "0";
    }

    function solve() {
        resetResult();
        if (!entry.value.trim()) return;
        try {
            const source = entry.value.replaceAll(decimal, ".").replace(/\p{Nd}/gu, digit =>
                digits.includes(digit) ? String(digits.indexOf(digit)) : digit);
            answer = calculate(source, angle.value === "deg");
            const size = Math.abs(answer);
            const formatter = size >= 1e14 || (size > 0 && size < 1e-9) ? scientific : format;
            result.textContent = formatter.format(answer || 0);
            result.style.setProperty("--digits", result.textContent.length);
        } catch (error) {
            entry.setAttribute("aria-invalid", "true");
            result.textContent = error.message;
        }
    }

    function press(key) {
        if (key === "=") return solve();
        if (key === "C") {
            entry.value = "";
        } else {
            if (answer !== null && key !== "⌫") {
                const prior = answer < 0 ? `(${answer})` : String(answer);
                entry.value = /^[+−×÷^%]/.test(key) ? prior : "";
                entry.setSelectionRange(entry.value.length, entry.value.length);
            }
            const start = entry.selectionStart;
            const end = entry.selectionEnd;
            if (key === "⌫") {
                entry.setRangeText("", start === end ? Math.max(0, start - 1) : start, end, "end");
            } else if (entry.value.length + key.length - (end - start) <= maxLength) {
                entry.setRangeText(key, start, end, "end");
            }
        }
        resetResult();
    }

    const keypad = document.createElement("div");
    keypad.className = "calc-pad";
    keypad.dir = "ltr";
    keypad.setAttribute("role", "toolbar");
    keypad.setAttribute("aria-label", "Calculator keypad");
    function addKeys(keys, kind) {
        for (const [label, value = label, description] of keys) {
            const button = document.createElement("button");
            button.type = "button";
            button.tabIndex = -1;
            button.textContent = label;
            if (description) button.setAttribute("aria-label", description);
            if (kind) button.className = kind;
            button.addEventListener("click", () => press(value), { signal });
            keypad.append(button);
        }
    }

    // The compact layout keeps the number pad intact, with functions above and to its left.
    addKeys([["sin", "sin("], ["cos", "cos("], ["tan", "tan("],
        ["asin", "asin("], ["acos", "acos("], ["atan", "atan("]], "function");
    addKeys([["π", "π", "Pi"], ["e", "e", "Euler's number"]], "function");
    addKeys([["C", "C", "Clear"], ["("], [")"], ["⌫", "⌫", "Backspace"]], "operator");
    addKeys([["ln", "ln("], ["log", "log("]], "function");
    addKeys([["7"], ["8"], ["9"]]);
    addKeys([["÷", "÷", "Divide"]], "operator");
    addKeys([["√", "√(", "Square root"], ["^", "^", "Power"]], "function");
    addKeys([["4"], ["5"], ["6"]]);
    addKeys([["×", "×", "Multiply"]], "operator");
    addKeys([["x²", "^2", "Square"], ["abs", "abs("]], "function");
    addKeys([["1"], ["2"], ["3"]]);
    addKeys([["−", "−", "Subtract"]], "operator");
    addKeys([["%", "%", "Percent"], ["1/x", "^(-1)", "Reciprocal"]], "function");
    addKeys([["0"], [decimal]]);
    addKeys([["=", "=", "Equals"]], "equals");
    addKeys([["+", "+", "Add"]], "operator");
    display.append(settings, entry, result);
    panel.append(display, keypad, warning);
    root.append(style, panel);

    // Keep one tab stop and follow the visual order when the scientific keys reflow.
    function setTabStop(key) {
        const previous = keypad.querySelector('[tabindex="0"]');
        if (previous) previous.tabIndex = -1;
        key.tabIndex = 0;
    }
    keypad.addEventListener("focusin", event => setTabStop(event.target), { signal });
    keypad.addEventListener("keydown", event => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
        if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const keys = Array.from(keypad.querySelectorAll("button:not([hidden])"))
            .sort((a, b) => a.offsetTop - b.offsetTop || a.offsetLeft - b.offsetLeft);
        const columns = getComputedStyle(keypad).gridTemplateColumns.split(" ").length;
        const i = keys.indexOf(event.target);
        const index = {
            ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + columns, ArrowUp: i - columns,
            Home: 0, End: keys.length - 1,
        }[event.key];
        event.preventDefault();
        keys[(index + keys.length) % keys.length].focus();
    }, { signal });

    function updateMode() {
        angle.hidden = mode.value !== "scientific";
        entry.inputMode = angle.hidden ? "decimal" : "text";
        keypad.classList.toggle("scientific", !angle.hidden);
        for (const key of keypad.querySelectorAll(".function")) key.hidden = angle.hidden;
        setTabStop(keypad.querySelector("button:not([hidden])"));
    }
    function saveSettings() {
        updateMode();
        warning.hidden = write({ mode: mode.value, angle: angle.value });
        panel.classList.toggle("unsaved", !warning.hidden);
        warning.textContent = warning.hidden ? "" : "Could not save settings.";
        if (answer !== null || entry.hasAttribute("aria-invalid")) solve();
    }
    mode.addEventListener("change", saveSettings, { signal });
    angle.addEventListener("change", saveSettings, { signal });
    entry.addEventListener("input", resetResult, { signal });
    panel.addEventListener("keydown", event => {
        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.target.tagName === "SELECT") return;
        const typing = event.target === entry;
        const key = event.key;
        if (key === "=" || (typing && key === "Enter")) solve();
        else if (key === "Escape") press("C");
        else if (!typing && key === "Backspace") press("⌫");
        else if ((!typing || (answer !== null && entry.selectionStart === entry.value.length))
            && (/^[0-9+*/.^%()\-]$/.test(key) || key === decimal)) {
            press(({ "*": "×", "/": "÷", "-": "−" })[key] ?? key);
        } else return;
        event.preventDefault();
    }, { signal });
    updateMode();
}
