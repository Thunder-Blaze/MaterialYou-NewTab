"""Offline browser tests for the five local utility widgets. Run with python tests/utilities.py."""
import argparse
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


WIDGETS = Path(__file__).resolve().parents[1] / "widgets"
ORIGIN = "https://utilities.test"
MODULES = {"calculator", "converter", "battery", "devtools", "snippets"}


def setup(browser):
    page = browser.new_page()
    page.set_default_timeout(3000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        url = urlsplit(route.request.url)
        if url.hostname == "utilities.test":
            if url.path == "/":
                return route.fulfill(content_type="text/html", body="""<!doctype html>
                    <meta charset="utf-8">
                    <meta http-equiv="Content-Security-Policy" content="script-src 'self'; connect-src 'none'">
                    <style>
                        body { background: #dce6fb; margin: 24px; }
                        #host {
                            --ink: #192f48; --surface: #f6f9ff; --accent: #4979c5;
                            --soft: color-mix(in srgb, var(--accent) 12%, var(--surface));
                            --line: color-mix(in srgb, var(--ink) 18%, transparent);
                            color: var(--ink);
                            background: var(--surface);
                            font: 14.4px/1.5 system-ui, sans-serif;
                            padding: 18px;
                            border-radius: 28px;
                            width: 232px;
                            height: 250px;
                        }
                        #host.dark {
                            color-scheme: dark;
                            --ink: #d9e6ff; --surface: #192235; --accent: #93bcff;
                        }
                    </style>
                    <div id="host"></div>""")
            for module in MODULES:
                if url.path == f"/{module}.js":
                    return route.fulfill(content_type="text/javascript", path=WIDGETS / f"{module}.js")
        errors.append(f"Unexpected request for {url}")
        route.abort()

    page.route("**/*", serve)
    page.goto(ORIGIN)
    page.evaluate("""() => {
        const shadow = document.querySelector('#host').attachShadow({mode: 'open'});
        const style = document.createElement('style');
        style.textContent = `
            * { box-sizing:border-box; min-width:0 }
            .content { height:100%; overflow-wrap:anywhere }
            .stack { display:grid; gap:10px; align-content:start }
            .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center }
            button, input, textarea, select {
                padding:8px 11px; font:inherit; color:inherit; background:var(--surface);
                max-width:100%; border:1px solid var(--line); border-radius:13px;
            }
            button { cursor:pointer; border:0; border-radius:24px; background:var(--soft) }
            button:disabled { opacity:.5; cursor:default }
            .muted, small { opacity:.8; font-size:.875em }
            [hidden] { display:none !important }
            :focus-visible { outline:2px solid currentColor; outline-offset:-2px }
        `;
        window.root = document.createElement('div');
        root.className = 'content';
        shadow.append(style, root);
        window.data = null;
        window.failWrite = false;
        window.mountWidget = async (name, locale = 'en-US') => {
            window.controller?.abort();
            root.replaceChildren();
            window.controller = new AbortController();
            const {mount} = await import('/' + name + '.js');
            mount({
                root, signal: controller.signal, locale, id: name + '-1',
                read: () => structuredClone(data),
                write(value) {
                    if (failWrite) return false;
                    window.data = JSON.parse(JSON.stringify(value));
                    return true;
                }
            });
        };
    }""")
    return page, errors


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def check_width(page):
    assert page.evaluate("root.scrollWidth <= root.clientWidth + 1"), page.evaluate("root.scrollWidth")


def check_fit(page):
    issues = page.evaluate("""() => {
        const issues = [];
        if (root.scrollWidth > root.clientWidth + 1 || root.scrollHeight > root.clientHeight + 1)
            issues.push([root.clientWidth, root.clientHeight, root.scrollWidth, root.scrollHeight]);
        for (const el of root.querySelectorAll('button, input, textarea, select')) {
            const {width, height, x, y} = el.getBoundingClientRect();
            if (!width && !height) continue;
            const name = el.getAttribute('aria-label') || el.textContent;
            if (width < 24 || height < 24) issues.push([name, width, height]);
            const hit = root.getRootNode().elementFromPoint(x + width / 2, y + height / 2);
            if (!el.contains(hit)) issues.push([name, 'covered by', hit?.tagName]);
        }
        return issues;
    }""")
    assert not issues, issues


def check_calculator(page):
    page.evaluate("mountWidget('calculator')")
    entry = page.get_by_label("Expression")
    result = page.get_by_label("Result", exact=True)
    for expression, answer in [
        ("2 + 3 × 4", "14"), ("(2 + 3) * 4", "20"), ("-2^2", "-4"), ("2^3^2", "512"),
        ("2^-3", "0.125"), ("0.1 + 0.2", "0.3"), ("50% × 12", "6"), ("1e3 + .5", "1000.5"),
    ]:
        entry.fill(expression)
        entry.press("Enter")
        assert result.inner_text() == answer, (expression, result.inner_text())
    button(page, "Clear").click()
    for key in ["8", "Divide", "2", "Equals", "Add", "3", "Equals"]:
        button(page, key).click()
    assert result.inner_text() == "7"
    entry.fill("2+3")
    for key in ["Enter", "*", "4", "Enter"]:
        entry.press(key)
    assert result.inner_text() == "20"
    entry.press("Escape")
    assert entry.input_value() == "" and result.inner_text() == "0"
    entry.press("Tab")
    for key in ["Home", "ArrowRight", "ArrowDown", "Enter"]:
        page.keyboard.press(key)
    assert entry.input_value() == "8"
    entry.fill("123")
    entry.evaluate("input => input.setSelectionRange(1, 2)")
    button(page, "Backspace").click()
    assert entry.input_value() == "13"
    page.get_by_label("Calculator mode").select_option("scientific")
    for expression, expected in [
        ("sin(30) + cos(60)", "1"), ("2sqrt(9) + log(100)", "8"),
        ("cos(90) + sin(180)", "0"), ("tan(180)", "0"),
    ]:
        entry.fill(expression)
        entry.press("=")
        assert result.inner_text() == expected
    entry.fill("-2")
    for key in ["Equals", "Square", "Equals", "Reciprocal", "Equals"]:
        button(page, key).click()
    assert result.inner_text() == "0.25"
    for bad in ["", "2..3", "1/0", "sqrt(-1)", "tan(90)", "2+(", "window.x=1", "constructor(1)"]:
        entry.fill(bad)
        entry.press("Enter")
        if bad:
            assert entry.get_attribute("aria-invalid") == "true", bad
    assert page.evaluate("window.x === undefined")
    page.get_by_label("Angle unit").select_option("rad")
    page.evaluate("window.failWrite = true")
    page.get_by_label("Angle unit").select_option("deg")
    assert "Could not save" in page.get_by_text("Could not save settings.").inner_text()
    check_fit(page)
    page.evaluate("window.failWrite = false")
    page.evaluate("mountWidget('calculator')")
    assert page.get_by_label("Angle unit").input_value() == "rad"
    entry.fill("sin(π/2)")
    entry.press("Enter")
    assert result.inner_text() == "1"
    check_width(page)
    page.evaluate("controller.abort()")
    button(page, "Clear").click()
    assert entry.input_value() == "sin(π/2)"
    for locale, expression, answer in [("de-DE", "2,5*2,5", "6,25"), ("ar-EG", "٢٫٥+١", "٣٫٥")]:
        page.evaluate("locale => mountWidget('calculator', locale)", locale)
        entry.fill(expression)
        entry.press("Enter")
        assert result.inner_text() == answer
        check_fit(page)


def check_converter(page):
    page.evaluate("mountWidget('converter')")
    category = page.get_by_label("Measurement")
    amount = page.get_by_label("Value", exact=True)
    result = page.get_by_label("Converted value")
    for kind, source, target, number, expected in [
        ("Length", "mi", "km", "1", "1.609344 km"), ("Temperature", "°F", "°C", "-40", "-40 °C"),
        ("Temperature", "K", "°C", "273.15", "0 °C"), ("Temperature", "°F", "K", "-459.67", "0 K"),
        ("Mass", "lb", "kg", "1", "0.45359237 kg"),
        ("Volume", "US gal", "US fl oz", "1", "128 US fl oz"), ("Area", "ac", "ft²", "1", "43,560 ft²"),
        ("Speed", "m/s", "km/h", "1", "3.6 km/h"), ("Time", "h", "s", "1", "3,600 s"),
        ("Data", "KiB", "B", "1", "1,024 B"),
    ]:
        category.select_option(kind)
        page.get_by_role("combobox", name="From", exact=True).select_option(source)
        page.get_by_role("combobox", name="To", exact=True).select_option(target)
        amount.fill(number)
        assert result.inner_text() == expected, (kind, result.inner_text())
        check_width(page)
    button(page, "Swap units").click()
    amount.fill("1024")
    assert result.inner_text() == "1 KiB"
    amount.fill("1e-10")
    assert "E-" in result.inner_text() and result.inner_text().endswith(" KiB")
    check_fit(page)
    amount.fill("0")
    assert result.inner_text() == "0 KiB"
    amount.fill("")
    assert result.inner_text() == "Enter a number"
    page.evaluate("mountWidget('converter', 'de-DE')")
    assert category.input_value() == "Data"
    amount.fill("1536")
    assert result.inner_text() == "1,5 KiB"
    page.evaluate("window.failWrite = true")
    category.select_option("Temperature")
    amount.fill("0")
    assert result.inner_text() == "32 °F"
    assert "Could not save" in page.locator("span").inner_text()


def check_battery(page):
    page.evaluate("""() => {
        window.battery = Object.assign(new EventTarget(), {
            level: 0.75, charging: false, chargingTime: Infinity, dischargingTime: 3660
        });
        Object.defineProperty(navigator, 'getBattery', {configurable: true, value: () => Promise.resolve(battery)});
    }""")
    page.evaluate("mountWidget('battery')")
    status = page.get_by_role("status")
    assert "75%" in status.inner_text() and "remaining" in status.inner_text()
    assert page.get_by_label("Battery level").evaluate("meter => meter.value") == 0.75
    page.evaluate("""() => {
        battery.charging = true;
        battery.chargingTime = 600;
        battery.dispatchEvent(new Event('chargingchange'));
    }""")
    assert "Charging" in status.inner_text() and "until full" in status.inner_text()
    page.evaluate("battery.level = NaN; battery.dispatchEvent(new Event('levelchange'))")
    assert "unavailable" in status.inner_text() and page.locator("meter").count() == 0
    page.evaluate("battery.level = 0.753; battery.dispatchEvent(new Event('levelchange'))")
    assert "75.3%" in status.inner_text()
    assert page.get_by_label("Battery level").evaluate("meter => meter.value") == 0.753
    check_fit(page)
    page.evaluate("battery.level = 1; battery.dispatchEvent(new Event('levelchange'))")
    assert "Fully charged" in status.inner_text() and "until full" not in status.inner_text()
    check_width(page)
    page.evaluate("controller.abort(); battery.level = 0.1; battery.dispatchEvent(new Event('levelchange'))")
    assert "Fully charged" in status.inner_text()
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'getBattery', {value: () => new Promise(r => window.finish = r)});
    }""")
    page.evaluate("mountWidget('battery')")
    page.evaluate("controller.abort(); finish(battery)")
    assert page.locator("meter").count() == 0
    for value in ["undefined", "() => Promise.reject(new Error('denied'))"]:
        page.evaluate(f"Object.defineProperty(navigator, 'getBattery', {{value: {value}}}); void 0")
        page.evaluate("mountWidget('battery')")
        assert "battery" in status.inner_text().lower() and page.locator("meter").count() == 0


def check_devtools(page):
    page.evaluate("mountWidget('devtools')")
    editor = page.locator("textarea")
    tool = page.get_by_label("Tool")
    source = r'{"id":9007199254740993,"s":"a \"quoted\", value","items":[{},[],true,null,-1e+20]}'
    editor.fill(source)
    button(page, "Format").click()
    assert '\n  "id": 9007199254740993,' in editor.input_value()
    button(page, "Minify").click()
    assert editor.input_value() == source
    editor.press("Control+Enter")
    assert '\n  "id": 9007199254740993,' in editor.input_value()
    editor.press("Control+Shift+Enter")
    assert editor.input_value() == source
    editor.fill("{bad}")
    button(page, "Format").click()
    assert editor.input_value() == "{bad}" and "Invalid JSON" in page.get_by_role("status").inner_text()
    tool.select_option("Base64")
    editor.fill("hello")
    editor.press("Control+Enter")
    assert editor.input_value() == "aGVsbG8="
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.reject(new Error('denied'))}});
    }""")
    button(page, "Copy").click()
    assert editor.evaluate("el => el.selectionStart === 0 && el.selectionEnd === el.value.length")
    assert "selected" in page.get_by_role("status").inner_text()
    text = "नमस्ते 😃 café" * 1300
    editor.fill(text)
    button(page, "Encode").click()
    assert editor.input_value().isascii()
    button(page, "Decode").click()
    assert editor.input_value() == text
    for bad in ("!!!", "/w=="):
        editor.fill(bad)
        button(page, "Decode").click()
        assert editor.input_value() == bad and editor.get_attribute("aria-invalid") == "true"
    tool.select_option("UUID")
    button(page, "Generate UUID").click()
    uuid = r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"
    assert re.fullmatch(uuid, editor.input_value())
    assert editor.evaluate("el => el.readOnly")
    check_fit(page)
    assert page.evaluate("data") == {"tool": "UUID"}
    tool.select_option("JSON")
    assert editor.input_value() == "{bad}"
    check_width(page)
    page.evaluate("mountWidget('devtools')")
    assert editor.input_value() == ""


def check_snippets(page):
    page.evaluate("""() => {
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copied = text; }}});
    }""")
    page.evaluate("mountWidget('snippets')")
    picker = page.get_by_label("Saved snippets")
    title = page.get_by_label("Snippet title")
    code = page.get_by_label("Code", exact=True)
    source = "<img src=x onerror=alert(1)>\n    console.log('🌟');\n"
    title.fill("<b>Example</b>")
    title.press("Enter")
    assert code.evaluate("el => el === el.getRootNode().activeElement")
    code.fill(source)
    code.press("Control+s")
    assert page.locator("img, b").count() == 0
    button(page, "New").click()
    title.fill("Second")
    code.fill("return 42;")
    assert picker.is_disabled()
    button(page, "Save").click()
    page.evaluate("mountWidget('snippets')")
    assert title.input_value() == "<b>Example</b>" and code.input_value() == source
    button(page, "Copy").click()
    assert page.evaluate("window.copied") == source
    code.fill("pending edit")
    page.evaluate("window.failWrite = true")
    button(page, "Save").click()
    assert "Could not save" in page.get_by_role("status").inner_text()
    assert code.input_value() == "pending edit"
    button(page, "Discard edits").click()
    assert code.input_value() == source
    button(page, "Delete").click()
    button(page, "Confirm delete").click()
    assert title.input_value() == "<b>Example</b>"
    page.evaluate("window.failWrite = false")
    picker.select_option(label="Second")
    button(page, "Delete").click()
    button(page, "Cancel").click()
    assert len(page.evaluate("data.snippets")) == 2
    button(page, "Delete").click()
    check_fit(page)
    button(page, "Confirm delete").press("Escape")
    assert len(page.evaluate("data.snippets")) == 2 and button(page, "Delete").is_visible()
    button(page, "Delete").click()
    button(page, "Confirm delete").click()
    assert page.evaluate("data.snippets") == [{"title": "<b>Example</b>", "code": source}]
    title.fill("Renamed")
    code.fill("const nested = { value: true };")
    button(page, "Save").click()
    page.evaluate("mountWidget('snippets')")
    assert title.input_value() == "Renamed" and code.input_value() == "const nested = { value: true };"
    button(page, "Delete").click()
    button(page, "Confirm delete").click()
    assert page.evaluate("data.snippets") == [] and code.input_value() == ""
    check_width(page)


def check_layouts(page):
    page.evaluate("""() => {
        const battery = Object.assign(new EventTarget(), {level: 0.12, charging: false, dischargingTime: 3600});
        Object.defineProperty(navigator, 'getBattery', {value: () => Promise.resolve(battery)});
    }""")
    for name, saved in [
        ("calculator", {}), ("calculator", {"mode": "scientific"}),
        ("converter", {"category": "Speed"}), ("converter", {"category": "Data"}),
        ("battery", {}), ("devtools", {}), ("devtools", {"tool": "UUID"}),
        ("snippets", {}), ("snippets", {"snippets": [{"title": "Long " * 30, "code": "return 1;\n" * 30}]}),
    ]:
        page.evaluate("([name, saved]) => { window.data = saved; return mountWidget(name); }", [name, saved])
        for width, height, rtl in [(232, 250, False), (232, 250, True), (232, 604, False), (510, 604, True)]:
            page.set_viewport_size({"width": max(width + 84, 320), "height": 720})
            page.evaluate("""([w, h, rtl]) => {
                const host = document.querySelector('#host');
                host.style.width = w + 'px';
                host.style.height = h + 'px';
                host.dir = rtl ? 'rtl' : 'ltr';
                host.classList.toggle('dark', rtl);
            }""", [width, height, rtl])
            try:
                check_fit(page)
            except AssertionError as error:
                raise AssertionError((name, saved, width, height, rtl, error)) from error


def check_instances(page):
    page.evaluate("""async names => {
        const cancelled = new AbortController();
        cancelled.abort();
        for (const name of names) {
            const {mount} = await import('/' + name + '.js');
            mount({root, signal: cancelled.signal, read: () => null, write: () => false, locale: 'en', id: name});
            if (root.childNodes.length) throw new Error(name + ' mounted after cancellation');
        }

        const {mount} = await import('/snippets.js');
        document.querySelector('#host').style.width = '600px';
        window.stores = {};
        for (const id of ['first', 'second']) {
            const container = document.createElement('section');
            root.append(container);
            stores[id] = {snippets: [{title: id, code: id}]};
            mount({
                root: container, signal: new AbortController().signal, locale: 'en', id,
                read: () => structuredClone(stores[id]),
                write: value => { stores[id] = structuredClone(value); return true; }
            });
        }
    }""", sorted(MODULES))
    first, second = page.locator("section").all()
    first.get_by_label("Code", exact=True).fill("changed")
    button(first, "Save").click()
    assert page.evaluate("stores.first.snippets[0].code") == "changed"
    assert second.get_by_label("Code", exact=True).input_value() == "second"
    assert page.evaluate("stores.second.snippets[0].code") == "second"
    check_width(page)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in [playwright.chromium, playwright.firefox]:
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for check in (check_calculator, check_converter, check_battery, check_devtools,
                              check_snippets, check_layouts, check_instances):
                    page, errors = setup(browser)
                    check(page)
                    assert not errors, errors
                    page.close()
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
