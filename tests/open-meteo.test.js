import {readFileSync, readdirSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {beforeEach, expect, test, vi} from "vitest";

const script = readFileSync(new URL("../scripts/open-meteo.js", import.meta.url), "utf8");
const locales = readdirSync(new URL("../locales/", import.meta.url))
    .filter(file => file.endsWith(".js")).map(file => file.slice(0, -3));
const epoch = Date.UTC(2026, 0, 1) / 1000;
const location = "12.3,-45.6";
const place = {results: [{name: "測試市", latitude: 12.34, longitude: -45.67}]};
const weather = {
    timezone: "Asia/Kolkata", utc_offset_seconds: 19800,
    current: {time: epoch, temperature_2m: 10, apparent_temperature: 7.5, relative_humidity_2m: 63, weather_code: 0, is_day: 0},
    daily: {temperature_2m_min: [-5], temperature_2m_max: [20], sunrise: [epoch + 1800], sunset: [epoch + 45000]},
    hourly: {
        time: [epoch, epoch + 3600], temperature_2m: [0, 12.5], precipitation_probability: [0, 80],
        weather_code: [71, 95], is_day: [0, 1]
    }
};
const response = data => ({ok: true, json: async () => data});
let fetch, forecast;

beforeEach(() => {
    fetch = vi.fn();
    const context = {fetch, URLSearchParams};
    runInNewContext(script, context);
    forecast = context.openMeteoForecast;
});

test("loading the classic script is inert and only explicit consent allows requests", async () => {
    for (const consent of [undefined, false, 1, "true"]) {
        await expect(forecast({location: "Test City", consent})).rejects.toThrow(/consent/i);
    }
    expect(fetch).not.toHaveBeenCalled();
});

test("a submitted city is geocoded once and only its coordinates reach the forecast endpoint", async () => {
    fetch.mockResolvedValueOnce(response(place)).mockResolvedValueOnce(response(weather));
    const {signal} = new AbortController();
    const result = await forecast({location: " Test & City, US ", language: "zh_TW", consent: true, signal});
    expect(fetch).toHaveBeenCalledTimes(2);
    const [search, api] = fetch.mock.calls.map(([url, options]) => {
        expect(options).toEqual({signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error"});
        return new URL(url);
    });
    expect(search.origin + search.pathname).toBe("https://geocoding-api.open-meteo.com/v1/search");
    expect(Object.fromEntries(search.searchParams)).toEqual({name: "Test & City, US", count: "1", language: "zh"});
    expect(api.origin + api.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(Object.fromEntries(api.searchParams)).toEqual({
        latitude: "12.34", longitude: "-45.67", timezone: "auto", forecast_days: "1", timeformat: "unixtime",
        current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day",
        hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
        daily: "temperature_2m_min,temperature_2m_max,sunrise,sunset"
    });
    expect(result.location).toEqual({name: "測試市", tz_id: "Asia/Kolkata"});
    expect(result.current).toMatchObject({
        temp_c: 10, temp_f: 50, feelslike_c: 7.5, feelslike_f: 45.5, humidity: 63,
        last_updated_epoch: epoch, last_updated: "05:30", condition: {text: "晴朗", icon: "/night/113.png"}
    });
    const [today] = result.forecast.forecastday;
    expect(today.day).toEqual({mintemp_c: -5, mintemp_f: 23, maxtemp_c: 20, maxtemp_f: 68});
    expect(today.astro).toEqual({sunrise: "06:00", sunset: "18:00"});
    expect(today.hour).toMatchObject([
        {time_epoch: epoch, time: "05:30", temp_c: 0, temp_f: 32, chance_of_rain: 0,
            condition: {text: "小雪", icon: "/night/326.png"}},
        {time_epoch: epoch + 3600, time: "06:30", temp_f: 54.5, chance_of_rain: 80,
            condition: {text: "雷雨", icon: "/day/200.png"}}
    ]);
});

test("Indonesian uses id for geocoding and the UI language for conditions", async () => {
    fetch.mockResolvedValueOnce(response(place)).mockResolvedValueOnce(response(weather));
    const result = await forecast({location: "Test City", language: "idn", consent: true});
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("language")).toBe("id");
    expect(result.current.condition.text).toBe("Langit cerah");
    expect(result.forecast.forecastday[0].hour[1].condition.text).toBe("Badai petir");
});

test("coordinates skip search, stay approximate and keep the label local", async () => {
    fetch.mockResolvedValue(response(weather));
    const result = await forecast({location: "12.312345, -45.623456", city: "Test City", language: "es", consent: true});
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url] = fetch.mock.calls[0];
    expect(new URL(url).hostname).toBe("api.open-meteo.com");
    expect(new URL(url).searchParams.get("latitude")).toBe("12.3");
    expect(new URL(url).searchParams.get("longitude")).toBe("-45.6");
    expect(url).not.toMatch(/Test|312345|623456/);
    expect(result.location.name).toBe("Test City");
    expect(result.current.condition.text).toBe("Despejado");
});

test.each([
    ["es-MX", "Ubicación actual", "Soleado", "Mayormente soleado", "Despejado", "Mayormente despejado"],
    [undefined, "Current location", "Sunny", "Mostly sunny", "Clear", "Mostly clear"],
    ["xx-YY", "Current location", "Sunny", "Mostly sunny", "Clear", "Mostly clear"]
])("clear skies use day and night labels for %s", async (language, name, sun, mostlySun, clear, mostlyClear) => {
    fetch.mockResolvedValue(response({
        ...weather,
        current: {...weather.current, weather_code: 1},
        hourly: {...weather.hourly, weather_code: [0, 1, 0, 1], is_day: [1, 1, 0, 0],
            time: [epoch, epoch + 3600, epoch + 43200, epoch + 46800], temperature_2m: [10, 11, 8, 9]}
    }));
    const result = await forecast({location, city: "  ", language, consent: true});
    expect(result.location.name).toBe(name);
    expect(result.current.condition).toEqual({text: mostlyClear, icon: "/night/113.png"});
    expect(result.forecast.forecastday[0].hour.map(item => item.condition)).toEqual([
        {text: sun, icon: "/day/113.png"}, {text: mostlySun, icon: "/day/113.png"},
        {text: clear, icon: "/night/113.png"}, {text: mostlyClear, icon: "/night/113.png"}
    ]);
});

test.each([
    ["zh", "当前位置", "多云"], ["zh_TW", "目前位置", "多雲"],
    ["zh-Hant-HK", "目前位置", "多雲"], ["zh-Hans-TW", "当前位置", "多云"],
    ["ar_SA", "الموقع الحالي", "غائم جزئيًا"], ["id-ID", "Lokasi saat ini", "Cerah berawan"]
])("%s keeps regional labels local to the adapter", async (language, name, text) => {
    fetch.mockResolvedValue(response({...weather, current: {...weather.current, weather_code: 2}}));
    const result = await forecast({location, language, consent: true});
    expect(result.location.name).toBe(name);
    expect(result.current.condition).toEqual({text, icon: "/night/116.png"});
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.has("language")).toBe(false);
});

test("every UI locale covers all supported weather codes and keeps the weather art", async () => {
    const rain = {
        ar_SA: "أمطار", az: "Yağış", bn: "বৃষ্টি", cs: "Déšť", de: "Regen", el: "Βροχή", en: "Rain",
        es: "Lluvia", fa: "باران", fr: "Pluie", hi: "बारिश", hu: "Eső", hy: "Անձրև", idn: "Hujan",
        it: "Pioggia", ja: "雨", ko: "비", mr: "पाऊस", ne: "वर्षा", pl: "Deszcz", pt: "Chuva",
        ru: "Дождь", sl: "Dež", sv: "Regn", ta: "மழை", th: "ฝนตก", tr: "Yağmur", uk: "Дощ",
        ur: "بارش", uz: "Yomg‘ir", vi: "Mưa", zh: "中雨", zh_TW: "中雨"
    };
    const icons = {
        0: 113, 1: 113, 2: 116, 3: 122, 45: 248, 48: 260,
        51: 263, 53: 266, 55: 266, 56: 281, 57: 284,
        61: 296, 63: 302, 65: 308, 66: 311, 67: 314,
        71: 326, 73: 332, 75: 338, 77: 350,
        80: 353, 81: 356, 82: 359, 85: 368, 86: 371,
        95: 200, 96: 386, 97: 389, 99: 389
    };
    const codes = Object.keys(icons).map(Number);
    const weather_code = [...codes, 0, 1];
    const is_day = weather_code.map((_, i) => Number(i < codes.length));
    fetch.mockResolvedValue(response({
        ...weather,
        current: {...weather.current, weather_code: 999},
        hourly: {weather_code, is_day, time: weather_code.map((_, i) => epoch + i * 3600),
            temperature_2m: weather_code.map(() => 10)}
    }));
    for (const language of locales) {
        const result = await forecast({location, language, consent: true});
        const unknown = result.current.condition;
        expect(unknown.icon).toBeUndefined();
        expect(unknown.text, language).toMatch(/\S/);
        expect(result.location.name, language).toMatch(/\S/);
        if (language === "en") {
            expect(unknown.text).toBe("Unknown");
        } else {
            expect(unknown.text, language).not.toBe("Unknown");
            expect(result.location.name, language).not.toBe("Current location");
        }
        const {hour} = result.forecast.forecastday[0];
        expect(hour).toHaveLength(weather_code.length);
        expect(hour[codes.indexOf(63)].condition.text, language).toBe(rain[language]);
        hour.forEach(({condition}, i) => {
            const code = weather_code[i];
            const context = `${language} WMO ${code}`;
            expect(condition.text, context).toMatch(/\S/);
            expect(condition.text, context).not.toBe(unknown.text);
            expect(condition.icon, context).toBe(`/${is_day[i] ? "day" : "night"}/${icons[code]}.png`);
        });
    }
});

test("missing hourly codes use the localized unknown label without a made-up icon", async () => {
    fetch.mockResolvedValue(response({...weather, hourly: {...weather.hourly, weather_code: undefined}}));
    const result = await forecast({location, language: "fr", consent: true});
    const {hour} = result.forecast.forecastday[0];
    expect(hour[0].condition).toEqual({text: "Inconnu", icon: undefined});
    expect(hour[1].time).toBe("06:30");
});

test("missing or invalid locations and unmatched cities stop before forecasting", async () => {
    for (const value of [undefined, "  ", "auto:ip", "0,", "91,0", "0,-181"]) {
        await expect(forecast({location: value, consent: true})).rejects.toMatchObject({code: "location"});
    }
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValue(response({}));
    await expect(forecast({location: "Nowhere", consent: true})).rejects.toMatchObject({code: "location"});
    expect(fetch).toHaveBeenCalledTimes(1);
});

test("aborting before or during search prevents the next request", async () => {
    const controller = new AbortController();
    await expect(forecast({location, signal: AbortSignal.abort(), consent: true})).rejects.toMatchObject({name: "AbortError"});
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockResolvedValue({ok: true, json: async () => {
        controller.abort();
        return place;
    }});
    await expect(forecast({location: "Test City", signal: controller.signal, consent: true}))
        .rejects.toMatchObject({name: "AbortError"});
    expect(fetch).toHaveBeenCalledTimes(1);
});

test("service errors and missing values never produce a misleading forecast", async () => {
    fetch.mockResolvedValueOnce({ok: false, status: 503})
        .mockResolvedValueOnce(response({error: true}))
        .mockResolvedValueOnce(response({...weather, current: {...weather.current, temperature_2m: null}}))
        .mockResolvedValueOnce(response({...weather, current: {...weather.current, weather_code: NaN}}));
    await expect(forecast({location: "Test City", consent: true})).rejects.toThrow(/request failed/);
    await expect(forecast({location, consent: true})).rejects.toThrow(/request failed/);
    await expect(forecast({location, consent: true})).rejects.toThrow(/Incomplete/);
    await expect(forecast({location, language: "fr", consent: true})).rejects.toThrow(/Incomplete/);
});
