"""Install a local code card in the complete app and verify the file-sharing boundary."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from browser_smoke import ROOT, open_page
from dashboard import click, state, import_pack

SCRIPT = """let value = 3;
widget.text("count", value);
widget.on("increment", () => widget.text("count", ++value));"""


def open_studio(page):
    page.locator("#menuButton").click()
    page.locator("#openStudio").click()
    editor = page.locator("#widgetStudio")
    expect(editor).to_be_visible()
    click(page,"Start blank pack")
    click(page,"Code widget")
    editor.get_by_label("Pack name",exact=True).fill("Local count")
    editor.get_by_role("tab",name="JavaScript",exact=True).click()
    return editor


def install_counter(page):
    editor = open_studio(page)
    editor.get_by_label("JavaScript source",exact=True).fill(SCRIPT)
    editor.get_by_label("Install JavaScript on this device",exact=True).check()
    click(page,"Install pack")
    expect(page.locator("#boardTitle")).to_have_text("Local count")
    click(page,"Create dashboard")
    card = page.locator("mynt-widget[data-type=code] iframe")
    expect(card).to_have_attribute("sandbox","allow-scripts")
    expect(card.content_frame.locator("#count")).to_have_text("3")
    card.content_frame.locator("#increment").click()
    expect(card.content_frame.locator("#count")).to_have_text("4")
    page.reload()
    expect(card.content_frame.locator("#count")).to_have_text("3")
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator(".board-options")).to_have_count(0)
    return card


def test_install(browser):
    page, queries, errors = open_page(browser)
    card = install_counter(page)
    click(page,"Switch dashboard")
    with page.expect_download() as info:
        click(page,"Export")
    pack = json.loads(Path(info.value.path()).read_text(encoding="utf-8"))
    assert "widget.text" not in json.dumps(pack)
    assert "localScript" not in json.dumps(pack) and "libraryScripts" not in pack
    assert pack["tiles"][0]["type"] == "code"
    # A file identical to an installed pack must never inherit its script.
    import_pack(page,pack)
    click(page,"Create dashboard")
    expect(card).to_have_attribute("sandbox","")
    expect(card.content_frame.locator("#count")).to_have_text("0")
    assert "localScript" not in state(page)["boards"][-1]["tiles"][0]
    click(page,"Switch dashboard")
    page.locator("#boardDialog .board-line .board-name").nth(1).click()
    expect(card.content_frame.locator("#count")).to_have_text("3")
    click(page,"Edit layout")
    click(page,"Customize Code widget")
    click(page,"Disable local JavaScript")
    click(page,"Save")
    expect(card).to_have_attribute("sandbox","")
    expect(card.content_frame.locator("#count")).to_have_text("0")
    assert "localScript" not in state(page)["boards"][0]["tiles"][0]
    assert not queries and not errors, (queries,errors)
    page.close()


def test_firefox(browser):
    page, queries, errors = open_page(browser)
    editor = open_studio(page)
    expect(editor.get_by_label("JavaScript source",exact=True)).not_to_be_editable()
    click(page,"Install pack")
    click(page,"Create dashboard")
    card = page.locator("mynt-widget[data-type=code] iframe")
    expect(card).to_have_attribute("sandbox","")
    expect(card.content_frame.locator("#count")).to_have_text("0")
    assert not errors and not queries,(errors,queries)
    page.close()


def check_release(engine):
    extension = ROOT / "dist/chromium"
    with TemporaryDirectory() as folder, engine.launch_persistent_context(
            folder, headless=True, channel="chromium", locale="en-US",
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}",
                  "--disable-background-networking","--no-first-run"]) as context:
        errors = []
        context.route("http://**/*",lambda route:route.abort())
        context.route("https://**/*",lambda route:route.abort())
        context.set_default_timeout(10000)
        page = context.new_page()
        page.on("pageerror",lambda error:errors.append(str(error)))
        worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
        page.goto(worker.url.removesuffix("scripts/background.js")+"index.html")
        assert page.url.startswith("chrome-extension://")
        page.evaluate("localStorage.hideWeatherVisible='true'")
        page.reload()
        install_counter(page)
        assert not errors,errors


if __name__ == "__main__":
    with sync_playwright() as p:
        with p.chromium.launch() as browser:
            test_install(browser)
            print("Chromium installed counter, export, reimport and disable passed",flush=True)
        with p.firefox.launch() as browser:
            test_firefox(browser)
            print("Firefox static HTML and CSS fallback passed",flush=True)
        check_release(p.chromium)
        print("Chromium extension sandbox integration passed",flush=True)
