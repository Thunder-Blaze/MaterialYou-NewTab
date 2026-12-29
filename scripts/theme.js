/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const darkModeCheckboxKey = "enableDarkModeCheckboxState";
const radioButtons = document.querySelectorAll("input.colorPlate");
const colorPicker = document.getElementById("colorPicker");
const colorPickerLabel = document.getElementById("rangColor");

// MediaQuery for system theme detection
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

// These startup hints are optional. A full profile must not strand the
// user behind the loading screen or prevent the theme controls from binding.
function saveThemeHint(key, value) {
    try {
        if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}

const syncThemeChange = (MediaQuery) => {
    document.body.setAttribute("sysTheme", MediaQuery.matches ? "systemDark" : "systemLight");
}

// Initialize system theme attribute immediately
syncThemeChange(systemTheme);

// The bundled scene sits behind Classic only. Wallpaper uploads retain priority.
const classicBackdrop = document.getElementById("classicBackdropToggle");
loadCheckboxState("classicBackdropState", classicBackdrop, true);
classicBackdrop.addEventListener("change", () => saveCheckboxState("classicBackdropState", classicBackdrop));

// ===== Segmented Control for Dark Mode =====
(function () {
    const preferredThemeKey = "preferredTheme";
    const segment = document.getElementById("themeSegment");
    const indicator = segment.querySelector(".themeIndicator");
    const buttons = segment.querySelectorAll(".themeSegBtn");

    // Move indicator to correct position
    function moveIndicator(theme) {
        const ltrIndex = theme === "light" ? 0 : theme === "dark" ? 1 : 2;
        // If RTL, reverse the index
        const index = isRTL ? 2 - ltrIndex : ltrIndex;
        indicator.style.transform = `translateX(${index * 100}%)`;
    }

    // Apply theme mode (light/dark/system)
    function applyThemeMode(theme) {
        saveThemeHint(preferredThemeKey, theme);
        segment.dataset.active = theme;
        buttons.forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.theme === theme)));
        moveIndicator(theme);

        // Update sysTheme attribute when system mode is selected
        if (theme === "system") {
            syncThemeChange(systemTheme);
        }
    }

    // Button click handlers
    buttons.forEach(btn => {
        btn.addEventListener("click", () => {
            applyThemeMode(btn.dataset.theme);
        });
    });

    // System theme change listener
    systemTheme.addEventListener('change', syncThemeChange);

    function initializeThemeMode() {
        // Reuse the early-paint choice so the first frame and controls agree.
        const initialTheme = document.documentElement.dataset.preferredTheme;
        applyThemeMode(initialTheme);
        if (localStorage.getItem(darkModeCheckboxKey) === "checked" &&
            localStorage.getItem(preferredThemeKey) === initialTheme) {
            localStorage.removeItem(darkModeCheckboxKey);
        }
    }

    // Initialize
    initializeThemeMode();
})();

document.addEventListener("DOMContentLoaded", () => {
    // Remove Loading Screen when the DOM and the theme has loaded
    document.getElementById("LoadingScreen").style.display = "none";

    // Clean up preload data attributes
    document.documentElement.removeAttribute("data-preferred-theme");
    document.documentElement.removeAttribute("data-system-dark");

    // Stop blinking of some elements when the page is reloaded
    setTimeout(() => {
        document.documentElement.classList.add("theme-transition");
    }, 25);
});

// Function to load background color 
function ApplyLoadingColor() {
    let LoadingScreenColor = getComputedStyle(document.body).getPropertyValue("background-color");
    saveThemeHint("LoadingScreenColor", LoadingScreenColor);
}

function changeFaviconColor() {
    // Fetch colors from CSS variables
    const rootStyles = getComputedStyle(document.documentElement);
    const darkColor = rootStyles.getPropertyValue("--darkColor-blue");
    let accentLightTintColor = rootStyles.getPropertyValue("--accentLightTint-blue");
    saveThemeHint("accentLightTintColor", accentLightTintColor);

    const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <path fill="${darkColor}" style="transform: scale(1.2); transform-origin: center;"
            d="M10 19v-5h4v5c0 .55.45 1 1 1h3c.55 0 1-.45 1-1v-7h1.7c.46 0 .68-.57.33-.87L12.67 3.6c-.38-.34-.96-.34-1.34 0l-8.36 7.53c-.34.3-.13.87.33.87H5v7c0 .55.45 1 1 1h3c.55 0 1-.45 1-1" />
    </svg>
    `;
    const encodedSvg = 'data:image/svg+xml,' + encodeURIComponent(svg);
    const favicon = document.getElementById("favicon");
    favicon.href = encodedSvg;
    favicon.setAttribute('type', 'image/svg+xml');
}

// Firefox supplies colors only for installed themes. Preserve manual settings
// while following the browser so they are available when sync is turned off.
const themeSettings = (() => {
    const { apply, readTheme, fromColor } = window.ThemeHelpers;
    const adaptive = document.getElementById("firefoxAdaptiveToggle");
    const api = globalThis.browser?.theme;
    const supported = !!(api?.getCurrent && api?.onUpdated);
    let revision = 0;

    function render(theme) {
        apply(theme);
        for (const radio of radioButtons) radio.checked = radio.value === theme.preset;
        if (theme.color) colorPicker.value = theme.color;
        colorPickerLabel.style.borderColor = theme.color || "";
        document.getElementById("themeButton").classList.toggle("palette-active", !!theme.palette && !theme.color);
        changeFaviconColor();
        ApplyLoadingColor();
    }

    function select({ preset, color, palette }) {
        revision++;
        if (adaptive.checked) {
            adaptive.checked = false;
            localStorage.removeItem("firefoxAdaptiveToggleState");
            api.onUpdated.removeListener(refreshFirefoxTheme);
        }
        if (palette) localStorage.setItem("themeColors", JSON.stringify(palette));
        if (color) {
            localStorage.setItem("customThemeColor", color);
            localStorage.removeItem("selectedTheme");
        } else {
            localStorage.removeItem("customThemeColor");
            localStorage.setItem("selectedTheme", preset || "customTheme");
        }
        render(readTheme());
    }

    // Firefox accepts CSS strings and RGB(A) arrays. Resolve them locally
    // through the canvas color parser and ignore fully transparent colors.
    function toHex(value) {
        if (Array.isArray(value)) value = `rgba(${value[0]},${value[1]},${value[2]},${value[3] ?? 1})`;
        if (typeof value !== "string" || !CSS.supports("color", value)) return null;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = value;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
        return alpha ? "#" + [r, g, b].map(c => c.toString(16).padStart(2, "0")).join("") : null;
    }

    async function refreshFirefoxTheme() {
        const current = ++revision;
        let color;
        try {
            const win = await globalThis.browser.windows?.getCurrent();
            const { colors } = await api.getCurrent(win?.id);
            color = toHex(colors?.frame) || toHex(colors?.toolbar);
        } catch {
            // Firefox can disable the API or return no theme for this window.
        }
        if (current !== revision || !adaptive.checked) return;
        render(color ? { color, palette: fromColor(color) } : readTheme());
    }

    function syncFirefox() {
        revision++;
        if (adaptive.checked) {
            api.onUpdated.addListener(refreshFirefoxTheme);
            refreshFirefoxTheme();
        } else {
            api.onUpdated.removeListener(refreshFirefoxTheme);
            render(readTheme());
        }
    }

    render(readTheme());
    if (supported) {
        document.getElementById("firefoxAdaptiveField").hidden = false;
        adaptive.checked = localStorage.getItem("firefoxAdaptiveToggleState") === "checked";
        adaptive.addEventListener("change", () => {
            saveCheckboxState("firefoxAdaptiveToggleState", adaptive);
            syncFirefox();
        });
        if (adaptive.checked) syncFirefox();
    }

    for (const radio of radioButtons) {
        radio.setAttribute("aria-label", radio.value);
        radio.addEventListener("change", () => {
            if (radio.checked) select({ preset: radio.value });
        });
    }
    colorPicker.addEventListener("input", () => select({ color: colorPicker.value }));
    colorPickerLabel.addEventListener("click", () => colorPicker.click());
    return { select };
})();
