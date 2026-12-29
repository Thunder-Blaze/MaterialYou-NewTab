"""Exercise the built demo at a non-root URL without extension APIs or live services."""
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, ROOT

DEMO = (ROOT / "dist/demo").resolve()
BASE = "/Skylight/"


def check_demo(browser):
    missing = []
    errors = []

    def serve(route):
        url = urlsplit(route.request.url)
        if url.hostname != "mynt.test":
            return route.abort()
        if url.path.startswith(BASE):
            file = (DEMO / unquote(url.path[len(BASE):])).resolve()
            if file.is_relative_to(DEMO) and file.is_file():
                return route.fulfill(path=file)
        missing.append(url.path)
        route.fulfill(status=404)

    context = browser.new_context(locale="en-US", viewport={"width": 1360, "height": 860})
    context.route("**/*", serve)
    context.on("weberror", lambda error: errors.append(str(error.error)))
    context.add_init_script("""if (location.hostname === 'mynt.test') {
        localStorage.hideWeatherVisible = 'true';
        localStorage.selectedLanguage = 'en';
    }""")
    page = context.new_page()
    page.set_default_timeout(10000)
    page.goto(ORIGIN + BASE + "index.html")
    expect(page.locator("#searchQ")).to_be_visible()
    expect(page).to_have_title("Skylight · New Tab")
    expect(page.locator("#favicon")).to_have_attribute("href", "./favicon/skylight.svg")
    page.locator("#menuButton").click()
    expect(page.locator("#menuBar h1")).to_have_text("Skylight")
    page.locator("#menuBar h1 img").evaluate("img => img.decode()")
    page.locator("#menuBar #overviewPage #openBoards").click()
    expect(page.locator("#menuBar")).to_be_hidden()
    page.get_by_role("button", name="Create widget", exact=True).click()
    editor = page.locator("#widgetStudio")
    expect(editor).to_be_visible()
    editor.get_by_label("Pack name", exact=True).fill("Demo")
    editor.locator(".st-install").click()
    expect(page.locator("#boardTitle")).to_have_text("Demo")
    page.get_by_role("button", name="Create dashboard", exact=True).click()
    expect(page.locator("#boardDialog")).to_be_hidden()
    expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator("mynt-widget[data-type=custom]")).to_be_visible()
    page.reload()
    expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
    expect(page.locator("mynt-widget[data-type=custom]")).to_be_visible()
    for endpoint in ["tools/translationTool.html", "tools/widget-kit/index.html", "docs/feedback.html",
                     "docs/whats-new.html", "privacy-policy.html", "docs/Get_WeatherAPI_Key.html"]:
        response = page.goto(ORIGIN + BASE + endpoint)
        assert response.ok, endpoint
        assert "Skylight" in page.title(), endpoint
        assert page.locator('link[rel="icon"]').evaluate("icon => icon.href") == ORIGIN + BASE + "favicon/skylight.svg"
        if endpoint == "docs/feedback.html":
            issues = "https://github.com/Thunder-Blaze/Skylight/issues"
            expect(page.locator(f'a[href="{issues}"]')).to_have_count(1)
            for kind in ["bug_report", "feature_request", "general_question"]:
                form = kind + ".yml"
                assert (ROOT / ".github/ISSUE_TEMPLATE" / form).is_file()
                expect(page.locator(f'a[href="{issues}/new?template={form}"]')).to_have_count(1)
    assert not missing, missing
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for engine in (p.chromium, p.firefox):
            with engine.launch() as browser:
                check_demo(browser)
                print(engine.name, "hosted demo and Studio installation passed", flush=True)
