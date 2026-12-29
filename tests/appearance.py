"""Exercise the dashboard appearance panel offline in Chromium and Firefox."""
import argparse
from base64 import b64decode
import json
from playwright.sync_api import expect, sync_playwright
from browser_smoke import ORIGIN, local_route, open_page


def open_boards(page):
    page.locator("#menuButton").click()
    page.locator("#menuBar #overviewPage #openBoards").click()
    expect(page.locator("#boardDialog")).to_be_visible()
    expect(page.locator("#menuBar")).to_be_hidden()


def open_panel(page):
    open_boards(page)
    page.get_by_role("button", name="Appearance", exact=True).click()
    panel = page.locator(".appearance-panel")
    expect(panel).to_be_visible()
    expect(panel).not_to_have_attribute("aria-busy", "true")
    return panel


def expect_minimal(page):
    # Minimal is an active saved layout with no cards to display.
    expect(page.locator("body")).to_contain_class("mynt-dashboard")
    expect(page.locator("#activeBoard")).to_have_text("Minimal")
    expect(page.locator("#widgetGrid")).to_be_hidden()
    expect(page.locator("#boardBar")).to_be_hidden()


def picture(page, name, color, width):
    png = page.evaluate("""([color, width]) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = 10;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, width, 10);
        return canvas.toDataURL().split(',')[1];
    }""", [color, width])
    return {"name": name, "mimeType": "image/png", "buffer": b64decode(png)}


def upload(panel, label, files):
    panel.locator(f'input[aria-label="{label}"]').set_input_files(files)
    expect(panel).not_to_have_attribute("aria-busy", "true")


def act(panel, name):
    panel.get_by_role("button", name=name, exact=True).click()
    expect(panel).not_to_have_attribute("aria-busy", "true")


def import_theme(panel, data):
    content = data if isinstance(data, bytes) else json.dumps(data).encode()
    upload(panel, "Import theme", {"name": "theme.json", "mimeType": "application/json", "buffer": content})


def export_theme(page, panel):
    with page.expect_download() as download:
        act(panel, "Export theme")
    assert download.value.suggested_filename == "Skylight-theme.json"
    return json.loads(download.value.path().read_text(encoding="utf-8"))


def check_themes(browser):
    page, _, errors = open_page(browser, settings={"selectedTheme": "green", "preferredTheme": "dark"})
    page.evaluate("import('./dashboard/appearance.js').then(m => m.initAppearance())")
    assert page.evaluate("""async () => !localStorage.getItem('mynt.wallpapers.v1') &&
        (!indexedDB.databases || !(await indexedDB.databases()).some(db => db.name === 'MYNTWallpaperLibrary'))""")
    panel = open_panel(page)
    original = export_theme(page, panel)
    assert original == {"format": "mynt-theme", "version": 1, "mode": "dark", "theme": {"preset": "green"}}
    for invalid in (b"{", b" " * 16385, {**original, "version": 2}, {**original, "mode": "other"},
                    {**original, "extra": True}, {**original, "theme": {"preset": "other"}},
                    {**original, "theme": {"color": "url(https://example.org/)"}},
                    {**original, "theme": {"color": "#abcd00", "preset": "red"}},
                    {**original, "theme": {"palette": {"--unknown": "#fff"}}}):
        import_theme(panel, invalid)
        expect(panel.get_by_role("alert")).to_be_visible()
        assert page.evaluate("localStorage.selectedTheme === 'green' && localStorage.preferredTheme === 'dark'")
    seed = {**original, "mode": "system", "theme": {"color": "#ef9023"}}
    import_theme(panel, seed)
    assert export_theme(page, panel) == seed
    assert page.locator("#systemThemed").get_attribute("aria-pressed") == "true"
    palette = page.evaluate("ThemeHelpers.fromColor('#142365')")
    palette["--bg-color-blue"] = "#abcd"
    custom = {**original, "theme": {"palette": palette}}
    import_theme(panel, custom)
    palette["--bg-color-blue"] = "#aabbccdd"
    assert export_theme(page, panel) == custom
    assert page.evaluate("ThemeHelpers.readTheme().palette") == palette
    act(panel, "Edit palette")
    editor = page.locator("#customThemeModal")
    expect(editor).to_be_visible()
    editor.locator("input[type=text]").first.fill("#117744")
    editor.locator("#saveCustomTheme").click()
    expect(editor).not_to_be_visible()
    assert export_theme(page, panel)["theme"]["palette"]["--darkColor-blue"] == "#117744"
    act(panel, "Reset theme")
    assert page.evaluate("localStorage.selectedTheme === 'blue' && localStorage.preferredTheme === 'light'")
    import_theme(panel, original)
    page.reload()
    assert page.evaluate("ThemeHelpers.readTheme().preset === 'green' && localStorage.preferredTheme === 'dark'")
    assert not errors, errors
    page.close()


def check_wallpapers(browser):
    page, _, errors = open_page(browser, settings={"selectedTheme": "green"})
    page.emulate_media(color_scheme="light", reduced_motion="reduce")
    panel = open_panel(page)
    expect(panel.locator("#wallpaperRequirement")).to_have_text("Select a custom wallpaper first.")
    remote = []
    page.on("request", lambda req: remote.append(req.url) if req.url.startswith("https://") and
            not req.url.startswith("https://mynt.test/") else None)
    day = picture(page, "Day.png", "#cc8844", 20)
    night = picture(page, "Night.png", "#123456", 30)
    for batch in ([day, {"name": "x.svg", "mimeType": "image/svg+xml", "buffer": b"<svg/>"}],
                  [day, {"name": "x.png", "mimeType": "image/png", "buffer": b"broken"}], [day] * 33):
        upload(panel, "Add images", batch)
        expect(panel.get_by_role("alert")).to_be_visible()
        expect(panel.locator(".appearance-image")).to_have_count(0)
    panel.get_by_label("Collection", exact=True).fill("Sun & <b>sky</b>")
    upload(panel, "Add images", [day])
    panel.get_by_label("Collection", exact=True).fill("Evening")
    upload(panel, "Add images", [night])
    expect(panel.locator(".appearance-image")).to_have_count(2)
    assert sorted(panel.locator("h4").all_text_contents()) == ["Evening", "Sun & <b>sky</b>"]
    assert page.evaluate("document.body.dataset.bg === 'color'")
    act(panel, "Use Day.png for both modes")
    expect(panel.locator("#wallpaperRequirement")).to_be_hidden()
    assert page.locator("#bg-img").evaluate("img => img.naturalWidth") == 20
    assert page.evaluate("localStorage.selectedTheme === 'green'")
    panel.get_by_label("Dark wallpaper").select_option(label="Night.png")
    expect(panel).not_to_have_attribute("aria-busy", "true")
    panel.get_by_label("Match colors to wallpaper").check()
    page.wait_for_function("localStorage.customThemeColor === '#cc8844'")
    panel.get_by_label("Mode", exact=True).select_option("dark")
    page.wait_for_function("localStorage.customThemeColor === '#123456' && document.querySelector('#bg-img').naturalWidth === 30")
    panel.get_by_label("Mode", exact=True).select_option("system")
    page.wait_for_function("localStorage.customThemeColor === '#cc8844'")
    assert set(page.evaluate("backupIndexedDB()")) == {"backgroundImage", "imageType", "lastUpdateTime"}
    assert not remote, remote
    page.locator("#boardDialog").get_by_role("button", name="Close", exact=True).click()
    expect(panel).to_have_count(0)
    expect(page.locator("#boardDialog")).to_be_hidden()
    expect(page.locator("#menuBar")).to_be_hidden()
    page.emulate_media(color_scheme="dark")
    page.wait_for_function("localStorage.customThemeColor === '#123456'")
    open_boards(page)
    page.get_by_role("button", name="Minimal", exact=True).click()
    page.get_by_role("button", name="Create dashboard", exact=True).click()
    expect_minimal(page)
    expect(page.locator("#boardDialog")).to_be_hidden()
    # Simulate a preference change made while this tab was closed.
    page.evaluate("localStorage.preferredTheme = 'light'")
    page.reload()
    expect_minimal(page)
    page.wait_for_function("localStorage.customThemeColor === '#cc8844' && document.querySelector('#bg-img').naturalWidth === 20")
    panel = open_panel(page)
    expect(panel.locator(".appearance-image")).to_have_count(2)
    panel.get_by_label("Match colors to wallpaper").uncheck()
    page.wait_for_function("localStorage.selectedTheme === 'green'")
    page.set_viewport_size({"width": 320, "height": 660})
    page.evaluate("document.documentElement.dir = 'rtl'")
    assert page.locator("#boardDialog").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    act(panel, "Remove Day.png")
    assert page.locator("#bg-img").evaluate("img => img.naturalWidth") == 30
    act(panel, "Clear wallpaper")
    assert page.evaluate("document.body.dataset.bg === 'color' && !localStorage.getItem('mynt.wallpapers.v1')")
    assert page.evaluate("backupIndexedDB()") == {}
    act(panel, "Use Night.png for both modes")
    page.locator("#imageUpload").set_input_files(day)
    page.wait_for_function("!localStorage.getItem('mynt.wallpapers.v1') && document.querySelector('#bg-img').naturalWidth === 20")
    act(panel, "Remove Night.png")
    expect(panel.locator(".appearance-image")).to_have_count(0)
    assert page.locator("#bg-img").evaluate("img => img.naturalWidth") == 20
    assert not errors, errors
    page.close()


def check_storage_and_tabs(browser):
    with browser.new_context() as context:
        context.route("**/*", lambda route: local_route(route, []))
        context.set_default_timeout(6000)
        page = context.new_page()
        errors = []
        context.on("weberror", lambda event: errors.append(str(event.error)))
        page.add_init_script("localStorage.hideWeatherVisible = 'true'; localStorage.selectedTheme = 'green'")
        page.goto(ORIGIN + "/index.html")
        panel = open_panel(page)
        upload(panel, "Add images", [picture(page, "Day.png", "#cd7824", 22),
                                     picture(page, "Night.png", "#156789", 32)])
        act(panel, "Use Day.png for both modes")
        page.evaluate("""() => {
            window.originalSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function(key, value) {
                if (key === 'mynt.wallpapers.v1') throw new DOMException('Full', 'QuotaExceededError');
                originalSetItem.call(this, key, value);
            };
        }""")
        panel.get_by_label("Match colors to wallpaper").click()
        expect(panel.get_by_role("alert")).to_be_visible()
        assert page.evaluate("localStorage.selectedTheme === 'green' && !localStorage.customThemeColor")
        page.evaluate("() => { Storage.prototype.setItem = originalSetItem; }")
        panel.get_by_label("Dark wallpaper").select_option(label="Night.png")
        expect(panel).not_to_have_attribute("aria-busy", "true")
        other = context.new_page()
        other.goto(ORIGIN + "/index.html")
        second_panel = open_panel(other)
        expect(second_panel.locator(".appearance-image")).to_have_count(2)
        act(second_panel, "Clear wallpaper")
        expect(panel.get_by_role("alert")).to_contain_text("another tab")
        panel.get_by_label("Mode", exact=True).select_option("dark")
        assert page.evaluate("!localStorage.getItem('mynt.wallpapers.v1')")
        assert page.evaluate("backupIndexedDB()") == {}
        assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "firefox", "both"), default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for check in (check_themes, check_wallpapers, check_storage_and_tabs):
                    check(browser)
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
