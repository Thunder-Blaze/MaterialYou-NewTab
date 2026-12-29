"""Offline Discover packs checks. Run with python tests/community.py."""
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from browser_smoke import local_route, open_page, ORIGIN


FILE = "https://packs.example.org/one.mynt.json"
PAGE = """<!doctype html>
<html lang="en"><meta charset="utf-8">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/dashboard/dashboard.css">
<dialog id="boardDialog" class="board-ui" aria-labelledby="boardTitle"></dialog>
</html>"""
HARNESS = """async () => {
    const {showCommunity, curatedPacks} = await import("/dashboard/community.js");
    const {packView} = await import("/dashboard/gallery.js");
    const {show} = await import("/dashboard/ui.js");
    window.packs = curatedPacks();
    window.previews = [];
    window.calls = [];
    const original = window.fetch;
    window.fetch = (url, options) => {
        const request = new Request(url, options);
        calls.push(request);
        // Simulate a late response from a transport ignoring cancellation.
        if (window.hold) return new Promise(resolve => {
            window.finish = () => resolve(new Response(JSON.stringify(packs[0].pack)));
        });
        return original(request);
    };
    window.browse = () => showCommunity({
        onBack: () => show("Dashboards"),
        onPreview(pack) {
            previews.push(pack);
            packView(pack, browse, []);
        }
    });
    browse();
}"""


class Gallery:
    def __init__(self, browser):
        self.page = browser.new_page(viewport={"width": 1280, "height": 830})
        self.page.set_default_timeout(5000)
        self.errors, self.requests, self.widgets = [], [], []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("**/*", self.route)
        self.page.goto(ORIGIN)
        self.page.evaluate(HARNESS)
        self.page.wait_for_function("document.getElementById('community-style')?.sheet")
        self.address = self.page.get_by_label("Pack URL")
        self.message = self.page.locator(".community-message")
        self.title = self.page.locator("#boardTitle")

    def route(self, route):
        url = route.request.url
        if url == ORIGIN + "/":
            return route.fulfill(body=PAGE, content_type="text/html")
        if url.startswith(ORIGIN + "/"):
            if "/widgets/" in url:
                self.widgets.append(url)
            return local_route(route, [])
        self.requests.append((url, route.request.all_headers()))
        if url != FILE:
            return route.abort()
        return route.fulfill(**self.reply)

    def button(self, label):
        return self.page.get_by_role("button", name=label, exact=True)

    def fits(self):
        assert self.page.locator("#boardDialog").evaluate("d => d.scrollWidth <= d.clientWidth")

    def close(self):
        assert not self.errors and not self.widgets, (self.errors, self.widgets)
        assert self.page.evaluate("localStorage.length") == 0
        self.page.close()


def check_collection(f):
    page = f.page
    entries = page.evaluate("packs")
    expect(f.title).to_have_text("Discover packs")
    cards = page.locator(".community-card:visible")
    expect(cards).to_have_count(len(entries))
    f.fits()
    for category in ["Study", "Work", "Wellbeing", "Coding", "Reading", "All"]:
        control = f.button(category)
        control.click()
        expect(control).to_have_attribute("aria-pressed", "true")
        names = [e["pack"]["name"] for e in entries if category in ("All", e["category"])]
        expect(cards.locator("h3")).to_have_text(names)
    assert not page.locator("mynt-widget, img, iframe, object").count()
    for i, entry in enumerate(entries):
        pack = entry["pack"]
        card = cards.nth(i)
        assert card.locator(".community-search").count() == int(pack["search"])
        assert card.locator(".community-shortcuts").count() == int(pack["shortcuts"])
        spans = card.locator(".community-tile").evaluate_all(
            "cells => cells.map(c => [c.style.gridColumn, c.style.gridRow])")
        assert spans == [["span " + str(t["width"]), "span " + str(t["height"])] for t in pack["tiles"]]
        f.button("Preview " + pack["name"]).click()
        expect(f.title).to_have_text(pack["name"])
        assert page.evaluate("previews.at(-1)") == pack
        f.button("Back").click()
    with page.expect_download() as event:
        f.button("Download " + entries[0]["pack"]["name"]).click()
    assert event.value.suggested_filename.endswith(".skylight.json")
    assert json.loads(Path(event.value.path()).read_bytes()) == entries[0]["pack"]
    expect(page.locator("#community-style")).to_have_count(1)
    assert not f.requests and not page.evaluate("calls.length")
    f.button("Back").click()
    expect(f.title).to_have_text("Dashboards")


def check_link(f):
    page = f.page
    page.set_viewport_size({"width": 320, "height": 710})
    page.evaluate("document.documentElement.dir = 'rtl'")
    expect(page.locator(".community-count")).to_have_css("direction", "ltr")
    expect(page.locator(".community-layout").first).to_have_css("direction", "rtl")
    f.fits()
    f.button("Import from URL").click()
    expect(f.address).to_be_focused()
    fetch = f.button("Fetch preview")
    for value in ["http://packs.example.org/file.json", "https://127.0.0.1/x.json", FILE + "?key=123"]:
        f.address.fill(value)
        expect(fetch).to_be_disabled()
    f.address.fill("https://packs.example.org/" + "a" * 300 + ".json")
    f.fits()
    f.address.fill(FILE)
    dest = page.locator(".community-destination bdi")
    expect(dest).to_have_text(FILE)
    expect(dest).to_have_attribute("dir", "ltr")
    assert not f.requests and not page.evaluate("calls.length")
    # A changed value without a corresponding input event must be reviewed again.
    f.address.evaluate("el => el.value = 'https://other.example.org/two.json'")
    fetch.click()
    expect(dest).to_have_text("https://other.example.org/two.json")
    assert not page.evaluate("calls.length")
    f.address.fill(FILE)
    page.context.add_cookies([{"name": "session", "value": "private", "url": FILE, "sameSite": "None", "secure": True}])
    pack = page.evaluate("packs[0].pack")
    pack["name"] = '<img src="https://bad.example.org/a">'
    pack["tiles"][-1]["entries"][0][1] = "<script>alert(1)</script>"
    f.reply = dict(json=pack, headers={"Access-Control-Allow-Origin": "*"})
    fetch.click()
    expect(f.title).to_have_text(pack["name"])
    expect(page.locator(".board-details")).to_contain_text("<script>alert(1)</script>")
    assert not page.locator("img, script, mynt-widget").count()
    assert page.evaluate("previews") == [pack]
    assert len(f.requests) == 1
    url, headers = f.requests[0]
    assert url == FILE and "cookie" not in headers and "referer" not in headers
    assert page.evaluate("""calls.length === 1 && calls[0].credentials === "omit" &&
        calls[0].mode === "cors" && calls[0].redirect === "error" && calls[0].cache === "no-store" """)


def check_recovery(f):
    f.button("Import from URL").click()
    f.address.fill(FILE)
    cors = {"Access-Control-Allow-Origin": "*"}
    for reply, text in [
        (dict(body="{}", headers={"Access-Control-Allow-Origin": "https://other.example.org"}), "CORS"),
        (dict(status=302, headers={**cors, "Location": "https://other.example.org/two.json"}), "CORS"),
        (dict(status=404, headers=cors), "HTTP 404"),
        (dict(body="x" * 65537, headers=cors), "64 KB"),
        (dict(body='{"module":"evil.js"}', headers=cors), "valid Skylight"),
    ]:
        f.reply = reply
        f.button("Fetch preview").click()
        expect(f.message).to_contain_text(text)
        expect(f.address).to_be_enabled()
        expect(f.title).to_have_text("Discover packs")
    assert [url for url, _ in f.requests] == [FILE] * 5
    assert not f.page.evaluate("previews.length")


def check_cancellation(f):
    page = f.page
    page.evaluate("window.hold = true")
    for action in ["Cancel", "Back", "Close"]:
        f.button("Import from URL").click()
        f.address.fill(FILE)
        f.button("Fetch preview").click()
        expect(f.address).to_be_disabled()
        f.button(action).click()
        page.wait_for_function("calls.at(-1).signal.aborted")
        page.evaluate("finish()")
        page.evaluate("browse()")
        expect(f.title).to_have_text("Discover packs")
        assert not page.evaluate("previews.length")


def check_install(browser):
    """Exercise the actual launcher, preview callback and library commit."""
    page, queries, errors = open_page(browser)
    requests = []
    page.on("request", lambda req: requests.append(req.url) if "/widgets/" in req.url else None)

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    page.locator("#menuButton").click()
    click("Widgets and dashboards")
    expect(page.locator("#menuBar")).to_be_hidden()
    click("Discover packs")
    click("Study")
    click("Preview Exam sprint")
    expect(page.locator("#boardTitle")).to_have_text("Exam sprint")
    click("Back")
    expect(page.locator("#boardTitle")).to_have_text("Discover packs")
    expect(page.get_by_role("button", name="Study", exact=True)).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name="Preview Exam sprint", exact=True)).to_be_focused()
    pack = page.evaluate("""async () => (await import('./dashboard/community.js')).curatedPacks()[0].pack""")
    pack["name"] = "Shared study plan"
    page.route(FILE, lambda route: route.fulfill(json=pack, headers={"Access-Control-Allow-Origin": "*"}))
    click("Import from URL")
    page.get_by_label("Pack URL").fill(FILE)
    click("Fetch preview")
    expect(page.locator("#boardTitle")).to_have_text(pack["name"])
    assert page.evaluate("localStorage.getItem('mynt.dashboard.v1')") is None
    click("Install in library")
    expect(page.locator("#boardTitle")).to_have_text("Dashboards")
    assert page.evaluate("JSON.parse(localStorage['mynt.dashboard.v1'])") == {
        "active": None, "boards": [], "library": [pack]
    }
    assert not requests and not queries and not errors, (requests, queries, errors)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for engine in (p.chromium, p.firefox):
            browser = engine.launch()
            try:
                for check in (check_collection, check_link, check_recovery, check_cancellation):
                    fixture = Gallery(browser)
                    check(fixture)
                    fixture.close()
                    print(engine.name, check.__name__, "passed", flush=True)
                check_install(browser)
                print(engine.name, "check_install passed", flush=True)
            finally:
                browser.close()
