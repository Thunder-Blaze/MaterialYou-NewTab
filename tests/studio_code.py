"""Offline coverage for the Studio code editor and its local-only scripts."""
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from studio import DRAFTS, button, field, read, standalone, tab, upload


CONSENT = "Install JavaScript on this device"


def check_editor(browser):
    page, root, errors, remote, modules = standalone(browser)
    button(root, "Start blank pack").click()
    button(root, "Code widget").click()
    html = field(root, "HTML source")
    css = field(root, "CSS source")
    js = field(root, "JavaScript source")
    expect(html).to_be_focused()
    expect(html).to_have_attribute("maxlength", "12000")
    expect(html).to_have_attribute("spellcheck", "false")
    example = html.input_value()
    static = root.locator(".st-card iframe")
    expect(static).to_have_attribute("sandbox", "")
    html.fill('<p id="count">Live</p>')
    expect(static.content_frame.locator("#count")).to_have_text("Live")
    tab(root, "HTML").press("ArrowRight")
    expect(tab(root, "CSS")).to_be_focused()
    expect(css).to_have_attribute("maxlength", "12000")
    css.press("Control+z")
    expect(html).to_be_focused()
    page.keyboard.press("Control+Shift+z")
    expect(css).to_be_focused()
    expect(static.content_frame.locator("#count")).to_have_text("Live")
    css.fill("\n".join(f".line{i} {{}}" for i in range(80)))
    css.press("Control+End")
    page.wait_for_function("""() => {
        const source = document.querySelector('#studio-source-css textarea');
        const lines = source.previousElementSibling;
        return source.scrollTop > 0 && source.scrollTop === lines.scrollTop &&
            Math.abs(source.scrollHeight - lines.scrollHeight) <= 1;
    }""")
    css.fill("p { color: #13579b; }")
    expect(static.content_frame.locator("#count")).to_have_css("color", "rgb(19, 87, 155)")
    tab(root, "CSS").press("End")
    expect(js).to_have_attribute("maxlength", "8000")
    if browser.browser_type.name == "firefox":
        expect(js).not_to_be_editable()
        expect(button(root, "Run preview")).to_be_disabled()
    else:
        js.fill('widget.text("count", "Only when requested")')
        expect(field(root, CONSENT)).not_to_be_checked()
    expect(static.content_frame.locator("#count")).to_have_text("Live")
    button(root, "Preview").click()
    expect(static).to_have_attribute("sandbox", "")
    expect(static.content_frame.locator("#count")).to_have_text("Live")
    button(root, "Back to editor").click()
    assert "/widgets/frame.html" not in modules

    if browser.browser_type.name == "chromium":
        check_interactive(page, root, static, example)

    # Invalid intermediate edits stay editable. Installation returns to the
    # failing pane even when the user has switched languages.
    tab(root, "HTML").click()
    html.fill("<script>invalid</script>")
    expect(html).to_have_attribute("aria-invalid", "true")
    expect(button(root, "Run preview")).to_be_disabled()
    tab(root, "CSS").click()
    button(root, "Install pack").click()
    expect(html).to_be_focused()
    html.fill(example)
    tab(root, "CSS").click()
    css.fill('@import "style.css";')
    button(root, "Save draft").click()
    expect(css).to_be_focused()
    assert read(page, DRAFTS) is None and page.evaluate("calls") == 0
    assert not errors and not remote, (errors, remote)
    page.close()


def check_interactive(page, root, static, example):
    button(root, "Run preview").press("Enter")
    interactive = root.locator(".st-code-preview iframe")
    expect(interactive).to_have_attribute("sandbox", "allow-scripts")
    expect(interactive.content_frame.locator("#count")).to_have_text("Only when requested")
    button(root, "Close preview").click()
    expect(interactive).to_have_count(0)
    expect(button(root, "Run preview")).to_be_focused()
    expect(field(root, CONSENT)).not_to_be_checked()
    button(root, "Reset example").click()
    button(root, "Run preview").click()
    interactive.content_frame.locator("#increment").click()
    expect(interactive.content_frame.locator("#count")).to_have_text("1")
    page.keyboard.press("Escape")
    expect(interactive).to_have_count(0)
    expect(button(root, "Run preview")).to_be_focused()
    expect(static.content_frame.locator("#count")).to_have_text("0")
    tab(root, "JavaScript").press("Home")
    expect(field(root, "HTML source")).to_have_value(example)
    button(root, "Undo").click()
    expect(field(root, "JavaScript source")).to_have_value('widget.text("count", "Only when requested")')


def check_script_ownership(browser):
    page, root, errors, remote, modules = standalone(browser)
    button(root, "Back").click()
    first = 'widget.text("count", "First")'
    second = 'widget.text("count", "Second")'
    page.evaluate("""async scripts => {
        const {openStudio} = await import('/dashboard/studio.js');
        const {preset, tile} = await import('/dashboard/catalog.js');
        // On a first open the renderer may run before Studio's stylesheet loads.
        document.querySelector("link[data-studio]").remove();
        document.body.style.cssText = '--accentLightTint-blue:#132238;--textColorDark-blue:#e8effa';
        // Reusing the same template object must not share approval across slots.
        const code = tile('code');
        const pack = {...preset('Custom'), name: 'Pair', tiles: [code, tile('notes'), code]};
        const original = JSON.stringify({pack, scripts});
        window.unchanged = () => original === JSON.stringify({pack, scripts});
        openStudio({pack, scripts, onBack() {}, onInstall(result, active) {
            window.received = {result, active};
            return false;
        }});
    }""", [first, "ignored", second])

    def install(expected):
        button(root, "Install pack").click()
        result = page.evaluate("received")
        assert result["active"] == expected
        assert len(result["result"]["tiles"]) == len(expected)
        assert "widget.text" not in json.dumps(result["result"])

    js = field(root, "JavaScript source")
    consent = field(root, CONSENT)
    expect(root.locator(".st-card iframe")).to_have_count(2)
    expect(root.locator(".st-card iframe").first.content_frame.locator("#count")).to_have_css("color", "rgb(232, 239, 250)")
    tab(root, "JavaScript").click()
    expect(js).to_have_value(first)
    install(["", "", ""])
    consent.check()
    button(root, "Move later").click()
    install(["", first, ""])
    field(root, "Selected widget").select_option("2")
    tab(root, "JavaScript").click()
    expect(js).to_have_value(second)
    consent.check()
    button(root, "Duplicate widget").click()
    tab(root, "JavaScript").click()
    expect(js).to_have_value(second)
    expect(consent).not_to_be_checked()
    install(["", first, second, ""])
    button(root, "Undo").click()
    button(root, "Remove widget").click()
    install(["", first])
    button(root, "Undo").click()
    install(["", first, second])
    js.fill(second + " // edited")
    expect(consent).not_to_be_checked()
    install(["", first, ""])
    button(root, "Undo").click()
    install(["", first, second])

    button(root, "Save draft").click()
    saved, = read(page, DRAFTS)
    assert "widget.text" not in json.dumps(saved)
    with page.expect_download() as pending:
        button(root, "Download JSON").click()
    assert json.loads(Path(pending.value.path()).read_text(encoding="utf-8")) == saved
    injected = dict(saved, name="Invalid", tiles=[dict(saved["tiles"][1], javascript=first)])
    upload(root, injected)
    expect(root.locator(".st-toast")).to_contain_text("Invalid")
    install(["", first, second])
    upload(root, dict(saved, name="Imported"))
    expect(field(root, "Pack name")).to_have_value("Imported")
    field(root, "Selected widget").select_option("1")
    tab(root, "JavaScript").click()
    expect(js).to_have_value("")
    expect(consent).to_be_disabled()
    install(["", "", ""])
    button(root, "Undo").click()
    install(["", first, second])
    button(root, "Redo").click()
    install(["", "", ""])
    button(root, "Undo").click()
    button(root, "Open drafts").click()
    button(root, "Load Pair").click()
    install(["", "", ""])
    button(root, "Undo").click()
    install(["", first, second])
    tab(root, "Layouts").click()
    button(root, "Use Today layout").click()
    button(root, "Code widget").click()
    tab(root, "JavaScript").click()
    expect(consent).not_to_be_checked()
    assert js.input_value() not in [first, second]
    assert page.evaluate("unchanged()")
    assert "/widgets/frame.html" not in modules
    assert not errors and not remote, (errors, remote)
    page.close()


def check_responsive_and_fallback(browser):
    page, root, errors, remote, modules = standalone(browser)
    page.evaluate("""() => {
        const dialog = document.getElementById('widgetStudio');
        dialog.dir = 'rtl';
        dialog.style.cssText = '--accentLightTint-blue:#132238;--textColorDark-blue:#e8effa;' +
            '--darkerColor-blue:#9bc6ff;color-scheme:dark';
    }""")
    field(root, "Search templates").fill("JavaScript")
    button(root, "Add Code widget").click()
    tab(root, "HTML").press("ArrowLeft")
    expect(tab(root, "CSS")).to_be_focused()
    expect(field(root, "CSS source")).to_have_css("direction", "ltr")
    expect(root.locator(".st-card iframe").content_frame.locator("#count")).to_have_css("color", "rgb(232, 239, 250)")
    button(root, "Expand editor").click()
    expect(root.locator(".st-library")).to_be_hidden()
    button(root, "Restore editor").click()
    expect(root.locator(".st-library")).to_be_visible()
    tab(root, "JavaScript").click()
    for width, height in [(1440, 880), (960, 600), (820, 460), (390, 844), (320, 600)]:
        page.set_viewport_size({"width": width, "height": height})
        if width <= 950:
            tab(root, "Properties").click()
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        overflow = root.evaluate("""dialog => [...dialog.querySelectorAll(
            '.st-header,.st-workspace,.st-inspector,.st-properties,.st-toolbar,.st-code-editor,.st-code-tabs'
        )].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)""")
        assert not overflow, (width, height, overflow)
    button(root, "Back").click()
    page.set_viewport_size({"width": 1280, "height": 800})
    page.evaluate("Object.defineProperty(window, 'Worker', {value: undefined})")
    button(page, "Open").click()
    button(root, "Code widget").click()
    tab(root, "JavaScript").click()
    expect(field(root, "JavaScript source")).not_to_be_editable()
    expect(button(root, "Run preview")).to_be_disabled()
    expect(root.locator(".st-code-editor")).to_contain_text("HTML and CSS widgets only")
    tab(root, "HTML").click()
    button(root, "Run preview").click()
    expect(root.locator(".st-code-preview iframe")).to_have_attribute("sandbox", "")
    button(root, "Close preview").click()
    button(root, "Install pack").click()
    assert page.evaluate("installedScripts") == ["", ""]
    assert "/widgets/frame.html" not in modules
    assert not errors and not remote, (errors, remote)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in [playwright.chromium, playwright.firefox]:
            browser = engine.launch()
            try:
                checks = [check_editor, check_responsive_and_fallback]
                if engine.name == "chromium":
                    checks.append(check_script_ownership)
                for check in checks:
                    check(browser)
                    print(engine.name, check.__name__, "passed", flush=True)
            finally:
                browser.close()
