"""Offline, same-origin upgrades from a Git archive and clean installs in both engines."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, unquote, urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, ROOT, WEATHER


BASE = "b036d6a1786a0cb1027fe92b93ab47dc79016d3e"
ENTRY = ORIGIN + "/index.html"
DASHBOARD = "mynt.dashboard.v1"
TEST_DAY = datetime(2030, 4, 15, 12, tzinfo=timezone.utc)
COLOR = "#3579a1"
GREETING = "Café & thé <3"
SHORTCUT = "Study & plan"
LINK = "https://reading.test/articles?lang=fr&part=2"
TASK = "Read <draft> & review"
DONE = "Send résumé"
NOTE = "Upgrade note — 42"
# No direct network fallback, including during browser startup before routes attach.
PROXY = {"server": "http://127.0.0.1:9"}


def archive_base(folder):
    archive = folder / "baseline.zip"
    subprocess.run(["git", "archive", "--format=zip", f"--output={archive}", BASE],
                   cwd=ROOT, check=True)
    with ZipFile(archive) as files:
        files.extractall(folder / "baseline")
    return (folder / "baseline").resolve()


class Site:
    """The document origin stays fixed when the backing files change."""

    def __init__(self, context, root):
        self.root = root
        self.errors = []
        context.set_default_timeout(10000)
        context.on("weberror", lambda error: self.errors.append(str(error.error)))
        # Leave native extension URLs to the browser when testing a real package.
        context.route(re.compile(r"^https?://"), self.route)
        context.route_web_socket("**/*", lambda socket: socket.close())

    def route(self, route):
        url = urlsplit(route.request.url)
        if url.scheme == "https" and url.netloc == urlsplit(ORIGIN).netloc:
            path = (self.root / unquote(url.path.lstrip("/"))).resolve()
            if path.is_relative_to(self.root) and path.is_file():
                return route.fulfill(path=path)
            self.errors.append("Missing local file: " + url.path)
            return route.fulfill(status=404)
        # Accept only synthetic responses. Never forward a request or a query.
        cors = {"Access-Control-Allow-Origin": "*"}
        if url.hostname == "ipinfo.io":
            return route.fulfill(json={"loc": "1.234,5.678"}, headers=cors)
        if url.hostname == "api.weatherapi.com" and url.path.endswith("/forecast.json"):
            return route.fulfill(json=WEATHER, headers=cors)
        if url.hostname == "duckduckgo.com" and route.request.is_navigation_request():
            return route.fulfill(content_type="text/plain", body="Offline search result")
        return route.abort()

    def check(self):
        assert not self.errors, self.errors


def open_entry(page):
    response = page.goto(ENTRY)
    assert response.ok, f"{response.status} loading {ENTRY}"


def storage(page):
    return page.evaluate("Object.fromEntries(Object.entries(localStorage))")


def tasks(page):
    return page.evaluate("JSON.parse(localStorage.todoList || '{}')")


def palette(page):
    return page.evaluate("""() => {
        const style = getComputedStyle(document.documentElement);
        return ['bg-color', 'accentLightTint', 'darkColor', 'darkerColor', 'textColorDark', 'whitishColor']
            .map(name => style.getPropertyValue('--' + name + '-blue').trim().toLowerCase());
    }""")


def wallpaper(page):
    return page.evaluate("""async () => {
        const [blob, stamp, type] = await loadImageAndDetails();
        return [stamp, type, blob.type, Array.from(new Uint8Array(await blob.arrayBuffer()))];
    }""")


def classic(page):
    expect(page.locator("#menuButton")).to_be_visible()
    expect(page.locator("#menuBar #overviewPage #openBoards:not([hidden])")).to_have_count(1)
    expect(page.locator("#menuBar")).to_be_hidden()
    expect(page.locator("#boardDialog")).to_be_hidden()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator("body")).not_to_contain_class("mynt-dashboard")
    expect(page.locator("#widgetGrid")).to_be_hidden()
    expect(page.locator("#searchQ")).to_be_visible()
    expect(page.locator("mynt-widget")).to_have_count(0)


def add_task(page, title):
    page.locator("#todoInput").fill(title)
    page.locator("#todoAdd").click()
    expect(page.locator("#todoullist li").filter(has_text=title)).to_have_count(1)


def old_profile(page, root):
    # Exercise the actual legacy event handlers, including the hidden native
    # selector and the same shortcut action used by the bookmarks panel.
    expect(page.locator("#openBoards")).to_have_count(0)
    with page.expect_navigation():
        page.select_option("#languageSelector", "fr", force=True)
    expect(page.locator("html")).to_have_attribute("lang", "fr")
    page.locator("#userText").fill(GREETING)
    page.evaluate("""([color, name, url]) => {
        for (const id of ['hideWeatherCheckbox', 'shortcutsCheckbox', 'todoListCheckbox']) {
            const input = document.getElementById(id);
            if (!input.checked) input.click();
        }
        document.getElementById('darkThemed').click();
        const picker = document.getElementById('colorPicker');
        picker.value = color;
        picker.dispatchEvent(new Event('input', {bubbles: true}));
        document.getElementById('duck-dropdown').click();
        addNewShortcut(name, url);
    }""", [COLOR, SHORTCUT, LINK])
    page.locator("#todoListCont").click()
    add_task(page, TASK)
    add_task(page, DONE)
    page.locator("#todoullist li").first.locator(".todopinbtn").dispatch_event("click")
    page.locator("#todoullist li").last.dispatch_event("click")
    image = root / "favicon/icon128.png"
    page.locator("#shortcutList .iconFileInput").last.set_input_files(image)
    page.wait_for_function("""() => {
        const index = Number(localStorage.shortcutAmount) - 1;
        return localStorage['shortcutIcon' + index]?.startsWith('data:image/png');
    }""")
    page.locator("#imageUpload").set_input_files(image)
    expect(page.locator("body")).to_have_attribute("data-bg", "wallpaper")
    page.reload()
    expect(page.locator("body")).to_have_attribute("data-bg", "wallpaper")
    state = storage(page)
    assert state["selectedLanguage"] == "fr" and "selectedLanguageMode" not in state
    assert state["customThemeColor"] == COLOR and state["preferredTheme"] == "dark"
    assert state["selectedSearchEngine-search-with"] == "engine2"
    assert state["userText"] == GREETING and state["hideWeatherVisible"] == "true"
    assert state["todoLastUpdateDate"] == page.evaluate("new Date().toLocaleDateString()")
    assert list(tasks(page).values()) == [
        {"title": TASK, "status": "pending", "pinned": True},
        {"title": DONE, "status": "completed", "pinned": False},
    ]
    expect(page.locator("#shortcutsContainer a").filter(has_text=SHORTCUT)).to_have_attribute("href", LINK)
    colors = palette(page)
    assert colors[2] == COLOR
    upload = wallpaper(page)
    assert upload[0] and upload[1:3] == ["upload", "image/png"] and bytes(upload[3]) == image.read_bytes()
    return state, tasks(page), colors, upload


def check_preferences(page, before, colors, upload):
    state = storage(page)
    keys = ["customThemeColor", "preferredTheme", "selectedLanguage", "userText",
            "hideWeatherVisible", "activeSearchMode", "selectedSearchEngine-search-with",
            "todoListCheckboxState", "todoListDisplayStatus"]
    keys.extend(key for key in before if key.startswith("shortcut"))
    for key in keys:
        assert state.get(key) == before[key], f"Upgrade changed the saved {key} preference"
    assert state["selectedLanguageMode"] == "manual"
    assert state["todoLastUpdateDate"] == TEST_DAY.date().isoformat()
    expect(page.locator("#languageSelector")).to_have_value("fr")
    expect(page.locator("html")).to_have_attribute("lang", "fr")
    placeholder = page.evaluate("translations.fr.searchPlaceholder")
    expect(page.locator("#searchQ")).to_have_attribute("placeholder", placeholder)
    expect(page.locator("#userText")).to_have_text(GREETING)
    expect(page.locator("#hideWeatherCheckbox")).to_be_checked()
    expect(page.locator("#themeSegment")).to_have_attribute("data-active", "dark")
    expect(page.locator("#darkThemed")).to_have_attribute("aria-pressed", "true")
    assert palette(page) == colors, (palette(page), colors)
    expect(page.locator('input[name="search-engine"][value="engine2"]')).to_be_checked()
    link = page.locator("#shortcutsContainer a").filter(has_text=SHORTCUT)
    expect(link).to_be_visible()
    expect(link).to_have_attribute("href", LINK)
    expect(link.locator("img")).to_have_js_property("naturalWidth", 128)
    page.wait_for_function("document.getElementById('bg-img').naturalWidth > 0")
    expect(page.locator("body")).to_have_attribute("data-bg", "wallpaper")
    assert wallpaper(page) == upload, "Uploaded wallpaper or its original metadata changed"


def open_boards(page):
    page.locator("#menuButton").click()
    page.locator("#menuBar #overviewPage #openBoards").click()
    expect(page.locator("#boardDialog")).to_be_visible()
    expect(page.locator("#menuBar")).to_be_hidden()


def dashboard(page, task):
    open_boards(page)
    page.get_by_role("button", name="Productivity", exact=True).click()
    page.get_by_role("button", name="Créer un tableau de bord", exact=True).click()
    expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
    expect(page.locator("#boardDialog")).to_be_hidden()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator("mynt-widget")).to_have_count(4)
    today = page.locator('mynt-widget[data-type="today"]')
    check = today.get_by_role("checkbox", name=task, exact=True)
    expect(check).not_to_be_checked()
    check.click()
    expect(page.locator("#todoullist li").filter(has_text=task).locator('[role="checkbox"]')).to_be_checked()
    note = page.locator('mynt-widget[data-type="notes"] textarea')
    note.fill(NOTE)
    page.reload()
    expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(note).to_have_value(NOTE)
    open_boards(page)
    page.get_by_role("button", name="Classic", exact=True).click()
    classic(page)


def check_upgrade(page, profile):
    before, saved, colors, upload = profile
    classic(page)
    assert DASHBOARD not in storage(page)
    check_preferences(page, before, colors, upload)
    assert tasks(page) == saved, "The upgrade changed task IDs, titles, pins or completion"
    page.locator("#todoListCont").click()
    rows = page.locator("#todoullist li")
    expect(rows.filter(has_text=TASK).locator(".todopinbtn")).to_have_attribute("aria-pressed", "true")
    expect(rows.filter(has_text=DONE).locator('[role="checkbox"]')).to_be_checked()
    page.locator("#todoListCont").click()
    dashboard(page, TASK)
    pinned = next(task for task in saved.values() if task["title"] == TASK)
    pinned["status"] = "completed"
    assert tasks(page) == saved
    page.reload()
    classic(page)
    check_preferences(page, before, colors, upload)
    assert tasks(page) == saved
    # Submit through the real search box and inspect the intercepted navigation.
    query = "café & tea + 42"
    page.locator("#searchQ").fill(query)
    with page.expect_navigation():
        page.locator("#searchQ").press("Enter")
    url = urlsplit(page.url)
    assert (url.scheme, url.netloc, url.path, parse_qs(url.query)) == (
        "https", "duckduckgo.com", "/", {"q": [query]}), page.url
    expect(page.locator("body")).to_have_text("Offline search result")


def check_fresh(page):
    classic(page)
    state = storage(page)
    assert state["selectedLanguageMode"] == "system" and state["selectedLanguage"] == "fr"
    assert not tasks(page)
    assert not {"userText", "customThemeColor", "shortcutAmount", "hasWallpaper", DASHBOARD} & state.keys()
    expect(page.locator("#languageSelector")).to_have_value("system")
    expect(page.locator("html")).to_have_attribute("lang", "fr")
    page.locator("#todoListCheckbox").evaluate("input => input.click()")
    page.locator("#todoListCont").click()
    add_task(page, "Fresh task")
    page.locator("#todoListCont").click()
    dashboard(page, "Fresh task")
    page.reload()
    classic(page)
    assert list(tasks(page).values()) == [{"title": "Fresh task", "status": "completed", "pinned": False}]


def check_https(browser, baseline, current):
    for scenario, root, locale in [("upgrade", baseline, "en-US"), ("fresh", current, "fr-FR")]:
        with browser.new_context(locale=locale, timezone_id="UTC", service_workers="block") as context:
            site = Site(context, root)
            page = context.new_page()
            # Use a moving clock on one local day. Date.now() supplies legacy task IDs.
            page.clock.install(time=TEST_DAY)
            open_entry(page)
            if scenario == "upgrade":
                profile = old_profile(page, baseline)
                site.check()
                page.close()
                site.root = current
                page = context.new_page()
                open_entry(page)
                check_upgrade(page, profile)
            else:
                check_fresh(page)
            site.check()
            print(browser.browser_type.name, browser.version, scenario, "passed", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox"], action="append")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="mynt-upgrade-") as temp, sync_playwright() as playwright:
        baseline = archive_base(Path(temp))
        for engine in args.browser or ["chromium", "firefox"]:
            with getattr(playwright, engine).launch(proxy=PROXY) as browser:
                check_https(browser, baseline, ROOT)


if __name__ == "__main__":
    main()
