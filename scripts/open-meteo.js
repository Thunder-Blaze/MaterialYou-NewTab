// Skylight · GPL-3.0
// Open-Meteo returns WMO codes. The icon strings are keys for dashboard/weather-art.js.
(() => {
    const conditions = {
        0: ["Sunny", 113], 1: ["Mostly sunny", 113], 2: ["Partly cloudy", 116], 3: ["Overcast", 122],
        45: ["Fog", 248], 48: ["Freezing fog", 260],
        51: ["Light drizzle", 263], 53: ["Drizzle", 266], 55: ["Heavy drizzle", 266],
        56: ["Freezing drizzle", 281], 57: ["Heavy freezing drizzle", 284],
        61: ["Light rain", 296], 63: ["Rain", 302], 65: ["Heavy rain", 308],
        66: ["Light freezing rain", 311], 67: ["Heavy freezing rain", 314],
        71: ["Light snow", 326], 73: ["Snow", 332], 75: ["Heavy snow", 338], 77: ["Snow grains", 350],
        80: ["Light rain showers", 353], 81: ["Rain showers", 356], 82: ["Heavy rain showers", 359],
        85: ["Light snow showers", 368], 86: ["Heavy snow showers", 371],
        95: ["Thunderstorm", 200], 96: ["Thunderstorm with hail", 386],
        97: ["Heavy thunderstorm", 389], 99: ["Thunderstorm with heavy hail", 389]
    };

    function condition(code, isDay) {
        const night = isDay === 0;
        const [label, id] = conditions[code] ?? ["Unknown"];
        const text = night && code === 0 ? "Clear" : night && code === 1 ? "Mostly clear" : label;
        return {text, icon: id && `/${night ? "night" : "day"}/${id}.png`};
    }

    function forecast({current, hourly, daily, timezone, utc_offset_seconds = 0}, name) {
        const {temperature_2m: temp_c, apparent_temperature: feelslike_c, relative_humidity_2m: humidity} = current;
        const mintemp_c = daily.temperature_2m_min[0];
        const maxtemp_c = daily.temperature_2m_max[0];
        if (![temp_c, feelslike_c, humidity, mintemp_c, maxtemp_c, current.weather_code].every(Number.isFinite)) {
            throw new Error("Incomplete forecast");
        }
        const fahrenheit = c => Number.isFinite(c) ? Math.round(c * 18 + 320) / 10 : undefined;
        let clock;
        try {
            if (timezone) clock = new Intl.DateTimeFormat("en-GB", {timeZone: timezone, hour: "2-digit", minute: "2-digit"});
        } catch {
            // Older browsers may lack the provider's time zone.
        }
        function localTime(epoch) {
            if (!Number.isSafeInteger(epoch) || epoch <= 0) return undefined;
            return clock ? clock.format(epoch * 1000)
                : new Date((epoch + utc_offset_seconds) * 1000).toISOString().slice(11, 16);
        }

        const hour = (hourly?.time ?? []).map((time_epoch, i) => ({
            time_epoch, time: localTime(time_epoch),
            temp_c: hourly.temperature_2m[i], temp_f: fahrenheit(hourly.temperature_2m[i]),
            chance_of_rain: hourly.precipitation_probability?.[i],
            condition: condition(hourly.weather_code?.[i], hourly.is_day?.[i])
        }));
        return {
            location: {name, tz_id: timezone},
            current: {
                temp_c, temp_f: fahrenheit(temp_c), feelslike_c, feelslike_f: fahrenheit(feelslike_c), humidity,
                condition: condition(current.weather_code, current.is_day),
                last_updated_epoch: current.time, last_updated: localTime(current.time)
            },
            forecast: {forecastday: [{
                day: {mintemp_c, mintemp_f: fahrenheit(mintemp_c), maxtemp_c, maxtemp_f: fahrenheit(maxtemp_c)},
                astro: {sunrise: localTime(daily.sunrise?.[0]), sunset: localTime(daily.sunset?.[0])},
                hour
            }]}
        };
    }

    globalThis.openMeteoForecast = async ({location, city, language = "en", signal, consent}) => {
        if (consent !== true) throw new Error("Open-Meteo consent required");
        async function request(endpoint, params) {
            signal?.throwIfAborted();
            const response = await fetch(endpoint + "?" + new URLSearchParams(params), {
                signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error"
            });
            if (!response.ok) throw new Error("Open-Meteo request failed");
            const data = await response.json();
            signal?.throwIfAborted();
            if (data.error) throw new Error("Open-Meteo request failed");
            return data;
        }

        const query = typeof location === "string" && location.trim();
        const missing = Object.assign(new Error("Location not found"), {code: "location"});
        if (!query || query === "auto:ip") throw missing;
        let latitude, longitude;
        let name = city?.trim() || "Current location";
        if (query.includes(",") && /^[\d+.,eE\s-]+$/.test(query)) {
            const parts = query.split(",").map(part => part.trim());
            if (parts.length !== 2 || parts.includes("")) throw missing;
            const [lat, lon] = parts.map(Number);
            if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw missing;
            // Bound precision even if a caller passes unrounded GPS coordinates.
            latitude = lat.toFixed(1);
            longitude = lon.toFixed(1);
        } else {
            const lang = language.split(/[-_]/)[0].toLowerCase();
            const {results} = await request("https://geocoding-api.open-meteo.com/v1/search", {
                name: query, count: 1, language: lang === "idn" ? "id" : lang
            });
            const match = results?.[0];
            if (!Number.isFinite(match?.latitude) || !Number.isFinite(match.longitude)) throw missing;
            ({latitude, longitude} = match);
            name = match.name || query;
        }
        const data = await request("https://api.open-meteo.com/v1/forecast", {
            latitude, longitude, timezone: "auto", timeformat: "unixtime", forecast_days: 1,
            current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day",
            hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
            daily: "temperature_2m_min,temperature_2m_max,sunrise,sunset"
        });
        return forecast(data, name);
    };
})();
