"""Offline browser checks for dashboard clocks, timers and the shared forecast.

Run with Python and Playwright from the repository root:
    python -B tests/time_weather.py [--browser chromium|firefox]
"""
import argparse
import json
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, WEATHER, local_route, open_page


NOW = datetime(2024, 2, 29, 23, 59, 50, tzinfo=timezone.utc)


def layout(types):
    tiles = [dict(type=kind, id=str(uuid4()), width=1, height=1, opacity=94,
                  radius=24, blur=12) for kind in types]
    board = dict(id=str(uuid4()), name="Time", format="mynt-layout", version=1,
                 search=False, shortcuts=False, gap=16, font="default", tiles=tiles)
    return json.dumps(dict(active=board["id"], boards=[board], library=[]))


def forecast():
    # Tokyo is already on Friday while the user's device is still on Thursday.
    hour = int(NOW.replace(minute=0, second=0).timestamp())
    hours = [dict(time_epoch=hour + i * 3600, temp_c=18 + i, temp_f=64 + i,
                  condition={"text": "Clear"}, chance_of_rain=None if i == 0 else 10)
             for i in (-1, 0, 1)]
    return {
        "location": {**WEATHER["location"], "tz_id": "Asia/Tokyo"},
        "current": {**WEATHER["current"], "last_updated_epoch": int(NOW.timestamp()),
                    "air_quality": {"us-epa-index": 2}},
        "forecast": {"forecastday": [{**WEATHER["forecast"]["forecastday"][0],
                      "astro": {"sunrise": "06:15 AM", "sunset": "05:43 PM"}, "hour": hours}]},
    }


def full_forecast():
    data = forecast()
    base = int(NOW.replace(minute=0, second=0).timestamp())
    conditions = ("Sunny", "Partly cloudy", "Rain", "Snow", "Mist", "Thunderstorm")
    data["forecast"]["forecastday"][0]["hour"] = [
        dict(time_epoch=base + i * 3600, temp_c=18 + i, temp_f=99 + i,
             condition={"text": condition}, chance_of_rain=i * 20)
        for i, condition in enumerate(conditions)
    ]
    return data


@contextmanager
def dashboard(browser, *widgets, settings=None, init="", weather=None):
    page = browser.new_page(locale="en-US", timezone_id="UTC")
    page.set_default_timeout(6500)
    errors, queries = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.hostname == "api.weatherapi.com" and url.path.endswith("/forecast.json"):
            query = parse_qs(url.query)
            queries.append((query["q"][0], query["days"][0], query["aqi"][0]))
            return route.fulfill(json=weather or forecast(), headers={"Access-Control-Allow-Origin": "*"})
        if url.hostname == "ipinfo.io":
            queries.append("IP")
        return local_route(route, [])

    page.route("**/*", route_request)
    seed = {"hideWeatherVisible": "true", "weatherApiKey": "test-only",
            "mynt.dashboard.v1": layout(widgets), **(settings or {})}
    page.add_init_script("""
        if (!sessionStorage.seeded) {
            Object.assign(localStorage, %s);
            sessionStorage.seeded = "1";
        }
    """ % json.dumps(seed) + init)
    page.clock.install(time=NOW - timedelta(minutes=1))
    page.clock.pause_at(NOW)
    try:
        page.goto(ORIGIN + "/index.html")
        expect(page.locator("mynt-widget")).to_have_count(len(widgets))
        expect(page.locator('mynt-widget[aria-busy]')).to_have_count(0)
        assert not page.evaluate("analogIntervalId || digitalIntervalId")
        yield page, queries
        assert not errors, errors
    finally:
        page.close()


def card(page, kind):
    return page.locator(f'mynt-widget[data-type="{kind}"]')


def button(widget, label):
    return widget.get_by_role("button", name=label, exact=True)


def narrow(widget):
    assert widget.evaluate("""node => {
        node.style.width = '230px';
        return node.scrollWidth <= node.clientWidth + 1;
    }""")


def check_clock_and_progress(browser):
    with dashboard(browser, "clock", "clock", "progress") as (page, queries):
        first, second = card(page, "clock").first, card(page, "clock").last
        progress = card(page, "progress")
        expect(progress).to_contain_text("Day 29 of 29")
        expect(progress).to_contain_text("Day 60 of 366")
        expect(progress).not_to_contain_text("100%")
        expect(progress.locator(".month b")).to_have_count(29)
        expect(progress.locator(".month .past")).to_have_count(28)
        expect(progress.locator(".year .past")).to_have_count(1)
        expect(progress.locator(".current")).to_have_count(2)
        first.locator("summary").click()
        first.get_by_label("Hour format").select_option("24")
        first.get_by_label("Clock face").select_option("analog")
        first.get_by_label("Add a time zone").select_option("Asia/Tokyo")
        first.get_by_label("Add a time zone").select_option("America/New_York")
        expect(first).to_contain_text("08:59")
        expect(first).to_contain_text("Mar 1")
        expect(first).to_contain_text("18:59")
        expect(first.locator("svg line")).to_have_count(3)
        expect(second.locator("svg")).to_have_count(0)
        expect(second).not_to_contain_text("Tokyo")
        narrow(first)
        page.clock.fast_forward(10000)
        expect(first).to_contain_text("00:00")
        expect(progress).to_contain_text("Day 1 of 31")
        expect(progress).to_contain_text("Day 61 of 366")
        expect(progress.locator(".month b")).to_have_count(31)
        expect(progress.locator(".month .past")).to_have_count(0)
        expect(progress.locator(".year .past")).to_have_count(2)
        assert progress.locator("progress").first.evaluate("bar => bar.value") == 0
        button(first, "Remove Asia/Tokyo").click()
        page.reload()
        expect(first.locator("svg line")).to_have_count(3)
        expect(first).to_contain_text("New York")
        expect(first.get_by_role("button", name="Remove Asia/Tokyo")).to_have_count(0)
        page.clock.fast_forward(int(timedelta(days=9, hours=6, minutes=59).total_seconds() * 1000))
        expect(first).to_contain_text("01:59")
        page.clock.fast_forward(60000)
        expect(first).to_contain_text("03:00")
        assert not queries


def check_countdown(browser):
    with dashboard(browser, "countdown") as (page, queries):
        widget = card(page, "countdown")
        narrow(widget)
        widget.get_by_label("Event name").fill("<img src=x> Launch")
        target = widget.get_by_label("Local date and time")
        target.fill("2024-02-29T23:00")
        button(widget, "Set countdown").click()
        expect(widget).to_contain_text("future date")
        target.fill("2024-03-01T00:00")
        button(widget, "Set countdown").click()
        expect(widget.locator("img")).to_have_count(0)
        expect(widget.get_by_role("timer")).to_contain_text("10Sec")
        page.clock.fast_forward(3500)
        page.reload()
        expect(widget.get_by_role("timer")).to_contain_text("07Sec")
        expect(widget).to_contain_text("<img src=x> Launch")
        narrow(widget)
        button(widget, "Edit").click()
        expect(target).to_have_value("2024-03-01T00:00")
        button(widget, "Cancel").click()
        expect(button(widget, "Edit")).to_be_focused()
        page.clock.fast_forward(6500)
        expect(widget).to_contain_text("Time’s up!")
        expect(widget.get_by_role("timer")).to_contain_text("00Sec")
        button(widget, "Clear").click()
        expect(target).to_have_value("")
        assert not queries


def check_pomodoro(browser):
    with dashboard(browser, "pomodoro") as (page, queries):
        timer = card(page, "pomodoro")
        value = timer.get_by_role("timer")
        expect(value).to_have_text("25:00")
        timer.locator("summary").click()
        timer.get_by_label("Focus (min)").fill("1")
        timer.get_by_label("Break (min)").fill("2")
        narrow(timer)
        button(timer, "Save and reset").click()
        button(timer, "Start").click()
        page.clock.fast_forward(12500)
        button(timer, "Pause").click()
        assert timer.locator("progress").evaluate("bar => bar.value") == 12500
        assert timer.locator(".remaining").evaluate(
            "arc => Math.abs(parseFloat(arc.getAttribute('stroke-dasharray')) - 100 * 47500 / 60000) < .01")
        page.clock.fast_forward(70000)
        page.reload()
        expect(value).to_have_text("00:48")
        button(timer, "Resume").click()
        page.clock.fast_forward(47500)
        expect(value).to_have_text("02:00")
        expect(timer).to_contain_text("Focus complete")
        page.reload()
        expect(value).to_have_text("02:00")
        button(timer, "Start").click()
        page.clock.fast_forward(1000)
        expect(value).to_have_text("01:59")
        button(timer, "Reset").click()
        expect(value).to_have_text("02:00")
        button(timer, "Focus").click()
        expect(value).to_have_text("01:00")
        page.evaluate("""() => {
            const set = Storage.prototype.setItem;
            Storage.prototype.setItem = function(key, value) {
                if (key.startsWith('mynt.widget.')) throw new Error('Quota');
                set.call(this, key, value);
            };
        }""")
        button(timer, "Start").click()
        expect(timer).to_contain_text("Couldn’t save")
        expect(button(timer, "Start")).to_be_visible()
        assert not queries


def check_weather(browser):
    settings = {"hideWeatherVisible": "false", "weatherLocation": "Test City"}
    with dashboard(browser, "weather", "weather", settings=settings) as (page, queries):
        widget = card(page, "weather").first
        expect(widget).to_contain_text("Sunrise 06:15 AM")
        expect(widget).to_contain_text("Sunset 05:43 PM")
        expect(widget).to_contain_text("US EPA air quality index 2/6")
        expect(widget).to_contain_text("8:00 AM")
        expect(widget).to_contain_text("9:00 AM")
        expect(widget).not_to_contain_text("7:00 AM")
        expect(widget).to_contain_text("Rain 10%")
        expect(widget).not_to_contain_text("Rain 0%")
        expect(card(page, "weather").last).to_contain_text("21°C")
        narrow(widget)
        page.wait_for_function("!!localStorage.weatherCacheV1")
        assert not page.evaluate("JSON.stringify(getMyntWeather()).includes('12.345')")
        assert not page.evaluate("Object.keys(localStorage).some(key => key.startsWith('mynt.widget.'))")
        page.evaluate("document.getElementById('fahrenheitCheckbox').click()")
        page.evaluate("document.querySelector('.tiles.location .location-icon').click()")
        expect(widget).to_contain_text("70°F")
        expect(widget).not_to_contain_text("Test City")
        page.reload()
        expect(widget).to_contain_text("Sunset 05:43 PM")
        expect(widget).to_contain_text("70°F")
        expect(widget).not_to_contain_text("Test City")
        assert queries == [("Test City", "1", "yes")], queries
        page.clock.fast_forward(10000)
        expect(widget).not_to_contain_text("8:00 AM")
        expect(widget).to_contain_text("9:00 AM")
        page.clock.fast_forward(3600000)
        expect(widget).to_contain_text("No more hourly data")
        page.evaluate("document.getElementById('hideWeatherCheckbox').click()")
        expect(widget).to_contain_text("Weather is off")
        assert page.evaluate("weatherController.signal.aborted && !localStorage.weatherCacheV1")
        assert len(queries) == 1

    with dashboard(browser, "weather", settings=settings, weather=WEATHER) as (page, queries):
        widget = card(page, "weather")
        expect(widget).to_contain_text("No more hourly data")
        expect(widget).not_to_contain_text("Sunrise")
        expect(widget).not_to_contain_text("air quality")
        expect(widget).to_contain_text("21°C")
        assert len(queries) == 1

    with dashboard(browser, "weather", settings=settings, weather={"error": {"code": 1006}}) as (page, queries):
        expect(card(page, "weather")).to_contain_text("Weather is unavailable")
        expect(card(page, "weather")).to_contain_text("City not found")
        card(page, "weather").get_by_role("button", name="Enter your Location").click()
        expect(page.locator("#userLoc")).to_be_focused()
        assert len(queries) == 1


def check_weather_recovery(browser):
    settings = {"hideWeatherVisible": "false", "weatherApiKey": "", "weatherLocation": "Test City"}
    page, queries, errors = open_page(browser, settings=settings, width=360, height=740)
    page.emulate_media(reduced_motion="reduce")
    panel = page.locator("#hideWeather")
    action = panel.locator("#weatherAction")
    expect(action).to_have_text("Set up weather")
    assert not queries
    action.click()
    expect(page.locator("#meteoToggle")).to_be_focused()
    key = page.locator("#userAPI")
    key.focus()
    expect(key).to_be_in_viewport()
    key.fill("test-only")
    with page.expect_navigation():
        key.press("Enter")
    expect(panel).to_have_attribute("data-state", "ready")
    expect(action).to_be_hidden()
    assert queries == ["Test City"]

    endpoint = "https://api.weatherapi.com/v1/forecast.json**"
    for code, message in [(2006, "Check your WeatherAPI key"), (2007, "WeatherAPI limit reached")]:
        page.route(endpoint, lambda route: route.fulfill(
            status=403, json={"error": {"code": code}}, headers={"Access-Control-Allow-Origin": "*"}))
        page.evaluate("weatherCache.clear()")
        page.reload()
        expect(panel.locator("#conditionText")).to_have_text(message)
        action.click()
        expect(key).to_be_focused()
        page.unroute(endpoint)
    page.route(endpoint, lambda route: route.abort())
    page.reload()
    expect(action).to_have_text("Try again")
    page.unroute(endpoint)
    action.click()
    expect(panel).to_have_attribute("data-state", "ready")
    expect(panel.locator("#temp")).to_contain_text("21")
    assert not errors, errors
    page.close()


def check_meteo_consent(browser):
    settings = {"hideWeatherVisible": "false", "weatherApiKey": "", "weatherLocation": "Porto"}
    page, queries, errors = open_page(browser, settings=settings)
    page.emulate_media(reduced_motion="reduce")
    requests = []
    ip_lookups = []
    page.on("request", lambda r: ip_lookups.append(r.url) if urlsplit(r.url).hostname == "ipinfo.io" else None)
    cors = {"Access-Control-Allow-Origin": "*"}

    def meteo(route):
        url = urlsplit(route.request.url)
        requests.append((url.hostname, parse_qs(url.query)))
        if url.hostname == "geocoding-api.open-meteo.com":
            return route.fulfill(headers=cors, json={"results": [
                {"name": "Porto", "latitude": 41.15, "longitude": -8.61}
            ]})
        route.fulfill(headers=cors, json={
            "current": {"temperature_2m": 17, "relative_humidity_2m": 57, "apparent_temperature": 15,
                        "weather_code": 2, "is_day": 1, "time": 1709204400},
            "daily": {"temperature_2m_min": [9], "temperature_2m_max": [21]},
            "timezone": "Europe/Lisbon"
        })

    page.route("https://*.open-meteo.com/**", meteo)
    assert not page.evaluate("typeof openMeteoForecast === 'function'")
    page.locator("#weatherAction").click()
    toggle = page.locator("#meteoToggle")
    expect(toggle).to_be_focused()
    page.keyboard.press("Space")
    expect(page.locator("#prompt-modal-message")).to_contain_text("Open-Meteo")
    page.locator(".prompt-modal-cancel").click()
    expect(toggle).not_to_be_checked()
    assert not requests and not queries
    toggle.focus()
    page.keyboard.press("Space")
    page.locator(".prompt-modal-ok").click()
    expect(page.locator("#temp")).to_contain_text("17°C")
    expect(page.locator("#location")).to_have_text("Porto")
    expect(page.locator("#forecastCredit")).to_be_visible()
    assert len(requests) == 2 and requests[0][1]["name"] == ["Porto"] and not queries
    page.wait_for_function("!!localStorage.weatherCacheV1")
    page.reload()
    expect(page.locator("#temp")).to_contain_text("17°C")
    assert len(requests) == 2
    assert not page.evaluate("typeof openMeteoForecast === 'function'")
    page.evaluate("localStorage.removeItem('weatherLocation')")
    page.reload()
    expect(page.locator("#temp")).to_contain_text("17°C")
    assert len(requests) == 3 and requests[-1][1]["latitude"] == ["1.2"]
    assert requests[-1][1]["longitude"] == ["5.7"] and not queries
    page.wait_for_function("!!localStorage.weatherCacheV1")
    page.reload()
    expect(page.locator("#temp")).to_contain_text("17°C")
    assert len(ip_lookups) == 1 and len(requests) == 3
    page.locator("#menuButton").click()
    header = page.locator(".sectionHeader:has(#weatherSectionTitle)")
    if header.get_attribute("aria-expanded") == "false":
        header.click()
    expect(toggle).to_be_checked()
    toggle.focus()
    expect(toggle).to_be_focused()
    page.keyboard.press("Space")
    expect(toggle).not_to_be_checked()
    assert page.evaluate("!localStorage.weatherCacheV1")
    page.reload()
    expect(page.locator("#weatherAction")).to_have_text("Set up weather")
    assert len(requests) == 3 and not errors, errors
    page.close()


def check_compact_layouts(browser):
    settings = {"hideWeatherVisible": "false", "weatherLocation": "Test City"}
    kinds = ("clock", "clock", "pomodoro", "progress", "countdown", "countdown", "weather")
    with dashboard(browser, *kinds, settings=settings, weather=full_forecast()) as (page, queries):
        page.emulate_media(reduced_motion="reduce")
        analog = card(page, "clock").last
        analog.locator("summary").press("Enter")
        analog.get_by_label("Clock face").select_option("analog")
        analog.locator("summary").press("Enter")
        timer = card(page, "pomodoro")
        timer.locator("summary").press("Enter")
        timer.get_by_label("Focus (min)").fill("180")
        button(timer, "Save and reset").press("Enter")
        expect(button(timer, "Start")).to_be_focused()
        expect(timer.get_by_role("timer")).to_have_text("180:00")
        countdown = card(page, "countdown").last
        countdown.get_by_label("Event name").fill("Launch")
        countdown.get_by_label("Local date and time").fill("2025-03-01T12:00")
        button(countdown, "Set countdown").press("Enter")
        expect(countdown.get_by_role("timer")).to_contain_text("365Days")
        weather = card(page, "weather")
        strip = weather.get_by_role("region", name="Hourly forecast")
        expect(strip.locator("time")).to_have_count(6)
        expect(strip.locator("svg")).to_have_count(6)
        expect(weather.locator("img")).to_have_count(0)
        expect(strip).to_contain_text("Rain 0%")
        expect(strip).to_contain_text("Rain 100%")
        page.evaluate("document.fonts.ready")
        # The forecast itself scrolls along its inline axis. Its parent, the
        # other cards and the controls must stay inside the content box.
        for width, direction in ((532, "ltr"), (232, "ltr"), (188, "rtl")):
            page.set_viewport_size({"width": 1280 if width > 232 else 360, "height": 780})
            report = page.locator("mynt-widget").evaluate_all("""(nodes, [width, direction]) => {
                document.documentElement.dir = direction;
                for (const node of nodes) {
                    node.style.width = width + 'px';
                    node.style.height = '250px';
                }
                return nodes.map(node => [node.dataset.type, node.scrollWidth - node.clientWidth,
                                           node.scrollHeight - node.clientHeight]);
            }""", [width, direction])
            assert all(x <= 1 and (width < 232 or y <= 1) for _, x, y in report), (width, report)
            if width > 232:
                continue
            if width == 232:
                for widget in (card(page, "clock").first, analog, timer):
                    widget.locator("summary").press("Enter")
                    assert widget.evaluate("el => el.scrollHeight <= el.clientHeight + 1")
                    widget.locator("summary").press("Enter")
            strip.focus()
            strip.press("End")
            assert strip.evaluate("""el => Math.abs(el.scrollLeft) >= el.scrollWidth - el.clientWidth - 1 &&
                el.scrollWidth > el.clientWidth""")
            page.evaluate("window.dispatchEvent(new Event('mynt-weather-update'))")
            expect(strip).to_be_focused()
            assert strip.evaluate("el => Math.abs(el.scrollLeft) > 0")
            strip.press("Home")
            assert strip.evaluate("el => el.scrollLeft") == 0
        # A translated condition should keep the same illustration without
        # creating an image element or passing a URL through to the browser.
        sunny = weather.locator(".current svg").evaluate("svg => svg.outerHTML")
        page.evaluate("""() => {
            const snapshot = structuredClone(getMyntWeather());
            snapshot.data.current.condition = {text: 'Soleado', icon: '/day/113.png'};
            window.getMyntWeather = () => snapshot;
            window.dispatchEvent(new Event('mynt-weather-update'));
        }""")
        expect(weather).to_contain_text("Soleado")
        expect(weather.locator("img")).to_have_count(0)
        assert weather.locator(".current svg").evaluate("svg => svg.outerHTML") == sunny
        assert queries == [("Test City", "1", "yes")], queries


def check_unmount(browser):
    settings = {"hideWeatherVisible": "false", "weatherLocation": "Test City"}
    with dashboard(browser, "weather", settings=settings) as (page, queries):
        expect(card(page, "weather")).to_contain_text("Hourly forecast")
        # Track timers only during the synchronous mount and abort of each
        # module. The rest of the new tab owns its own timers.
        report = page.evaluate("""async () => {
            const end = Date.now() + 60000;
            const states = {clock: {analog: true}, countdown: {target: end},
                pomodoro: {end}, progress: null, weather: null};
            const report = {};
            for (const [type, state] of Object.entries(states)) {
                const {mount} = await import('./widgets/' + type + '.js');
                const root = document.createElement('div');
                const life = new AbortController();
                const active = new Set();
                const start = window.setTimeout, stop = window.clearTimeout;
                window.setTimeout = (...args) => {
                    const key = start(...args);
                    active.add(key);
                    return key;
                };
                window.clearTimeout = key => { active.delete(key); stop(key); };
                try {
                    mount({root, id: type, signal: life.signal, read: () => state,
                           write: () => false, locale: 'en-US'});
                    report[type] = [active.size];
                    life.abort();
                    report[type].push(active.size);
                } finally {
                    window.setTimeout = start;
                    window.clearTimeout = stop;
                }
                const before = root.firstChild?.firstChild;
                window.dispatchEvent(new Event('mynt-weather-update'));
                document.dispatchEvent(new Event('visibilitychange'));
                if (before !== root.firstChild?.firstChild) throw Error(type + ' rendered after abort');
            }
            return report;
        }""")
        assert all(counts == [1, 0] for counts in report.values()), report
        assert len(queries) == 1


def check_visibility_and_gps(browser):
    init = """
        window.gpsCalls = 0;
        Object.defineProperty(navigator, 'geolocation', {value: {
            getCurrentPosition(ok) {
                gpsCalls++;
                window.finishGPS = () => ok({coords: {latitude: 12.345, longitude: 67.891}});
            }
        }});
    """
    with dashboard(browser, "weather", init=init, settings={"useGPS": "true"}) as (page, queries):
        expect(card(page, "weather")).to_contain_text("Weather is off")
        assert not page.evaluate("gpsCalls") and not queries

    settings = {"hideWeatherVisible": "false", "useGPS": "true"}
    with dashboard(browser, "clock", settings=settings, init=init) as (page, queries):
        assert not page.evaluate("gpsCalls || myntWeatherActive")
        page.evaluate("""() => {
            window.setWeather = active => {
                window.myntWeatherActive = active;
                window.dispatchEvent(new Event("mynt-weather-visibility"));
            };
            setWeather(true);
            setWeather(true);
            setWeather(false);
            finishGPS();
        }""")
        assert page.evaluate("gpsCalls === 1 && weatherController.signal.aborted")
        assert not queries
        page.evaluate("""() => {
            document.body.classList.remove("mynt-dashboard","board-no-clock");
            window.dispatchEvent(new Event("mynt-layout"));
            setWeather(true);
            finishGPS();
        }""")
        page.wait_for_function("getMyntWeather().status === 'ready'")
        assert page.evaluate("!!analogIntervalId && !digitalIntervalId && gpsCalls === 2")
        assert queries == [("12.345,67.891", "1", "no")], queries
        page.evaluate("document.getElementById('digitalCheckbox').click()")
        assert page.evaluate("!analogIntervalId && !!digitalIntervalId")
        page.evaluate("""() => {
            document.body.classList.add("mynt-dashboard","board-no-clock");
            window.dispatchEvent(new Event("mynt-layout"));
            document.dispatchEvent(new Event("visibilitychange"));
        }""")
        assert not page.evaluate("analogIntervalId || digitalIntervalId")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", choices=("chromium", "firefox"))
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in ([args.browser] if args.browser else ["chromium", "firefox"]):
            browser = getattr(playwright, engine).launch()
            try:
                for check in (check_clock_and_progress, check_countdown, check_pomodoro,
                              check_weather, check_weather_recovery, check_meteo_consent, check_compact_layouts,
                              check_visibility_and_gps, check_unmount):
                    check(browser)
                    print(engine, check.__name__, "passed", flush=True)
            finally:
                browser.close()
