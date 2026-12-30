/*
 * Skylight
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// This grant belongs to the current profile and is never read from a backup.
const meteoGrant = "skylight.meteoConsent.v1";
const usingMeteo = () => localStorage.getItem(meteoGrant) === "true";
let weatherController;
let weatherSnapshot = { status: "loading" };

function weatherEnabled() {
    return window.myntWeatherActive !== false && localStorage.getItem("hideWeatherVisible") !== "true"
        && window.myntDataChoices?.allowed("locationInfo") !== false;
}

// A widget mounted after the request finishes can read the same filtered
// forecast as an existing widget. Never expose credentials or coordinates.
function getMyntWeather() {
    if (localStorage.getItem("hideWeatherVisible") !== "true" && window.myntDataChoices?.allowed("locationInfo") === false) {
        return { status: "permission" };
    }
    if (!weatherEnabled()) return { status: "disabled" };
    return {
        ...weatherSnapshot,
        fahrenheit: localStorage.getItem("fahrenheitCheckboxState") === "checked",
        hideLocation: localStorage.getItem("locationHidden") === "true"
    };
}

function publishWeather(status, data, reason) {
    const snapshot = { status, data, reason };
    weatherSnapshot = snapshot;
    const panel = document.getElementById("hideWeather");
    panel.dataset.state = status;
    snapshot.meteo = status === "ready" && usingMeteo();
    document.getElementById("forecastCredit").hidden = !snapshot.meteo;
    const action = document.getElementById("weatherAction");
    action.hidden = status !== "unavailable" && status !== "setup";
    if (status !== "ready") {
        const condition = document.getElementById("conditionText");
        condition.removeAttribute("title");
        condition.textContent = getTranslation(status === "unavailable" ? reason || "weatherUnavailable" : "weatherSectionTitle")
            + (status === "loading" ? "…" : "");
        const art = document.getElementById("wIcon");
        art.replaceChildren();
        import("../dashboard/weather-art.js").then(({illustration}) => {
            if (weatherSnapshot === snapshot) art.append(illustration(status === "unavailable" ? "Mist" : "Partly cloudy"));
        }).catch(() => {}); // The local CSS icon remains available for file previews.
        if (!action.hidden) {
            const label = status === "setup" ? "weatherSetup" : reason === "weatherCityError" ? "UserLocText"
                : reason ? "settingsSectionTitle" : "weatherRetry";
            snapshot.action = action.textContent = getTranslation(label);
            snapshot.message = condition.textContent;
        }
    }
    window.dispatchEvent(new Event("mynt-weather-update"));
}

function cancelWeatherRequests() {
    weatherController?.abort();
    weatherCache.clear();
    publishWeather(window.myntDataChoices?.allowed("locationInfo") === false ? "permission" : "unavailable");
}

// Another new tab can revoke GPS or change the saved location while this
// page is still waiting for the browser's geolocation prompt.
window.addEventListener("storage", ({ key }) => {
    if (key === null || [meteoGrant, "hideWeatherVisible", "useGPS", "weatherLocation", "weatherApiKey"].includes(key)) {
        cancelWeatherRequests();
    } else if (key === "fahrenheitCheckboxState" || key === "locationHidden") {
        window.dispatchEvent(new Event("mynt-weather-update"));
    }
});

// Listen on window so the dashboard's document listeners have already applied
// the selected layout before the first request chooses its optional fields.
window.addEventListener("DOMContentLoaded", function () {
    const hideWeather = document.getElementById("hideWeather");
    const hideWeatherCheckbox = document.getElementById("hideWeatherCheckbox");
    const weatherHeader = document.getElementById("weatherHeader");
    const weatherOptions = document.querySelector(".weatherOptions");

    // Retrieve saved state
    const isHidden = localStorage.getItem("hideWeatherVisible") === "true";
    hideWeatherCheckbox.checked = isHidden;

    function applyWeatherState(hidden) {
        weatherOptions.classList.toggle("not-applicable", hidden);
        weatherOptions.inert = hidden;
        weatherOptions.classList.toggle("inactive", hidden);

        // Hide weather widgets
        hideWeather.classList.toggle("weather-hidden", hidden);
    }

    // Apply initial state
    applyWeatherState(isHidden);

    // Keep the user's weather preference independent of the current layout.
    let refresh;
    function syncWeather() {
        if (!hideWeatherCheckbox.checked) refresh ??= setupWeather();
        if (!weatherEnabled() || hideWeatherCheckbox.checked) {
            if (weatherController && !weatherController.signal.aborted) cancelWeatherRequests();
            else if (window.myntDataChoices?.allowed("locationInfo") === false) publishWeather("permission");
            return;
        }
        if (weatherController && !weatherController.signal.aborted) return;
        refresh();
    }

    function recoverWeather() {
        if (!weatherEnabled() || hideWeatherCheckbox.checked) return;
        const {status, reason} = weatherSnapshot;
        if (status === "unavailable" && !reason) return refresh();
        if (status !== "setup" && status !== "unavailable") return;
        openMenuBar(false);
        const section = weatherHeader.closest(".section").querySelector(".sectionHeader");
        if (section.getAttribute("aria-expanded") === "false") section.click();
        const editCity = reason === "weatherCityError";
        const target = editCity ? (localStorage.getItem("useGPS") === "true" ? "useGPScheckbox" : "userLoc")
            : status === "setup" || usingMeteo() ? "meteoToggle" : "userAPI";
        const field = document.getElementById(target);
        field.focus({preventScroll:true});
        field.scrollIntoView({block:"center", behavior:"instant"});
    }
    document.getElementById("weatherAction").addEventListener("click", recoverWeather);
    window.addEventListener("mynt-weather-recover", recoverWeather);
    window.addEventListener("online", () => {
        if (weatherSnapshot.status === "unavailable" && !weatherSnapshot.reason &&
            weatherController && !weatherController.signal.aborted) recoverWeather();
    });
    window.addEventListener("mynt-weather-visibility", syncWeather);

    const toggle = document.getElementById("meteoToggle");
    function syncProvider() {
        toggle.checked = usingMeteo();
        document.getElementById("weatherKeyField").hidden = toggle.checked;
        document.getElementById("locationSuggestions").replaceChildren();
    }
    syncProvider();
    window.addEventListener("storage", ({key}) => {
        if (key === meteoGrant || key === null) syncProvider();
    });
    toggle.addEventListener("change", async () => {
        const enable = toggle.checked;
        // The switch only reflects a completed choice, including after Escape.
        toggle.checked = usingMeteo();
        if (enable && !await confirmPrompt(getTranslation("meteoConsent"), agreeText, cancelText)) return;
        if (enable && (hideWeatherCheckbox.checked || !weatherEnabled())) return;
        cancelWeatherRequests();
        if (enable) {
            localStorage.setItem(meteoGrant, "true");
        } else {
            localStorage.removeItem(meteoGrant);
            // Never carry approval for rounded GPS over to a precise GPS request.
            localStorage.setItem("useGPS", "false");
            document.getElementById("useGPScheckbox").checked = false;
            document.getElementById("locationCont").classList.remove("inactive");
        }
        syncProvider();
        syncWeather();
        if (enable) closeMenuBar();
    });
    window.addEventListener("mynt-data-choice", ({detail}) => {
        if (detail !== "locationInfo") return;
        if (!window.myntDataChoices.allowed(detail)) {
            cancelWeatherRequests();
            document.getElementById("locationSuggestions").replaceChildren();
        } else {
            publishWeather("loading");
            syncWeather();
        }
    });
    syncWeather();

    hideWeatherCheckbox.addEventListener("change", () => {
        const hidden = hideWeatherCheckbox.checked;
        localStorage.setItem("hideWeatherVisible", hidden);

        applyWeatherState(hidden);

        if (hidden) cancelWeatherRequests();
        else syncWeather();
    });
});

function setupWeather() {
    // Cache DOM elements
    const userAPIInput = document.getElementById("userAPI");
    const userLocInput = document.getElementById("userLoc");
    const saveAPIButton = document.getElementById("saveAPI");
    const saveLocButton = document.getElementById("saveLoc");
    const gpsToggle = document.getElementById("useGPScheckbox");
    const hideWeatherCheckbox = document.getElementById("hideWeatherCheckbox");
    const locationCont = document.getElementById("locationCont");
    const locationSuggestions = document.getElementById("locationSuggestions");

    // Load saved data from localStorage
    const savedApiKey = localStorage.getItem("weatherApiKey")?.trim();
    const savedLocation = localStorage.getItem("weatherLocation");

    // Pre-fill input fields with saved data
    if (savedLocation) userLocInput.value = savedLocation;
    if (savedApiKey) userAPIInput.value = savedApiKey;
    gpsToggle.checked = localStorage.getItem("useGPS") === "true";
    locationCont.classList.toggle("inactive", gpsToggle.checked);

    const minMaxTempCheckbox = document.getElementById("minMaxTempCheckbox");
    const isMinMaxEnabled = localStorage.getItem("minMaxTempEnabled") === "true";
    minMaxTempCheckbox.checked = isMinMaxEnabled;

    // Function to simulate button click on Enter key press
    function handleEnterPress(event, buttonId) {
        if (event.key === "Enter") {
            document.getElementById(buttonId).click();
        }
    }

    // Add event listeners for handling Enter key presses
    userAPIInput.addEventListener("keydown", (event) => handleEnterPress(event, "saveAPI"));
    userLocInput.addEventListener("keydown", (event) => handleEnterPress(event, "saveLoc"));

    // Save API key to localStorage
    saveAPIButton.addEventListener("click", () => {
        const apiKey = userAPIInput.value.trim();
        cancelWeatherRequests();
        localStorage.setItem("weatherApiKey", apiKey);
        userAPIInput.value = "";
        location.reload();
    });

    // Handle GPS toggle change
    gpsToggle.addEventListener("change", async () => {
        if (gpsToggle.checked) {
            const message = getTranslation(usingMeteo() ? "meteoGPS" : "GPSDisclaimer");
            const confirmGPS = await confirmPrompt(message, agreeText, cancelText);

            if (!confirmGPS) {
                gpsToggle.checked = false; // Revert toggle if user cancels
                return;
            }
            localStorage.setItem("useGPS", true);
            locationCont.classList.add("inactive");
        } else {
            localStorage.setItem("useGPS", false);
            locationCont.classList.remove("inactive");
        }
        cancelWeatherRequests();
        location.reload();
    });

    // Handle manual location input
    saveLocButton.addEventListener("click", () => {
        const userLocation = userLocInput.value.trim();
        localStorage.setItem("weatherLocation", userLocation);
        localStorage.setItem("useGPS", false);
        userLocInput.value = "";
        cancelWeatherRequests();
        location.reload();
    });


    let activeIndex = -1;
    let suggestions = [];
    let suggestTimer, suggestRequest;

    // Hide/show browser autocomplete based on suggestion state
    function toggleAutocomplete() {
        if (suggestions.length > 0) {
            userLocInput.setAttribute("autocomplete", "off");
        } else {
            userLocInput.removeAttribute("autocomplete");
        }
    }

    // Only the last query can own the suggestion list. Keep partial text
    // local while typing or when the provider or permissions change.
    function fetchLocationSuggestions(query) {
        clearTimeout(suggestTimer);
        suggestRequest?.abort();
        activeIndex = -1;
        suggestions = [];
        locationSuggestions.style.display = "none";
        toggleAutocomplete();
        if (query.trim().length < 3 || usingMeteo()) return;
        suggestTimer = setTimeout(() => requestLocations(query), 220);
    }

    async function requestLocations(query) {
        const key = localStorage.getItem("weatherApiKey")?.trim();
        if (!weatherEnabled() || usingMeteo() || !key || weatherController?.signal.aborted ||
            document.activeElement !== userLocInput || userLocInput.value !== query) return;

        suggestRequest = new AbortController();
        const signal = AbortSignal.any([suggestRequest.signal, weatherController.signal, AbortSignal.timeout(6000)]);
        try {
            const params = new URLSearchParams({key, q:query.trim()});
            const response = await fetch("https://api.weatherapi.com/v1/search.json?" + params,
                {signal, credentials:"omit", referrerPolicy:"no-referrer"});
            if (!response.ok) return;
            const locations = await response.json();
            if (signal.aborted || !weatherEnabled() || usingMeteo() ||
                document.activeElement !== userLocInput || userLocInput.value !== query) return;
            suggestions = Array.isArray(locations) ? locations : [];
            if (suggestions.length) displaySuggestions(suggestions);
            toggleAutocomplete();
        } catch { /* A typed location can still be saved without suggestions. */ }
    }

    // Display location suggestions in the dropdown
    function displaySuggestions(locations) {
        locationSuggestions.innerHTML = "";

        locations.forEach((location, index) => {
            const div = document.createElement("div");
            div.classList.add("location-suggestion-item");

            // Format text without extra comma if region is empty
            const locationText = location.region
                ? `${location.name}, ${location.region}, ${location.country}`
                : `${location.name}, ${location.country}`;
            div.textContent = locationText;

            div.dataset.index = index;

            // Mouse click selects location and saves
            div.addEventListener("click", () => {
                selectLocation(index);
                locationSuggestions.style.display = "none";
                suggestions = [];
                toggleAutocomplete();
            });

            // Mouse hover highlights
            div.addEventListener("mouseenter", () => {
                activeIndex = index;
                updateActiveSuggestion();
            });

            locationSuggestions.appendChild(div);
        });

        locationSuggestions.style.display = "block";
        activeIndex = -1; // Reset selection
    }

    // Update active suggestion highlight
    function updateActiveSuggestion() {
        const items = locationSuggestions.querySelectorAll(".location-suggestion-item");

        items.forEach((item, i) => {
            item.classList.toggle("active", i === activeIndex);
            if (i === activeIndex) {
                item.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }
        });
    }

    // Select location from suggestions
    function selectLocation(index) {
        const selectedLocation = suggestions[index];

        const locationText = selectedLocation.region
            ? `${selectedLocation.name}, ${selectedLocation.region}, ${selectedLocation.country}`
            : `${selectedLocation.name}, ${selectedLocation.country}`;
        userLocInput.value = locationText;

        locationSuggestions.style.display = "none";
        saveLocButton.click();
        suggestions = [];
        toggleAutocomplete();
    }

    // Handle user input (fetch locations on change)
    userLocInput.addEventListener("input", () => {
        fetchLocationSuggestions(userLocInput.value)
    });

    // Display suggestions when input is focused
    userLocInput.addEventListener("focus", () => {
        if (userLocInput.value.length >= 3) {
            fetchLocationSuggestions(userLocInput.value);
        }
    });

    // Handle keyboard navigation for suggestions
    userLocInput.addEventListener("keydown", (e) => {
        const items = locationSuggestions.querySelectorAll(".location-suggestion-item");

        if (items.length === 0) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            activeIndex = (activeIndex + 1) % items.length;
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            activeIndex = (activeIndex - 1 + items.length) % items.length;
        } else if (e.key === "Enter" && activeIndex >= 0) {
            e.preventDefault();
            selectLocation(activeIndex);
            locationSuggestions.style.display = "none";
            return;
        }

        updateActiveSuggestion();
    });

    // Hide suggestions when clicking outside
    document.addEventListener("click", (e) => {
        if (!locationSuggestions.contains(e.target) && !userLocInput.contains(e.target)) {
            locationSuggestions.style.display = "none";
            suggestions = [];
            toggleAutocomplete();
        }
    });

    // Function to fetch GPS-based location
    async function fetchGPSLocation() {
        const getLocationFromGPS = () => {
            return new Promise((resolve, reject) => {
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        resolve({
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                        });
                    },
                    (error) => reject(error),
                    { timeout: 20000 }
                );
            });
        };

        try {
            const { latitude, longitude } = await getLocationFromGPS();
            return `${latitude},${longitude}`;
        } catch (error) {
            console.warn("Unable to retrieve GPS location:", error);
        }
    }

    // Bind settings once, but start a fresh request each time weather is shown.
    return async function refreshWeather() {
        if (!weatherEnabled()) return;
        weatherController?.abort();
        weatherController = new AbortController();
        const { signal } = weatherController;
        const meteo = usingMeteo();
        const apiKey = meteo ? null : localStorage.getItem("weatherApiKey")?.trim();
        if (!meteo && !apiKey) return publishWeather("setup");
        publishWeather("loading");
        const useGPS = localStorage.getItem("useGPS") === "true";
        gpsToggle.checked = useGPS;
        locationCont.classList.toggle("inactive", useGPS);
        const location = useGPS ? await fetchGPSLocation() : localStorage.getItem("weatherLocation")?.trim();
        // getCurrentPosition itself cannot be aborted.
        if (signal.aborted || !weatherEnabled() || meteo !== usingMeteo()) return;
        await fetchWeather(location, {signal, apiKey, meteo});
    };

    async function approximateLocation(signal) {
        try {
            const response = await fetch("https://ipinfo.io/json", {
                signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
                credentials: "omit", referrerPolicy: "no-referrer"
            });
            if (response.ok) {
                const {loc, city} = await response.json();
                if (typeof loc === "string" && /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(loc)) {
                    return {location:loc, city:typeof city === "string" ? city : undefined};
                }
            }
        } catch {
            signal.throwIfAborted();
        }
        // WeatherAPI recognizes auto:ip. Open-Meteo will ask for a city.
        return {location:"auto:ip"};
    }

    async function weatherApiForecast(location, key, signal) {
        const query = new URLSearchParams({
            key, q: location, days: "1", alerts: "no",
            aqi: document.body.classList.contains("mynt-dashboard") ? "yes" : "no",
            lang: currentLanguage === "zh_TW" ? currentLanguage : currentLanguage.split("_")[0]
        });
        const response = await fetch("https://api.weatherapi.com/v1/forecast.json?" + query, {
            signal, referrerPolicy: "no-referrer", credentials: "omit"
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload || payload.error) {
            const code = payload?.error?.code;
            const error = new Error("Forecast failed");
            if (code === 1006) error.code = "location";
            else if (code === 2007 || response.status === 429) error.code = "limit";
            else if ([1002, 2006, 2008, 2009].includes(code) || [401, 403].includes(response.status)) error.code = "key";
            throw error;
        }
        return payload;
    }

    // Fetch weather data based on a location
    async function fetchWeather(currentUserLocation, {signal, apiKey, meteo}) {
        try {
            // A new tab with a fresh automatic forecast needs no IP lookup.
            // Manual and GPS queries must still match the requested location.
            const cacheLocation = JSON.stringify([meteo ? "meteo" : "weatherapi", currentUserLocation || null]);
            const retentionTime = meteo ? 960000 : 435000;
            let parsedData = await weatherCache.read(cacheLocation, currentLanguage, retentionTime);
            if (signal.aborted || !weatherEnabled() || hideWeatherCheckbox.checked || meteo !== usingMeteo()) return;

            if (!parsedData) {
                // The adapter and its vocabulary are only needed on an
                // approved cache miss. Recheck the grant after loading it.
                if (meteo) {
                    await import("./open-meteo.js");
                    if (signal.aborted || !weatherEnabled() || !usingMeteo()) return;
                }
                const {location, city} = currentUserLocation
                    ? {location:currentUserLocation} : await approximateLocation(signal);
                if (signal.aborted || !weatherEnabled() || meteo !== usingMeteo()) return;
                const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
                const payload = meteo
                    ? await openMeteoForecast({location, city, language: currentLanguage,
                        signal: timeout, consent: usingMeteo()})
                    : await weatherApiForecast(location, apiKey, timeout);
                if (signal.aborted || !weatherEnabled() || meteo !== usingMeteo()) return;
                parsedData = filterWeatherData(payload);
                weatherCache.write(cacheLocation, currentLanguage, parsedData);
            }

            // Update weather data
            UpdateWeather();
            publishWeather("ready", parsedData);

            function UpdateWeather() {
                // Weather data
                const conditionText = parsedData.current.condition.text;
                const tempCelsius = Math.round(parsedData.current.temp_c);
                const tempFahrenheit = Math.round(parsedData.current.temp_f);
                const humidity = parsedData.current.humidity;
                const feelsLikeCelsius = parsedData.current.feelslike_c;
                const feelsLikeFahrenheit = parsedData.current.feelslike_f;

                // Update DOM elements with the weather data
                const condition = document.getElementById("conditionText");
                condition.textContent = condition.title = conditionText;

                // Localize and display temperature and humidity
                const localizedHumidity = localizeNumbers(humidity.toString(), currentLanguage);
                const localizedTempCelsius = localizeNumbers(tempCelsius.toString(), currentLanguage);
                const localizedFeelsLikeCelsius = localizeNumbers(feelsLikeCelsius.toString(), currentLanguage);
                const localizedTempFahrenheit = localizeNumbers(tempFahrenheit.toString(), currentLanguage);
                const localizedFeelsLikeFahrenheit = localizeNumbers(feelsLikeFahrenheit.toString(), currentLanguage);

                const minTempC = parsedData.forecast.forecastday[0].day.mintemp_c;
                const maxTempC = parsedData.forecast.forecastday[0].day.maxtemp_c;
                const minTempF = parsedData.forecast.forecastday[0].day.mintemp_f;
                const maxTempF = parsedData.forecast.forecastday[0].day.maxtemp_f;
                const localizedMinTempC = localizeNumbers(minTempC.toString(), currentLanguage);
                const localizedMaxTempC = localizeNumbers(maxTempC.toString(), currentLanguage);
                const localizedMinTempF = localizeNumbers(minTempF.toString(), currentLanguage);
                const localizedMaxTempF = localizeNumbers(maxTempF.toString(), currentLanguage);

                // Set humidity level
                const humidityLabel = translations[currentLanguage]?.humidityLevel || translations["en"].humidityLevel;
                document.getElementById("humidityLevel").textContent = isRTL
                    ? `${humidityLabel} %${localizedHumidity}` // RTL: "76% ytidimuH"
                    : `${humidityLabel} ${localizedHumidity}%`;

                // Event Listener for the Fahrenheit toggle
                const fahrenheitCheckbox = document.getElementById("fahrenheitCheckbox");
                const updateTemperatureDisplay = () => {
                    const tempElement = document.getElementById("temp");
                    tempElement.classList.toggle("long", String(fahrenheitCheckbox.checked ? tempFahrenheit : tempCelsius).length > 2);
                    const feelsLikeElement = document.getElementById("feelsLike");
                    const feelsLikeLabel = translations[currentLanguage]?.feelsLike || translations["en"].feelsLike;

                    // List of languages where a space before °F or °C is required
                    const langWithSpaceBeforeDegree = ["cs"];

                    // Range separator for min-max temperature
                    const rangeSeparator = {
                        cs: "až",
                        // Add more languages as needed
                        default: "~"
                    };
                    const separator = rangeSeparator[currentLanguage] || rangeSeparator.default;

                    if (fahrenheitCheckbox.checked) {
                        // Update temperature
                        tempElement.textContent = localizedTempFahrenheit;
                        const tempUnitF = document.createElement("span");
                        tempUnitF.className = "tempUnit";
                        tempUnitF.textContent = "°F";
                        tempElement.appendChild(tempUnitF);

                        // Update feels like or Min-Max temp
                        const feelsLikeFUnit = langWithSpaceBeforeDegree.includes(currentLanguage) ? " °F" : "°F";
                        if (isMinMaxEnabled) {
                            feelsLikeElement.textContent = `${localizedMinTempF} ${separator} ${localizedMaxTempF}${feelsLikeFUnit}`;
                        }
                        else {
                            feelsLikeElement.textContent = isRTL
                                ? `${localizedFeelsLikeFahrenheit}${feelsLikeFUnit} ${feelsLikeLabel}`
                                : `${feelsLikeLabel} ${localizedFeelsLikeFahrenheit}${feelsLikeFUnit}`;
                        }
                    } else {
                        // Update temperature
                        tempElement.textContent = localizedTempCelsius;
                        const tempUnitC = document.createElement("span");
                        tempUnitC.className = "tempUnit";
                        tempUnitC.textContent = "°C";
                        tempElement.appendChild(tempUnitC);

                        // Update feels like or Min-Max temp
                        const feelsLikeCUnit = langWithSpaceBeforeDegree.includes(currentLanguage) ? " °C" : "°C";
                        if (isMinMaxEnabled) {
                            feelsLikeElement.textContent = `${localizedMinTempC} ${separator} ${localizedMaxTempC}${feelsLikeCUnit}`;
                        }
                        else {
                            feelsLikeElement.textContent = isRTL
                                ? `${localizedFeelsLikeCelsius}${feelsLikeCUnit} ${feelsLikeLabel}`
                                : `${feelsLikeLabel} ${localizedFeelsLikeCelsius}${feelsLikeCUnit}`;
                        }
                    }
                    feelsLikeElement.title = feelsLikeElement.textContent;
                };
                updateTemperatureDisplay();
                fahrenheitCheckbox.addEventListener("change", updateTemperatureDisplay, { signal });

                // Keep the weather label independent of the meter's actual length.
                document.querySelector(".humidityBar").style.setProperty("--humidity", `${humidity}%`);
                const weatherArt = document.getElementById("wIcon");
                weatherArt.replaceChildren();
                import("../dashboard/weather-art.js").then(({illustration}) => {
                    if (!signal.aborted) weatherArt.append(illustration(parsedData.current.condition));
                }).catch(() => {
                    // A file:// preview may block modules. The local fallback
                    // icon and the complete text forecast remain available.
                });

                // Update location
                let city = parsedData.location.name;
                let isLocationHidden = localStorage.getItem("locationHidden") === "true";

                const locationTile = document.querySelector(".tiles.location");
                const locationIcon = locationTile.querySelector(".location-icon");
                const locationText = document.getElementById("location");

                // Apply initial content
                function updateLocationText() {
                    locationTile.setAttribute("aria-pressed", String(!isLocationHidden));
                    if (isLocationHidden) {
                        locationText.textContent = translations[currentLanguage]?.location || translations.en.location;
                    } else {
                        locationText.textContent = city;
                    }
                    locationTile.title = locationText.textContent;
                }

                // Initialize content on load
                updateLocationText();

                // Return the toggle icon based on the state
                function getToggleIcon() {
                    return isLocationHidden ? "./svgs/location-show.svg" : "./svgs/location-hide.svg";
                }

                // Switch icon on hover
                let hoverTimeout;

                locationTile.addEventListener("mouseenter", () => {
                    hoverTimeout = setTimeout(() => {
                        locationIcon.src = getToggleIcon();
                    }, 120);
                }, { signal });

                locationTile.addEventListener("mouseleave", () => {
                    clearTimeout(hoverTimeout);
                    locationIcon.src = "./svgs/location.svg";
                }, { signal });
                signal.addEventListener("abort", () => clearTimeout(hoverTimeout), { once: true });

                // Toggle on click
                locationTile.addEventListener("click", (e) => {
                    e.stopPropagation();
                    isLocationHidden = !isLocationHidden;
                    localStorage.setItem("locationHidden", isLocationHidden);
                    updateLocationText();
                    window.dispatchEvent(new Event("mynt-weather-update"));

                    // Update icon immediately
                    if (locationTile.matches(":hover")) {
                        locationIcon.src = getToggleIcon();
                    }
                }, { signal });
            }
        } catch (error) {
            if (signal.aborted) return;
            const reason = error.code === "location" ? "weatherCityError"
                : error.code === "key" ? "weatherKeyError"
                : !meteo && error.code === "limit" ? "weatherLimit" : undefined;
            publishWeather("unavailable", undefined, reason);
        }
    }
}

// Only these fields are shared with the dashboard and the encrypted cache.
// In particular, neither the request's location query nor lat/lon is retained.
function filterWeatherData({ location, current, forecast }) {
    const { day, astro, hour } = forecast.forecastday[0];
    const { mintemp_c, maxtemp_c, mintemp_f, maxtemp_f } = day;
    const { temp_c, temp_f, humidity, feelslike_c, feelslike_f, condition, air_quality } = current;
    if (!location?.name || !condition?.text || ![temp_c, temp_f, humidity, feelslike_c, feelslike_f,
        mintemp_c, maxtemp_c, mintemp_f, maxtemp_f].every(Number.isFinite)) {
        throw new Error("Incomplete forecast");
    }
    const hours = Array.isArray(hour) ? hour.slice(0, 25).filter(item =>
        Number.isSafeInteger(item?.time_epoch) && item.time_epoch > 0 && item.time_epoch < 8640000000000
    ).map(item => ({
        time_epoch: item.time_epoch, time: item.time,
        temp_c: item.temp_c, temp_f: item.temp_f,
        chance_of_rain: item.chance_of_rain,
        condition: item.condition?.text ? {text: item.condition.text, icon: item.condition.icon} : undefined
    })) : [];
    return {
        location: { name: location.name, tz_id: location.tz_id },
        current: {
            condition: { text: condition.text, icon: condition.icon },
            temp_c, temp_f, humidity, feelslike_c, feelslike_f,
            last_updated: current.last_updated, last_updated_epoch: current.last_updated_epoch,
            air_quality: { "us-epa-index": air_quality?.["us-epa-index"], aqi: air_quality?.aqi }
        },
        forecast: {
            forecastday: [{
                day: { mintemp_c, maxtemp_c, mintemp_f, maxtemp_f },
                astro: { sunrise: astro?.sunrise, sunset: astro?.sunset },
                hour: hours
            }]
        }
    };
}

// Save and load toggle state
const hideWeatherCard = document.getElementById("hideWeatherCard");
const fahrenheitCheckbox = document.getElementById("fahrenheitCheckbox");

hideWeatherCard.addEventListener("change", function () {
    saveCheckboxState("hideWeatherCardState", hideWeatherCard);
});

fahrenheitCheckbox.addEventListener("change", function () {
    saveCheckboxState("fahrenheitCheckboxState", fahrenheitCheckbox);
    window.dispatchEvent(new Event("mynt-weather-update"));
});

loadCheckboxState("hideWeatherCardState", hideWeatherCard);
loadCheckboxState("fahrenheitCheckboxState", fahrenheitCheckbox);

// Handle min-max temp checkbox state change
minMaxTempCheckbox.addEventListener("change", () => {
    const isChecked = minMaxTempCheckbox.checked;
    localStorage.setItem("minMaxTempEnabled", isChecked);
    location.reload();
});
