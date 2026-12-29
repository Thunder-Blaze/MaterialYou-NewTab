/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// ===============================================================
// Preload: Apply saved theme BEFORE first paint to prevent flash
// This script runs synchronously in <head>, before <body> exists.
// ===============================================================

(function () {
    const root = document.documentElement;

    // --- Loading Screen Color ---
    root.style.setProperty(
        '--Loading-Screen-Color',
        localStorage.getItem('LoadingScreenColor') || '#bbd6fd'
    );

    // --- Widget transparency ---
    const savedOpacity = localStorage.getItem('bgOpacity');
    if (savedOpacity) {
        root.style.setProperty('--transparency', `${Math.round(Number(savedOpacity))}%`);
    }

    // Watch for the <body> to be created and instantly set it to "wallpaper" before the screen paints
    // if (localStorage.getItem('hasWallpaper') === 'true') {
    //     const observer = new MutationObserver(function () {
    //         if (document.body) {
    //             document.body.setAttribute('data-bg', 'wallpaper');
    //             observer.disconnect(); // Stop watching once the job is done
    //         }
    //     });
    //     observer.observe(document.documentElement, { childList: true });
    // }

    // --- Light/Dark/System mode preference ---
    const preferredTheme = localStorage.getItem('preferredTheme');
    // Only the untouched waterfall theme starts in dark mode. A saved
    // palette, wallpaper or legacy checkbox keeps its original preference.
    const legacyDarkCheckbox = localStorage.getItem('enableDarkModeCheckboxState');
    const newClassic = legacyDarkCheckbox === null && !localStorage.getItem('selectedTheme') &&
        !localStorage.getItem('customThemeColor') && !localStorage.getItem('customColorVariables') &&
        localStorage.getItem('hasWallpaper') !== 'true' && localStorage.getItem('classicBackdropState') !== 'unchecked';
    const resolvedPreference = ['light', 'dark', 'system'].includes(preferredTheme)
        ? preferredTheme : (legacyDarkCheckbox === 'checked' || newClassic ? 'dark' : 'light');

    // Set data attribute on <html> for CSS early-paint dark mode selectors
    root.setAttribute('data-preferred-theme', resolvedPreference);

    // For system theme: detect if OS is in dark mode
    if (resolvedPreference === 'system') {
        const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.setAttribute('data-system-dark', systemIsDark ? 'true' : 'false');
    }

    // Keep first paint and the settings panel on the same palette. Validate
    // imported settings before using them in CSS or the generated favicon.
    const properties = [
        '--bg-color-blue', '--accentLightTint-blue', '--darkColor-blue',
        '--darkerColor-blue', '--textColorDark-blue', '--whitishColor-blue'
    ];
    const presets = ['blue', 'red', 'yellow', 'green', 'cyan', 'pink', 'purple', 'orange', 'brown', 'silver', 'peach', 'dark'];
    const isColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);

    // Both theme editor branches used the CSS property names as storage keys.
    function normalizeHex(value) {
        if (typeof value !== 'string' || !/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) return null;
        return value.length <= 5 ? value.replace(/[\da-f]/gi, '$&$&') : value;
    }

    function savedPalette(key = 'themeColors') {
        try {
            const palette = JSON.parse(localStorage.getItem(key));
            if (properties.every(name => normalizeHex(palette?.[name]))) {
                return Object.fromEntries(properties.map(name => [name, normalizeHex(palette[name])]));
            }
        } catch {
            // A malformed backup must not prevent startup.
        }
        return null;
    }

    function fromColor(color) {
        // Retain the existing single-color picker's exact tints.
        const rgb = color.slice(1).match(/../g).map(hex => parseInt(hex, 16));
        if (rgb.every(channel => channel > 240)) return fromColor('#696969');
        const shade = (factor, target = 255) => '#' + rgb.map(channel =>
            Math.floor(channel + (target - channel) * factor).toString(16).padStart(2, '0')
        ).join('');
        return {
            '--bg-color-blue': shade(0.7),
            '--accentLightTint-blue': shade(0.9),
            '--darkColor-blue': color,
            '--darkerColor-blue': shade(0.3, 0),
            '--textColorDark-blue': shade(0.8, 0),
            '--whitishColor-blue': '#ffffff'
        };
    }

    function readTheme() {
        const selected = localStorage.getItem('selectedTheme');
        const customColor = localStorage.getItem('customThemeColor');
        if (selected === 'customTheme' || (!selected && !customColor)) {
            const palette = savedPalette(selected ? 'themeColors' : 'customColorVariables');
            if (palette) return { palette };
        }
        // Older generated themes saved the seed in selectedTheme.
        const color = isColor(customColor) ? customColor : selected;
        if (isColor(color)) return { color, palette: fromColor(color) };
        return { preset: presets.includes(selected) ? selected : 'blue' };
    }

    function apply({ palette, preset }) {
        root.classList.toggle('black-theme', preset === 'dark');
        for (const key of properties) {
            if (palette) root.style.setProperty(key, palette[key]);
            else if (preset === 'blue') root.style.removeProperty(key);
            else root.style.setProperty(key, 'var(' + key.replace(/-blue$/, '-' + preset) + ')');
        }
    }

    window.ThemeHelpers = { properties, readTheme, fromColor, apply, savedPalette, normalizeHex };
    apply(readTheme());
})();
