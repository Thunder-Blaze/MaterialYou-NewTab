/*
 * Skylight
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

const searchbar = document.getElementById("searchbar");
const searchInput = document.getElementById("searchQ");

const languageCode = currentLanguage.slice(0, 2);
const searchQueryURLs = {
    engine1: "https://www.google.com/search?q=",
    engine2: "https://duckduckgo.com/?q=",
    engine3: "https://bing.com/?q=",
    engine4: "https://search.brave.com/search?q=",
    engine5: "https://www.youtube.com/results?search_query=",
    engine6: "https://www.google.com/search?tbm=isch&q=",
    engine7: "https://www.reddit.com/search/?q=",
    engine8: `https://${languageCode}.wikipedia.org/wiki/Special:Search?search=`,
    engine9: "https://www.quora.com/search?q="
};

// Showing border or outline when you click on the searchbar
searchbar.addEventListener("click", function (event) {
    event.stopPropagation();
    searchbar.classList.add("active");

    if (!event.target.closest(".dropdown-btn")) {
        searchInput.focus();
    }
});

// Measure the space left by the actual search controls, including translated labels.
const searchField = document.createElement("div");
searchField.className = "search-field";
const searchAnswer = document.createElement("button");
searchAnswer.id = "searchAnswer";
searchAnswer.type = "button";
searchAnswer.hidden = true;
searchAnswer.setAttribute("aria-keyshortcuts", "Control+Enter Meta+Enter");
const answerValue = document.createElement("span");
answerValue.dir = "ltr";
const answerIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
answerIcon.setAttribute("viewBox", "0 0 24 24");
answerIcon.setAttribute("aria-hidden", "true");
const answerPath = document.createElementNS(answerIcon.namespaceURI, "path");
answerIcon.append(answerPath);
searchAnswer.append(answerValue, answerIcon);
const answerStatus = document.createElement("span");
answerStatus.className = "search-answer-status";
answerStatus.setAttribute("role", "status");
searchInput.before(searchField);
searchField.append(searchInput, searchAnswer, answerStatus);

const copyAnswerPath = "M9 9h12v12H9zM15 5V3H3v12h2";
const copyModifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
let currentSearchAnswer;
let answerFeedbackTimer;

function showSearchAnswer(answer) {
    if (!answer && !currentSearchAnswer) return;
    clearTimeout(answerFeedbackTimer);
    currentSearchAnswer = answer;
    searchAnswer.hidden = !answer;
    answerStatus.textContent = answer?.text || "";
    answerValue.textContent = answer?.text || "";
    if (!answer) return;
    searchAnswer.style.setProperty("--characters", answer.text.length);
    searchAnswer.dataset.sign = answer.approximate ? "≈" : "=";
    searchAnswer.title = `${getTranslation("copyAnswer")} · ${copyModifier}Enter`;
    searchAnswer.setAttribute("aria-label", getTranslation("copyAnswer") + " " + answer.text);
    answerPath.setAttribute("d", copyAnswerPath);
}

async function copySearchAnswer() {
    const answer = currentSearchAnswer;
    if (!answer) return;
    try {
        await navigator.clipboard.writeText(answer.text);
        if (currentSearchAnswer !== answer) return;
        answerStatus.textContent = getTranslation("copiedAnswer") + " " + answer.text;
        answerPath.setAttribute("d", "M4 12l5 5L20 6");
        clearTimeout(answerFeedbackTimer);
        answerFeedbackTimer = setTimeout(() => answerPath.setAttribute("d", copyAnswerPath), 1600);
    } catch {
        // Clipboard access can be disabled. Select just the value for native copy.
        if (currentSearchAnswer !== answer) return;
        searchAnswer.focus();
        window.getSelection().selectAllChildren(answerValue);
        searchAnswer.title = answerStatus.textContent = `${getTranslation("copyAnswer")} · ${copyModifier}C`;
        answerPath.setAttribute("d", copyAnswerPath);
    }
}

function handleSearchAnswerKey(event) {
    if (!currentSearchAnswer) return false;
    if (event.key === "Escape") {
        searchInput.focus();
        showSearchAnswer(null);
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
        if (!event.repeat) copySearchAnswer();
    } else return false;
    event.preventDefault();
    return true;
}

searchAnswer.addEventListener("click", event => {
    event.stopPropagation();
    searchInput.focus();
    copySearchAnswer();
});
searchAnswer.addEventListener("keydown", handleSearchAnswerKey);

document.addEventListener("click", function (event) {
    // Check if the clicked element is not the searchbar
    if (!searchbar.contains(event.target)) {
        searchbar.classList.remove("active");
    }
});

// Both the selector row and the compact dropdown use the original radio group.
const searchEnginesContainer = document.querySelector(".searchEnginesContainer");
const searchEngineRadio = Array.from(searchEnginesContainer.querySelectorAll('input[name="search-engine"]'));
const searchModeHint = document.getElementById("searchWithHint");
const searchWith = document.createElement("button");
const searchModeLabel = document.createElement("span");
const modeIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
const modeArrows = document.createElementNS(modeIcon.namespaceURI, "path");
modeIcon.setAttribute("aria-hidden", "true");
modeIcon.setAttribute("viewBox", "0 0 24 24");
modeArrows.setAttribute("d", "M4 8h16l-4-4M20 16H4l4 4");
modeIcon.append(modeArrows);
searchWith.type = "button";
searchWith.id = searchModeHint.id;
searchWith.className = searchModeHint.className;
searchWith.append(modeIcon, searchModeLabel);
searchModeHint.replaceWith(searchWith);

searchEnginesContainer.id = "search-engine-options";
searchEnginesContainer.setAttribute("role", "radiogroup");
searchEnginesContainer.setAttribute("aria-labelledby", searchWith.id);
searchWith.setAttribute("aria-controls", searchEnginesContainer.id);

const enterBTN = document.getElementById("enterBtn");
const dropdownBtn = document.querySelector(".search-dropdown .dropdown-btn");
const dropdown = document.querySelector(".search-dropdown .dropdown-content");
const defaultEngine = dropdownBtn.querySelector("[data-default]");
const searchDropdowns = Array.from(dropdown.querySelectorAll(".dropdown-item"));
let activeSearchMode = localStorage.getItem("activeSearchMode") === "search-on" ? "search-on" : "search-with";

function focusSearchInput() {
    searchInput.focus();
    searchbar.classList.add("active");
}

function searchModeName(mode) {
    const key = mode === "search-with" ? "searchWithHint" : "searchOnHint";
    return translations[currentLanguage]?.[key] || translations.en[key];
}

function selectSearchEngine(radio, save = true) {
    activeSearchMode = radio.parentElement.dataset.category;
    radio.checked = true;
    for (const option of searchEngineRadio) {
        option.parentElement.hidden = option.parentElement.dataset.category !== activeSearchMode;
    }
    const nextMode = activeSearchMode === "search-with" ? "search-on" : "search-with";
    searchModeLabel.textContent = searchModeName(activeSearchMode);
    searchWith.dataset.mode = activeSearchMode;
    const action = translations[currentLanguage]?.switchSearchModes || translations.en.switchSearchModes;
    searchWith.title = `${action} · ${searchModeName(nextMode)}`;

    const engine = radio.value.slice("engine".length);
    if (defaultEngine.dataset.engine !== engine) {
        swapDropdown(`[data-engine="${engine}"]`);
        searchDropdowns.sort((a, b) => Number(a.dataset.engine) - Number(b.dataset.engine));
        dropdown.append(...searchDropdowns);
    }
    dropdownBtn.setAttribute("aria-labelledby", defaultEngine.querySelector(".engine-name").id);
    updateAiModeIconVisibility();

    if (save) {
        localStorage.setItem(`selectedSearchEngine-${activeSearchMode}`, radio.value);
        localStorage.setItem("activeSearchMode", activeSearchMode);
        // Don't keep results from the previous provider or send the query to another one.
        window.cancelSuggestions?.();
    }
}

function toggleSearchEngines(category, save = true) {
    const options = searchEngineRadio.filter(radio => radio.parentElement.dataset.category === category);
    const saved = localStorage.getItem(`selectedSearchEngine-${category}`);
    selectSearchEngine(options.find(radio => radio.value === saved) || options[0], save);
}

searchWith.addEventListener("click", event => {
    event.stopPropagation();
    toggleSearchEngines(activeSearchMode === "search-with" ? "search-on" : "search-with");
    if (event.detail) focusSearchInput();
});

for (const radio of searchEngineRadio) {
    const chip = radio.parentElement;
    radio.id = "search-" + radio.value;
    chip.querySelector("label").htmlFor = radio.id;
    chip.querySelector("svg").setAttribute("aria-hidden", "true");
    radio.addEventListener("change", () => selectSearchEngine(radio));
    radio.addEventListener("click", event => {
        // Arrow keys move within the group. Pointer selections return to the query.
        event.stopPropagation();
        if (event.detail) focusSearchInput();
    });
    radio.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            focusSearchInput();
        }
    });
}

/**
 * Swap attributes and contents between the default engine and a selected element.
 * @param {string} selectedElement - Selector of the chosen engine.
 */
function swapDropdown(selectedElement) {
    const element = document.querySelector(selectedElement);
    if (!element || element === defaultEngine) return;
    const previous = Array.from(defaultEngine.childNodes);
    defaultEngine.replaceChildren(...element.childNodes);
    element.replaceChildren(...previous);

    // Swap attributes
    ["data-engine", "data-engine-name", "id"].forEach(attr => {
        const tempAttr = defaultEngine.getAttribute(attr);
        defaultEngine.setAttribute(attr, element.getAttribute(attr));
        element.setAttribute(attr, tempAttr);
    });
}

// Validates strict URLs so they bypass the search engine
function getValidUrl(text) {
    if (!text || text.includes(" ")) return null;

    const lowerText = text.toLowerCase();
    let candidate = null;

    if (lowerText.startsWith("http://") || lowerText.startsWith("https://")) {
        candidate = text;
    } else if (lowerText.startsWith("www.")) {
        candidate = "https://" + text;
    } else {
        return null;
    }

    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return null;
        }
        return parsed.href;
    } catch (error) {
        return null;
    }
}

// Function to perform search
function performSearch(query, provider) {
    const selectedOption = provider ?? document.querySelector('input[name="search-engine"]:checked').value;
    if (selectedOption !== "engine0" && !Object.hasOwn(searchQueryURLs,selectedOption)) return;
    const searchTerm = (query || searchInput.value).trim();

    if (searchTerm !== "") {
        const directUrl = getValidUrl(searchTerm);
        if (directUrl) {
            window.location.href = directUrl;
            return;
        }

        if (selectedOption === "engine0") {
            try {
                if (isFirefox) {
                    browser.search.query({ text: searchTerm });
                } else {
                    chrome.search.query({ text: searchTerm });
                }
            } catch (error) {
                // Fallback to Google if an error occurs
                var fallbackUrl = searchQueryURLs.engine1 + encodeURIComponent(searchTerm);
                window.location.href = fallbackUrl;
            }
        } else {
            var searchUrl = searchQueryURLs[selectedOption] + encodeURIComponent(searchTerm);
            window.location.href = searchUrl;
        }
    }
}

// Event listeners
enterBTN.addEventListener("click", () => performSearch());
// Enter key handling is managed in the search suggestions keydown listener

// Function to perform Google AI Mode search
function performAISearch() {
    const searchTerm = searchInput.value.trim();
    if (searchTerm !== "") {
        window.location.href = "https://www.google.com/ai?q=" + encodeURIComponent(searchTerm);
    } else {
        window.location.href = "https://www.google.com/ai";
    }
}

// AI Mode Button setup
const aiModeIcon = document.getElementById("aiModeIcon");
const aiModeIconCheckbox = document.getElementById("aiModeIconCheckbox");

if (aiModeIcon) {
    aiModeIcon.addEventListener("click", (event) => {
        event.stopPropagation();
        performAISearch();
    });
    aiModeIcon.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            performAISearch();
        }
    });
}

// AI Mode Icon visibility control
function isGoogleSelected() {
    const selectedRadio = document.querySelector('input[name="search-engine"]:checked');
    if (!selectedRadio) return false;
    const value = selectedRadio.value;
    return value === "engine1";
}

function updateAiModeIconVisibility() {
    const savedAiModeState = localStorage.getItem("aiModeIconVisible");
    const isUserAllowed = savedAiModeState !== null ? savedAiModeState === "true" : true;
    const isGoogle = isGoogleSelected();
    const shouldShow = isUserAllowed && isGoogle;

    if (aiModeIcon) {
        aiModeIcon.classList.toggle("hidden", !shouldShow);
        aiModeIcon.style.display = "";

        if (!shouldShow) {
            aiModeIcon.setAttribute("tabindex", "-1");
        } else {
            aiModeIcon.removeAttribute("tabindex");
        }
    }
}

const savedAiModeState = localStorage.getItem("aiModeIconVisible");
let isAiModeIconVisible = savedAiModeState !== null ? savedAiModeState === "true" : true;

if (aiModeIconCheckbox) {
    aiModeIconCheckbox.checked = !isAiModeIconVisible; // Checked hides the AI mode icon
    aiModeIconCheckbox.addEventListener("change", () => {
        const isChecked = aiModeIconCheckbox.checked;
        localStorage.setItem("aiModeIconVisible", (!isChecked).toString());
        updateAiModeIconVisibility();
    });
}

// Restore only an engine from the selected category, including after an old backup.
toggleSearchEngines(activeSearchMode, false);

const dropdownContainer = dropdownBtn.closest(".search-dropdown");
dropdown.id = "search-engine-menu";
dropdown.setAttribute("role", "menu");
dropdown.setAttribute("aria-labelledby", dropdownBtn.id);
dropdownBtn.setAttribute("aria-controls", dropdown.id);
dropdownBtn.setAttribute("aria-haspopup", "menu");

function setEngineMenuOpen(open) {
    if (open) window.cancelSuggestions?.();
    dropdownBtn.setAttribute("aria-expanded", String(open));
    dropdown.classList.toggle("show", open);
    dropdown.inert = !open;
}

dropdownBtn.addEventListener("click", () => {
    setEngineMenuOpen(!dropdown.classList.contains("show"));
});

for (const item of searchDropdowns) {
    item.setAttribute("role", "menuitem");
    item.tabIndex = -1;
    item.addEventListener("click", event => {
        event.stopPropagation();
        const radio = searchEngineRadio.find(option => option.value === "engine" + item.dataset.engine);
        setEngineMenuOpen(false);
        selectSearchEngine(radio);
        focusSearchInput();
    });
}

dropdownContainer.addEventListener("keydown", event => {
    const open = dropdown.classList.contains("show");
    const current = searchDropdowns.indexOf(event.target);
    if (open && event.key === "Escape") {
        event.preventDefault();
        setEngineMenuOpen(false);
        dropdownBtn.focus();
    } else if (open && current !== -1 && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        searchDropdowns[current].click();
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        if (!open) setEngineMenuOpen(true);
        const count = searchDropdowns.length;
        let index = event.key === "End" ? count - 1 : 0;
        if (event.key === "ArrowDown") index = (current + 1) % count;
        if (event.key === "ArrowUp") index = current <= 0 ? count - 1 : current - 1;
        searchDropdowns[index].focus();
    }
});

dropdownContainer.addEventListener("focusout", event => {
    if (!dropdownContainer.contains(event.relatedTarget)) setEngineMenuOpen(false);
});

document.addEventListener("click", event => {
    if (dropdown.classList.contains("show") && !dropdownContainer.contains(event.target)) {
        setEngineMenuOpen(false);
    }
});

// The original switch also controls the quotes panel in quotes.js.
const hideSearchWith = document.getElementById("shortcut_switchcheckbox");
const searchIconContainer = searchbar.querySelectorAll(".searchIcon");
const searchWithContainer = document.getElementById("search-with-container");

function updateSearchPickerVisibility() {
    const hidden = hideSearchWith.checked;
    searchIconContainer[0].style.display = hidden ? "none" : "block";
    searchIconContainer[1].style.display = hidden ? "block" : "none";
    searchWithContainer.style.visibility = hidden ? "hidden" : "visible";
    setEngineMenuOpen(false);
}

hideSearchWith.checked = localStorage.getItem("showShortcutSwitch") === "true";
hideSearchWith.addEventListener("change", () => {
    localStorage.setItem("showShortcutSwitch", String(hideSearchWith.checked));
    updateSearchPickerVisibility();
});
updateSearchPickerVisibility();

// Swipe/scroll through both categories from the compact dropdown.
let engineSwipeStartY = 0;
let engineSwipeEndY = 0;
let isEngineSwiping = false;
let isEngineSwitching = false;

function switchEngine(direction) {
    if (isEngineSwitching) return;
    isEngineSwitching = true;
    const index = searchEngineRadio.findIndex(option => option.checked);
    const count = searchEngineRadio.length;
    const next = (index + (direction === "next" ? 1 : -1) + count) % count;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        selectSearchEngine(searchEngineRadio[next]);
    } else {
        searchbar.dataset.switchDirection = direction;
        searchbar.classList.add("engine-switching");
        // Swap at the midpoint of the existing icon animation.
        setTimeout(() => {
            if (searchEngineRadio[index].checked) selectSearchEngine(searchEngineRadio[next]);
        }, 180);
    }
    setTimeout(() => {
        searchbar.classList.remove("engine-switching");
        delete searchbar.dataset.switchDirection;
        isEngineSwitching = false;
    }, 400);
}

// Touch event handlers for swipe
dropdownBtn.addEventListener('touchstart', (e) => {
    if (dropdown.classList.contains("show")) return;
    e.stopPropagation();
    engineSwipeStartY = e.changedTouches[0].screenY;
    isEngineSwiping = false;
}, { passive: true });

dropdownBtn.addEventListener('touchmove', (e) => {
    if (dropdown.classList.contains("show")) return;
    e.preventDefault();
    isEngineSwiping = true;
}, { passive: false });

dropdownBtn.addEventListener('touchend', (e) => {
    if (dropdown.classList.contains("show")) return;
    e.stopPropagation();
    engineSwipeEndY = e.changedTouches[0].screenY;

    const swipeDistance = engineSwipeStartY - engineSwipeEndY;
    const swipeThreshold = 50; // Minimum distance for swipe
    if (isEngineSwiping && Math.abs(swipeDistance) >= swipeThreshold) {
        switchEngine(swipeDistance > 0 ? 'next' : 'prev');
    }
}, { passive: true });

// Mouse wheel event handler for scroll
dropdownBtn.addEventListener('wheel', (e) => {
    if (dropdown.classList.contains("show") || !e.deltaY) return;
    e.preventDefault();
    e.stopPropagation();
    switchEngine(e.deltaY > 0 ? 'next' : 'prev'); // Scroll down = next, Scroll up = previous
}, { passive: false });

document.addEventListener("keydown", function (event) {
    // Prevent shortcut if modal, menu, or bookmarks sidebar is open
    const modalContainer = document.getElementById("prompt-modal-container");
    if (
        document.body.classList.contains("board-no-search") ||
        document.querySelector("dialog[open]") ||
        modalContainer?.style.display === "flex" ||
        menuBar.style.display !== "none" ||
        bookmarkSidebar.classList.contains("open")
    ) {
        return;
    }

    if (event.key === "/" && event.target.tagName !== "INPUT" && event.target.tagName !== "TEXTAREA" && event.target.isContentEditable !== true) {
        event.preventDefault();
        searchInput.focus();
        searchbar.classList.add("active");
    }
});
