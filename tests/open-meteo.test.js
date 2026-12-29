import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {beforeEach, expect, test, vi} from "vitest";

const script = readFileSync(new URL("../scripts/open-meteo.js", import.meta.url), "utf8");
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
        expect(options).toMatchObject({signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store"});
        return new URL(url);
    });
    expect(search.origin + search.pathname).toBe("https://geocoding-api.open-meteo.com/v1/search");
    expect(Object.fromEntries(search.searchParams)).toEqual({name: "Test & City, US", count: "1", language: "zh"});
    expect(api.origin + api.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(Object.fromEntries(api.searchParams)).toEqual({
        latitude: "12.34", longitude: "-45.67", timezone: "auto", forecast_days: "1", timeformat: "unixtime",
        current: expect.stringContaining("relative_humidity_2m"), hourly: expect.stringContaining("precipitation_probability"),
        daily: expect.stringContaining("sunrise")
    });
    expect(result.location).toEqual({name: "測試市", tz_id: "Asia/Kolkata"});
    expect(result.current).toMatchObject({
        temp_c: 10, temp_f: 50, feelslike_c: 7.5, feelslike_f: 45.5, humidity: 63,
        last_updated_epoch: epoch, last_updated: "05:30", condition: {text: "Clear", icon: "/night/113.png"}
    });
    const [today] = result.forecast.forecastday;
    expect(today.day).toEqual({mintemp_c: -5, mintemp_f: 23, maxtemp_c: 20, maxtemp_f: 68});
    expect(today.astro).toEqual({sunrise: "06:00", sunset: "18:00"});
    expect(today.hour).toMatchObject([
        {time_epoch: epoch, time: "05:30", temp_c: 0, temp_f: 32, chance_of_rain: 0, condition: {text: "Light snow"}},
        {time_epoch: epoch + 3600, time: "06:30", temp_f: 54.5, chance_of_rain: 80, condition: {icon: "/day/200.png"}}
    ]);
});

test("coordinates skip search, stay approximate and keep the label local", async () => {
    fetch.mockResolvedValue(response(weather));
    const result = await forecast({location: "12.312345, -45.623456", city: "Test City", consent: true});
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url] = fetch.mock.calls[0];
    expect(new URL(url).hostname).toBe("api.open-meteo.com");
    expect(new URL(url).searchParams.get("latitude")).toBe("12.3");
    expect(new URL(url).searchParams.get("longitude")).toBe("-45.6");
    expect(url).not.toMatch(/Test|312345|623456/);
    expect(result.location.name).toBe("Test City");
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
        .mockResolvedValueOnce(response({...weather, current: {...weather.current, temperature_2m: null}}));
    await expect(forecast({location: "Test City", consent: true})).rejects.toThrow(/request failed/);
    await expect(forecast({location, consent: true})).rejects.toThrow(/request failed/);
    await expect(forecast({location, consent: true})).rejects.toThrow(/Incomplete/);
});
