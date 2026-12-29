"""Offline checks for the production Breathing and Water tracker cards."""
import argparse
from datetime import datetime, timedelta
import json

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route
from time_weather import button, card, dashboard, layout


def stored(widget):
    return widget.evaluate("host => JSON.parse(localStorage.getItem('mynt.widget.' + host.dataset.id))")


def check_breathing(browser):
    with dashboard(browser, "breathing", "breathing") as (page, queries):
        first = card(page, "breathing").first
        second = card(page, "breathing").last
        length = first.get_by_label("Session duration")
        timer = first.get_by_role("timer", name="Time remaining")
        cue = first.get_by_role("status")
        expect(timer).to_have_text("1:00")
        length.select_option("2")
        expect(timer).to_have_text("2:00")
        expect(second.get_by_role("timer")).to_have_text("1:00")
        page.reload()
        expect(length).to_have_value("2")
        expect(button(first, "Start")).to_be_visible()
        length.select_option("1")
        button(first, "Start").press("Enter")
        expect(cue).to_have_text("Inhale")
        expect(length).to_be_hidden()
        button(first, "Pause").press("Space")
        expect(cue).to_have_text("Paused")
        button(first, "Resume").press("Enter")
        page.clock.fast_forward(3999)
        expect(cue).to_have_text("Inhale")
        page.clock.fast_forward(1)
        expect(cue).to_have_text("Exhale")
        expect(timer).to_have_text("0:56")
        page.clock.fast_forward(1250)
        button(first, "Pause").press("Enter")
        page.clock.fast_forward(65000)
        expect(cue).to_have_text("Paused")
        expect(timer).to_have_text("0:55")
        button(first, "Resume").press("Enter")
        page.clock.fast_forward(4750)
        expect(cue).to_have_text("Inhale")
        expect(timer).to_have_text("0:50")
        page.clock.fast_forward(50000)
        expect(cue).to_have_text("Done")
        expect(timer).to_have_text("0:00")
        expect(length).to_be_visible()
        button(first, "Start").press("Enter")
        page.clock.fast_forward(4000)
        button(first, "Reset").press("Enter")
        expect(button(first, "Start")).to_be_focused()
        expect(timer).to_have_text("1:00")
        expect(cue).to_be_empty()
        expect(second.get_by_role("status")).to_be_empty()
        assert not queries


def check_water(browser):
    with dashboard(browser, "water", "water") as (page, queries):
        first, other = card(page, "water").first, card(page, "water").last
        goal = first.get_by_label("Daily goal")
        value = first.locator("bdi")
        add, undo = button(first, "Add glass"), button(first, "Undo")
        expect(goal).to_have_value("8")
        expect(undo).to_be_disabled()
        expect(value).to_have_text("0 / 8")
        add.press("Space")
        goal.select_option("2")
        expect(value).to_have_text("1 / 2")
        expect(first.locator(".marks .filled")).to_have_count(1)
        expect(first.locator(".glass .check")).to_be_hidden()
        add.press("Enter")
        expect(first.locator(".glass .check")).to_be_visible()
        add.click()
        expect(value).to_have_text("3 / 2")
        page.reload()
        expect(value).to_have_text("3 / 2")
        expect(other.locator("bdi")).to_have_text("0 / 8")
        expect(goal).to_have_value("2")
        undo.press("Enter")
        undo.press("Space")
        expect(value).to_have_text("1 / 2")
        expect(first.locator(".glass .check")).to_be_hidden()
        assert stored(first) == {"goal": 2, "count": 1, "day": "2024-02-29"}
        assert stored(other) is None

        undo.press("Enter")
        expect(undo).to_be_disabled()
        expect(add).to_be_focused()
        expect(value).to_have_text("0 / 2")
        assert not queries


def check_rollover(browser):
    # A local midnight that differs from the UTC date, followed by a 23-hour day.
    context = browser.new_context(locale="en-US", timezone_id="America/New_York")
    page = context.new_page()
    queries, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    context.route("**/*", lambda route: local_route(route, queries))
    seed = {"hideWeatherVisible": "true", "mynt.dashboard.v1": layout(["water"])}
    page.add_init_script("Object.assign(localStorage, %s)" % json.dumps(seed))
    now = datetime.fromisoformat("2024-03-10T04:59:55+00:00")
    page.clock.install(time=now - timedelta(minutes=1))
    page.clock.pause_at(now)
    try:
        page.goto(ORIGIN + "/index.html")
        water = card(page, "water")
        value = water.locator("bdi")
        water.get_by_label("Daily goal").select_option("6")
        button(water, "Add glass").click()
        assert stored(water)["day"] == "2024-03-09"
        # Two tabs share a board. Neither should need to reload to see edits.
        tab = context.new_page()
        tab.on("pageerror", lambda error: errors.append(str(error)))
        tab.goto(ORIGIN + "/index.html")
        peer = card(tab, "water")
        button(peer, "Add glass").click()
        expect(value).to_have_text("2 / 6")
        button(water, "Undo").click()
        expect(peer.locator("bdi")).to_have_text("1 / 6")
        tab.close()
        page.clock.fast_forward(5000)
        expect(value).to_have_text("0 / 6")
        expect(button(water, "Undo")).to_be_disabled()
        button(water, "Add glass").click()
        assert stored(water)["day"] == "2024-03-10"
        page.clock.fast_forward(23 * 3600000 - 1)
        expect(value).to_have_text("1 / 6")
        page.clock.fast_forward(1)
        expect(value).to_have_text("0 / 6")
        button(water, "Add glass").click()
        # Simulate waking up after midnight before the scheduled timeout ran.
        page.clock.set_system_time(now + timedelta(days=3))
        button(water, "Add glass").click()
        assert stored(water) == {"goal": 6, "day": "2024-03-13", "count": 1}
        assert not errors and not queries, (errors, queries)
    finally:
        context.close()


def check_storage(browser):
    with dashboard(browser, "water", "breathing") as (page, queries):
        water, breathing = card(page, "water"), card(page, "breathing")
        water.evaluate("""host => {
            localStorage.setItem('mynt.widget.' + host.dataset.id,
                JSON.stringify({day: '2024-02-29', goal: 0, count: -2}));
        }""")
        page.reload()
        expect(water.locator("bdi")).to_have_text("0 / 8")
        button(water, "Add glass").click()
        before = stored(water)
        page.evaluate("""() => {
            const set = Storage.prototype.setItem;
            Storage.prototype.setItem = function(key, value) {
                if (key.startsWith("mynt.widget.")) throw new Error("Quota");
                set.call(this, key, value);
            };
            window.restoreStorage = () => { Storage.prototype.setItem = set; };
        }""")
        button(water, "Add glass").click()
        expect(water.get_by_role("alert")).to_be_visible()
        water.get_by_label("Daily goal").select_option("12")
        expect(water.get_by_label("Daily goal")).to_have_value("8")
        expect(water.locator("bdi")).to_have_text("1 / 8")
        assert stored(water) == before
        breathing.get_by_label("Session duration").select_option("3")
        expect(breathing.get_by_role("alert")).to_be_visible()
        page.evaluate("restoreStorage()")
        button(water, "Undo").click()
        expect(water.get_by_role("alert")).to_be_hidden()
        expect(water.locator("bdi")).to_have_text("0 / 8")
        assert not queries


def check_motion_and_layout(browser):
    with dashboard(browser, "water", "breathing", settings={"preferredTheme": "light"}) as (page, queries):
        water, breathing = card(page, "water"), card(page, "breathing")
        button(breathing, "Start").click()
        flower = breathing.locator(".flower")
        has_motion = "svg => svg.getAnimations({subtree: true}).length > 0"
        assert flower.evaluate(has_motion)
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_function("""() => !document.querySelector('mynt-widget[data-type=breathing]')
            .shadowRoot.querySelector('.flower').getAnimations({subtree: true}).length""")
        page.clock.fast_forward(4000)
        expect(breathing.get_by_role("status")).to_have_text("Exhale")
        expect(breathing.locator(".beats i")).to_have_count(6)
        water.get_by_label("Daily goal").select_option("24")
        button(water, "Add glass").press("Enter")
        assert not water.locator(".liquid").evaluate(has_motion)
        page.evaluate("document.fonts.ready")
        for width, direction in ((500, "ltr"), (232, "ltr"), (188, "rtl")):
            overflow = page.locator("mynt-widget").evaluate_all("""(hosts, [width, dir]) => {
                document.documentElement.dir = dir;
                for (const host of hosts) {
                    host.style.width = width + 'px';
                    host.style.height = '250px';
                }
                return hosts.map(host => [host.scrollWidth - host.clientWidth, host.scrollHeight - host.clientHeight]);
            }""", [width, direction])
            assert all(x <= 1 and y <= 1 for x, y in overflow), (width, overflow)
        assert not queries


def check_disconnect(browser):
    with dashboard(browser, "breathing", "water") as (page, queries):
        # Reschedule both cards' timers in a narrow window, then exercise the
        # production host's asynchronous disconnect and abort path.
        report = page.evaluate("""async () => {
            const [breathing, water] = document.querySelectorAll('mynt-widget');
            const start = breathing.shadowRoot.querySelector('.toggle');
            const add = water.shadowRoot.querySelector('.add');
            const key = 'mynt.widget.' + water.dataset.id;
            const timers = new Set();
            const schedule = window.setTimeout, cancel = window.clearTimeout;
            window.setTimeout = (...args) => {
                const id = schedule(...args);
                timers.add(id);
                return id;
            };
            window.clearTimeout = id => { timers.delete(id); cancel(id); };
            try {
                start.click();
                dispatchEvent(new StorageEvent('storage', {key}));
                const running = timers.size;
                const animations = breathing.shadowRoot.querySelector('.flower').getAnimations({subtree: true});
                breathing.remove();
                water.remove();
                await Promise.resolve();
                start.click();
                add.click();
                dispatchEvent(new StorageEvent('storage', {key}));
                return [running, timers.size, animations.every(a => a.playState === 'idle'), localStorage.getItem(key)];
            } finally {
                window.setTimeout = schedule;
                window.clearTimeout = cancel;
            }
        }""")
        assert report == [2, 0, True, None], report
        assert not queries


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "firefox"))
    args = parser.parse_args()
    with sync_playwright() as pw:
        for engine in ([args.browser] if args.browser else ["chromium", "firefox"]):
            with getattr(pw, engine).launch() as browser:
                for check in (check_breathing, check_water, check_rollover, check_storage,
                              check_motion_and_layout, check_disconnect):
                    check(browser)
                    print(engine, check.__name__, "passed", flush=True)
