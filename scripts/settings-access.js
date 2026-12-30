/*
 * Skylight
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

// The drawer is normally never opened on a new tab. Build its navigation only
// on first use, after the existing settings and translated labels are ready.
function setupSettingsAccess() {
    const byId = id => document.getElementById(id);
    const header = menuCont.querySelector(".topDiv");
    const sections = [...overviewPage.querySelectorAll(".sectionHeader")];
    const shortcuts = byId("shortcutList");
    const prompt = byId("prompt-modal-container");
    const tools = byId("aiToolsSettingsModal");
    const language = byId("languageSelector");
    const locationInput = byId("userLoc");
    const locationList = byId("locationSuggestions");
    const labels = settingsLabels();
    let lastFocus;

    optCont.tabIndex = -1;
    settingsButton(menuCloseButton, getTranslation("menuCloseText"));
    for (const [element, name] of [
        [backButton, labels.back],
        [byId("randomImageTrigger"), labels.random],
        [byId("clearImage"), labels.clear]
    ]) {
        element.setAttribute("aria-label", name);
        element.title = name;
    }
    backButton.setAttribute("aria-controls", overviewPage.id);
    shortcutEditButton.setAttribute("aria-controls", shortcutEditPage.id);
    shortcutEditPage.setAttribute("role", "group");
    shortcutEditPage.setAttribute("aria-labelledby", "editShortcutsList");
    shortcuts.setAttribute("role", "list");
    shortcuts.setAttribute("aria-labelledby", "editShortcutsList");
    byId("aiToolsEditButton").setAttribute("aria-haspopup", "dialog");
    (language._customSelect?.trigger ?? language).setAttribute("aria-label", labels.language);
    byId("mostVisitedCount").setAttribute("aria-live", "polite");
    const stepper = byId("mostVisitedCount").parentElement;
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-labelledby", "mostVisitedCountText");

    for (const row of overviewPage.querySelectorAll(".ttcont")) {
        const name = row.querySelector(".bigText");
        const hint = row.querySelector(".infoText");
        const control = row.querySelector(".switch input, .switch button, input[type=text], input[type=password]");
        if (!control || !name?.id) continue;
        control.setAttribute("aria-labelledby", name.id);
        if (hint?.id) control.setAttribute("aria-describedby", hint.id);
    }

    for (const toggle of sections) {
        const section = toggle.closest(".section");
        const panel = section.querySelector(".sectionInner");
        const title = toggle.querySelector(".sectionTitle");
        panel.id = title.id + "Panel";
        panel.setAttribute("role", "group");
        panel.setAttribute("aria-labelledby", title.id);
        toggle.setAttribute("aria-controls", panel.id);
        settingsButton(toggle);
        function expand(open) {
            section.classList.toggle("expanded", open);
            toggle.setAttribute("aria-expanded", String(open));
            panel.setAttribute("aria-hidden", String(!open));
            panel.inert = !open;
        }
        expand(section.classList.contains("expanded"));
        toggle.addEventListener("click", () => expand(panel.inert));
        toggle.addEventListener("keydown", event => {
            const index = sections.indexOf(toggle);
            const next = {
                ArrowUp: (index + sections.length - 1) % sections.length,
                ArrowDown: (index + 1) % sections.length,
                Home: 0, End: sections.length - 1
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            sections[next].focus();
        });
    }

    const { finder, search, dismissResults } = setupSettingsFinder(header, sections, labels);
    // Keep the original footer control and offer a close action without a long
    // scroll on small screens. Both use the same close path as the backdrop.
    const dismiss = document.createElement("button");
    dismiss.id = "settingsDismiss";
    dismiss.type = "button";
    dismiss.title = getTranslation("menuCloseText");
    dismiss.setAttribute("aria-label", getTranslation("menuCloseText") + " · " + getTranslation("settingsSectionTitle"));
    dismiss.addEventListener("click", closeMenuBar);
    header.append(dismiss);

    const opacity = byId("opacitySlider");
    opacity.tabIndex = 0;
    opacity.setAttribute("role", "slider");
    opacity.setAttribute("aria-labelledby", "opacityTitle");
    opacity.setAttribute("aria-describedby", "adjustOpacityDesc");
    opacity.setAttribute("aria-valuemin", "20");
    opacity.setAttribute("aria-valuemax", "100");
    function syncOpacity() {
        const value = Math.round(parseFloat(opacity.style.width));
        opacity.setAttribute("aria-valuenow", String(Number.isFinite(value) ? value : 90));
        opacity.setAttribute("aria-valuetext", Number.isFinite(value) ? opacity.textContent.trim() : "90%");
    }
    opacity.addEventListener("keydown", event => {
        const value = Number(opacity.getAttribute("aria-valuenow"));
        const next = {
            ArrowUp: value + 1, ArrowDown: value - 1,
            ArrowRight: value + (isRTL ? -1 : 1), ArrowLeft: value + (isRTL ? 1 : -1),
            PageUp: value + 10, PageDown: value - 10, Home: 20, End: 100
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        setSliderPosition(next);
    });

    const moveHint = document.createElement("small");
    moveHint.id = "settingsMoveShortcut";
    moveHint.textContent = getTranslation("shortcutInputName") + " · " +
        getTranslation("moveFavoriteUp") + " (Alt + ↑) · " + getTranslation("moveFavoriteDown") + " (Alt + ↓)";
    byId("editShortcutsListInfo").append(moveHint);
    function labelShortcut(entry) {
        entry.setAttribute("role", "listitem");
        for (const input of entry.querySelectorAll("input[placeholder]")) {
            input.setAttribute("aria-label", input.placeholder);
        }
        const name = entry.querySelector(".shortcutName");
        name.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown");
        name.setAttribute("aria-describedby", moveHint.id);
    }

    shortcuts.addEventListener("keydown", event => {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing ||
            !event.target.matches(".shortcutName") || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const row = event.target.closest(".shortcutSettingsEntry");
        const adjacent = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
        if (!adjacent || shortcuts.classList.contains("dragging-ongoing")) return;
        // The editor commits all three fields on name blur. Keep its row indices
        // and use that same save path for the dock, icon cache and linked cards.
        for (const selector of [".shortcutName", ".URL", ".iconURL"]) {
            const source = row.querySelector(selector);
            const destination = adjacent.querySelector(selector);
            [source.value, destination.value] = [destination.value, source.value];
        }
        const movedName = adjacent.querySelector(".shortcutName");
        movedName.dispatchEvent(new FocusEvent("blur"));
        if (!nestedDialog()) movedName.focus();
    });

    // Weather fills the suggestion list asynchronously. Keep its pointer and
    // arrow-key selection in sync with the combobox's accessible selection.
    locationInput.setAttribute("role", "combobox");
    locationInput.setAttribute("aria-controls", locationList.id);
    locationInput.setAttribute("aria-autocomplete", "list");
    locationList.setAttribute("role", "listbox");
    locationList.setAttribute("aria-labelledby", "UserLocText");
    function dismissLocations() {
        locationList.style.display = "none";
        locationList.replaceChildren();
    }
    function syncLocations() {
        const open = locationList.style.display === "block" && document.activeElement === locationInput;
        locationInput.setAttribute("aria-expanded", String(open));
        locationInput.removeAttribute("aria-activedescendant");
        if (!open && locationList.childElementCount) dismissLocations();
        for (const item of locationList.children) {
            const active = item.classList.contains("active");
            item.id = "settingsLocation" + item.dataset.index;
            item.setAttribute("role", "option");
            item.setAttribute("aria-selected", String(active));
            if (active) locationInput.setAttribute("aria-activedescendant", item.id);
        }
    }
    locationInput.addEventListener("keydown", event => {
        if (event.key === "Tab") dismissLocations();
        if (event.key !== "Enter" || event.isComposing) return;
        const active = locationList.querySelector(".active");
        if (active) {
            // Use the selected result before the generic Enter-to-save handler
            // can submit the partial query and reload the page.
            event.preventDefault();
            event.stopImmediatePropagation();
            active.click();
        }
    }, true);

    // Feature scripts can enable or disable rows asynchronously (permissions,
    // custom prompts and cross-tab updates). Follow their state, even mid-session.
    const requires = {
        shortcutEditField: "shortcutsText",
        adaptiveIconField: ["shortcutsText", "mostVisitedText"],
        aiToolsEditField: "ai_tools_button",
        timeformatField: "digitalclocktitle",
        greetingField: "digitalclocktitle",
        quotesToggle: "hideSearchWith",
        proxybypassField: "search_suggestions_button",
        proxyField: "useproxytitletext",
        locationCont: "useGPS"
    };
    for (const [id, dependency] of Object.entries(requires)) {
        const row = byId(id);
        const name = Array.isArray(dependency)
            ? getTranslation("eitherSettingHint").replace("{first}", getTranslation(dependency[0]))
                .replace("{second}", getTranslation(dependency[1]))
            : getTranslation(dependency);
        const hint = document.createElement("div");
        hint.className = "setting-reason";
        hint.id = id + "Reason";
        hint.tabIndex = -1;
        hint.setAttribute("role", "note");
        const action = id === "locationCont" ? "disableSettingHint" : "enableSettingHint";
        hint.textContent = getTranslation(action).replace("{setting}", name);
        row.querySelector(".texts").append(hint);
    }

    function syncAvailability(element) {
        if (element.matches(".ttcont") && Object.hasOwn(requires, element.id)) {
            const disabled = element.classList.contains("inactive");
            // Keep the explanation readable while skipping the locked controls.
            element.inert = false;
            for (const child of element.children) {
                if (child !== element.firstElementChild) child.inert = disabled;
            }
            const hint = byId(element.id + "Reason");
            hint.hidden = !disabled;
            const control = element.querySelector("input, button");
            const description = element.querySelector(".infoText").id;
            control.setAttribute("aria-describedby", disabled ? description + " " + hint.id : description);
        } else if (element.matches(".ttcont, .shortcutDelete button, #newShortcutButton")) {
            element.inert = element.classList.contains("inactive");
        } else if (element.id === "tips") {
            element.inert = element.classList.contains("tips-hidden");
        }
    }

    function nestedDialog() {
        return prompt.style.display === "flex" || tools.style.display === "block" ||
            byId("editBookmarkModal").style.display === "block" || document.querySelector("dialog[open]");
    }

    // The two legacy popups are siblings of the drawer. Yield focus to them as
    // a native dialog would, leaving Escape and their actions to their owners.
    function syncPopup() {
        const inPrompt = prompt.style.display === "flex";
        const inTools = tools.style.display === "block";
        menuCont.inert = inPrompt || inTools;
        menuBar.setAttribute("aria-modal", String(!menuCont.inert));
        if (inTools && !inPrompt && !tools.contains(document.activeElement)) {
            tools.querySelector('input[type="checkbox"]:enabled')?.focus();
        } else if (!nestedDialog() && lastFocus?.isConnected) {
            lastFocus.focus({ preventScroll: true });
        }
    }

    const changes = new MutationObserver(records => {
        let locationsChanged = false;
        for (const { target, attributeName, addedNodes, nextSibling, previousSibling } of records) {
            if (target === opacity) syncOpacity();
            else if (target === locationList || target.parentElement === locationList) locationsChanged = true;
            else if (attributeName === "disabled") {
                // A consent prompt may close before its checkbox is re-enabled.
                if (target === lastFocus && !target.disabled && !nestedDialog()) {
                    target.focus({ preventScroll: true });
                }
            }
            else if (target === shortcuts) {
                for (const entry of addedNodes) labelShortcut(entry);
                if (!lastFocus?.isConnected && !shortcutEditPage.hidden) {
                    ((nextSibling || previousSibling)?.querySelector(".shortcutName") ?? backButton).focus();
                }
            } else if (target === prompt || target === tools) syncPopup();
            else syncAvailability(target);
        }
        if (locationsChanged) syncLocations();
    });

    function rememberFocus(event) {
        if (menuBar.contains(event.target)) lastFocus = event.target;
        else if (!nestedDialog()) (lastFocus ?? search).focus({ preventScroll: true });
    }

    function handleKey(event) {
        const key = event.key;
        const target = event.target instanceof Element ? event.target : document.activeElement;
        if (!["Escape", "Tab", "/"].includes(key) || event.defaultPrevented || event.isComposing || nestedDialog()) return;
        if (key === "Escape") {
            // The language picker consumes Escape at its trigger, even when
            // closed. Let it handle the first Escape only while expanded.
            if (target.matches('.cs-trigger[aria-expanded="true"]')) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.repeat || dismissResults()) return;
            if (locationList.style.display === "block") dismissLocations();
            else if (!shortcutEditPage.hidden) backButton.click();
            else closeMenuBar();
        } else if (key === "Tab") {
            const first = finder.hidden ? dismiss : search;
            const last = finder.hidden
                ? shortcuts.lastElementChild?.querySelector(".shortcutDelete button:not([inert])") ??
                  shortcuts.lastElementChild?.querySelector(".uploadCustomIconButton") ?? byId("resetButton")
                : menuCloseButton;
            if (!menuBar.contains(target) || target === (event.shiftKey ? first : last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        } else if (key === "/" && !finder.hidden && !event.altKey && !event.ctrlKey && !event.metaKey &&
                   !target.matches("input:not([type=checkbox]):not([type=radio]), select, textarea, .cs-trigger")) {
            event.preventDefault();
            search.focus();
            search.select();
        }
    }

    return {
        finder,
        open(focusSearch) {
            menuBar.querySelectorAll(".ttcont, #tips, .shortcutDelete button, #newShortcutButton").forEach(syncAvailability);
            for (const entry of shortcuts.children) labelShortcut(entry);
            syncOpacity();
            syncLocations();
            changes.observe(menuBar, { subtree: true, attributeFilter: ["class", "disabled"] });
            changes.observe(shortcuts, { childList: true });
            changes.observe(locationList, { childList: true, attributeFilter: ["style"] });
            for (const element of [opacity, prompt, tools]) changes.observe(element, { attributeFilter: ["style"] });
            document.addEventListener("keydown", handleKey, true);
            document.addEventListener("focusin", rememberFocus);
            (focusSearch ? search : dismiss).focus({ preventScroll: true });
        },
        close() {
            changes.disconnect();
            document.removeEventListener("keydown", handleKey, true);
            document.removeEventListener("focusin", rememberFocus);
            language._customSelect?.close();
            dismissLocations();
            menuCont.inert = false;
            menuBar.setAttribute("aria-modal", "true");
            dismissResults();
            lastFocus = null;
        }
    };
}

function settingsSearchText(value) {
    return value.toLocaleLowerCase(document.documentElement.lang || "en").normalize("NFKD")
        .replace(/\p{Diacritic}/gu, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

function settingsSearchIndex(sections) {
    // Only index UI copy. Never read field values, saved shortcuts, board names
    // or widget content. Aliases help with vocabulary absent from the labels.
    const aliases = {
        shortcutsText: "quick links favorites favourites dock",
        editShortcutsText: "manage add remove links",
        mostVisitedText: "frequent top sites history",
        adaptiveIconText: "themed icons favicon",
        bookmarksText: "favorites favourites saved links",
        aiToolsSettingsText: "manage edit chatbots",
        todoListText: "todo tasks checklist",
        clockSectionTitle: "time date",
        digitalclocktitle: "analog analogue",
        timeformattitle: "12h 24h 12hr 24hr 24 hour am pm military time",
        userTextTitle: "custom name message",
        micIconTitle: "voice search speech microphone",
        hideSearchWith: "search providers",
        newQuoteOnRefreshText: "refresh",
        search_suggestions_button: "autocomplete auto complete predictions typeahead",
        ProxyText: "custom proxy server url",
        fallbackProxyText: "fallback backup proxy url",
        fahrenheitCelsiusCheckbox: "temperature units celsius fahrenheit",
        meteoTitle: "openmeteo provider forecast",
        UserLocText: "city town coordinates latitude longitude " + getTranslation("userLoc"),
        useGPS: "geolocation automatic location",
        WeatherApiText: "weather api key provider",
        appearanceSectionTitle: "theme themes",
        lightThemed: "light mode lightmode theme day",
        darkThemed: "dark mode darkmode theme night",
        systemThemed: "system mode theme auto device",
        editPalette: "custom theme colors colours accent " + getTranslation("palette_accent"),
        rangColor: "colour picker hex",
        uploadWallpaperText: "background image photo picture custom wallpaper " + getTranslation("palette_background"),
        randomImageTrigger: "random wallpaper shuffle background image",
        clearImage: "clear remove delete wallpaper background image",
        opacityTitle: "wallpaper transparency transparent",
        languageSelector: "language locale translation " + getTranslation("systemLanguage"),
        backupText: "export download backup settings",
        restoreText: "import load backup settings",
        resetsettings: "factory defaults",
        openBoards: "dashboard boards workspaces",
        openStudio: "create build widgets",
        openGallery: "add widgets gallery",
        editBoard: "move resize rearrange widgets"
    };
    const entries = [];
    function add(toggle, element, name, title, id, hint = "") {
        name = name.trim().replace(/\s+/g, " ");
        if (!name) return;
        const key = settingsSearchText(name);
        entries.push({
            toggle, element, name, title: title === name ? hint : title,
            key, words: " " + key + " ",
            english: settingsSearchText(translations.en[id] || ""),
            keywords: " " + settingsSearchText(aliases[id] || "") + " ",
            hint: " " + settingsSearchText(hint),
            group: settingsSearchText(title)
        });
    }
    for (const toggle of sections) {
        const heading = toggle.querySelector(".sectionTitle");
        const title = heading.textContent.trim();
        add(toggle, null, title, "", heading.id);
        const panel = document.getElementById(toggle.getAttribute("aria-controls"));
        const targets = panel.querySelectorAll(
            ".ttcont:not(#opacityTextContainer), #opacityBarControl, #fallbackProxy, .themeSegBtn, " +
            ".themingStuff button, #classicBackdropToggle, #firefoxAdaptiveToggle, .uploadClearContainer button, " +
            ".languageSection .cs-trigger, .backupRestoreBtn, #resetsettings"
        );
        for (const element of targets) {
            const label = element.querySelector(".bigText, button > span[id]") || element.labels?.[0];
            const name = label?.textContent || element.getAttribute("aria-label") || element.textContent;
            const id = element.matches(".cs-trigger") ? "languageSelector" :
                label?.querySelector("span[id]")?.id || label?.id || element.id;
            add(toggle, element, name, title, id, element.querySelector(".infoText")?.textContent);
        }
    }
    const boards = document.getElementById("openBoards").getAttribute("aria-label");
    for (const element of document.querySelectorAll("#dashboardSettings button")) {
        add(null, element, element.textContent, boards, element.id);
    }
    const classic = document.getElementById("classicWidgetSettings");
    const title = document.getElementById("classicWidgetsTitle").textContent;
    add(null, classic.querySelector("summary"), title, boards, "classicWidgetsTitle");
    for (const label of classic.querySelectorAll("#classicWidgetOptions label")) {
        add(null, label.control, label.textContent, title, "");
    }
    return entries;
}

function settingsSearchScore(entry, query, words) {
    // Prefer exact names (sections win ties), then phrases and whole words.
    // A section can qualify a setting, e.g. "clock format" or "weather gps".
    if (entry.key === query) return entry.element ? 1000 : 1001;
    if (entry.english === query) return entry.element ? 100 : 101;
    if (!entry.element && entry.keywords.includes(" " + query + " ")) return 20;
    let score = 0;
    for (const word of words) {
        const prefix = " " + word;
        const whole = prefix + " ";
        // Short Latin fragments such as "ai" shouldn't match "daily".
        const fragment = /^[a-z]{1,2}$/.test(word) ? prefix : word;
        if (entry.words.includes(whole)) score += 10;
        else if (entry.words.includes(prefix)) score += 8;
        else if (entry.words.includes(fragment)) score += 6;
        else if (entry.keywords.includes(whole)) score += 6;
        else if (entry.keywords.includes(prefix) || (" " + entry.english).includes(fragment)) score += 5;
        else if (entry.hint.includes(fragment)) score += 3;
        else if (entry.group.includes(word)) score += 1;
        else return 0;
    }
    if (score === words.length && entry.group !== query) return 0;
    return score / words.length + (entry.key.startsWith(query) ? 4 : entry.key.includes(query) ? 2 : 0);
}

function setupSettingsFinder(header, sections, labels) {
    const finder = document.createElement("div");
    finder.className = "settingsFinder";
    const search = document.createElement("input");
    search.id = "settingsSearch";
    search.type = "search";
    search.placeholder = labels.search;
    search.autocomplete = "off";
    search.autocapitalize = "off";
    search.enterKeyHint = "go";
    search.spellcheck = false;
    search.setAttribute("role", "combobox");
    search.setAttribute("aria-label", labels.search);
    search.setAttribute("aria-autocomplete", "list");
    search.setAttribute("aria-keyshortcuts", "/");
    search.setAttribute("aria-expanded", "false");
    search.setAttribute("aria-controls", "settingsResults");
    const list = document.createElement("div");
    list.id = "settingsResults";
    list.tabIndex = -1;
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", getTranslation("settingsSectionTitle"));
    list.hidden = true;
    const empty = document.createElement("div");
    empty.className = "settingsEmpty";
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = labels.back;
    empty.append(status, back);
    const shortcut = document.createElement("kbd");
    shortcut.textContent = "/";
    shortcut.setAttribute("aria-hidden", "true");
    finder.append(search, shortcut, list, empty);
    header.append(finder);

    const classic = document.getElementById("classicWidgetSettings");
    const explanation = document.createElement("div");
    explanation.className = "setting-reason";
    explanation.tabIndex = -1;
    explanation.setAttribute("role", "note");
    const prerequisites = new Map([
        [".shortcutsOptions", "shortcutsCheckbox"],
        [".mostVisitedOptions", "mostVisitedCheckbox"],
        [".clockOptions", "hideClock"],
        [".weatherOptions", "hideWeatherCheckbox"],
        [".proxyOptions", "searchsuggestionscheckbox"],
        [".quotesOptions", "motivationalQuotesCheckbox"],
        ["#weatherKeyField", "meteoToggle"]
    ].map(([selector, id]) => [overviewPage.querySelector(selector), document.getElementById(id)]));
    let entries;
    // Classic controls and dashboard translations may load after the drawer.
    new MutationObserver(() => { entries = null; }).observe(document.getElementById("dashboardSettings"),
        { childList: true, subtree: true });
    let matches = [];
    let index = -1;

    // Resolve live state both when rendering and at activation. The outer
    // prerequisite comes first, e.g. hidden weather before provider choice.
    function dependency(element) {
        if (!element) return;
        const wallpaper = document.body.dataset.bg === "wallpaper";
        if ((!wallpaper && element.matches("#opacityBarControl, #clearImage")) ||
            (wallpaper && element.id === "classicBackdropToggle")) {
            const message = wallpaper ? labels.clear : getTranslation("selectWallpaperHint");
            return { message, before: overviewPage.querySelector(".uploadClearContainer") };
        }
        const parent = element.closest(".not-applicable") || element.closest("#weatherKeyField[hidden]");
        const control = prerequisites.get(parent);
        const row = (control || element).closest(".ttcont");
        const reason = row?.querySelector(".setting-reason:not([hidden])");
        if (reason) return { message: reason.textContent, reason };
        if (control) {
            const action = control.checked ? "disableSettingHint" : "enableSettingHint";
            const name = row.querySelector(".bigText").textContent.trim();
            return { message: getTranslation(action).replace("{setting}", name), texts: row.querySelector(".texts") };
        }
    }

    function dismissResults() {
        explanation.remove();
        const active = !list.hidden || search.value !== "";
        if (document.activeElement === back) search.focus({ preventScroll: true });
        search.value = "";
        if (!list.hidden) list.scrollTop = 0;
        list.hidden = true;
        status.textContent = "";
        search.setAttribute("aria-expanded", "false");
        search.removeAttribute("aria-activedescendant");
        return active;
    }

    function highlight(next, scroll = true) {
        if (!matches.length) return;
        list.children[index]?.setAttribute("aria-selected", "false");
        index = (next + matches.length) % matches.length;
        const option = list.children[index];
        option.setAttribute("aria-selected", "true");
        search.setAttribute("aria-activedescendant", option.id);
        if (scroll) option.scrollIntoView({ block: "nearest" });
    }

    function suggest() {
        entries ??= settingsSearchIndex(sections);
        const query = settingsSearchText(search.value);
        const words = [...new Set(query.split(" "))];
        const browse = !search.value.trim();
        // Empty search is the section list. Keep hidden dependencies searchable,
        // but omit controls unavailable on this device or dashboard.
        matches = [];
        for (const entry of entries) {
            const { element } = entry;
            const score = query ? settingsSearchScore(entry, query, words) : Number(browse && !element);
            if (!score) continue;
            if (classic.contains(element)) {
                if (classic.hidden) continue;
            } else if (element && !element.matches("#weatherKeyField, #classicBackdropToggle") &&
                       !element.getClientRects().length) continue;
            matches.push({ entry, score, lock: dependency(element) });
        }
        matches.sort((a, b) => b.score - a.score);
        index = -1;
        // Reset the previous scroll offset before replacing rows, so typing
        // doesn't force an extra layout of the new results.
        if (!list.hidden) list.scrollTop = 0;
        list.replaceChildren(...matches.map(({ entry: { name, element, title }, lock }, i) => {
            const option = document.createElement("div");
            option.id = "settingsOption" + i;
            option.setAttribute("role", "option");
            option.setAttribute("aria-selected", "false");
            const label = document.createElement("span");
            label.textContent = name;
            option.append(label);
            if (!element) option.className = "settingsSection";
            if (title) {
                const group = document.createElement("small");
                group.textContent = title;
                option.append(group);
            }
            if (lock) {
                const reason = document.createElement("small");
                reason.className = "settingsDependency";
                reason.textContent = lock.message;
                option.append(reason);
            }
            return option;
        }));
        list.hidden = !matches.length;
        status.textContent = matches.length ? "" : labels.empty;
        search.setAttribute("aria-expanded", String(!list.hidden));
        search.removeAttribute("aria-activedescendant");
        highlight(0, false);
    }

    function choose(i) {
        const { toggle, element, name } = matches[i].entry;
        dismissResults();
        if (toggle?.getAttribute("aria-expanded") === "false") toggle.click();
        if (classic.contains(element)) classic.open = true;
        const lock = dependency(element);
        let target = element || toggle;
        if (lock?.reason) target = lock.reason;
        else if (lock) {
            // This setting lives in an inert group. Explain it at the visible
            // prerequisite. Tab proceeds to that control without changing it.
            target = explanation;
            target.textContent = name + " · " + lock.message;
            if (lock.texts) lock.texts.append(target);
            else lock.before.before(target);
        } else if (element?.matches(".ttcont, #opacityBarControl")) {
            target = element.querySelector("input:enabled, button:enabled, [role=slider]") || toggle;
        }
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: target === toggle ? "start" : "center" });
    }

    back.addEventListener("click", () => {
        dismissResults();
        suggest();
    });
    // Removing the note on blur moves a switch between pointer down and up.
    overviewPage.addEventListener("click", () => explanation.remove());
    search.addEventListener("focus", () => explanation.remove());
    search.addEventListener("input", suggest);
    search.addEventListener("click", suggest);
    finder.addEventListener("focusout", event => {
        if ((!list.hidden || search.value) && !finder.contains(event.relatedTarget)) dismissResults();
    });
    search.addEventListener("keydown", event => {
        if (event.isComposing) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const up = event.key === "ArrowUp";
            if (list.hidden) {
                suggest();
                if (up) highlight(-1);
            } else highlight(index + (up ? -1 : 1));
        } else if (!list.hidden && (event.key === "PageDown" || event.key === "PageUp")) {
            event.preventDefault();
            highlight(event.key === "PageDown" ? -1 : 0);
        } else if (event.key === "Enter") {
            event.preventDefault();
            if (list.hidden) suggest();
            else choose(index);
        }
    });
    list.addEventListener("mousedown", event => event.preventDefault());
    list.addEventListener("click", event => {
        const option = event.target.closest('[role="option"]');
        if (option) choose([...list.children].indexOf(option));
    });
    return { finder, search, dismissResults };
}

// Only the new navigation copy and previously unlabelled icon controls.
// Existing setting names and hints always come from the translated page.
function settingsLabels() {
    const copy = {
        en: "Search settings|No matching settings|Back|Random wallpaper|Clear wallpaper|Language",
        pt: "Pesquisar configurações|Nenhuma configuração encontrada|Voltar|Papel de parede aleatório|Remover papel de parede|Idioma",
        zh: "搜索设置|没有匹配的设置|返回|随机壁纸|清除壁纸|语言",
        zh_TW: "搜尋設定|沒有符合的設定|返回|隨機桌布|移除桌布|語言",
        hi: "सेटिंग खोजें|कोई सेटिंग नहीं मिली|वापस जाएँ|रैंडम वॉलपेपर|वॉलपेपर हटाएँ|भाषा",
        hu: "Beállítások keresése|Nincs találat|Vissza|Véletlenszerű háttérkép|Háttérkép eltávolítása|Nyelv",
        cs: "Hledat v nastavení|Žádná shoda|Zpět|Náhodná tapeta|Odebrat tapetu|Jazyk",
        it: "Cerca nelle impostazioni|Nessuna impostazione trovata|Indietro|Sfondo casuale|Rimuovi sfondo|Lingua",
        tr: "Ayarlarda ara|Eşleşen ayar yok|Geri|Rastgele duvar kâğıdı|Duvar kâğıdını kaldır|Dil",
        bn: "সেটিংস খুঁজুন|কোনো সেটিংস পাওয়া যায়নি|ফিরে যান|এলোমেলো ওয়ালপেপার|ওয়ালপেপার সরান|ভাষা",
        vi: "Tìm trong cài đặt|Không có cài đặt phù hợp|Quay lại|Hình nền ngẫu nhiên|Xóa hình nền|Ngôn ngữ",
        ru: "Поиск по настройкам|Настройки не найдены|Назад|Случайные обои|Удалить обои|Язык",
        uz: "Sozlamalardan qidirish|Mos sozlama topilmadi|Orqaga|Tasodifiy fon rasmi|Fon rasmini olib tashlash|Til",
        es: "Buscar en los ajustes|No se encontraron ajustes|Volver|Fondo aleatorio|Quitar fondo|Idioma",
        ja: "設定を検索|一致する設定はありません|戻る|ランダムな壁紙|壁紙を削除|言語",
        ko: "설정 검색|일치하는 설정 없음|뒤로|무작위 배경화면|배경화면 삭제|언어",
        idn: "Cari pengaturan|Tidak ada pengaturan yang cocok|Kembali|Wallpaper acak|Hapus wallpaper|Bahasa",
        mr: "सेटिंग्ज शोधा|जुळणाऱ्या सेटिंग्ज सापडल्या नाहीत|मागे|यादृच्छिक वॉलपेपर|वॉलपेपर काढा|भाषा",
        fr: "Rechercher dans les paramètres|Aucun paramètre trouvé|Retour|Fond d’écran aléatoire|Supprimer le fond d’écran|Langue",
        az: "Parametrlərdə axtar|Uyğun parametr tapılmadı|Geri|Təsadüfi divar kağızı|Divar kağızını sil|Dil",
        sl: "Iskanje po nastavitvah|Ni ustreznih nastavitev|Nazaj|Naključno ozadje|Odstrani ozadje|Jezik",
        ne: "सेटिङहरू खोज्नुहोस्|मिल्ने सेटिङ भेटिएन|पछाडि|अनियमित वालपेपर|वालपेपर हटाउनुहोस्|भाषा",
        ur: "ترتیبات تلاش کریں|کوئی مماثل ترتیب نہیں ملی|واپس|بے ترتیب وال پیپر|وال پیپر ہٹائیں|زبان",
        de: "Einstellungen durchsuchen|Keine passenden Einstellungen|Zurück|Zufälliges Hintergrundbild|Hintergrundbild entfernen|Sprache",
        fa: "جستجو در تنظیمات|تنظیمی پیدا نشد|بازگشت|تصویر زمینهٔ تصادفی|حذف تصویر زمینه|زبان",
        ar_SA: "البحث في الإعدادات|لا توجد إعدادات مطابقة|رجوع|خلفية عشوائية|إزالة الخلفية|اللغة",
        el: "Αναζήτηση στις ρυθμίσεις|Δεν βρέθηκαν ρυθμίσεις|Πίσω|Τυχαία ταπετσαρία|Αφαίρεση ταπετσαρίας|Γλώσσα",
        ta: "அமைப்புகளைத் தேடு|பொருந்தும் அமைப்புகள் இல்லை|பின்னால்|சீரற்ற பின்னணி படம்|பின்னணி படத்தை அகற்று|மொழி",
        th: "ค้นหาการตั้งค่า|ไม่พบการตั้งค่าที่ตรงกัน|ย้อนกลับ|สุ่มวอลเปเปอร์|นำวอลเปเปอร์ออก|ภาษา",
        pl: "Szukaj w ustawieniach|Brak pasujących ustawień|Wstecz|Losowa tapeta|Usuń tapetę|Język",
        uk: "Пошук у налаштуваннях|Нічого не знайдено|Назад|Випадкові шпалери|Видалити шпалери|Мова",
        sv: "Sök i inställningar|Inga matchande inställningar|Tillbaka|Slumpmässig bakgrund|Ta bort bakgrund|Språk",
        hy: "Որոնել կարգավորումներում|Համապատասխան կարգավորումներ չկան|Հետ|Պատահական պաստառ|Հեռացնել պաստառը|Լեզու"
    };
    const [search, empty, back, random, clear, language] = (copy[currentLanguage] || copy.en).split("|");
    return { search, empty, back, random, clear, language };
}
