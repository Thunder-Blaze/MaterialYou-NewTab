/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

// Icon helpers
const iconUtils = (() => {
    // Validates custom icon URL
    function isValidCustomIconUrl(url) {
        if (typeof url !== "string") return false;
        const trimmedUrl = url.trim();
        if (trimmedUrl.includes(" ")) return false;
        const lowercaseUrl = trimmedUrl.toLowerCase();
        return (
            lowercaseUrl.startsWith("data:image/") ||
            lowercaseUrl.startsWith("https://") ||
            lowercaseUrl.startsWith("http://")
        );
    }

    // Normalizes URLs to ensure they're valid
    function normalizeUrl(url) {
        url = url.trim();
        const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
        // encodeURI re-encodes the "%" of existing escapes (%20 -> %2520) and the brackets of an IPv6 host, so undo that
        return encodeURI(withScheme)
            .replace(/%25([0-9a-f]{2})/gi, "%$1")
            .replace(/^(https?:\/\/(?:[^/?#@]*@)?)%5B([0-9a-f:.]*)%5D/i, "$1[$2]");
    }

    function applyCustomSvgAccentColor(svg) {
        const color = localStorage.getItem("selectedTheme") === "dark"
            ? "#bfbfbf"
            : localStorage.getItem("accentLightTintColor") || "#e2eeff";

        return svg.replace(/\bcurrentColor\b/g, color);
    }

    // Sanitizes raw SVG code, returns data URL or null if unsafe
    function sanitizeSvg(raw) {
        const trimmed = raw.trim();
        const normalized = trimmed
            .replace(/^<\?xml[\s\S]*?\?>\s*/i, "")
            .replace(/^<!doctype[\s\S]*?>\s*/i, "")
            .replace(/^<!--[\s\S]*?-->\s*/i, "");
        if (!normalized.toLowerCase().startsWith("<svg")) return null;

        const forbidden = [
            /<script[\s>]/i,                // <script> tags
            /\bon\w+\s*=/i,                 // event handlers: onload=, onclick=, onerror=, …
            /<iframe[\s>]/i,                // iframes
            /<foreignObject[\s>]/i,         // foreignObject (can embed HTML)
            /javascript\s*:/i,              // javascript: URIs
            /data:(?!image\/[a-z]+;base64,)[^"'\s]*/i, // non-image data URIs
        ];

        for (const pattern of forbidden) {
            if (pattern.test(normalized)) return null;
        }

        return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(applyCustomSvgAccentColor(normalized));
    }

    // Normalizes icon input: converts raw SVG code → data URL, passes URLs through
    function processIconInput(raw) {
        const trimmed = raw.trim();
        if (!trimmed) return { value: "", error: null };

        if (/<svg[\s>]/i.test(trimmed)) {
            const dataUrl = sanitizeSvg(trimmed);
            return { value: dataUrl ?? "", error: null };
        }

        return { value: trimmed, error: null };
    }

    // Validates the icon input field on blur
    function validateIconInput(input) {
        const raw = input.value.trim();
        if (!raw) return;

        if (/<svg[\s>]/i.test(raw)) {
            const { value } = processIconInput(raw);
            if (!value) {
                alertPrompt(translations[currentLanguage]?.invalidSvgMessage || translations["en"]?.invalidSvgMessage);
                input.value = "";
            } else {
                input.value = value;
            }
        } else {
            if (!isValidCustomIconUrl(raw)) {
                alertPrompt(translations[currentLanguage]?.invalidIconUrlMessage || translations["en"]?.invalidIconUrlMessage);
                input.value = "";
            }
        }
    }

    // Reads an uploaded icon file, returns a data URL or null (after alerting the user) if unusable
    async function readIconFile(file) {
        if (!file.type.startsWith("image/")) {
            const invalidFileTypeMessage = translations[currentLanguage]?.invalidFileTypeMessage || translations["en"]?.invalidFileTypeMessage;
            alertPrompt(invalidFileTypeMessage);
            return null;
        }

        const maxIconBytes = 100 * 1024;
        if (file.size > maxIconBytes) {
            const iconFileTooLargeMessage = translations[currentLanguage]?.iconFileTooLargeMessage || translations["en"].iconFileTooLargeMessage;
            const fileSizeKB = localizeNumbers((file.size / 1024).toFixed(1), currentLanguage);
            const maxSizeKB = localizeNumbers((maxIconBytes / 1024).toFixed(0), currentLanguage);

            const message = iconFileTooLargeMessage
                .replace("{size}", fileSizeKB)
                .replace("{max}", maxSizeKB);
            alertPrompt(message);
            return null;
        }

        try {
            if (file.type === "image/svg+xml") {
                const sanitized = sanitizeSvg(await file.text());
                if (!sanitized) {
                    alertPrompt(translations[currentLanguage]?.invalidSvgMessage || translations["en"]?.invalidSvgMessage);
                    return null;
                }
                return sanitized;
            }

            return await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(file);
            });
        } catch (error) {
            console.error("Failed to read selected file:", error);
            return null;
        }
    }

    function setIconType(element, type) {
        element.setAttribute("data-icon-type", type);
        return element;
    }

    // Gets the appropriate logo element for a given URL.
    // getPresetLogo(hostname) can return a custom element for known sites, or null.
    function getLogoHtml(name, url, customIcon = "", getPresetLogo = null) {
        let hostname;

        function createLetterFallback() {
            // String iteration keeps a non-BMP initial (such as an emoji) intact.
            function initial(text) {
                const [first = "?"] = text.trim();
                return /^[\uD800-\uDFFF]$/.test(first) ? "?" : first.toUpperCase();
            }
            let letter = "?";

            if (name.trim()) {
                letter = initial(name);
            } else {
                try {
                    hostname = new URL(normalizeUrl(url)).hostname.replace(/^www\./, "");
                    letter = initial(hostname);
                } catch {
                    letter = initial(url);
                }
            }

            // TODO: MutationObserver to update colors when theme changes
            const selectedTheme = localStorage.getItem("selectedTheme");
            const color = selectedTheme === "dark"
                ? "#bfbfbf"
                : localStorage.getItem("accentLightTintColor") || "#ffffff";
            const svg = `
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50">
                    <text x="50%" y="58%" text-anchor="middle" dominant-baseline="middle"
                        font-size="30" font-family="Inter, Segoe UI, Arial, sans-serif" font-weight="700"
                        fill="${color}">
                        ${letter.replace(/&/g, "&amp;").replace(/</g, "&lt;")}
                    </text>
                </svg>
            `;

            const img = document.createElement("img");
            img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
            img.alt = "";
            return setIconType(img, "letter");
        }

        // Show a local icon immediately, including while a slow or offline
        // request is pending. No connectivity probe or extra proxy is needed.
        function loadIcon(src, type) {
            const fallback = createLetterFallback();
            if (!src.startsWith("data:") && window.myntDataChoices?.allowed("browsingActivity") === false) return fallback;
            const img = new Image();
            img.alt = "";
            img.referrerPolicy = "no-referrer";
            setIconType(img, type);
            img.addEventListener("load", () => fallback.replaceWith(img), { once: true });
            img.src = src;
            return fallback;
        }

        if (customIcon && isValidCustomIconUrl(customIcon)) return loadIcon(customIcon.trim(), "custom");

        try {
            hostname = new URL(normalizeUrl(url)).hostname.replace(/^www\./, "");
        } catch (error) {
            return createLetterFallback();
        }

        const presetLogo = getPresetLogo?.(hostname);
        if (presetLogo) return presetLogo;

        return loadIcon(`https://s2.googleusercontent.com/s2/favicons?domain_url=https://${hostname}&sz=256`, "default");
    }

    return { normalizeUrl, validateIconInput, readIconFile, setIconType, getLogoHtml };
})();

document.addEventListener("DOMContentLoaded", function () {
    // Constants
    const MAX_SHORTCUTS = 50;
    const PLACEHOLDER = {
        get name() { return translations[currentLanguage]?.shortcutDefaultName || translations["en"].shortcutDefaultName; },
        url: "https://github.com/prem-k-r/MaterialYouNewTab",
        get inputName() { return translations[currentLanguage]?.shortcutInputName || translations["en"].shortcutInputName; },
        get inputUrl() { return translations[currentLanguage]?.shortcutInputUrl || translations["en"].shortcutInputUrl; },
        get inputIcon() { return translations[currentLanguage]?.shortcutInputIcon || translations["en"].shortcutInputIcon; },
    };

    const { normalizeUrl, validateIconInput, getLogoHtml, setIconType, readIconFile } = iconUtils;

    // DOM Elements
    const dom = {
        shortcuts: document.getElementById("shortcuts-section"),
        shortcutsCheckbox: document.getElementById("shortcutsCheckbox"),
        shortcutsToggleField: document.getElementById("shortcutsToggleField"),
        shortcutsOptions: document.querySelector(".shortcutsOptions"),
        shortcutEditField: document.getElementById("shortcutEditField"),
        adaptiveIconField: document.getElementById("adaptiveIconField"),
        adaptiveIconToggle: document.getElementById("adaptiveIconToggle"),
        shortcutSettingsContainer: document.getElementById("shortcutList"),
        shortcutsContainer: document.getElementById("shortcutsContainer"),
        newShortcutButton: document.getElementById("newShortcutButton"),
        resetShortcutsButton: document.getElementById("resetButton"),
        mostVisitedField: document.getElementById("mostVisitedField"),
        mostVisitedCheckbox: document.getElementById("mostVisitedCheckbox"),
        mostVisitedOptions: document.querySelector(".mostVisitedOptions"),
        mostVisitedCountField: document.getElementById("mostVisitedCountField"),
        mostVisitedCount: document.getElementById("mostVisitedCount"),
        mostVisitedMinus: document.getElementById("mostVisitedMinus"),
        mostVisitedPlus: document.getElementById("mostVisitedPlus"),
    };

    const MOST_VISITED_KEY = "mostVisitedCheckboxState";
    const MOST_VISITED_COUNT_KEY = "mostVisitedCount";
    const MOST_VISITED_DEFAULT = 5;
    const MOST_VISITED_MIN = 1;
    const MOST_VISITED_MAX = 10;
    let mostVisitedLoadToken = 0;

    // Preset Data
    const presets = [
        {
            name: "YouTube",
            url: "youtube.com",
            domains: ["youtube.com", "m.youtube.com", "youtu.be"],
            template: "shortcutLogo1"
        },
        {
            name: "Gmail",
            url: "mail.google.com",
            domains: ["gmail.com", "mail.google.com"],
            template: "shortcutLogo2"
        },
        {
            name: "Telegram",
            url: "web.telegram.org",
            domains: ["telegram.org", "t.me", "web.telegram.org"],
            template: "shortcutLogo3"
        },
        {
            name: "WhatsApp",
            url: "web.whatsapp.com",
            domains: ["whatsapp.com", "web.whatsapp.com", "api.whatsapp.com"],
            template: "shortcutLogo4"
        },
        {
            name: "Twitter",
            url: "x.com",
            domains: ["twitter.com", "x.com"],
            template: "shortcutLogo5"
        },
        {
            name: "Discord",
            url: "discord.com/app",
            domains: ["discord.com", "discord.gg", "discordapp.com"],
            template: "shortcutLogo6"
        }
    ];

    // Cache for shortcuts data
    let shortcutsCache = [];
    let scheduled = false;

    // Initialization
    loadSettings();
    setupEventListeners();
    loadShortcuts();
    window.addEventListener("mynt-data-choice", ({detail}) => {
        if (detail === "browsingActivity") renderAllShortcuts(shortcutsCache);
    });

    // Loads all settings from localStorage and applies them
    function loadSettings() {
        loadCheckboxState("shortcutsCheckboxState", dom.shortcutsCheckbox);
        loadCheckboxState("adaptiveIconToggle", dom.adaptiveIconToggle);
        loadCheckboxState(MOST_VISITED_KEY, dom.mostVisitedCheckbox, false);
        dom.shortcutEditField.classList.toggle("inactive", !dom.shortcutsCheckbox.checked);
        loadDisplayStatus("shortcutsDisplayStatus", dom.shortcuts);

        updateDockVisibility();
        updateMostVisitedUI(true);

        // Apply adaptive icon style if enabled
        if (dom.adaptiveIconToggle.checked) {
            dom.shortcutsContainer.classList.add("adaptive-icons");
        } else {
            dom.shortcutsContainer.classList.remove("adaptive-icons");
        }
    }

    // Sets up all event listeners
    function setupEventListeners() {
        // Checkbox events
        dom.shortcutsCheckbox.addEventListener("change", handleShortcutsToggle);
        dom.adaptiveIconToggle.addEventListener("change", handleAdaptiveIconToggle);
        dom.mostVisitedCheckbox?.addEventListener("change", handleMostVisitedToggle);
        dom.mostVisitedMinus?.addEventListener("click", () => setMostVisitedCount(getMostVisitedCount() - 1));
        dom.mostVisitedPlus?.addEventListener("click", () => setMostVisitedCount(getMostVisitedCount() + 1));

        // Button events
        dom.newShortcutButton.addEventListener("click", handleNewShortcutClick);
        dom.resetShortcutsButton.addEventListener("click", resetShortcuts);
    }

    // Handles the new shortcut button click with animation and focus
    let focusTimeoutId;
    function handleNewShortcutClick() {
        if (this.classList.contains("inactive")) return;

        const currentAmount = parseInt(localStorage.getItem("shortcutAmount")) || shortcutsCache.length;
        if (currentAmount >= MAX_SHORTCUTS) return;

        addNewShortcut();

        // Scroll to the new shortcut and focus on the URL input
        const allEntries = document.querySelectorAll(".shortcutSettingsEntry");
        const lastEntry = allEntries[allEntries.length - 1];
        const urlInput = lastEntry.querySelector("input.URL");

        urlInput.scrollIntoView({ behavior: "smooth", block: "center" });

        clearTimeout(focusTimeoutId);
        const modalContainer = document.getElementById("prompt-modal-container");
        focusTimeoutId = setTimeout(() => {
            if (modalContainer?.style.display !== "flex")
                urlInput.focus();
        }, 800);
    }

    function readShortcuts() {
        const amount = Math.min(MAX_SHORTCUTS,Number(localStorage.getItem("shortcutAmount")) || presets.length);
        return Array.from({length:amount},(_,i) => {
            const name = localStorage.getItem(`shortcutName${i}`) || (presets[i] ? presets[i].name : PLACEHOLDER.name);
            const url = localStorage.getItem(`shortcutURL${i}`) || (presets[i] ? presets[i].url : PLACEHOLDER.url);
            const icon = localStorage.getItem(`shortcutIcon${i}`) || "";
            return {name,url,icon};
        });
    }
    // Only manual links are shared with a collection card. Keep browsing
    // history, custom icon data and the topSites permission in the dock.
    window.myntShortcutLinks = () => readShortcuts().map(({name,url}) => ({name,url:normalizeUrl(url)}));
    function shortcutsChanged() {
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(() => {
            scheduled = false;
            const hint = document.getElementById("shortcutLimitHint");
            const count = dom.shortcutSettingsContainer.childElementCount;
            hint.hidden = count !== 1 && count < MAX_SHORTCUTS;
            if (!hint.hidden) {
                hint.textContent = count === 1 ? getTranslation("shortcutMinimumHint") :
                    getTranslation("shortcutLimitReached").replace("{max}", localizeNumbers(String(MAX_SHORTCUTS), currentLanguage));
            }
            window.dispatchEvent(new Event("mynt-shortcuts"));
        });
    }

    function loadShortcuts() {
        shortcutsCache = readShortcuts();
        const amount = shortcutsCache.length;
        const deleteInactive = amount <= 1;
        shortcutsChanged();
        for (const [i,{name,url,icon}] of shortcutsCache.entries()) {

            const entry = createShortcutEntry(name, url, icon, deleteInactive, i);
            dom.shortcutSettingsContainer.appendChild(entry);
            if (dom.shortcutsCheckbox.checked) {
                renderShortcut(name, url, icon, i);
            }
        }

        // Disable new shortcut button if max reached
        if (amount >= MAX_SHORTCUTS) {
            dom.newShortcutButton.classList.add("inactive");
        }

        setupDragAndDrop();
        loadMostVisitedShortcuts();
    }

    // Creates a shortcut entry element for the settings panel
    function createShortcutEntry(name, url, iconUrl, deleteInactive, index) {
        const entry = document.createElement("div");
        entry.className = "shortcutSettingsEntry";
        entry.draggable = true;
        entry._index = index;

        entry.append(document.getElementById("shortcutEntryTemplate").content.cloneNode(true));
        for (const [selector, value, placeholder] of [
            [".shortcutName", name, PLACEHOLDER.inputName],
            [".URL", url, PLACEHOLDER.inputUrl],
            [".iconURL", iconUrl || "", PLACEHOLDER.inputIcon]
        ]) {
            const input = entry.querySelector(selector);
            input.placeholder = placeholder;
            input.defaultValue = value;
        }
        entry.querySelector(".shortcutDelete button").classList.toggle("inactive", deleteInactive);

        const inputs = entry.querySelectorAll("input.shortcutName, input.URL, input.iconURL");
        const uploadButton = entry.querySelector(".uploadCustomIconButton");
        const fileInput = entry.querySelector(".iconFileInput");
        const iconInput = entry.querySelector(".iconURL");
        const deleteBtn = entry.querySelector(".shortcutDelete button");

        attachInputListeners(inputs, entry);

        // Tooltip and accessible name
        [[uploadButton, "uploadIcon"], [deleteBtn, "deleteShortcut"]].forEach(([button, key]) => {
            const text = getTranslation(key);
            button.dataset.tooltip = text;
            button.setAttribute("aria-label", text);
        });

        uploadButton.addEventListener("click", () => fileInput.click());
        fileInput.addEventListener("change", async e => {
            const selectedFile = e.target.files?.[0];
            if (!selectedFile) return;

            const iconValue = await readIconFile(selectedFile);
            fileInput.value = "";
            if (iconValue === null) return;

            iconInput.value = iconValue;
            try {
                saveShortcut(entry);
                renderShortcut(
                    entry.querySelector(".shortcutName").value,
                    entry.querySelector(".URL").value,
                    iconInput.value,
                    entry._index
                );
            } catch (err) {
                console.error("Failed to save icon:", err);
                iconInput.value = "";
            }
        });

        deleteBtn.addEventListener("click", () => deleteShortcut(entry));

        return entry;
    }

    function createShortcutElement(name, url, icon, index) {
        const normalizedUrl = normalizeUrl(url);

        const shortcut = document.createElement("div");
        shortcut.className = "shortcuts";
        shortcut._index = index;

        const link = document.createElement("a");
        link.href = normalizedUrl;

        if (index < 9) {
            link.dataset.shortcut = index + 1;
        }

        const logoContainer = document.createElement("div");
        logoContainer.className = "shortcutLogoContainer";

        const logo = getLogoHtml(name, normalizedUrl, icon, getPresetLogo);
        if (logo) logoContainer.appendChild(logo);

        const span = document.createElement("span");
        span.className = "shortcut-name";
        span.textContent = name;

        link.appendChild(logoContainer);
        link.appendChild(span);
        shortcut.appendChild(link);

        return shortcut;
    }

    // Renders a shortcut in the main view
    function renderShortcut(name, url, icon, index) {
        if (!dom.shortcutsCheckbox.checked) return;
        const shortcut = createShortcutElement(name, url, icon, index);
        const existing = dom.shortcutsContainer.children[index];

        if (existing && !existing.classList.contains("most-visited-shortcut")) {
            dom.shortcutsContainer.replaceChild(shortcut, existing);
        } else {
            dom.shortcutsContainer.insertBefore(shortcut, dom.shortcutsContainer.querySelector(".most-visited-shortcut"));
        }
    }

    // Shortcut-specific logos (GitHub and presets), used by getLogoHtml
    function getPresetLogo(hostname) {
        // GitHub shortcut
        if (hostname === "github.com") {
            const img = document.createElement("img");
            img.src = "./svgs/github-shortcut.svg";
            img.alt = "";
            setIconType(img, "default");
            return img;
        }

        // Check presets for matching domain
        const preset = presets.find(p => p.domains.includes(hostname));
        if (preset) {
            const svgElement = document.getElementById(preset.template).content.firstElementChild.cloneNode(true);
            setIconType(svgElement, "default");
            return svgElement;
        }

        return null;
    }

    // Attaches event listeners to shortcut input fields
    function attachInputListeners(inputs, entry) {
        inputs.forEach(input => {
            input.addEventListener("blur", () => {
                if (input.classList.contains("iconURL")) {
                    validateIconInput(input);
                }

                saveShortcut(entry);
                renderShortcut(
                    entry.querySelector(".shortcutName").value,
                    entry.querySelector(".URL").value,
                    entry.querySelector(".iconURL").value,
                    entry._index
                );
                loadMostVisitedShortcuts();
            });
            input.addEventListener("focus", e => e.target.select());
        });

        inputs[0].addEventListener("keydown", e => e.key === "Enter" && inputs[1].focus());
        inputs[1].addEventListener("keydown", e => e.key === "Enter" && inputs[2].focus());
        inputs[2].addEventListener("keydown", e => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.stopPropagation();
            e.target.blur();
        });
    }

    // Drag and drop functionality for reordering shortcuts
    function setupDragAndDrop() {
        let draggedElement = null;
        let autoScrollInterval = null;
        let dragOffset = { x: 0, y: 0 };
        let isReordering = false;
        let pendingReorder = false;
        let isDragging = false;

        // Cache element positions for smooth gliding animation
        function cachePositions() {
            const map = new Map();
            const entries = dom.shortcutSettingsContainer.querySelectorAll(".shortcutSettingsEntry");
            for (const el of entries) {
                map.set(el, el.getBoundingClientRect().top);
            }
            return map;
        }

        // Animate smooth gliding effect for sibling elements
        function animateGlide(oldPositions) {
            const entries = [...dom.shortcutSettingsContainer.children];
            const newPositions = new Map();

            // Batch read
            entries.forEach(el => {
                if (el !== draggedElement) {
                    newPositions.set(el, el.getBoundingClientRect().top);
                }
            });

            // Batch write
            entries.forEach(el => {
                if (el === draggedElement) return;
                const oldTop = oldPositions.get(el);
                const newTop = newPositions.get(el);
                if (oldTop !== undefined && newTop !== undefined) {
                    const delta = oldTop - newTop;
                    if (delta !== 0) {
                        el.style.transition = "none";
                        el.style.transform = `translateY(${delta}px)`;
                        requestAnimationFrame(() => {
                            el.style.transition = "transform 300ms cubic-bezier(0.4, 0, 0.2, 1)";
                            el.style.transform = "none";
                        });
                    }
                }
            });
        }

        // Auto-scroll functionality
        function handleAutoScroll(clientY) {
            const container = dom.shortcutSettingsContainer;
            const containerRect = container.getBoundingClientRect();
            const scrollThreshold = 50; // pixels from edge to trigger scroll
            const scrollSpeed = 5; // pixels per frame

            // Clear existing interval
            if (autoScrollInterval) {
                clearInterval(autoScrollInterval);
                autoScrollInterval = null;
            }

            // Check if we need to scroll up
            if (clientY - containerRect.top < scrollThreshold && container.scrollTop > 0) {
                autoScrollInterval = setInterval(() => {
                    container.scrollTop = Math.max(0, container.scrollTop - scrollSpeed);
                }, 16); // ~60fps
            }
            // Check if we need to scroll down
            else if (containerRect.bottom - clientY < scrollThreshold &&
                container.scrollTop < container.scrollHeight - container.clientHeight) {
                autoScrollInterval = setInterval(() => {
                    const maxScroll = container.scrollHeight - container.clientHeight;
                    container.scrollTop = Math.min(maxScroll, container.scrollTop + scrollSpeed);
                }, 16); // ~60fps
            }
        }

        // Stop auto-scroll
        function stopAutoScroll() {
            if (autoScrollInterval) {
                clearInterval(autoScrollInterval);
                autoScrollInterval = null;
            }
        }

        // Helper function for drag and drop with cached rect
        let dragElementsCache = [];
        let cacheTimestamp = 0;

        function getSortedElements() {
            const now = Date.now();
            // Cache for 16ms (one frame) to avoid repeated getBoundingClientRect calls
            if (now - cacheTimestamp < 16) {
                return dragElementsCache;
            }

            dragElementsCache = [...dom.shortcutSettingsContainer.querySelectorAll(".shortcutSettingsEntry:not(.dragging)")]
                .map(el => ({
                    element: el,
                    rect: el.getBoundingClientRect()
                }));
            cacheTimestamp = now;
            return dragElementsCache;
        }

        function getDragAfterElement(y) {
            const elements = getSortedElements();
            let low = 0, high = elements.length - 1;

            while (low <= high) {
                const mid = (low + high) >>> 1;
                const middleY = elements[mid].rect.top + elements[mid].rect.height / 2;
                y < middleY ? (high = mid - 1) : (low = mid + 1);
            }

            return elements[low]?.element || null;
        }

        // Insert element with smooth animation
        function insertElementWithAnimation(element, targetElement, insertBefore = true) {
            const oldPositions = cachePositions();
            const container = dom.shortcutSettingsContainer;

            // Perform DOM insertion
            if (targetElement) {
                if (insertBefore) {
                    // Insert before target element
                    container.insertBefore(element, targetElement);
                } else {
                    // Insert after target element
                    container.insertBefore(element, targetElement.nextSibling);
                }
            } else {
                // Append to end if no target element
                container.appendChild(element);
            }

            animateGlide(oldPositions);
            pendingReorder = true;
        }

        // Common drag logic for both mouse and touch
        function handleDragMove(clientX, clientY) {
            if (!isReordering || !draggedElement) return;

            // Handle auto-scroll
            handleAutoScroll(clientY);

            const afterElement = getDragAfterElement(clientY);

            // Add null/undefined check
            if (afterElement === null || afterElement === undefined) {
                // Move to end
                insertElementWithAnimation(draggedElement, null, false);
                return;
            }

            // Check if we need to reorder
            if (afterElement && afterElement !== draggedElement) {
                // Only move if it's actually a different position
                if (afterElement.previousSibling !== draggedElement) {
                    insertElementWithAnimation(draggedElement, afterElement, true);
                }
            } else if (!afterElement) {
                // Move to end if no after element
                const lastElement = dom.shortcutSettingsContainer.lastElementChild;
                if (lastElement && lastElement !== draggedElement) {
                    insertElementWithAnimation(draggedElement, null, false);
                }
            }
        }

        // Common cleanup logic
        function cleanup() {
            stopAutoScroll();

            // Remove CSS classes
            if (draggedElement) {
                draggedElement.classList.remove("dragging");
            }

            // Only update if we actually made changes
            if (pendingReorder) {
                updateShortcutIndices();
                saveShortcutOrder();
                pendingReorder = false;
            }

            // Reset state
            dom.shortcutSettingsContainer.classList.remove("dragging-ongoing");
            isReordering = false;
            isDragging = false;
            draggedElement = null;
        }

        // ==== MOUSE EVENTS ====
        dom.shortcutSettingsContainer.addEventListener("dragstart", e => {
            const item = e.target.closest(".shortcutSettingsEntry");
            if (item) {
                isReordering = true;
                draggedElement = item;

                // Calculate drag offset
                const rect = item.getBoundingClientRect();
                dragOffset.x = e.clientX - rect.left;
                dragOffset.y = e.clientY - rect.top;

                dom.shortcutSettingsContainer.classList.add("dragging-ongoing");

                // Add CSS classes for styling
                setTimeout(() => {
                    item.classList.add("dragging");
                }, 0);

                e.dataTransfer.effectAllowed = "move";
            }
        });

        dom.shortcutSettingsContainer.addEventListener("dragover", e => {
            e.preventDefault();
            handleDragMove(e.clientX, e.clientY);
        });

        dom.shortcutSettingsContainer.addEventListener("dragend", e => {
            if (!isReordering || !draggedElement) return;
            cleanup();
        });

        // Global event listeners for cleanup
        document.addEventListener("dragend", () => {
            if (isReordering) {
                cleanup();
            }
        });

        // Handle window blur for cleanup
        window.addEventListener("blur", () => {
            if (isReordering || isDragging) {
                cleanup();
            }
        });
    }

    // Updates indices of all shortcut entries after reordering
    function updateShortcutIndices() {
        document.querySelectorAll(".shortcutSettingsEntry").forEach((entry, index) => {
            entry._index = index;
        });
    }

    // Saves the new shortcut order to localStorage
    function saveShortcutOrder() {
        const entries = dom.shortcutSettingsContainer.querySelectorAll(".shortcutSettingsEntry");
        const newOrder = Array.from(entries).map(entry => ({
            name: entry.querySelector(".shortcutName").value,
            url: entry.querySelector(".URL").value,
            icon: entry.querySelector(".iconURL").value
        }));

        // Only save if order has changed
        if (hasOrderChanged(newOrder)) {
            localStorage.setItem("shortcutAmount", newOrder.length.toString());
            newOrder.forEach((item, index) => {
                localStorage.setItem(`shortcutName${index}`, item.name);
                localStorage.setItem(`shortcutURL${index}`, item.url);

                // Try to save icon, skip/clear if quota exceeded
                try {
                    localStorage.setItem(`shortcutIcon${index}`, item.icon || "");
                } catch (iconError) {
                    if (iconError.name === "QuotaExceededError" || iconError.code === 22) {
                        // Remove icon due to quota
                        localStorage.removeItem(`shortcutIcon${index}`);
                        const entry = entries[index];
                        if (entry) entry.querySelector(".iconURL").value = "";
                        item.icon = "";
                    } else {
                        throw iconError;
                    }
                }
            });

            shortcutsCache = newOrder;
            shortcutsChanged();
            renderAllShortcuts(newOrder);
        }
    }

    // Checks if the shortcut order has changed
    function hasOrderChanged(newOrder) {
        if (newOrder.length !== shortcutsCache.length) return true;

        return newOrder.some((item, index) => {
            const cached = shortcutsCache[index];
            return item.name !== cached.name || item.url !== cached.url || (item.icon || "") !== (cached.icon || "");
        });
    }

    // Renders all shortcuts in the main view
    function renderAllShortcuts(order) {
        dom.shortcutsContainer.innerHTML = "";
        if (dom.shortcutsCheckbox.checked) {
            const fragment = document.createDocumentFragment();
            order.forEach((item, index) => {
                fragment.appendChild(createShortcutElement(item.name, item.url, item.icon, index));
            });
            dom.shortcutsContainer.appendChild(fragment);
        }
        loadMostVisitedShortcuts();
    }

    function updateDockVisibility() {
        const dockVisible = dom.shortcutsCheckbox.checked || Boolean(dom.mostVisitedCheckbox?.checked);
        dom.shortcuts.style.display = dockVisible ? "flex" : "none";
        saveDisplayStatus("shortcutsDisplayStatus", dockVisible ? "flex" : "none");

        dom.adaptiveIconField.classList.toggle("inactive", !dockVisible);
        saveActiveStatus("adaptiveIconField", dockVisible ? "active" : "inactive");
    }

    // ---- Most Visited Sites ----
    function getMostVisitedCount() {
        const n = parseInt(localStorage.getItem(MOST_VISITED_COUNT_KEY), 10);
        if (!Number.isFinite(n)) return MOST_VISITED_DEFAULT;
        return Math.min(MOST_VISITED_MAX, Math.max(MOST_VISITED_MIN, n));
    }

    function toggleOptionsVisibility(container, show) {
        if (!container) return;
        container.classList.toggle("not-applicable", !show);
        container.inert = !show;
    }

    function updateMostVisitedUI() {
        if (!dom.mostVisitedCount || !dom.mostVisitedCheckbox) return;
        const count = getMostVisitedCount();
        const shortcutsOn = dom.shortcutsCheckbox.checked;
        const mvOn = dom.mostVisitedCheckbox.checked;

        dom.mostVisitedCount.textContent = localizeNumbers(String(count), currentLanguage);
        dom.mostVisitedMinus.disabled = !mvOn || count <= MOST_VISITED_MIN;
        dom.mostVisitedPlus.disabled = !mvOn || count >= MOST_VISITED_MAX;
        toggleOptionsVisibility(dom.shortcutsOptions, shortcutsOn);
        toggleOptionsVisibility(dom.mostVisitedOptions, mvOn);
    }

    function setMostVisitedCount(count) {
        if (!dom.mostVisitedCheckbox.checked) return;
        const clamped = Math.min(MOST_VISITED_MAX, Math.max(MOST_VISITED_MIN, count));
        localStorage.setItem(MOST_VISITED_COUNT_KEY, String(clamped));
        updateMostVisitedUI();
        loadMostVisitedShortcuts();
    }

    async function ensureTopSitesPermission() {
        const granted = await requestOptionalPermission({ permissions: ["topSites"] }, "mostVisitedUnsupported");
        if (!granted) return false;
        const api = isFirefox ? browser?.topSites : chrome?.topSites;
        if (!api?.get) {
            await alertPrompt(getTranslation("mostVisitedUnsupported"));
            return false;
        }
        return true;
    }

    function normalizeSiteKey(rawUrl) {
        try {
            const u = new URL(normalizeUrl(rawUrl));
            const host = u.host.replace(/^www\./i, "").toLowerCase();
            const path = u.pathname.replace(/\/$/, "");
            return `${host}${path}${u.search}`;
        } catch {
            return String(rawUrl || "").trim().toLowerCase();
        }
    }

    async function loadMostVisitedShortcuts() {
        const token = ++mostVisitedLoadToken;
        dom.shortcutsContainer.querySelectorAll(".most-visited-shortcut").forEach(el => el.remove());

        if (!dom.mostVisitedCheckbox?.checked) return;

        const api = isFirefox ? browser?.topSites : (isChromiumBased ? chrome?.topSites : null);
        if (!api?.get) return;

        try {
            const sites = isFirefox
                ? await api.get()
                : await new Promise(resolve => api.get(res => {
                    if (chrome.runtime.lastError) resolve([]);
                    else resolve(res || []);
                }));

            if (token !== mostVisitedLoadToken) return;

            const showManual = dom.shortcutsCheckbox.checked;
            const manualCount = showManual ? (parseInt(localStorage.getItem("shortcutAmount")) || shortcutsCache.length) : 0;
            const manualKeys = new Set();
            if (showManual) {
                for (let i = 0; i < manualCount; i++) {
                    const url = localStorage.getItem(`shortcutURL${i}`) || shortcutsCache[i]?.url;
                    if (url) manualKeys.add(normalizeSiteKey(url));
                }
            }

            const filtered = (sites || [])
                .filter(site => /^https?:\/\//i.test(site.url || "") && !manualKeys.has(normalizeSiteKey(site.url)))
                .slice(0, getMostVisitedCount());

            const fragment = document.createDocumentFragment();
            filtered.forEach((site, i) => {
                let fallbackTitle = site.url;
                try {
                    fallbackTitle = new URL(site.url).hostname.replace(/^www\./i, "");
                } catch { /* ignore */ }
                const el = createShortcutElement(site.title || fallbackTitle, site.url, "", manualCount + i);
                el.classList.add("most-visited-shortcut");
                fragment.appendChild(el);
            });
            dom.shortcutsContainer.appendChild(fragment);
        } catch (err) {
            console.warn("Unable to load most visited sites:", err);
        }
    }

    async function handleMostVisitedToggle() {
        if (this.checked) {
            const allowed = await ensureTopSitesPermission();
            if (!allowed) {
                this.checked = false;
                saveCheckboxState(MOST_VISITED_KEY, this);
                updateMostVisitedUI();
                return;
            }
        }
        saveCheckboxState(MOST_VISITED_KEY, this);
        updateDockVisibility();
        updateMostVisitedUI();
        loadMostVisitedShortcuts();
    }

    // Handles the shortcuts toggle checkbox change
    function handleShortcutsToggle() {
        const isChecked = this.checked;
        saveCheckboxState("shortcutsCheckboxState", this);

        updateDockVisibility();

        dom.shortcutEditField.classList.toggle("inactive", !isChecked);
        saveActiveStatus("shortcutEditField", isChecked ? "active" : "inactive");

        updateMostVisitedUI();
        renderAllShortcuts(shortcutsCache);
    }

    // Handles the adaptive icon toggle checkbox change
    function handleAdaptiveIconToggle() {
        saveCheckboxState("adaptiveIconToggle", this);
        if (this.checked) {
            dom.shortcutsContainer.classList.add("adaptive-icons");
        } else {
            dom.shortcutsContainer.classList.remove("adaptive-icons");
        }
    }

    // Adds a new shortcut
    function addNewShortcut(name = PLACEHOLDER.name, url = PLACEHOLDER.url) {
        const currentAmount = parseInt(localStorage.getItem("shortcutAmount")) || shortcutsCache.length;
        if (currentAmount >= MAX_SHORTCUTS) {
            alertPrompt(getTranslation("shortcutLimitReached").replace("{max}", localizeNumbers(String(MAX_SHORTCUTS), currentLanguage)));
            return;
        }

        const newAmount = currentAmount + 1;
        localStorage.setItem("shortcutAmount", newAmount.toString());

        if (currentAmount >= 1) {
            document.querySelectorAll(".shortcutDelete button.inactive").forEach(b => {
                b.classList.remove("inactive");
            });
        }

        if (newAmount === MAX_SHORTCUTS) {
            dom.newShortcutButton.classList.add("inactive");
        }

        const entry = createShortcutEntry(name, url, "", false, currentAmount);
        dom.shortcutSettingsContainer.appendChild(entry);

        saveShortcut(entry);
        renderShortcut(name, url, "", currentAmount);
        loadMostVisitedShortcuts();
    }

    // Deletes a shortcut
    function deleteShortcut(entry) {
        const currentAmount = parseInt(localStorage.getItem("shortcutAmount")) || shortcutsCache.length;
        if (currentAmount <= 1) return;

        const index = entry._index;
        entry.remove();
        const rendered = dom.shortcutsContainer.children[index];
        if (dom.shortcutsCheckbox.checked && rendered && !rendered.classList.contains("most-visited-shortcut")) {
            dom.shortcutsContainer.removeChild(rendered);
        }

        // Update localStorage
        localStorage.setItem("shortcutAmount", (currentAmount - 1).toString());
        for (let i = index; i < currentAmount - 1; i++) {
            const nextEntry = dom.shortcutSettingsContainer.children[i];
            nextEntry._index = i;
            saveShortcut(nextEntry);
        }
        shortcutsCache.length = currentAmount - 1;
        shortcutsChanged();
        localStorage.removeItem(`shortcutName${currentAmount - 1}`);
        localStorage.removeItem(`shortcutURL${currentAmount - 1}`);
        localStorage.removeItem(`shortcutIcon${currentAmount - 1}`);

        if (currentAmount - 1 === 1) {
            document.querySelectorAll(".shortcutDelete button").forEach(b => {
                b.classList.add("inactive");
            });
        }

        dom.newShortcutButton.classList.remove("inactive");
        loadMostVisitedShortcuts();
    }

    // Resets all shortcuts to default
    async function resetShortcuts() {
        if (!(await confirmPrompt(translations[currentLanguage]?.resetShortcutsPrompt || translations["en"].resetShortcutsPrompt)))
            return;

        // Animation for shortcut elements
        const shortcutEntries = [...dom.shortcutSettingsContainer.querySelectorAll(".shortcutSettingsEntry")];
        shortcutEntries.forEach(el => el.classList.add("reset-shift-animation"));

        // Animation for reset button
        const svg = dom.resetShortcutsButton.querySelector("svg");
        svg.classList.add("rotate-animation");

        // Clear storage
        for (let i = 0; i < (localStorage.getItem("shortcutAmount") || 0); i++) {
            localStorage.removeItem(`shortcutName${i}`);
            localStorage.removeItem(`shortcutURL${i}`);
            localStorage.removeItem(`shortcutIcon${i}`);
        }
        localStorage.removeItem("shortcutAmount");

        // Wait for animations of shortcut elements to complete
        await new Promise(resolve => setTimeout(resolve, 300));

        // Reset UI
        dom.shortcutSettingsContainer.innerHTML = "";
        dom.shortcutsContainer.innerHTML = "";
        dom.newShortcutButton.classList.remove("inactive");
        setTimeout(() => svg.classList.remove("rotate-animation"), 500);

        // Reload
        loadShortcuts();
    }

    // Saves a single shortcut to localStorage
    function saveShortcut(entry) {
        const index = entry._index;
        const name = entry.querySelector(".shortcutName").value;
        const url = entry.querySelector(".URL").value;
        const iconInput = entry.querySelector(".iconURL");
        const icon = iconInput.value || "";

        localStorage.setItem(`shortcutName${index}`, name);
        localStorage.setItem(`shortcutURL${index}`, url);

        // Try to save icon separately to handle quota errors gracefully
        try {
            localStorage.setItem(`shortcutIcon${index}`, icon);
        } catch (iconError) {
            if (iconError.name === "QuotaExceededError" || iconError.code === 22) {
                // Icon is too large, clear it from input and localStorage
                iconInput.value = "";
                localStorage.removeItem(`shortcutIcon${index}`);

                const iconStorageQuotaMessage = translations[currentLanguage]?.iconStorageQuotaMessage || translations["en"].iconStorageQuotaMessage;
                alertPrompt(iconStorageQuotaMessage);
            } else {
                throw iconError;
            }
        }

        shortcutsCache[index] = { name, url, icon: iconInput.value || "" };
        shortcutsChanged();
    }

    // Used by "Add to shortcuts" in bookmarks.js
    globalThis.addNewShortcut = addNewShortcut;
});
