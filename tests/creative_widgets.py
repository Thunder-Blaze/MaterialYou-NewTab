"""Exercise Sketchpad and Color palette offline through the production widget host."""
import argparse
import base64
import re
from contextlib import contextmanager
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route


FIXTURE = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="script-src 'self'; connect-src 'none'">
<link rel="stylesheet" href="/dashboard/dashboard.css">
<style>
    body { --accentLightTint-blue: #edf1ff; --darkerColor-blue: #4964ab;
        --textColorDark-blue: #18233e; margin: 12px; font-family: system-ui; }
    html:has(.themeSegment[data-active=dark]) { filter: invert(1) hue-rotate(180deg); }
    #widgetGrid { display: flex; gap: 12px; margin: 0; width: 100%; flex-wrap: wrap; }
    mynt-widget { flex: none; background: var(--surface); }
</style>
<body data-bg="color"><div class="themeSegment"></div><main id="widgetGrid" class="board-ui"></main>"""

INIT = """async () => {
    await import('/dashboard/host.js');
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', {value: {async writeText(text) {
        if (window.denyCopy) throw new Error('Clipboard denied');
        copies.push(text);
    }}});
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
        if (window.full && key.startsWith('mynt.widget.')) throw new DOMException('Full', 'QuotaExceededError');
        set.call(this, key, value);
    };
    window.storageErrors = 0;
    document.addEventListener('widget-storage-error', () => storageErrors++);
}"""


@contextmanager
def fixture(browser):
    context = browser.new_context(has_touch=True, viewport={"width": 1300, "height": 900})
    page = context.new_page()
    page.set_default_timeout(4500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        if route.request.url == ORIGIN + "/creative":
            return route.fulfill(content_type="text/html", body=FIXTURE)
        if urlsplit(route.request.url).hostname != "mynt.test":
            errors.append(route.request.url)
            return route.abort()
        return local_route(route, [])

    page.route("**/*", serve)
    try:
        page.goto(ORIGIN + "/creative")
        page.evaluate(INIT)
        yield page
        assert not errors, errors
    finally:
        context.close()


def mount(page, kind, width=222, height=250, name=None):
    name = name or kind
    page.evaluate("""([type, id, width, height]) => {
        const el = document.createElement('mynt-widget');
        Object.assign(el.dataset, {type, id});
        el.id = id;
        Object.assign(el.style, {width: width + 'px', height: height + 'px'});
        document.querySelector('main').append(el);
    }""", [kind, name, width, height])
    widget = page.locator("#" + name)
    expect(widget.locator("." + kind)).to_be_visible()
    return widget


def stored(widget):
    return widget.evaluate("el => JSON.parse(localStorage.getItem('mynt.widget.' + el.dataset.id))")


def button(widget, name):
    return widget.get_by_role("button", name=name, exact=True)


def resize(widget, width, height):
    widget.evaluate("""async (el, [w,h]) => {
        Object.assign(el.style, {width: w + 'px', height: h + 'px'});
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    }""", [width, height])


def download_png(page, button):
    with page.expect_download() as event:
        button.click()
    assert event.value.suggested_filename == "sketch.png"
    png = event.value.path().read_bytes()
    assert png.startswith(b"\x89PNG\r\n\x1a\n")
    return base64.b64encode(png).decode()


def check_palette(page):
    palette = mount(page, "palette")
    other = mount(page, "palette", name="other")
    field = palette.get_by_label("Hex color")
    field.fill("09a")
    field.press("Enter")
    expect(field).to_have_value("#0099AA")
    expect(field).to_be_focused()
    expect(palette.get_by_label("Seed color")).to_have_value("#0099aa")
    field.fill("broken")
    field.press("Escape")
    expect(field).to_have_value("#0099AA")
    palette.get_by_label("Seed color").fill("#db586a")
    expect(field).to_have_value("#DB586A")
    colors = palette.locator(".code")
    initial = colors.all_text_contents()
    assert len(set(initial)) == 4 and all(re.fullmatch(r"#[0-9A-F]{6}", c) for c in initial)
    for copy in button(palette, "Copy").all():
        copy.click()
    assert page.evaluate("copies") == ["#DB586A", *initial]
    locks = button(palette, "Lock color")
    locks.nth(1).press("Space")
    expect(locks.nth(1)).to_be_focused()
    expect(locks.nth(1)).to_have_attribute("aria-pressed", "true")
    generate = button(palette, "Regenerate")
    generate.click()
    changed = colors.all_text_contents()
    assert [a == b for a, b in zip(initial, changed)] == [False, True, False, False]
    field.fill("ffffff")
    field.press("Tab")
    expect(field).to_have_value("#FFFFFF")
    assert colors.nth(1).inner_text() == initial[1]
    assert not stored(other)
    final = colors.all_text_contents()
    page.reload()
    page.evaluate(INIT)
    mount(page, "palette")
    assert colors.all_text_contents() == final
    expect(locks.nth(1)).to_have_attribute("aria-pressed", "true")
    locks.nth(1).click()
    assert colors.all_text_contents() == final
    locks.nth(1).click()
    for index in [0, 2, 3]:
        locks.nth(index).click()
    expect(generate).to_be_disabled()
    locks.nth(0).click()
    expect(generate).to_be_enabled()
    page.evaluate("window.denyCopy = true")
    button(palette, "Copy").nth(2).click()
    expect(palette.get_by_role("status")).to_contain_text("selected")
    assert page.evaluate("getSelection().toString()") == final[1]
    button(palette, "Copy").first.click()
    expect(field).to_be_focused()
    assert field.evaluate("el => el.value.slice(el.selectionStart, el.selectionEnd)") == "#FFFFFF"


def check_sketch(page):
    pad = mount(page, "sketch", 520, 580)
    canvas = pad.locator("canvas")
    undo, redo = button(pad, "Undo"), button(pad, "Redo")
    clear, download = button(pad, "Clear"), button(pad, "Download PNG")
    for control in [undo, redo, clear, download]:
        expect(control).to_be_disabled()
    pad.get_by_label("Pen color").fill("#226688")
    pad.get_by_label("Pen size").fill("12")
    box = canvas.bounding_box()
    page.mouse.move(box["x"] + 40, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.mouse.move(box["x"] + box["width"] + 20, box["y"] + box["height"] / 2, steps=22)
    assert not stored(pad)["strokes"]
    page.mouse.up()
    state = stored(pad)
    assert len(state["strokes"]) == 1 and len(state["strokes"][0]["points"]) > 6
    assert state["strokes"][0]["color"] == "#226688" and state["size"] == 12
    center = "c => Array.from(c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data)"
    assert canvas.evaluate(center) == [34, 102, 136, 255]
    clear.click()
    assert not stored(pad)["strokes"] and canvas.evaluate(center) == [255] * 4
    undo.click()
    assert stored(pad) == state
    redo.click()
    assert not stored(pad)["strokes"]
    pad.locator("canvas").press("Control+z")
    assert stored(pad) == state
    resize(pad, 220, 244)
    assert canvas.evaluate(center) == [34, 102, 136, 255]
    w, h, css = canvas.evaluate("c => [c.width, c.height, c.clientWidth]")
    assert abs(w / h - state["aspect"]) < .01 and w >= css * 2 - 1
    page.reload()
    page.evaluate(INIT)
    mount(page, "sketch", 384, 260)
    assert canvas.evaluate(center) == [34, 102, 136, 255]
    expect(pad.get_by_label("Pen size")).to_have_value("12")
    undo.click()
    assert not stored(pad)["strokes"]
    redo.click()
    assert stored(pad) == state
    png = download_png(page, download)
    assert canvas.evaluate("""async (canvas, data) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))],
            {type: 'image/png'}));
        const {width, height} = canvas;
        if (bitmap.width !== width || bitmap.height !== height) return false;
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        out.getContext('2d').drawImage(bitmap, 0, 0);
        const pixels = c => c.getContext('2d').getImageData(0, 0, width, height).data;
        const expected = pixels(canvas);
        return pixels(out).every((value, i) => value === expected[i]);
    }""", png)

    # Out-of-gamut channels clip between the two dark-mode filters. Compare
    # the exported ink with what the browser actually displays on screen.
    page.evaluate("document.querySelector('.themeSegment').dataset.active = 'dark'")
    pad.get_by_label("Pen color").fill("#ff1234")
    pad.get_by_label("Pen size").fill("24")
    canvas.click()
    expect(pad.locator(".sheet")).to_have_css("filter", "invert(1) hue-rotate(180deg)")
    screenshot = base64.b64encode(canvas.screenshot()).decode()
    png = download_png(page, download)
    displayed, exported = page.evaluate("""images => Promise.all(images.map(async data => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))],
            {type: 'image/png'}));
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(bitmap, Math.floor(bitmap.width/2), Math.floor(bitmap.height/2), 1, 1, 0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    }))""", [screenshot, png])
    assert all(abs(a - b) <= 3 for a, b in zip(displayed, exported)), (displayed, exported)
    assert stored(pad)["strokes"][-1]["color"] == "#ff1234"


def check_inputs(page):
    pad = mount(page, "sketch")
    canvas = pad.locator("canvas")
    page.keyboard.press("Tab")
    expect(canvas).to_be_focused()
    expect(pad.locator(".keys")).to_be_visible()
    canvas.press("ArrowUp")
    expect(pad.locator(".cursor")).to_be_visible()
    expect(pad.locator(".keys")).not_to_be_visible()
    canvas.tap()
    assert len(stored(pad)["strokes"][0]["points"]) == 2
    canvas.evaluate("""c => {
        const {x,y} = c.getBoundingClientRect();
        const pen = (type, id, n) => c.dispatchEvent(new PointerEvent(type, {
            pointerType:'pen', pointerId:id, isPrimary:true, clientX:x+n, clientY:y+n, bubbles:true}));
        pen('pointerdown', 10, 10);
        pen('pointermove', 10, 22);
        pen('pointerdown', 11, 40);
        pen('pointerup', 11, 46);
        pen('pointercancel', 10, 22);
        pen('pointermove', 10, 90);
    }""")
    assert len(stored(pad)["strokes"]) == 2
    assert len(stored(pad)["strokes"][-1]["points"]) == 4
    for key in ["Space", "ArrowRight", "Shift+ArrowDown", "Space"]:
        canvas.press(key)
    expect(canvas).to_be_focused()
    assert len(stored(pad)["strokes"][-1]["points"]) == 6
    canvas.press("Control+z")
    assert len(stored(pad)["strokes"]) == 2
    canvas.press("Control+Shift+z")
    assert len(stored(pad)["strokes"]) == 3
    canvas.press("Space")
    canvas.press("ArrowDown")
    canvas.press("Escape")
    assert len(stored(pad)["strokes"]) == 3
    button(pad, "Undo").click()
    canvas.click()
    expect(button(pad, "Redo")).to_be_disabled()


def check_failures(page):
    page.evaluate("""() => {
        localStorage['mynt.widget.palette'] = JSON.stringify({ seed: ['#FFAABB'], variation: -1,
            swatches: ['red', 42, {hex:'url(https://invalid.example)', locked:true}, {hex:'#ff0011', locked:true}] });
        localStorage['mynt.widget.sketch'] = JSON.stringify({aspect: 1, size: -4,
            strokes: [{color: '#ff0000', size: 4, points: [0, {}, -1]}]});
        window.full = true;
    }""")
    palette = mount(page, "palette", 192, 232)
    expect(palette.get_by_label("Hex color")).to_have_value("#6750A4")
    button(palette, "Regenerate").click()
    pad = mount(page, "sketch", 192, 232)
    expect(button(pad, "Clear")).to_be_disabled()
    pad.locator("canvas").click()
    expect(button(pad, "Download PNG")).to_be_enabled()
    assert page.evaluate("storageErrors") == 2
    page.evaluate("window.full = false")
    for widget in [palette, pad]:
        expect(widget.get_by_text("Not saved")).to_be_visible()
        assert widget.evaluate("el => el.scrollHeight <= el.clientHeight + 1")
        button(widget, "Retry save").click()
        expect(widget.get_by_text("Not saved")).not_to_be_visible()
        expect(widget.locator(".hex, canvas")).to_be_focused()
    assert [s["hex"] for s in stored(palette)["swatches"] if s["locked"]] == ["#FF0011"]
    assert len(stored(pad)["strokes"]) == 1
    assert page.evaluate("""async () => {
        const actions = [...document.querySelectorAll('mynt-widget')].map(el => {
            const button = el.shadowRoot.querySelector('.generate, .clear');
            el.remove();
            return button;
        });
        await Promise.resolve();
        for (const button of actions) button.click();
        return actions.every(button => !button.isConnected);
    }""")
    assert page.evaluate("JSON.parse(localStorage['mynt.widget.sketch']).strokes.length") == 1
    assert page.evaluate("JSON.parse(localStorage['mynt.widget.palette']).variation") == 1


def check_abort(page):
    mount(page, "palette")
    pad = mount(page, "sketch")
    pad.locator("canvas").click()
    # Settle both operations after disconnectedCallback has aborted each card.
    assert page.evaluate("""async () => {
        const pad = document.querySelector('#sketch'), palette = document.querySelector('#palette');
        const canvas = pad.shadowRoot.querySelector('canvas');
        const copy = palette.shadowRoot.querySelector('.copy');
        let completeCopy, completeImage, created = false;
        navigator.clipboard.writeText = () => new Promise(resolve => completeCopy = resolve);
        canvas.toBlob = cb => completeImage = cb;
        URL.createObjectURL = () => { created = true; };
        copy.click();
        pad.shadowRoot.querySelector('.download').click();
        pad.remove();
        palette.remove();
        await Promise.resolve();
        completeCopy();
        completeImage(new Blob());
        await Promise.resolve();
        return !created && !copy.classList.contains('copied');
    }""")


def check_bounds(page):
    pad = mount(page, "sketch")
    pad.locator("canvas").evaluate("""c => {
        const {x,y} = c.getBoundingClientRect();
        function send(type, n) {
            c.dispatchEvent(new PointerEvent(type, {isPrimary:true, pointerId:2,
                clientX:x+100+n%2*30, clientY:y+40+n%60}));
        }
        send('pointerdown', 0);
        for (let i = 1; i < 5500; i++) send('pointermove', i);
        send('pointerup', 0);
    }""")
    expect(pad.get_by_role("status")).to_contain_text("full")
    state = stored(pad)
    assert len(state["strokes"][0]["points"]) == 9600
    assert pad.evaluate("e => localStorage['mynt.widget.sketch'].length < 65536")
    pad.locator("canvas").click()
    assert stored(pad) == state
    button(pad, "Clear").click()
    expect(pad.get_by_role("status")).not_to_be_visible()
    button(pad, "Undo").click()
    assert stored(pad) == state


def check_layout(page):
    assert page.evaluate("""async () => {
        const {catalog, tile} = await import('/dashboard/catalog.js');
        return ['sketch', 'palette'].map(type => {
            const {width, height} = tile(type);
            const {name, access} = catalog.get(type);
            return [name, access, width, height];
        });
    }""") == [["Sketchpad", "Offline", 2, 2], ["Color palette", "Offline", 1, 1]]
    widgets = [mount(page, kind) for kind in ["sketch", "palette"]]
    for direction, scheme, w, h in [
        ("ltr", "light", 192, 232), ("rtl", "dark", 230, 246),
        ("rtl", "light", 320, 252), ("ltr", "dark", 520, 570)
    ]:
        page.evaluate("dir => document.documentElement.dir = dir", direction)
        page.emulate_media(color_scheme=scheme, reduced_motion="reduce")
        for widget in widgets:
            resize(widget, w, h)
            issues = widget.evaluate("""el => {
                const bad = [];
                if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
                    bad.push([el.scrollWidth, el.scrollHeight]);
                for (const control of el.shadowRoot.querySelectorAll('input, button, canvas')) {
                    const {width, height, x, y} = control.getBoundingClientRect();
                    if (!width && !height) continue;
                    const target = el.shadowRoot.elementFromPoint(x+width/2, y+height/2);
                    if (width < 28 || height < 28 || !control.contains(target))
                        bad.push([control.outerHTML.slice(0, 90), width, height]);
                }
                return bad;
            }""")
            assert not issues, (widget.get_attribute("id"), direction, w, h, issues)


def check_rtl(page):
    page.evaluate("""() => {
        document.documentElement.lang = 'ar';
        document.documentElement.dir = 'rtl';
        window.getLanguageStatus = () => 'ar_SA';
        window.getTranslation = (key, fallback) => fallback;
    }""")
    palette = mount(page, "palette", 192, 232)
    pad = mount(page, "sketch", 192, 232)
    expect(pad.locator("canvas")).not_to_have_attribute("aria-label", "Drawing canvas")
    expect(palette.locator(".generate")).not_to_have_attribute("aria-label", "Regenerate")
    palette.locator(".seed .copy").click()
    expect(palette.get_by_role("status")).to_have_text(re.compile(r"^(?!Copied ).*#6750A4"))
    assert page.evaluate("copies") == ["#6750A4"]
    for widget in (palette, pad):
        assert widget.evaluate("el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for check in (check_palette, check_sketch, check_inputs, check_failures, check_abort,
                              check_bounds, check_layout, check_rtl):
                    with fixture(browser) as page:
                        check(page)
                    print(engine.name, check.__name__, "passed", flush=True)
            finally:
                browser.close()
