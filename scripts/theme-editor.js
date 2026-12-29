/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

(() => {
    const { normalizeHex, savedPalette } = window.ThemeHelpers;
    const dialog = document.getElementById("customThemeModal");
    const form = dialog.querySelector("form");
    const load = document.getElementById("loadPalette");
    const fields = {
        "--darkColor-blue": "primary",
        "--darkerColor-blue": "secondary",
        "--bg-color-blue": "background",
        "--accentLightTint-blue": "accent",
        "--textColorDark-blue": "text",
        "--whitishColor-blue": "highlight"
    };
    const controls = new Map();
    let original;
    let draft;

    function rgb(hex) {
        return hex.slice(1, 7).match(/../g).map(channel => parseInt(channel, 16));
    }

    // Position each role on the original branch's 16-step brightness scale.
    // Interpolate towards black or white, including for pure black/white seeds.
    function generatePalette(seed) {
        const channels = rgb(seed);
        const level = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
        function shade(step) {
            const target = step * 17;
            if (level === target) return seed.slice(0, 7);
            const end = target < level ? 0 : 255;
            const ratio = (target - level) / (end - level);
            return "#" + channels.map(value =>
                Math.round(value + (end - value) * ratio).toString(16).padStart(2, "0")
            ).join("");
        }
        return {
            "--darkColor-blue": shade(8),
            "--darkerColor-blue": shade(6),
            "--bg-color-blue": shade(12),
            "--accentLightTint-blue": shade(14),
            "--textColorDark-blue": shade(1),
            "--whitishColor-blue": shade(15)
        };
    }

    function composite(hex, background) {
        const alpha = hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;
        return rgb(hex).map((value, i) => value * alpha + background[i] * (1 - alpha));
    }

    function luminance(color) {
        const channels = color.map(value => {
            const n = value / 255;
            return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    }

    function updatePreview() {
        // Draft variables are scoped to the body. The stored palette, favicon
        // and first-paint colors remain unchanged until Save.
        for (const [key, value] of Object.entries(draft)) document.body.style.setProperty(key, value);
        // A translucent background may be over either a light or dark image.
        const readable = [0, 255].every(level => {
            const background = composite(draft["--bg-color-blue"], [level, level, level]);
            const text = luminance(composite(draft["--textColorDark-blue"], background));
            const bg = luminance(background);
            return (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05) >= 4.5;
        });
        document.getElementById("paletteContrast").hidden = readable;
    }

    function setDraft(palette) {
        draft = { ...palette };
        for (const [key, { picker, hex }] of controls) {
            picker.value = draft[key].slice(0, 7);
            hex.value = draft[key].toUpperCase();
        }
        updatePreview();
    }

    for (const [key, name] of Object.entries(fields)) {
        const field = document.createElement("div");
        const label = document.createElement("label");
        const picker = document.createElement("input");
        const hex = document.createElement("input");
        picker.type = "color";
        picker.id = name + "ColorPicker";
        label.htmlFor = picker.id;
        label.textContent = getTranslation("palette_" + name);
        hex.type = "text";
        hex.autocomplete = "off";
        hex.spellcheck = false;
        hex.dir = "ltr";
        hex.required = true;
        hex.maxLength = 9;
        hex.pattern = "#([a-fA-F0-9]{3,4}|[a-fA-F0-9]{6}|[a-fA-F0-9]{8})";
        hex.title = "#RGB, #RGBA, #RRGGBB, #RRGGBBAA";
        hex.setAttribute("aria-label", label.textContent + " (HEX)");
        picker.addEventListener("input", () => {
            draft[key] = picker.value;
            hex.value = picker.value.toUpperCase();
            updatePreview();
        });
        hex.addEventListener("input", () => {
            const color = normalizeHex(hex.value);
            if (!color) return;
            draft[key] = color;
            picker.value = color.slice(0, 7);
            updatePreview();
        });
        controls.set(key, { picker, hex });
        field.append(picker, label, hex);
        dialog.querySelector(".paletteInputs").appendChild(field);
    }

    function lastPalette() {
        return savedPalette() || savedPalette("customColorVariables");
    }

    document.getElementById("themeButton").addEventListener("click", () => {
        const style = getComputedStyle(document.documentElement);
        original = Object.fromEntries([...controls.keys()].map(key => [key, style.getPropertyValue(key).trim()]));
        load.hidden = !lastPalette();
        setDraft(original);
        dialog.showModal();
    });
    load.addEventListener("click", () => setDraft(lastPalette() || original));
    document.getElementById("generatePalette").addEventListener("click", () => {
        setDraft(generatePalette(draft["--darkColor-blue"]));
    });
    document.getElementById("resetColors").addEventListener("click", () => setDraft(original));
    document.getElementById("closeCustomThemeModal").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
        for (const key of controls.keys()) document.body.style.removeProperty(key);
    });
    form.addEventListener("submit", () => themeSettings.select({ palette: draft }));
})();
