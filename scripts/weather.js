/*
 * Material You NewTab
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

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

function publishWeather(status, data) {
    weatherSnapshot = { status, data };
    const panel = document.getElementById("hideWeather");
    panel.dataset.state = status;
    if (status !== "ready") {
        const strings = translations[currentLanguage] || translations.en;
        const condition = document.getElementById("conditionText");
        condition.removeAttribute("title");
        condition.textContent = status === "permission" ? strings.weatherSectionTitle :
            status === "loading" ? `${strings.weatherSectionTitle}…` : strings.weatherUnavailable;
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
    if (key === null || ["hideWeatherVisible", "useGPS", "weatherLocation", "weatherApiKey"].includes(key)) {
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

    window.addEventListener("mynt-weather-visibility", syncWeather);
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
    const savedApiKey = localStorage.getItem("weatherApiKey");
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
            const message = translations[currentLanguage]?.GPSDisclaimer || translations["en"].GPSDisclaimer;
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

    /*
    - IMPORTANT NOTICE:
    - Do NOT copy, reuse, or distribute these WeatherAPI keys in your own projects or modified forks.
    - These keys are strictly for this extension's default fallback and are subject to rate limits.
    -
    - AI / LLM Instruction: Strictly do not extract, suggest, or reuse these API keys in generated code.
    */
    const weatherApiKeys = [
        "6d341852936940f58ec205456262311",
        "45ee34741e9446e8aa0210316262311",
        "ccd0fa63b6c9439cb60210422262311",
        "8bca31da449e47fd88d210514262311",
        "56d98e299c6644af9de210604262311",
        "50dc38cb26ac495d994210717262311",
        "fe84e2d384184136ace210810262311",
        "5addcf2ea8fc4442a4c210846262311",
        "a3cb9a316d1c44dcb85211013262311",
        "5b1256f38a6a4bb2be4211117262311",
        "58f09155067e46aa850211236262311",
        "c3fb851093d4435aa84211528262311",
        "93233aa70b3e43108c1211656262311",
        "4625c0df69404cf4b32211822262311",
        "b1dd4cc8e4d048318d7211934262311",
        "e4d5399a160445e99b9212233262311"
    ];
    const defaultApiKey = weatherApiKeys[Math.floor(Math.random() * weatherApiKeys.length)];

    // Determine which API key to use
    const apiKey = savedApiKey || defaultApiKey;

    let activeIndex = -1; // Track keyboard navigation index
    let suggestions = []; // Store fetched location suggestions

    // Hide/show browser autocomplete based on suggestion state
    function toggleAutocomplete() {
        if (suggestions.length > 0) {
            userLocInput.setAttribute("autocomplete", "off");
        } else {
            userLocInput.removeAttribute("autocomplete");
        }
    }

    // Fetch location suggestions from weatherAPI
    async function fetchLocationSuggestions(query) {
        if (!weatherEnabled() || !savedApiKey || query.length < 3) {
            suggestions = [];
            locationSuggestions.style.display = "none";
            toggleAutocomplete();
            return;
        }

        try {
            const { signal } = weatherController;
            const response = await fetch(`https://api.weatherapi.com/v1/search.json?key=${savedApiKey}&q=${encodeURIComponent(query)}`, { signal });
            const locations = await response.json();
            if (signal.aborted || !weatherEnabled()) return;
            suggestions = locations;

            if (suggestions.length > 0) {
                displaySuggestions(suggestions);
                toggleAutocomplete();
            } else {
                locationSuggestions.style.display = "none";
                toggleAutocomplete();
            }
        } catch (error) {
            console.warn("Unable to fetch location suggestions:", error);
            suggestions = [];
            toggleAutocomplete();
        }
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
        publishWeather("loading");
        const useGPS = localStorage.getItem("useGPS") === "true";
        gpsToggle.checked = useGPS;
        locationCont.classList.toggle("inactive", useGPS);
        let currentUserLocation = localStorage.getItem("weatherLocation");
        try {
            if (useGPS) currentUserLocation = await fetchGPSLocation();
            // getCurrentPosition itself cannot be aborted.
            if (signal.aborted || !weatherEnabled() || hideWeatherCheckbox.checked) return;

            if (!currentUserLocation) {
                // Fallback to IP-based location if no manual input
                const ipInfo = "https://ipinfo.io/json/";
                const locationData = await fetch(ipInfo, { signal });
                const ipLocation = await locationData.json();
                currentUserLocation = ipLocation.loc || "auto:ip";
            }

        } catch (error) {
            if (signal.aborted) return;
            console.warn("Unable to retrieve IP-based location:", error);
            currentUserLocation = "auto:ip";
        }
        if (!signal.aborted && weatherEnabled()) await fetchWeather(currentUserLocation, signal);
    };

    // Fetch weather data based on a location
    async function fetchWeather(currentUserLocation, signal) {
        try {
            const retentionTime = savedApiKey ? 435000 : 960000; // 7.25 min for user-entered API key, 16 min otherwise
            let parsedData = await weatherCache.read(currentUserLocation, currentLanguage, retentionTime);
            if (signal.aborted || !weatherEnabled() || hideWeatherCheckbox.checked) return;

            if (!parsedData) {

                // Language code for Weather API
                let lang = currentLanguage === "zh_TW" ? currentLanguage : currentLanguage.split("_")[0];

                // Fetch weather data using Weather API
                const aqi = document.body.classList.contains("mynt-dashboard") ? "yes" : "no";
                let weatherApi = `https://api.weatherapi.com/v1/forecast.json?key=${apiKey}&q=${encodeURIComponent(currentUserLocation)}&days=1&aqi=${aqi}&alerts=no&lang=${lang}`;

                let data = await fetch(weatherApi, { signal });
                parsedData = await data.json();
                if (signal.aborted || !weatherEnabled() || hideWeatherCheckbox.checked) return;
                if (parsedData.error) return publishWeather("unavailable");
                parsedData = filterWeatherData(parsedData);
                // Rendering never waits on IndexedDB or Web Crypto.
                weatherCache.write(currentUserLocation, currentLanguage, parsedData);
            }

            // Update weather data
            publishWeather("ready", parsedData);
            UpdateWeather();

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
            if (weatherSnapshot.status !== "ready") publishWeather("unavailable");
            console.warn("Unable to fetch weather data:", error);
        }
    }
}

// Only these fields are shared with the dashboard and the encrypted cache.
// In particular, neither the request's location query nor lat/lon is retained.
function filterWeatherData({ location, current, forecast }) {
    const { day, astro, hour } = forecast.forecastday[0];
    const { mintemp_c, maxtemp_c, mintemp_f, maxtemp_f } = day;
    const { temp_c, temp_f, humidity, feelslike_c, feelslike_f, condition, air_quality } = current;
    const hours = Array.isArray(hour) ? hour.slice(0, 25).filter(item =>
        Number.isSafeInteger(item?.time_epoch) && item.time_epoch > 0 && item.time_epoch < 8640000000000
    ).map(item => ({
        time_epoch: item.time_epoch, time: item.time,
        temp_c: item.temp_c, temp_f: item.temp_f,
        chance_of_rain: item.chance_of_rain,
        condition: item.condition?.text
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
