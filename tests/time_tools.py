"""Offline dashboard checks for Stopwatch and Meeting planner.

    python -B tests/time_tools.py [--browser chromium|firefox]
"""
import argparse
import json
from contextlib import contextmanager
from datetime import timedelta
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route
from time_weather import NOW, button, card, layout


@contextmanager
def dashboard(browser, *kinds, zone="UTC", data=None, scheme="light"):
    """Use the real card host, isolate each board and intercept every request."""
    page = browser.new_page(locale="en-US", timezone_id=zone, color_scheme=scheme,
                            viewport={"width": 1360, "height": 980})
    page.set_default_timeout(6000)
    errors, remote = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def route_request(route):
        if urlsplit(route.request.url).hostname != urlsplit(ORIGIN).hostname:
            remote.append(route.request.url)
            return route.abort()
        return local_route(route, [])

    page.route("**/*", route_request)
    board = json.loads(layout(kinds))
    seed = {"hideWeatherVisible": "true", "preferredTheme": scheme}
    for tile in board["boards"][0]["tiles"]:
        if tile["type"] == "meeting":
            tile.update(width=2, height=2)
        if data and tile["type"] in data:
            seed["mynt.widget." + tile["id"]] = json.dumps(data[tile["type"]])
    seed["mynt.dashboard.v1"] = json.dumps(board)
    page.add_init_script("""
        if (!sessionStorage.seeded) {
            Object.assign(localStorage, %s);
            sessionStorage.seeded = "1";
        }
        window.writes = [];
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key.startsWith('mynt.widget.')) {
                if (window.blockWrites) throw new DOMException("Storage full", "QuotaExceededError");
                writes.push(key);
            }
            return original.call(this, key, value);
        };
    """ % json.dumps(seed))
    page.clock.install(time=NOW - timedelta(minutes=1))
    page.clock.pause_at(NOW)
    try:
        page.goto(ORIGIN + "/index.html")
        expect(page.locator("mynt-widget")).to_have_count(len(kinds))
        expect(page.locator("mynt-widget[aria-busy]")).to_have_count(0)
        yield page
        assert not errors, errors
        assert not remote, remote
    finally:
        page.close()


def stored(widget):
    return widget.evaluate("node => JSON.parse(localStorage.getItem('mynt.widget.' + node.dataset.id))")


def check_stopwatch(browser):
    with dashboard(browser, "stopwatch", "stopwatch") as page:
        watch = card(page, "stopwatch").first
        other = card(page, "stopwatch").last
        timer = watch.get_by_role("timer", name="Elapsed time")
        expect(timer).to_have_text("00:00.00")
        expect(button(watch, "Lap")).to_be_disabled()
        expect(button(watch, "Reset")).to_be_disabled()
        button(watch, "Start").press("Space")
        page.clock.run_for(1240)
        expect(timer).to_have_text("00:01.24")
        assert page.evaluate("writes.length") == 1
        button(watch, "Lap").press("Enter")
        page.clock.fast_forward(2160)
        button(watch, "Lap").click()
        rows = watch.get_by_role("region", name="Laps").locator("tbody tr")
        expect(rows.first.locator("th, td")).to_have_text(["2", "00:02.16", "00:03.40"])
        expect(rows.last.locator("th, td")).to_have_text(["1", "00:01.24", "00:01.24"])
        page.clock.fast_forward(600)
        button(watch, "Pause").press("Enter")
        page.clock.fast_forward(60000)
        expect(timer).to_have_text("00:04.00")
        expect(button(watch, "Lap")).to_be_disabled()
        assert page.evaluate("writes.length") == 4
        assert stored(watch)["laps"] == [1240, 3400]
        assert stored(other) is None
        page.reload()
        expect(timer).to_have_text("00:04.00")
        expect(rows).to_have_count(2)
        button(watch, "Resume").press("Enter")
        page.clock.fast_forward(3596120)
        expect(timer).to_have_text("1:00:00.12")
        assert page.evaluate("writes.length") == 1
        page.reload()
        expect(button(watch, "Pause")).to_be_enabled()
        expect(timer).to_have_text("1:00:00.12")
        page.clock.fast_forward(1230)
        expect(timer).to_have_text("1:00:01.35")
        assert not page.evaluate("writes.length")
        button(watch, "Lap").press("Enter")
        expect(rows.first.locator("td")).to_have_text(["59:57.95", "1:00:01.35"])
        button(watch, "Reset").press("Enter")
        expect(button(watch, "Start")).to_be_focused()
        expect(rows).to_have_count(0)
        expect(timer).to_have_text("00:00.00")
        expect(other.get_by_role("timer")).to_have_text("00:00.00")
        assert stored(watch) == {"elapsed": 0, "startedAt": None, "laps": []}


def check_meeting(browser):
    with dashboard(browser, "meeting") as page:
        planner = card(page, "meeting")
        date = planner.get_by_label("Local date", exact=True)
        time = planner.get_by_label("Local time", exact=True)
        slider = planner.get_by_role("slider", name="Meeting time")
        times = planner.locator(".zone time")
        zones = planner.get_by_role("combobox")
        overlap = planner.locator(".overlap button")
        expect(date).to_have_value("2024-02-29")
        expect(time).to_have_value("23:59")
        expect(times).to_have_text(["23:59", "23:59", "18:59"])
        expect(overlap).to_have_text("14:00 – 17:00")
        expect(planner.locator(".bar .common")).to_have_count(3)
        assert stored(planner) is None
        overlap.press("Enter")
        expect(times).to_have_text(["14:00", "14:00", "09:00"])
        expect(slider).to_have_value("840")
        expect(zones.first.locator('option[value="UTC"]')).to_have_count(1)
        expect(zones.first.locator('option[value="UTC"]')).to_be_disabled()
        expect(zones.first.locator('option[value="America/New_York"]')).to_be_disabled()
        zones.first.select_option("Asia/Tokyo")
        zones.last.select_option("Pacific/Honolulu")
        button(planner, "Now").press("Space")
        expect(times).to_have_text(["23:59", "08:59", "13:59"])
        expect(planner.locator(".delta:visible")).to_have_text("+1")
        expect(planner.locator(".when").nth(1)).to_contain_text("Fri, Mar 1")
        expect(overlap).to_be_disabled()
        expect(overlap).to_have_text("No overlap")
        expect(planner.locator(".bar .common")).to_have_count(0)
        slider.press("Home")
        slider.press("ArrowRight")
        expect(times).to_have_text(["00:01", "09:01", "14:01"])
        expect(planner.locator(".delta:visible")).to_have_text("−1")
        expect(planner.locator(".when").last).to_contain_text("Wed, Feb 28")
        date.fill("2025-01-01")
        time.fill("00:10")
        selection = stored(planner)
        assert selection["zones"] == ["Asia/Tokyo", "Pacific/Honolulu"]
        page.reload()
        expect(date).to_have_value("2025-01-01")
        expect(time).to_have_value("00:10")
        expect(times).to_have_text(["00:10", "09:10", "14:10"])
        expect(planner.locator(".when").last).to_contain_text("Tue, Dec 31")
        assert stored(planner) == selection
        # Drag previews are temporary. Only the committed selection writes.
        slider.evaluate("""node => {
            node.value = 720;
            node.dispatchEvent(new Event("input"));
        }""")
        expect(times).to_have_text(["12:00", "21:00", "02:00"])
        assert stored(planner) == selection
        slider.dispatch_event("change")
        assert stored(planner)["instant"] != selection["instant"]
        assert page.evaluate("writes.length") == 1


def check_dst(browser):
    with dashboard(browser, "meeting", zone="America/New_York") as page:
        planner = card(page, "meeting")
        date = planner.get_by_label("Local date", exact=True)
        time = planner.get_by_label("Local time", exact=True)
        slider = planner.get_by_role("slider")
        times = planner.locator(".zone time")
        zones = planner.get_by_role("combobox")
        zones.first.select_option("Europe/London")
        zones.last.select_option("UTC")
        date.fill("2024-03-10")
        expect(slider).to_have_attribute("max", "1379")
        time.fill("01:30")
        expect(times).to_have_text(["01:30", "06:30", "06:30"])
        previous = stored(planner)
        time.fill("02:30")
        expect(planner.get_by_role("status")).to_contain_text("skipped")
        assert stored(planner) == previous
        time.fill("03:30")
        expect(times).to_have_text(["03:30", "07:30", "07:30"])
        expect(slider).to_have_value("150")
        expect(planner.locator("[role=status]")).to_be_empty()
        expect(planner.locator(".overlap button")).to_have_text("09:00 – 13:00")
        date.fill("2024-03-31")
        expect(times).to_have_text(["03:30", "08:30", "07:30"])
        expect(planner.locator(".overlap button")).to_have_text("09:00 – 12:00")
        date.fill("2024-11-03")
        expect(slider).to_have_attribute("max", "1499")
        time.fill("01:30")
        expect(slider).to_have_value("90")
        expect(times).to_have_text(["01:30", "05:30", "05:30"])
        first = stored(planner)["instant"]
        slider.fill("150")
        expect(times).to_have_text(["01:30", "06:30", "06:30"])
        assert stored(planner)["instant"] == first + 3600000
        page.reload()
        expect(slider).to_have_value("150")
        expect(slider).to_have_attribute("aria-valuetext", "01:30 UTC−05:00")
        expect(times).to_have_text(["01:30", "06:30", "06:30"])


def check_offsets(browser):
    # The two engines return different primary identifiers for these aliases.
    data = {"meeting": {"zones": ["Asia/Katmandu", "Europe/London"]}}
    with dashboard(browser, "meeting", "meeting", data=data) as page:
        planner = card(page, "meeting").first
        second = card(page, "meeting").last
        time = planner.get_by_label("Local time", exact=True)
        expect(planner.locator(".overlap button")).to_have_text("09:00 – 11:15")
        expect(planner.locator(".city .sub").nth(1)).to_have_text("UTC+05:45")
        time.fill("11:15")
        expect(planner.locator("time")).to_have_text(["11:15", "17:00", "11:15"])
        expect(second.get_by_label("Local time", exact=True)).to_have_value("23:59")
        assert "instant" not in stored(second)

    # Lord Howe Island changes the offset by 30 minutes, not a full hour.
    with dashboard(browser, "meeting", zone="Australia/Lord_Howe") as page:
        planner = card(page, "meeting")
        planner.get_by_label("Local date", exact=True).fill("2024-10-06")
        expect(planner.get_by_role("slider")).to_have_attribute("max", "1409")
        planner.get_by_label("Local time", exact=True).fill("02:15")
        expect(planner.get_by_role("status")).to_contain_text("skipped")
        planner.get_by_label("Local time", exact=True).fill("02:30")
        expect(planner.get_by_role("slider")).to_have_value("120")


def check_storage(browser):
    data = {
        "stopwatch": {"elapsed": 1200, "startedAt": 9999999999999, "laps": [0, -1, 520, "bad", 100, 1300]},
        "meeting": {"instant": {"toString": "corrupt"}, "zones": ["UTC", "Unknown/Place"]},
    }
    with dashboard(browser, "stopwatch", "meeting", data=data) as page:
        watch, planner = card(page, "stopwatch"), card(page, "meeting")
        expect(watch.get_by_role("timer")).to_have_text("00:01.20")
        expect(watch.locator("tbody tr")).to_have_count(2)
        expect(planner.locator("time")).to_have_text(["23:59", "23:59", "18:59"])
        zone = planner.get_by_role("combobox").first
        page.evaluate("window.blockWrites = true")
        button(watch, "Resume").click()
        expect(watch.get_by_role("status")).to_contain_text("save")
        page.clock.fast_forward(60000)
        expect(watch.get_by_role("timer")).to_have_text("00:01.20")
        zone.select_option("Asia/Tokyo")
        expect(planner.get_by_role("status")).to_contain_text("save")
        expect(zone).to_have_value("Europe/London")
        planner.get_by_role("slider").press("Home")
        expect(planner.get_by_role("slider")).to_have_value("1439")
        assert not page.evaluate("writes.length")
        page.evaluate("window.blockWrites = false")
        button(watch, "Reset").click()
        zone.select_option("Asia/Tokyo")
        expect(planner.locator("[role=status]")).to_be_empty()
        expect(watch.locator("[role=status]")).to_be_empty()
        # A second tab's state is read without echoing another write.
        page.evaluate("""() => {
            const replace = (type, data) => {
                const node = document.querySelector('mynt-widget[data-type=' + type + ']');
                localStorage.setItem('mynt.widget.' + node.dataset.id, JSON.stringify(data));
            };
            replace('stopwatch', {elapsed: 2500, startedAt: Date.now(), laps: [2000]});
            replace('meeting', {instant: Date.now(), zones: ['Asia/Dubai', 'Europe/Paris']});
            writes.length = 0;
            window.dispatchEvent(new StorageEvent('storage'));
        }""")
        page.clock.fast_forward(1500)
        expect(watch.get_by_role("timer")).to_have_text("00:04.00")
        expect(zone).to_have_value("Asia/Dubai")
        assert not page.evaluate("writes.length")


def check_layout_and_cleanup(browser):
    with dashboard(browser, "meeting", "stopwatch", scheme="dark") as page:
        planner, watch = card(page, "meeting"), card(page, "stopwatch")
        page.emulate_media(reduced_motion="reduce")
        page.evaluate("document.fonts.ready")
        button(watch, "Start").press("Space")
        page.clock.fast_forward(3723456)
        expect(watch.get_by_role("timer")).to_have_text("1:02:03.45")
        for width, direction in ((600, "ltr"), (230, "ltr"), (188, "rtl")):
            report = page.locator("mynt-widget").evaluate_all("""(nodes, [width, dir]) => {
                document.documentElement.dir = dir;
                return nodes.map(node => {
                    node.style.width = width + "px";
                    return [node.scrollWidth - node.clientWidth, node.scrollHeight - node.clientHeight];
                });
            }""", [width, direction])
            assert all(x <= 1 and (width < 230 or y <= 1) for x, y in report), (width, report)
        for _ in range(8):
            page.clock.fast_forward(999)
            button(watch, "Lap").press("Enter")
        history = watch.get_by_role("region", name="Laps")
        history.press("End")
        assert history.evaluate("el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight > el.clientHeight")
        expect(planner.get_by_role("combobox")).to_have_count(2)
        # Keep references to the old nodes and exercise them after the host
        # aborts. A leaking tick or listener would still change these nodes.
        page.evaluate("""() => {
            const watch = document.querySelector('mynt-widget[data-type=stopwatch]');
            const planner = document.querySelector('mynt-widget[data-type=meeting]');
            window.oldTimer = watch.shadowRoot.querySelector('[role=timer]');
            window.oldSlider = planner.shadowRoot.querySelector('input[type=range]');
            window.oldTime = planner.shadowRoot.querySelector('time');
            window.oldText = [oldTimer.textContent, oldTime.textContent];
            window.writes.length = 0;
            watch.remove();
            planner.remove();
        }""")
        page.evaluate("""() => {
            oldSlider.value = 720;
            oldSlider.dispatchEvent(new Event("input"));
            oldSlider.dispatchEvent(new Event("change"));
            document.dispatchEvent(new Event("visibilitychange"));
            window.dispatchEvent(new StorageEvent("storage"));
        }""")
        page.clock.fast_forward(60000)
        assert page.evaluate("!writes.length && oldTimer.textContent === oldText[0] && oldTime.textContent === oldText[1]")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "firefox"))
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for name in ([args.browser] if args.browser else ["chromium", "firefox"]):
            engine = getattr(playwright, name).launch()
            try:
                for check in (check_stopwatch, check_meeting, check_dst, check_offsets, check_storage,
                              check_layout_and_cleanup):
                    check(engine)
                    print(name, check.__name__, "passed", flush=True)
            finally:
                engine.close()
