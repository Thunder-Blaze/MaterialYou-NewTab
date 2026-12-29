"""Offline browser checks. Run with Python and Playwright from the repo root."""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://mynt.test"
WEATHER = {
    "location": {"name": "Test City", "lat": 12.345, "lon": 67.891},
    "current": {
        "condition": {"text": "Sunny", "icon": "./svgs/defaultWeather.svg"},
        "temp_c": 21, "temp_f": 70, "humidity": 42, "feelslike_c": 22, "feelslike_f": 71,
    },
    "forecast": {"forecastday": [{"day": {
        "mintemp_c": 16, "maxtemp_c": 25, "mintemp_f": 61, "maxtemp_f": 77,
    }}]},
}


def local_route(route, queries):
    """Serve the working tree in a secure context and intercept all remote requests."""
    url = urlsplit(route.request.url)
    if url.hostname == "mynt.test":
        path = (ROOT / unquote(url.path.lstrip("/"))).resolve()
        if path.is_relative_to(ROOT) and path.is_file():
            return route.fulfill(path=path)
        return route.fulfill(status=404)
    if url.hostname == "api.weatherapi.com" and url.path.endswith("/forecast.json"):
        queries.append(parse_qs(url.query)["q"][0])
        return route.fulfill(json=WEATHER, headers={"Access-Control-Allow-Origin": "*"})
    if url.hostname == "ipinfo.io":
        return route.fulfill(json={"loc": "1.234,5.678"}, headers={"Access-Control-Allow-Origin": "*"})
    route.abort()


def open_page(browser, *, settings=None, locale="en-US", width=1280, height=800, init=""):
    page = browser.new_page(locale=locale, viewport={"width": width, "height": height})
    page.set_default_timeout(6000)
    queries, errors = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.route("**/*", lambda route: local_route(route, queries))
    state = {"hideWeatherVisible": "true", "weatherApiKey": "test-only", **(settings or {})}
    page.add_init_script("""
        if (window === window.top && !sessionStorage.getItem("seeded")) {
            Object.assign(localStorage, %s);
            sessionStorage.setItem("seeded", "1");
        }
    """ % json.dumps(state) + init)
    page.goto(ORIGIN + "/index.html")
    return page, queries, errors


def ui(page):
    page.locator("#menuButton").click()
    page.locator("#themeButton").click()
    page.wait_for_selector("#customThemeModal[open]")


def check_theme(browser):
    page, _, errors = open_page(browser, locale="de-DE", width=390, height=720)
    assert page.evaluate("currentLanguage") == "de"
    assert page.locator("#languageSelector").input_value() == "system"
    assert page.locator("#firefoxAdaptiveField").is_hidden()
    ui(page)
    dialog = page.locator("#customThemeModal")
    assert dialog.evaluate("d => d.scrollWidth <= d.clientWidth")
    primary = dialog.locator('.paletteInputs input[type="text"]').first
    original = primary.input_value()
    dialog.locator('.paletteInputs input[type="text"]').nth(4).fill("#0000")
    assert page.locator("#paletteContrast").is_visible()
    page.locator("#resetColors").click()
    assert page.locator("#paletteContrast").is_hidden()
    primary.fill("#f30")
    assert page.evaluate("document.body.style.getPropertyValue('--darkColor-blue')") == "#ff3300"
    assert not page.evaluate("localStorage.themeColors")
    page.locator("#resetColors").click()
    assert primary.input_value() == original
    primary.fill("#123456")
    page.keyboard.press("Escape")
    page.wait_for_function("!document.body.style.getPropertyValue('--darkColor-blue')")
    assert not page.evaluate("localStorage.themeColors")

    page.locator("#themeButton").click()
    primary.fill("invalid")
    page.locator("#saveCustomTheme").click()
    assert dialog.is_visible() and not primary.evaluate("el => el.validity.valid")
    for seed in ("#000", "#fff", "#6c4ddb"):
        primary.fill(seed)
        page.locator("#generatePalette").click()
        assert dialog.locator(":invalid").count() == 0
    primary.fill("#1234")
    page.locator("#saveCustomTheme").click()
    page.wait_for_function("localStorage.selectedTheme === 'customTheme'")
    palette = json.loads(page.evaluate("localStorage.themeColors"))
    assert palette["--darkColor-blue"] == "#11223344"
    assert len(palette) == 6
    page.reload()
    assert page.evaluate("ThemeHelpers.readTheme().palette") == palette
    assert page.evaluate("document.documentElement.style.getPropertyValue('--darkColor-blue')") == "#11223344"
    assert page.locator("input.colorPlate:checked").count() == 0
    page.evaluate("document.querySelector('input.colorPlate[value=red]').click()")
    assert page.evaluate("ThemeHelpers.readTheme().preset") == "red"
    ui(page)
    page.locator("#loadPalette").click()
    assert primary.input_value() == "#11223344"
    page.locator("#closeCustomThemeModal").click()
    assert page.evaluate("ThemeHelpers.readTheme().preset") == "red"
    page.evaluate("""() => {
        const picker = document.querySelector('#colorPicker');
        picker.value = '#346712';
        picker.dispatchEvent(new Event('input'));
        document.querySelector('#systemThemed').click();
    }""")
    page.emulate_media(color_scheme="dark")
    page.wait_for_function("document.body.getAttribute('sysTheme') === 'systemDark'")
    assert page.evaluate("ThemeHelpers.readTheme().color") == "#346712"
    page.reload()
    assert page.evaluate("ThemeHelpers.readTheme().color") == "#346712"
    assert page.locator("#systemThemed").get_attribute("aria-pressed") == "true"

    # Corrupt imported settings must not block first paint.
    page.evaluate("""() => {
        localStorage.removeItem('customThemeColor');
        localStorage.selectedTheme = 'customTheme';
        localStorage.themeColors = '{';
    }""")
    page.reload()
    assert page.evaluate("ThemeHelpers.readTheme().preset") == "blue"
    assert page.locator("#LoadingScreen").is_hidden()
    assert not errors, errors
    page.close()


def check_firefox_theme_api(browser):
    # The web preview has no extension privileges. Supply only the read APIs.
    init = """
        window.browser = {
            theme: {
                async getCurrent() { return window.mockTheme || {}; },
                onUpdated: {
                    addListener(fn) { window.updateTheme = fn; },
                    removeListener() { window.updateTheme = null; }
                }
            }
        };
        window.mockTheme = {colors: {frame: [25, 75, 125]}};
    """
    settings = {"firefoxAdaptiveToggleState": "checked", "selectedTheme": "green"}
    page, _, errors = open_page(browser, settings=settings, init=init)
    page.wait_for_function("document.querySelector('#colorPicker').value === '#194b7d'")
    assert page.evaluate("localStorage.selectedTheme") == "green"
    page.evaluate("window.mockTheme = {colors:{frame:'hsl(240, 100%, 50%)'}}; updateTheme()")
    page.wait_for_function("document.querySelector('#colorPicker').value === '#0000ff'")
    page.evaluate("window.mockTheme = {}; updateTheme()")
    page.wait_for_function("document.querySelector('input.colorPlate[value=green]').checked")
    page.evaluate("document.querySelector('input.colorPlate[value=pink]').click()")
    assert page.evaluate("!window.updateTheme && localStorage.selectedTheme === 'pink'")
    assert not page.locator("#firefoxAdaptiveToggle").is_checked()
    assert not errors, errors
    page.close()


def check_locales(browser):
    page, _, errors = open_page(browser, locale="ar-SA", width=360, height=720)
    assert page.evaluate("currentLanguage") == "ar_SA"
    expected = ["zh_TW", "zh_TW", "zh", "idn", "hy", "fr", "en"]
    assert page.evaluate("""[
        ['zh-HK'], ['zh-Hant-TW'], ['zh-Hans'], ['id-ID'], ['hy-AM'],
        ['xx-ZZ','fr-CA'], ['xx-ZZ']
    ].map(getDetectedLanguage)""") == expected
    ui(page)
    assert page.locator("#customThemeModal").get_attribute("dir") == "rtl"
    assert page.locator("#customThemeModal").evaluate("d => d.scrollWidth <= d.clientWidth")
    page.keyboard.press("Escape")
    with page.expect_navigation():
        page.select_option("#languageSelector", "ja", force=True)
    assert page.evaluate("currentLanguage") == "ja"
    page.reload()
    assert page.evaluate("currentLanguage") == "ja"
    with page.expect_navigation():
        page.select_option("#languageSelector", "system", force=True)
    assert page.evaluate("currentLanguage") == "ar_SA"
    assert not errors, errors
    page.close()

    quota = """
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (['selectedLanguageMode', 'selectedLanguage', 'preferredTheme', 'LoadingScreenColor',
                 'accentLightTintColor'].includes(key)) throw new DOMException('full', 'QuotaExceededError');
            set.call(this, key, value);
        };
    """
    page, _, errors = open_page(browser, locale="fr-FR", init=quota)
    assert page.locator("#LoadingScreen").is_hidden()
    assert page.evaluate("[currentLanguage, languageCode, getLanguageStatus('selectedLanguage')]") == ["fr"] * 3
    assert page.locator("#searchQ").is_enabled()
    assert not errors, errors
    page.close()


def check_cancelled_location(browser):
    init = """
        Object.defineProperty(navigator, "geolocation", {value: {
            getCurrentPosition(ok) {
                window.completeGPS = () => ok({coords: {latitude: 10, longitude: 20}});
            }
        }});
    """
    page, queries, errors = open_page(browser, settings={"hideWeatherVisible": "false", "useGPS": "true"}, init=init)
    await_location = "typeof window.completeGPS === 'function'"
    page.wait_for_function(await_location)
    page.evaluate("""() => {
        document.querySelector("#hideWeatherCheckbox").click();
        completeGPS();
        delete window.completeGPS;
    }""")
    assert page.evaluate("weatherController.signal.aborted")
    page.evaluate("document.querySelector('#hideWeatherCheckbox').click()")
    page.wait_for_function(await_location)
    page.evaluate("""async () => {
        await restoreData({localStorage: {useGPS: "false", weatherLocation: "Other city"}, indexedDB:{}});
        completeGPS();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }""")
    assert queries == [], queries
    assert page.evaluate("weatherController.signal.aborted && !localStorage.weatherCacheV1")
    assert not errors, errors
    page.close()


def check_weather(browser):
    init = """
        Object.defineProperty(navigator, "geolocation", {value: {
            getCurrentPosition(ok, fail) {
                if (localStorage.denyMockGPS) return fail(new Error("GPS denied"));
                ok({coords: {latitude: Number(sessionStorage.mockLat || 12.345), longitude: 67.891}});
            }
        }});
    """
    settings = {
        "hideWeatherVisible": "false", "useGPS": "true",
        "weatherParsedLocation": "old-location", "cryptoKey": "legacy",
    }
    page, queries, errors = open_page(browser, settings=settings, init=init)
    ready = "document.getElementById('location').textContent === 'Test City'"
    page.wait_for_function(ready)
    page.wait_for_function("!!localStorage.weatherCacheV1")
    assert page.evaluate("!localStorage.weatherParsedLocation && !localStorage.cryptoKey")
    assert not page.evaluate("Object.values(localStorage).some(x => x.includes('12.345') || x.includes('Test City'))")
    page.reload()
    page.wait_for_function(ready)
    assert queries == ["12.345,67.891"], queries
    previous = page.evaluate("localStorage.weatherCacheV1")
    page.evaluate("sessionStorage.mockLat = '12.777'")
    page.reload()
    page.wait_for_function(ready)
    page.wait_for_function("old => localStorage.weatherCacheV1 !== old", arg=previous)
    assert queries[-1] == "12.777,67.891"
    previous = page.evaluate("localStorage.weatherCacheV1")
    page.evaluate("localStorage.denyMockGPS = '1'")
    page.reload()
    page.wait_for_function(ready)
    page.wait_for_function("old => localStorage.weatherCacheV1 !== old", arg=previous)
    assert queries[-1] == "1.234,5.678"
    page.evaluate("localStorage.weatherCacheV1 = 'malformed'")
    page.reload()
    page.wait_for_function(ready)
    page.wait_for_function("localStorage.weatherCacheV1 !== 'malformed'")
    assert len(queries) == 4, queries
    page.evaluate("localStorage.setItem('mynt-lka-drafts-v1', 'unsaved work')")
    with page.expect_download() as download:
        page.evaluate("backupData()")
    backup = json.loads(download.value.path().read_text(encoding="utf-8"))
    assert "weatherCacheV1" not in backup["localStorage"]
    assert "cryptoKey" not in backup["localStorage"]
    assert "mynt-lka-drafts-v1" not in backup["localStorage"]
    assert "weatherApiKey" not in backup["localStorage"]
    assert "useGPS" not in backup["localStorage"]
    assert "weatherLocation" not in backup["localStorage"]
    assert page.evaluate("localStorage.weatherApiKey") == "test-only"
    assert await_clear_during_save(page)
    page.evaluate("""restoreData({localStorage:{
        weatherParsedLocation:'old', cryptoKey:'old', weatherCacheV1:'old', selectedTheme:'red',
        "mynt-lka-drafts-v1": "replacement"
    }, indexedDB:{}})""")
    assert page.evaluate("!localStorage.weatherParsedLocation && !localStorage.cryptoKey && !localStorage.weatherCacheV1")
    assert page.evaluate("localStorage.selectedTheme") == "red"
    assert page.evaluate("localStorage.getItem('mynt-lka-drafts-v1')") == "unsaved work"
    assert not errors, errors
    page.close()

    # A blocked cache must not fall back to writing plaintext, or break weather.
    init += """Object.defineProperty(window, 'indexedDB', {get() { throw Error('disabled'); }});"""
    page, _, errors = open_page(browser, settings=settings, init=init)
    page.wait_for_function(ready)
    assert page.evaluate("!localStorage.weatherCacheV1 && !localStorage.weatherParsedLocation")
    assert not errors, errors
    page.close()


def await_clear_during_save(page):
    return page.evaluate("""async () => {
        const saving = weatherCache.write("test", "en", {location: {name: "Test City"}});
        weatherCache.clear();
        await saving;
        return !localStorage.weatherCacheV1;
    }""")


def check_backups_and_wallpaper(browser):
    page, _, errors = open_page(browser, settings={"selectedTheme": "red"})
    images = []

    def picture(route):
        images.append(route.request.url)
        route.fulfill(path=ROOT / "favicon/icon128.png", headers={"Access-Control-Allow-Origin": "*"})

    page.route("https://picsum.photos/**", picture)
    page.emulate_media(reduced_motion="reduce")
    page.evaluate("Promise.all([applyRandomImage(false), applyRandomImage(false)])")
    assert len(images) == 1
    assert page.locator("#bg-img").evaluate("el => el.naturalWidth === 128 && getComputedStyle(el).animationName === 'none'")
    page.reload()
    page.wait_for_function("document.body.dataset.bg === 'wallpaper' && document.querySelector('#bg-img').naturalWidth > 0")
    assert len(images) == 1
    original = page.evaluate("backupIndexedDB()")
    assert original["backgroundImage"]["isBlob"]
    for invalid in (
        {"backgroundImage": None},
        {"backgroundImage": original["backgroundImage"]},
        {**original, "lastUpdateTime": "bad date"},
        {**original, "backgroundImage": {"isBlob": True, "blob": "data:image/png;base64,YQ=="}},
    ):
        assert page.evaluate("""async db => {
            try { await restoreData({localStorage: {selectedTheme: "pink"}, indexedDB: db}); }
            catch { return true; }
            return false;
        }""", invalid)
        assert page.evaluate("localStorage.selectedTheme") == "red"
        assert page.evaluate("backupIndexedDB()") == original
    assert page.evaluate("""async () => {
        const save = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === "failOnce") throw new DOMException("quota", "QuotaExceededError");
            save.call(this, key, value);
        };
        try { await restoreData({localStorage: {failOnce: "test"}, indexedDB: {}}); }
        catch { return localStorage.selectedTheme === 'red'; }
        finally { Storage.prototype.setItem = save; }
    }""")
    assert page.evaluate("backupIndexedDB()") == original
    page.evaluate("""async () => {
        const fetchImage = window.fetch;
        const response = await fetchImage('favicon/icon128.png');
        let finish;
        window.fetch = () => new Promise(resolve => { finish = resolve; });
        try {
            const refresh = applyRandomImage(false);
            await restoreData({localStorage: {selectedTheme: 'green'}, indexedDB:{}});
            finish(response);
            await refresh;
        } finally {
            window.fetch = fetchImage;
        }
    }""")
    assert page.evaluate("backupIndexedDB()") == {}
    page.evaluate("db => restoreData({localStorage: {selectedTheme: 'blue'}, indexedDB: db})", original)
    assert page.evaluate("backupIndexedDB()") == original
    assert not errors, errors
    page.close()


def check_search_and_icons(browser):
    settings = {
        "searchsuggestionscheckboxState": "checked", "useproxyCheckboxState": "checked",
        "proxy": "https://first.test/?url=", "fallbackProxy": "https://second.test/?url=",
    }
    page, _, errors = open_page(browser, settings=settings)
    calls = []

    def proxy(route):
        url = urlsplit(route.request.url)
        calls.append((url.hostname, parse_qs(url.query)["url"][0]))
        status = 502 if url.hostname == "first.test" else 200
        route.fulfill(status=status, json=["", ["mock suggestion"]], headers={"Access-Control-Allow-Origin": "*"})

    page.route("https://first.test/**", proxy)
    page.route("https://second.test/**", proxy)
    page.locator("#searchQ").fill("café & tea")
    page.wait_for_selector("#resultBox.show .resultItem")
    assert page.locator("#resultBox .resultItem").first.text_content() == "mock suggestion"
    assert [host for host, _ in calls] == ["first.test", "second.test"]
    assert calls[0][1] == calls[1][1] and "caf%C3%A9%20%26%20tea" in calls[1][1]
    page.evaluate("localStorage.removeItem('fallbackProxy')")
    page.locator("#searchQ").fill("primary only")
    page.wait_for_function("!activeSuggestionRequest")
    assert [host for host, _ in calls[2:]] == ["first.test"]
    assert page.evaluate("getFallbackProxyURL('http://plain.test/', 'https://primary.test/')") == ""
    assert page.evaluate("getFallbackProxyURL('https://primary.test', 'https://primary.test/')") == ""
    assert page.evaluate("""() => {
        return ["", "https://no-service.invalid/logo.png"].every(src => {
            const icon = iconUtils.getLogoHtml("🚀 Local", "https://no-service.invalid/", src);
            document.body.appendChild(icon);
            return icon.dataset.iconType === 'letter' && decodeURIComponent(icon.src).includes("🚀");
        });
    }""")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for check in (check_theme, check_firefox_theme_api, check_locales, check_weather, check_cancelled_location,
                              check_backups_and_wallpaper, check_search_and_icons):
                    check(browser)
                    print(f"{engine.name} {browser.version} {check.__name__} passed", flush=True)
            finally:
                browser.close()
