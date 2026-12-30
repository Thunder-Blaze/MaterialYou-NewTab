/*
 * Skylight
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// --------------------------------- Proxy ---------------------------------
const defaultProxyURL = "https://mynt-proxy.rhythmcorehq.com/proxy?url=";
const searchsuggestionscheckbox = document.getElementById("searchsuggestionscheckbox");
const useproxyCheckbox = document.getElementById("useproxyCheckbox");

// Validate restored settings as well as edits. A blank or duplicate endpoint never gets a retry.
function getFallbackProxyURL(value, primary) {
    if (!/^https:\/\/[^/?#\\]/i.test(value) || /[\s\\#]/.test(value)) return "";
    try {
        const url = new URL(value);
        if (url.username || url.password || url.href === new URL(primary).href) return "";
        return url.href;
    } catch {
        return "";
    }
}

function loadProxyInputs() {
    const savedProxy = localStorage.getItem("proxy");
    document.getElementById("userproxy").value = savedProxy && savedProxy !== defaultProxyURL ? savedProxy : "";
    document.getElementById("fallbackProxy").value = localStorage.getItem("fallbackProxy") || "";
}

document.addEventListener("DOMContentLoaded", () => {
    const userProxyInput = document.getElementById("userproxy");
    const fallbackProxyInput = document.getElementById("fallbackProxy");
    const saveProxyButton = document.getElementById("saveproxy");
    loadProxyInputs();

    for (const input of [userProxyInput, fallbackProxyInput]) {
        input.addEventListener("input", () => fallbackProxyInput.setCustomValidity(""));
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                saveProxyButton.click();
            }
        });
    }

    saveProxyButton.addEventListener("click", () => {
        let primary = userProxyInput.value.trim() || defaultProxyURL;
        if (!/^https?:\/\//i.test(primary)) primary = "https://" + primary;

        const value = fallbackProxyInput.value.trim();
        const fallback = getFallbackProxyURL(value, primary);
        if (value && !fallback) {
            fallbackProxyInput.setCustomValidity(getTranslation("invalidBookmarkUrl") + " (https://)");
            fallbackProxyInput.reportValidity();
            return;
        }

        cancelSuggestions();
        localStorage.setItem("proxy", primary);
        if (fallback) localStorage.setItem("fallbackProxy", fallback);
        else localStorage.removeItem("fallbackProxy");
        location.reload();
    });
});

// ---------------------------- Local answers ----------------------------

// Each group shares a base unit. Temperature offsets are applied before scaling.
const searchUnits = new Map();
const temperatureUnits = [[1, "°C c celsius"], [5 / 9, "°F f fahrenheit", 32], [1, "K kelvin", 273.15]];
for (const group of [
    [
        [1, "m meter meters metre metres"], [1000, "km kilometer kilometers kilometre kilometres"],
        [.01, "cm centimeter centimeters centimetre centimetres"], [.001, "mm millimeter millimeters millimetre millimetres"],
        [.0254, "in inch inches"], [.3048, "ft foot feet"], [.9144, "yd yard yards"], [1609.344, "mi mile miles"]
    ],
    [
        [1, "kg kilogram kilograms kilo kilos"], [.001, "g gram grams"], [.000001, "mg milligram milligrams"],
        [.45359237, "lb lbs pound pounds"], [.45359237 / 16, "oz ounce ounces"], [1000, "t tonne tonnes"]
    ],
    temperatureUnits,
    [[1, "L liter liters litre litres"], [.001, "mL milliliter milliliters millilitre millilitres"]],
    [[1, "km/h kmh kph"], [1.609344, "mph"], [3.6, "m/s"], [1.852, "kn knot knots"]],
    [
        [1, "s sec secs second seconds"], [.001, "ms millisecond milliseconds"], [60, "min mins minute minutes"],
        [3600, "h hr hrs hour hours"], [86400, "d day days"], [604800, "wk week weeks"]
    ]
]) {
    for (const [scale, names, offset = 0] of group) {
        const aliases = names.split(" ");
        const unit = {group, scale, offset, symbol: aliases[0]};
        for (const alias of aliases) searchUnits.set(alias.toLowerCase(), unit);
    }
}

// A short expression, with the calculator's precedence (including right-associative powers).
// Tokenize every non-space character so a stray character can never be silently skipped.
function searchArithmetic(source) {
    const tokens = source.match(/\d+\.?\d*|\.\d+|\S/g) || [];
    const inRange = value => Math.abs(value) <= Number.MAX_SAFE_INTEGER;
    let index = 0;
    function take(token) {
        if (tokens[index] !== token) return false;
        index++;
        return true;
    }

    function factor() {
        const negative = take("-");
        if (!negative) take("+");
        let value;
        if (take("(")) {
            value = sum();
            if (!take(")")) return NaN;
        } else {
            value = Number(tokens[index++]);
        }
        // Invalid operands must stay invalid, even when raised to the power zero.
        if (!inRange(value)) return NaN;
        if (take("%")) value /= 100;
        if (take("^")) value **= factor();
        return negative ? -value : value;
    }

    function product() {
        let value = factor();
        while (inRange(value)) {
            if (take("*")) value *= factor();
            else if (take("/")) value /= factor();
            else return value;
        }
        return NaN;
    }

    function sum() {
        let value = product();
        while (inRange(value)) {
            if (take("+")) value += product();
            else if (take("-")) value -= product();
            else return value;
        }
        return NaN;
    }

    const value = sum();
    return index === tokens.length ? value : NaN;
}

function getSearchAnswer(query) {
    if (!query || query.length > 128) return null;
    const explicit = query.startsWith("=");
    const source = (explicit ? query.slice(1).trim() : query).replaceAll("−", "-");
    if (!/^[+\d.(-]/.test(source)) return null;

    let value, suffix = "";
    const conversion = source.toLowerCase().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(°?[a-z/]+)\s+(?:to|in)\s+(°?[a-z/]+)$/);
    if (conversion) {
        const from = searchUnits.get(conversion[2]);
        const to = searchUnits.get(conversion[3]);
        if (!from || from.group !== to?.group || from === to) return null;
        let base = (Number(conversion[1]) - from.offset) * from.scale;
        if (from.group === temperatureUnits) {
            // Round off floating point noise at absolute zero (-459.67 °F).
            base = Number(base.toPrecision(15));
            if (base < -273.15) return null;
        }
        value = base / to.scale + to.offset;
        suffix = " " + to.symbol;
    } else {
        // Leave single numbers, phone numbers, dates and year ranges to regular search.
        if (!explicit) {
            if (!/[\d)%]\s*[+*/^×÷-]/.test(source)) return null;
            if (/^\+?\d+(?:-\d+){2,}$|^\+?\d{1,4}-\d{4,}$/.test(source)) return null;
            if (/^\d{4}[-/]\d{1,4}(?:\/\d\d?)?$|^\d\d?\/(?:\d\d?\/\d{2,4}|\d{4})$/.test(source)) return null;
        }
        if (!/^[\d\s.+*/^()%×÷-]+$/.test(source)) return null;
        value = searchArithmetic(source.replaceAll("×", "*").replaceAll("÷", "/"));
    }
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return null;
    // Preserve integers exactly. Keep very small fractions readable even on compact bars.
    if (Number.isInteger(value)) return {text: value + suffix, approximate: false};
    const tiny = Math.abs(value) < .0001;
    const rounded = Number(value.toPrecision(tiny ? 6 : 10));
    const text = tiny ? rounded.toExponential() : String(rounded);
    return {text: text + suffix, approximate: rounded !== Number(value.toPrecision(15))};
}

// ---------------------------- Search Suggestions ----------------------------

let lastInteractionBy = null;
let originalSearchText = ""; // Store the original search text
let activeSuggestionRequest;
const resultBox = document.getElementById("resultBox");

// Show the result box
function showResultBox() {
    resultBox.classList.add("show");
    resultBox.style.display = "block";
}

function cancelSuggestions() {
    activeSuggestionRequest?.cancel?.();
    activeSuggestionRequest = null;
    resultBox.classList.remove("show");
}

function getSuggestionEngine() {
    return document.querySelector('input[name="search-engine"]:checked').value;
}

function getSuggestionProxy(engine) {
    if (engine === "engine7" || !useproxyCheckbox.checked ||
        localStorage.getItem("useproxyCheckboxState") !== "checked") return "";
    return localStorage.getItem("proxy") || defaultProxyURL;
}

// An open tab can observe changed settings before its storage event has arrived.
function isCurrentSuggestionRequest(request) {
    return window.myntDataChoices?.allowed("searchTerms") !== false &&
        activeSuggestionRequest === request && searchsuggestionscheckbox.checked &&
        localStorage.getItem("searchsuggestionscheckboxState") === "checked" &&
        request.query === searchInput.value && request.engine === getSuggestionEngine() &&
        request.proxy === getSuggestionProxy(request.engine) &&
        (!request.proxy || request.fallback === localStorage.getItem("fallbackProxy"));
}

window.addEventListener("mynt-data-choice", ({detail}) => {
    if (detail === "searchTerms") cancelSuggestions();
});

searchInput.addEventListener("input", async function () {
    if (activeSuggestionRequest && isCurrentSuggestionRequest(activeSuggestionRequest)) return;
    cancelSuggestions();
    const query = this.value.trim();
    const answer = getSearchAnswer(query);
    showSearchAnswer(answer);
    // '=' reserves even incomplete, invalid and overlong drafts for local use.
    if (answer || query.startsWith("=")) {
        // Don't animate the outgoing suggestions up over the answer.
        resultBox.style.display = "none";
        return;
    }
    if (!this.value || !searchsuggestionscheckbox.checked || useproxyCheckbox.disabled ||
        window.myntDataChoices?.allowed("searchTerms") === false) return;

    originalSearchText = this.value;
    const engine = getSuggestionEngine();
    const proxy = getSuggestionProxy(engine);
    const request = { query: this.value, engine, proxy, fallback: proxy && localStorage.getItem("fallbackProxy") };
    activeSuggestionRequest = request;
    let suggestions;
    try {
        suggestions = await getAutocompleteSuggestions(request);
        if (!isCurrentSuggestionRequest(request) || !suggestions.length) return;
    } finally {
        if (activeSuggestionRequest === request) activeSuggestionRequest = null;
    }

    resultBox.innerHTML = "";
    suggestions.forEach((suggestion, index) => {
        const resultItem = document.createElement("div");
        resultItem.classList.add("resultItem");
        resultItem.textContent = suggestion;
        resultItem.setAttribute("data-index", index);
        resultItem.onclick = () => performSearch(suggestion);

        resultItem.addEventListener("mouseenter", () => {
            resultBox.querySelector(".active")?.classList.remove("active");
            resultItem.classList.add("active");
            lastInteractionBy = "mouse";
        });
        resultBox.appendChild(resultItem);
    });

    const dropdown = document.querySelector(".dropdown-content");
    if (dropdown.style.display === "block") dropdown.style.display = "none";
    showResultBox();
});

searchInput.addEventListener("keydown", function (e) {
    if (e.isComposing || handleSearchAnswerKey(e)) return;
    if (activeSuggestionRequest && (e.key === "Enter" || e.key === "Escape")) cancelSuggestions();
    const activeItem = resultBox.querySelector(".active");
    let currentIndex = activeItem ? parseInt(activeItem.getAttribute("data-index")) : -1;

    if (resultBox.children.length > 0 && resultBox.classList.contains("show")) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            lastInteractionBy = "keyboard";

            if (activeItem) {
                activeItem.classList.remove("active");
            }

            // Calculate new index based on direction
            if (e.key === "ArrowDown") {
                currentIndex = (currentIndex + 1) % resultBox.children.length;
            } else { // ArrowUp
                currentIndex = (currentIndex - 1 + resultBox.children.length) % resultBox.children.length;
            }

            resultBox.children[currentIndex].classList.add("active");

            // Ensure the active item is visible within the result box
            const activeElement = resultBox.children[currentIndex];
            activeElement.scrollIntoView({ behavior: "smooth", block: "nearest" });

            // Auto-complete the search input with selected suggestion
            const suggestionText = activeElement.textContent;
            this.value = suggestionText;

        } else if ((e.key === "ArrowRight" || e.key === "Tab") && activeItem && lastInteractionBy === "mouse") {
            // Check if cursor is at end
            const cursorAtEnd = this.selectionStart === this.value.length;

            if (cursorAtEnd) {
                e.preventDefault();
                const suggestionText = activeItem.textContent;
                this.value = suggestionText;
            }

        } else if (e.key === "Enter") {
            e.preventDefault();
            if (activeItem) {
                // Selected suggestion + Enter = search
                activeItem.click();

            } else {
                // No selection, search with current input value
                performSearch(this.value);
            }

        } else if (e.key === "Escape") {
            e.preventDefault();
            // Restore original search text
            this.value = originalSearchText;
            // Remove any active highlights
            if (activeItem) {
                activeItem.classList.remove("active");
            }
        }
    } else if (e.key === "Enter") {
        // No suggestions available, search with current input
        e.preventDefault();
        performSearch(this.value);
    }
});

// Check for different browsers and return the corresponding client parameter
function getClientParam() {
    if (isFirefox) return "firefox";
    if (isOpera) return "opera";
    if (isChromiumBased) return "chrome";
    if (isSafari) return "safari";
    return "firefox"; // Default to Firefox if the browser is not recognized
}

let lastRedditRequestTime = -Infinity;
const suggestionTimeoutMs = 4000;

async function getAutocompleteSuggestions(request) {
    const { engine: selectedOption, proxy } = request;
    const clientParam = getClientParam(); // Get the browser client parameter dynamically

    // 🔒 Throttle Reddit API calls
    const now = Date.now();
    if (selectedOption === "engine7") {
        if (now - lastRedditRequestTime < 1000) {
            return []; // skip call if within 1 second
        }
        lastRedditRequestTime = now;
    }

    const query = encodeURIComponent(request.query.toWellFormed?.() ?? request.query);
    const searchSuggestionsAPI = {
        engine0: `https://duckduckgo.com/ac/?q=${query}&type=list`,
        engine1: `https://www.google.com/complete/search?client=${clientParam}&q=${query}`,
        engine2: `https://duckduckgo.com/ac/?q=${query}&type=list`,
        engine4: `https://search.brave.com/api/suggest?q=${query}&rich=true&source=web`,
        engine5: `https://www.google.com/complete/search?client=${clientParam}&ds=yt&q=${query}`,
        engine7: `https://www.reddit.com/search.json?q=${query}&sort=relevance&limit=15`,
        engine8: `https://${languageCode}.wikipedia.org/w/api.php?action=opensearch&search=${query}&format=json`
    };

    const apiUrl = searchSuggestionsAPI[selectedOption] || searchSuggestionsAPI.engine1;
    const urls = [apiUrl];
    if (proxy) {
        const fallback = getFallbackProxyURL(request.fallback, proxy);
        const target = encodeURIComponent(apiUrl);
        urls[0] = proxy + target;
        if (fallback) urls.push(fallback + target);
    }

    for (const url of urls) {
        if (!isCurrentSuggestionRequest(request)) break;
        const controller = new AbortController();
        // Bound the full attempt, including body parsing, even if an abort is delayed.
        const canceled = new Promise(resolve => {
            request.cancel = () => {
                resolve(null);
                controller.abort();
            };
        });
        const timeout = setTimeout(request.cancel, suggestionTimeoutMs);

        let data;
        try {
            const payload = fetch(url, { signal: controller.signal }).then(response =>
                response.ok ? response.json() : null);
            data = await Promise.race([payload, canceled]);
            if (data === null) controller.abort();
        } catch (error) {
            if (error?.name === "AbortError") break;
            continue;
        } finally {
            clearTimeout(timeout);
        }
        // Empty results are valid. Only a failed or malformed response warrants a retry.
        const suggestions = parseSuggestions(data, selectedOption);
        if (suggestions !== null) return suggestions;
    }
    return [];
}

function parseSuggestions(data, engine) {
    if (engine === "engine7") {
        const posts = data?.data?.children;
        if (!Array.isArray(posts)) return [];
        return posts
            .filter(post => post?.data?.title)
            .map(post => `${post.data.title} (${post.data.subreddit_name_prefixed})`);
    }

    const items = data?.[1];
    if (!Array.isArray(items)) return null;
    if (engine === "engine4") {
        if (!items.every(item => typeof item?.q === "string")) return null;
        return items.map(item => item.is_entity
            ? `${item.q} - ${item.name} (${item.category || "No category"})`
            : item.q);
    }
    return items.every(item => typeof item === "string") ? items : null;
}

// Hide results when clicking outside
document.addEventListener("click", function (event) {
    if (!searchbar.contains(event.target)) {
        cancelSuggestions();
    }
});

// ------------------------- Toggles --------------------------
document.addEventListener("DOMContentLoaded", function () {
    const proxybypassField = document.getElementById("proxybypassField");
    const proxyinputField = document.getElementById("proxyField");
    const proxyOptions = document.querySelector(".proxyOptions");

    // This function shows the proxy disclaimer.
    async function showProxyDisclaimer() {
        const message = translations[currentLanguage]?.ProxyDisclaimer || translations["en"].ProxyDisclaimer;
        return await confirmPrompt(message, agreeText, cancelText);
    }

    // Requests optional host permissions for suggestion APIs
    async function requestHostPermissions() {
        return requestOptionalPermission({
            origins: [
                "https://www.google.com/complete/search?client=*",
                "https://duckduckgo.com/ac/?q=*",
                "https://search.brave.com/api/suggest?q=*",
                "https://*.wikipedia.org/w/api.php?action=opensearch&search=*"
            ]
        });
    }

    function applyProxyState() {
        const enabled = useproxyCheckbox.checked;
        proxyinputField.classList.toggle("inactive", !enabled);
        proxyinputField.inert = !enabled;
        saveActiveStatus("proxyinputField", enabled ? "active" : "inactive");
    }

    function applySearchSuggestionsState(enabled) {
        proxyOptions.classList.toggle("not-applicable", !enabled);
        proxyOptions.inert = !enabled;
        proxybypassField.classList.toggle("inactive", !enabled);

        if (!enabled) {
            useproxyCheckbox.checked = false;
            saveCheckboxState("useproxyCheckboxState", useproxyCheckbox);
        }
        applyProxyState();
    }

    // Add change event listeners for the checkboxes
    searchsuggestionscheckbox.addEventListener("change", async function () {
        cancelSuggestions();
        const enabled = searchsuggestionscheckbox.checked;
        if (enabled && window.myntDataChoices?.allowed("searchTerms") === false) {
            window.myntDataChoices.show();
        }
        if (enabled && !isFirefoxAll && (isFirefox || isChromiumBased)) {
            const granted = await requestHostPermissions();
            if (!granted) {
                searchsuggestionscheckbox.checked = false;
                saveCheckboxState("searchsuggestionscheckboxState", searchsuggestionscheckbox);
                applySearchSuggestionsState(false);
                return;
            }
        }

        saveCheckboxState("searchsuggestionscheckboxState", searchsuggestionscheckbox);
        applySearchSuggestionsState(enabled);
    });

    useproxyCheckbox.addEventListener("change", async function () {
        cancelSuggestions();
        if (useproxyCheckbox.checked) {
            // Never route input through a proxy while consent is pending.
            useproxyCheckbox.checked = false;
            useproxyCheckbox.disabled = true;
            try {
                const confirmed = await showProxyDisclaimer();
                useproxyCheckbox.checked = confirmed && searchsuggestionscheckbox.checked;
            } finally {
                useproxyCheckbox.disabled = false;
            }
        }
        saveCheckboxState("useproxyCheckboxState", useproxyCheckbox);
        applyProxyState();
    });

    function loadSuggestionSettings() {
        loadCheckboxState("searchsuggestionscheckboxState", searchsuggestionscheckbox);
        loadCheckboxState("useproxyCheckboxState", useproxyCheckbox);
        applySearchSuggestionsState(searchsuggestionscheckbox.checked);
    }

    loadSuggestionSettings();
    // Other open new tabs must also stop using a removed proxy or a disabled feature.
    window.addEventListener("storage", ({ key }) => {
        if (key === null || key === "proxy" || key === "fallbackProxy") {
            cancelSuggestions();
            loadProxyInputs();
        }
        if (key === null || key === "useproxyCheckboxState" || key === "searchsuggestionscheckboxState") {
            cancelSuggestions();
            loadSuggestionSettings();
        }
    });
});
