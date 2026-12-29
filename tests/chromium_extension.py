"""Exercise the unpacked Chromium extension in a temporary profile, with remote traffic mocked."""
from pathlib import Path
from shutil import copy2, copytree, ignore_patterns
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def stage_extension(dest):
    for directory in ("scripts", "dashboard", "widgets", "svgs", "fonts", "images", "favicon", "locales", "_locales"):
        copytree(ROOT / directory, dest / directory, ignore=ignore_patterns("*.md"))
    for name in ("manifest.json", "index.html", "style.css", "docs/whats-new.html", "docs/feedback.html"):
        (dest / name).parent.mkdir(exist_ok=True)
        copy2(ROOT / name, dest / name)


def check_extension(context):
    errors, requests = [], []

    def offline(route):
        if urlsplit(route.request.url).hostname == "picsum.photos":
            requests.append(route.request.frame.page)
            route.fulfill(path=ROOT / "favicon/icon128.png", headers={"Access-Control-Allow-Origin": "*"})
        else:
            route.abort()

    context.route("http://**/*", offline)
    context.route("https://**/*", offline)
    worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
    assert worker.url.endswith("/scripts/background.js")
    base = worker.url.removesuffix("/scripts/background.js")
    commands = worker.evaluate("chrome.commands.getAll()")
    assert any(command["name"] == "random-wallpaper" for command in commands)
    assert sum(bool(command.get("shortcut")) for command in commands) <= 4

    first, active = context.new_page(), context.new_page()
    for tab in (first, active):
        tab.on("pageerror", lambda exc: errors.append(str(exc)))
    first.goto(base + "/index.html")
    expect(first.locator("#classicWidgets .classic-widget:visible")).to_have_count(3)
    first.locator("#classicTimerToggle").click()
    expect(first.locator("#classicTimerToggle")).to_have_class("running")
    first.locator("#classicWidgets [data-type=notes] button").click()
    expect(first.locator("#classicWidgetDialog textarea")).to_be_editable()
    first.keyboard.press("Escape")
    expect(first.locator("#classicWidgetDialog")).to_be_hidden()
    first.evaluate("""Object.assign(localStorage, {
        hideWeatherVisible: "true", selectedLanguage: "fr", selectedLanguageMode: "manual"
    })""")
    first.reload()
    for button in ("menuButton", "themeButton", "generatePalette", "saveCustomTheme"):
        first.locator("#" + button).click()
    first.reload()
    assert first.evaluate("localStorage.selectedTheme === 'customTheme' && !!ThemeHelpers.readTheme().palette")

    active.goto("chrome://newtab/")
    expect(active.locator("#menuButton")).to_be_visible()
    assert active.url == base + "/index.html"
    assert active.evaluate("currentLanguage") == "fr"
    active.bring_to_front()
    tab_id = worker.evaluate("async () => (await chrome.tabs.query({active:true, lastFocusedWindow:true}))[0].id")
    assert active.evaluate("async () => (await chrome.tabs.getCurrent()).id") == tab_id

    # The command has no default Chromium key. Send its normal background message
    # through the real extension runtime and observe both tabs.
    worker.evaluate("""tabId => {
        chrome.runtime.sendMessage({action: "random-wallpaper", tabId}, () => void chrome.runtime.lastError);
    }""", tab_id)
    # setBackground replaces the image node after decode. Re-resolve it while waiting.
    expect(active.locator("#bg-img")).to_have_js_property("naturalWidth", 128)
    assert requests == [active]
    expect(first.locator("#bg-img")).to_have_js_property("naturalWidth", 0)

    # Check the packaged module graph under extension CSP, including a second
    # tab receiving the new layout through the extension's own storage.
    active.locator("#menuButton").click()
    active.locator("#menuBar #overviewPage #openBoards").click()
    expect(active.locator("#menuBar")).to_be_hidden()
    active.locator(".board-template").nth(2).click()
    active.locator("#boardDialog .board-primary").click()
    for tab in (first, active):
        expect(tab.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
        expect(tab.locator("#classicWidgets")).to_be_hidden()
        expect(tab.locator("#menuButton")).to_be_visible()
        expect(tab.locator("#menuBar")).to_be_hidden()
        expect(tab.locator("#boardDialog")).to_be_hidden()
        expect(tab.locator("#boardBar")).to_be_hidden()
        expect(tab.locator("#menuBar #overviewPage #openBoards:not([hidden])")).to_have_count(1)
        expect(tab.locator("mynt-widget")).to_have_count(4)
        expect(tab.locator('mynt-widget[data-type="notes"] textarea')).to_be_visible()
        expect(tab.locator('mynt-widget[data-type="today"] input').first).to_be_visible()

    for page in ("index.html", "docs/whats-new.html"):
        active.goto(base + "/" + page)
        link = active.locator("a[href$='feedback.html']").first
        assert link.evaluate("a => a.href") == base + "/docs/feedback.html"
    active.goto(base + "/docs/feedback.html")
    expect(active.locator("h1")).to_be_visible()
    assert not errors, errors


if __name__ == "__main__":
    with TemporaryDirectory(prefix="mynt-chromium-") as temp, sync_playwright() as playwright:
        extension = Path(temp) / "extension"
        stage_extension(extension)
        browser = playwright.chromium.launch_persistent_context(
            str(Path(temp) / "profile"), channel="chromium", headless=True, locale="en-US",
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}",
                  "--disable-background-networking", "--no-first-run"],
        )
        try:
            browser.set_default_timeout(10000)
            check_extension(browser)
            print("Chromium extension, new-tab override, palette, active-tab wallpaper and feedback passed")
        finally:
            browser.close()
