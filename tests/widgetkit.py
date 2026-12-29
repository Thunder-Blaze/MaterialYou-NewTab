"""Offline checks for the standalone widget kit in the source checkout."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, ROOT, local_route


def check_catalog(page):
    types = page.locator("#widget option").evaluate_all("options => options.map(o => o.value)")
    assert types == page.evaluate("""async () => {
        const {catalog} = await import("/dashboard/catalog.js");
        return [...catalog.keys()];
    }""")
    for kind in types:
        page.select_option("#widget", kind)
        widget = page.locator("mynt-widget")
        expect(widget).to_have_attribute("data-type", kind)
        expect(widget).not_to_have_attribute("aria-busy", "true")
        assert widget.evaluate("w => w.shadowRoot.querySelector('.content').hasChildNodes()"), kind
        expect(widget).not_to_contain_text("Widget unavailable.")
        if kind == "photos":
            expect(widget.get_by_role("status")).to_contain_text("for this tab")


def check_instances(page):
    # Observe actual mount contexts to check stale writes and cancellation.
    page.evaluate("""async () => {
        const {catalog} = await import("/dashboard/catalog.js");
        const notes = catalog.get("notes");
        const module = await notes.load();
        window.mounts = [];
        notes.load = async () => ({mount(ctx) {
            mounts.push(ctx);
            return module.mount(ctx);
        }});
    }""")
    page.select_option("#widget", "notes")
    page.select_option("#count", "2")
    notes = page.locator("mynt-widget").get_by_role("textbox")
    notes.nth(0).fill("first")
    expect(notes.nth(1)).to_have_value("")
    expect(page.locator(".bytes").first).not_to_have_text("0 B")
    expect(page.locator(".bytes").last).to_have_text("0 B")
    notes.nth(1).fill("second")
    assert page.evaluate("mounts[0].id !== mounts[1].id")
    page.check("#dark")
    page.check("#rtl")
    page.click("#narrow")
    card = page.locator(".widget-card").first
    expect(card).to_have_css("color-scheme", "dark")
    expect(card).to_have_css("direction", "rtl")
    expect(card).to_have_css("width", "230px")
    page.locator("#width").press("ArrowRight")
    page.locator("#height").press("Home")
    expect(card).to_have_css("width", "231px")
    expect(card).to_have_css("height", "160px")
    page.click("#initial")
    expect(card).to_have_css("height", "338px")
    assert page.evaluate("mounts.length === 2")
    page.check("#block")
    notes.first.fill("blocked")
    expect(page.locator("mynt-widget").first.get_by_role("status")).to_contain_text("save")
    page.click("#remount")
    expect(notes.first).to_have_value("first")
    expect(notes.last).to_have_value("second")
    assert page.evaluate("mounts.slice(0,2).every(ctx => ctx.signal.aborted && !ctx.write(null))")
    page.uncheck("#block")
    page.select_option("#count", "1")
    assert page.evaluate("mounts[3].signal.aborted && !mounts[3].write(null)")
    page.select_option("#count", "3")
    expect(notes).to_have_count(3)
    expect(notes.first).to_have_value("first")
    expect(notes.nth(1)).to_have_value("")
    page.click("#clear")
    expect(notes.first).to_have_value("")
    page.evaluate("dispatchEvent(new PageTransitionEvent('pagehide'))")
    expect(page.locator("mynt-widget")).to_have_count(0)
    assert page.evaluate("mounts.every(ctx => ctx.signal.aborted)")
    page.evaluate("dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}))")
    expect(notes).to_have_count(3)
    page.select_option("#count", "1")
    notes.first.fill("discard on switch")
    page.select_option("#widget", "clock")
    page.select_option("#widget", "notes")
    expect(notes.first).to_have_value("")


def check_packs(page):
    garden = ROOT / "docs/packs/garden.skylight.json"
    pack = json.loads(garden.read_text(encoding="utf-8"))
    control = page.locator("#pack")
    control.set_input_files(garden)
    widget = page.locator("mynt-widget")
    expect(widget).to_have_attribute("data-type", "facts")
    expect(page.locator("#packChoices option")).to_have_count(2)
    expect(page.locator(".widget-card")).to_have_css("width", "581px")
    assert page.locator(".widget-card").evaluate("el => getComputedStyle(el).fontFamily.includes('Georgia')")
    assert widget.evaluate("w => w.entries") == pack["tiles"][0]["entries"]
    page.select_option("#widget", "pack:1")
    expect(widget).to_have_attribute("data-type", "vocabulary")
    original_id = widget.get_attribute("data-id")

    def open_bytes(data):
        control.set_input_files({"name": "fixture.json", "mimeType": "application/json", "buffer": data})

    for data, message in [
        (b"not JSON", "UTF-8 JSON"),
        (b" " * 65537, "64 KiB"),
        (json.dumps({**pack, "tiles": []}).encode(), "no visible widgets"),
        (json.dumps({**pack, "module": "./unregistered.js"}).encode(), "Invalid"),
    ]:
        open_bytes(data)
        expect(page.locator("#problem")).to_contain_text(message)
        expect(widget).to_have_attribute("data-id", original_id)

    pack["tiles"][0]["hidden"] = True
    text = "<img src='unregistered.png'>"
    pack["tiles"][1]["entries"] = [[text, "noun", text, text]] * 2
    open_bytes(json.dumps(pack).encode())
    expect(page.locator("#problem")).to_be_hidden()
    expect(page.locator("#packChoices option")).to_have_count(1)
    expect(widget).to_contain_text(text)
    expect(widget.locator("img")).to_have_count(0)


def check_mobile(page):
    page.set_viewport_size({"width": 360, "height": 740})
    expect(page.locator("#settings")).to_be_hidden()
    expect(page.locator(".viewport")).to_be_in_viewport()
    page.click("#options")
    page.click("#wide")
    expect(page.locator(".widget-card")).to_have_css("width", "1180px")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert page.locator(".viewport").evaluate("el => el.scrollWidth > el.clientWidth")


def run(browser):
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(5000)
    errors = []

    def route(intercept):
        url = intercept.request.url
        if not url.startswith(ORIGIN + "/") or "unregistered." in url:
            errors.append(url)
            return intercept.abort()
        return local_route(intercept, [])

    page.route("**/*", route)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.add_init_script("""
        if (window === window.top) {
            window.originalStorage = localStorage;
            originalStorage.setItem("mynt.widget.existing", "keep");
        }
    """)
    try:
        page.goto(ORIGIN + "/tools/widget-kit/index.html")
        for check in (check_catalog, check_instances, check_packs, check_mobile):
            check(page)
            assert not errors, errors
            print(browser.browser_type.name, check.__name__, "passed", flush=True)
        assert page.evaluate("""originalStorage !== localStorage && originalStorage.length === 1 &&
            originalStorage.getItem("mynt.widget.existing") === "keep" && !indexedDB""")
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser in ("both", engine.name):
                browser = engine.launch()
                try:
                    run(browser)
                finally:
                    browser.close()
