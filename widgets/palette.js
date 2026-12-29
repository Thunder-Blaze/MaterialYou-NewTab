const HEX = /^#[0-9a-f]{6}$/i;
const validColor = value => typeof value === "string" && HEX.test(value);
// Hue offsets for neighboring, split-complementary and triadic variations.
const HARMONIES = [
    [-16, 26, 112, 8], [22, -38, -154, -12], [-32, 122, 238, 26],
    [14, 152, 208, -20], [-24, -58, -98, -36], [32, -118, 124, 46]
];

function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function foreground(hex) {
    const [r, g, b] = rgb(hex).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b > .179 ? "#000" : "#fff";
}

function companions(seed, variation) {
    const [r, g, b] = rgb(seed);
    const high = Math.max(r, g, b), low = Math.min(r, g, b);
    const light = (high + low) / 2, delta = high - low;
    const hue = !delta ? 215 : 60 * (high === r ? (g - b) / delta :
        high === g ? (b - r) / delta + 2 : (r - g) / delta + 4);
    const saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
    // Keep the range usable even for white, black and near-neutral seeds.
    const tones = [.22, .46, .68, .87];
    return HARMONIES[variation].map((offset, i) => {
        const h = hue + offset;
        const s = .13 + saturation * [.64, .78, .8, .68][i];
        const l = tones[i] + (light - .5) * .14 + (variation % 2 ? .025 : -.015);
        // HSL to sRGB, quantized once for the swatch, clipboard and storage.
        const channel = n => {
            const k = (n + h / 30 + 12) % 12;
            const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
            return Math.round(255 * c).toString(16).padStart(2, "0");
        };
        return ("#" + channel(0) + channel(8) + channel(4)).toUpperCase();
    });
}

export function mount({ root, read, write, signal }) {
    if (signal.aborted) return;
    const saved = read();
    let seed = validColor(saved?.seed) ? saved.seed.toUpperCase() : "#6750A4";
    let variation = Number.isInteger(saved?.variation) && HARMONIES[saved.variation] ? saved.variation : 0;
    const swatches = companions(seed, variation).map((hex, i) => {
        const item = saved?.swatches?.[i];
        return validColor(item?.hex) ? { hex: item.hex.toUpperCase(), locked: item.locked === true } :
            { hex, locked: false };
    });

    root.innerHTML = `
        <style>
            .palette { height: 100%; display: flex; flex-direction: column; gap: 8px; container-type: inline-size;
                --tone: color-mix(in srgb, var(--accent) 72%, var(--ink)); }
            .palette .tools, .palette .seed, .palette .swatch, .palette .actions {
                display: flex; align-items: center; gap: 6px; }
            .palette .seed { flex: 1; border-radius: 28px; padding: 4px; gap: 2px; background: var(--soft);
                border: 1px solid var(--line); }
            .palette button { display: inline-flex; justify-content: center; align-items: center; gap: 8px;
                flex: none; color: inherit; width: 34px; min-height: 34px; padding: 0; border-radius: 22px;
                background: transparent; }
            .palette button:enabled:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
            .palette svg { width: 18px; height: 18px; pointer-events: none; flex: none; stroke: currentColor;
                stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; fill: none; }
            .palette .generate { background: var(--tone); color: var(--surface); width: 44px; height: 44px; }
            .palette .generate:enabled:hover { background: var(--ink); }
            .palette .generate svg { width: 21px; height: 21px; }
            .palette .generate span { display: none; }
            .palette input[type=color] { width: 34px; height: 34px; flex: none; border-radius: 50%; border: 0;
                padding: 0; background: none; cursor: pointer; filter: var(--photo-correction, none);
                forced-color-adjust: none; }
            .palette input::-webkit-color-swatch-wrapper { padding: 0; }
            .palette input::-webkit-color-swatch { border-radius: 50%; border: 1px solid #7776; }
            .palette input::-moz-color-swatch { border-radius: 50%; border: 1px solid #7776; }
            .palette .hex, .palette .code { font: 600 1em/1.3 ui-monospace, monospace; letter-spacing: .015em; }
            .palette .hex { text-align: center; background: none; flex: 1; padding: 0; border: 0; height: 34px; }
            .palette .swatches { display: grid; flex: 1; grid-template-rows: repeat(4, minmax(32px, 1fr));
                gap: 3px; filter: var(--photo-correction, none); forced-color-adjust: none; }
            .palette .swatch { border-radius: 6px; padding-inline: 4px; gap: 2px; }
            .palette .swatch button { min-height: 32px; }
            .palette .swatch:first-child { border-start-start-radius: 20px; border-start-end-radius: 20px; }
            .palette .swatch:last-child { border-end-start-radius: 20px; border-end-end-radius: 20px; }
            .palette .swatch .copy { flex: 1; justify-content: flex-start; padding-inline-start: 12px;
                height: 100%; border-radius: inherit; }
            .palette .lock { width: 36px; height: min(100%, 40px); }
            .palette .lock[aria-pressed=true] { background: color-mix(in srgb, currentColor 18%, transparent); }
            .palette .lock[aria-pressed=true] .open, .palette .lock[aria-pressed=false] .closed,
            .palette .copied .sheets, .palette .copy:not(.copied) .check { display: none; }
            .palette .actions { justify-content: space-between; line-height: 1.25; }
            .palette .actions button { padding-inline: 10px; width: auto; background: var(--soft); flex: 0 1 auto; }
            .palette:has(.actions:not([hidden])), .palette:has(.manual) { gap: 4px; }
            .palette .announce { line-height: 1.2; }
            .palette .announce:not(.manual) { position: absolute; width: 1px; height: 1px; overflow: hidden;
                clip-path: inset(50%); }
            .palette :focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
            .palette input[type=color]:focus-visible { outline: 3px double #fff; box-shadow: 0 0 0 2px #111; }
            @container (max-width: 200px) {
                .palette .tools { gap: 4px; }
                .palette .seed { padding: 2px; gap: 0; }
                .palette .hex { font-size: .88em; }
                .palette input[type=color], .palette .seed button { height: 30px; width: 30px; min-height: 30px; }
                .palette .generate { height: 40px; width: 40px; }
            }
            @container (min-width: 340px) {
                .palette .generate { width: auto; padding-inline: 16px; max-width: 45%; }
                .palette .generate span { display: inline; }
                .palette .swatch { padding-inline: 10px; }
                .palette .code { font-size: 1.12em; }
            }
        </style>
        <div class="palette">
            <div class="tools">
                <div class="seed">
                    <input type="color" aria-label="Seed color" title="Seed color">
                    <input class="hex" id="seed-hex" type="text" dir="ltr" aria-label="Hex color" title="Hex color"
                        autocomplete="off" autocapitalize="characters" spellcheck="false"
                        maxlength="7" pattern="#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})" required>
                </div>
                <button class="generate" type="button" aria-label="Regenerate" title="Regenerate">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8.5 8.5 0 0 1 14-3l2 2m0-5v5h-5M20 15a8.5 8.5 0 0 1-14 3l-2-2m0 5v-5h5"/></svg>
                    <span>Regenerate</span>
                </button>
            </div>
            <div class="swatches"></div>
            <div class="actions" hidden><small role="alert">Not saved</small><button type="button">Retry save</button></div>
            <small class="announce" role="status"></small>
        </div>
        <template>
            <div class="swatch">
                <button type="button" class="copy" aria-label="Copy" title="Copy">
                    <span dir="ltr" class="code"></span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path class="sheets" d="M9 9h11v12H9zM15 5V3H4v12h1"/>
                        <path class="check" d="m5 12 4 4 10-10"/>
                    </svg>
                </button>
                <button type="button" class="lock" aria-label="Lock color" aria-pressed="false">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="5" y="10" width="14" height="11" rx="3"/>
                        <path class="open" d="M8 10V7a4 4 0 0 1 8 0"/>
                        <path class="closed" d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2"/>
                    </svg>
                </button>
            </div>
        </template>`;
    const find = selector => root.querySelector(selector);
    const picker = find("input[type=color]");
    const field = find(".hex");
    const generate = find(".generate");
    const actions = find(".actions");
    const status = find(".announce");
    const sample = find("template").content.firstElementChild;
    const seedCopy = sample.querySelector(".copy").cloneNode(true);
    seedCopy.querySelector(".code").remove();
    seedCopy.setAttribute("aria-describedby", field.id);
    find(".seed").append(seedCopy);

    let timer, copyId = 0;
    function resetCopy() {
        ++copyId;
        clearTimeout(timer);
        find(".copied")?.classList.remove("copied");
        status.classList.remove("manual");
        status.textContent = "";
    }

    async function copy(button, color, text) {
        resetCopy();
        const attempt = copyId;
        try {
            await navigator.clipboard.writeText(color);
            if (signal.aborted || attempt !== copyId) return;
            button.classList.add("copied");
            status.textContent = "Copied " + color;
            timer = setTimeout(resetCopy, 1800);
        } catch {
            if (signal.aborted || attempt !== copyId) return;
            if (text === field) {
                field.focus({ preventScroll: true });
                field.select();
            } else root.ownerDocument.getSelection()?.selectAllChildren(text);
            status.classList.add("manual");
            status.textContent = "Color selected. Use your device’s Copy command.";
            timer = setTimeout(resetCopy, 5000);
        }
    }

    function save() {
        actions.hidden = write({ seed, variation, swatches });
    }

    const rows = swatches.map((swatch, i) => {
        const row = sample.cloneNode(true);
        const code = row.querySelector(".code");
        const lock = row.querySelector(".lock");
        const button = row.querySelector(".copy");
        code.id = "color-" + i;
        for (const control of [button, lock]) control.setAttribute("aria-describedby", code.id);
        button.addEventListener("click", () => copy(button, code.textContent, code), { signal });
        lock.addEventListener("click", () => {
            swatch.locked = !swatch.locked;
            render();
            save();
        }, { signal });
        find(".swatches").append(row);
        return { row, code, lock };
    });

    function render() {
        resetCopy();
        picker.value = field.value = seed;
        generate.disabled = swatches.every(swatch => swatch.locked);
        rows.forEach(({ row, code, lock }, i) => {
            const { hex, locked } = swatches[i];
            code.textContent = hex;
            row.style.backgroundColor = hex;
            row.style.color = foreground(hex);
            lock.setAttribute("aria-pressed", String(locked));
            lock.title = locked ? "Unlock color" : "Lock color";
        });
    }

    function regenerate() {
        companions(seed, variation).forEach((hex, i) => {
            if (!swatches[i].locked) swatches[i].hex = hex;
        });
        render();
        save();
    }
    function choose(color) {
        field.value = color.toUpperCase();
        if (seed === field.value) return;
        seed = field.value;
        regenerate();
    }
    function commitField() {
        if (!field.validity.valid) {
            field.value = seed;
            return;
        }
        const digits = field.value.replace("#", "");
        choose("#" + (digits.length === 3 ? digits.replace(/./g, "$&$&") : digits));
    }
    picker.addEventListener("change", () => choose(picker.value), { signal });
    field.addEventListener("change", commitField, { signal });
    field.addEventListener("keydown", event => {
        if (event.key === "Escape") field.value = seed;
        if (event.key === "Enter" && field.reportValidity()) commitField();
    }, { signal });
    seedCopy.addEventListener("click", () => copy(seedCopy, seed, field), { signal });
    generate.addEventListener("click", () => {
        variation = (variation + 1) % HARMONIES.length;
        regenerate();
    }, { signal });
    find(".actions button").addEventListener("click", () => {
        save();
        if (actions.hidden) field.focus({ preventScroll: true });
    }, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    render();
}
