"""Run with python tests/custom.py. Exercise the renderer offline in both supported engines."""
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route


def check(browser):
    context = browser.new_context(timezone_id="UTC")
    page = context.new_page()
    requests, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_request(route):
        url = route.request.url
        if url == ORIGIN + "/custom":
            return route.fulfill(content_type="text/html", body="""<!doctype html>
                <html lang="en"><style>
                body {font: 15px system-ui; --surface:#e2eeff; --ink:#1b3041; --accent:#3569b2}
                #root {width:250px; min-height:235px; background:var(--surface)}
                </style><main id="root"></main><button id="outside">Outside</button></html>""")
        if url.startswith(ORIGIN + "/"):
            return local_route(route, [])
        requests.append(url)
        return route.fulfill(content_type="text/html", body="<title>Destination</title>")

    context.route("**/*", route_request)
    page.clock.install(time=datetime(2026, 5, 1, 23, 59, 10, tzinfo=timezone.utc))
    page.goto(ORIGIN + "/custom")
    page.evaluate("""async () => {
        const {mount, renderDesign} = await import('/widgets/custom.js');
        const {defaultDesign} = await import('/dashboard/design.js');
        window.root = document.querySelector('#root');
        window.life = new AbortController();
        window.saved = null;
        window.writes = 0;
        window.live = (blocks, options = {}, locale = 'en-GB') => mount({
            id: 'sample', root, signal: life.signal, locale,
            design: {...defaultDesign(), blocks, ...options},
            read: () => structuredClone(saved),
            write: state => {
                writes++;
                if (window.failSave) return false;
                window.saved = structuredClone(state);
                return true;
            }
        });
        window.preview = (options = {}) => renderDesign(root, {...defaultDesign(), ...options}, {
            signal: life.signal, locale: 'en-GB', preview: true,
            read() { throw Error('Preview read private state'); },
            write() { throw Error('Preview wrote private state'); }
        });
    }""")
    root = page.locator("#root")
    original = page.locator("#outside").evaluate("button => getComputedStyle(button).backgroundColor")

    # Text stays literal, links have no navigable preview target, and styles stay scoped.
    text = '<img src="https://remote.test/pixel" onerror="alert(1)">'
    link = {"kind": "link", "text": "Visit", "url": "https://münchen.example:8443/path"}
    blocks = [
        {"kind": "heading", "text": "Today"},
        {"kind": "text", "text": text},
        {"kind": "divider", "text": "Work"},
        {"kind": "progress", "text": "Reading", "value": 72},
        {"kind": "counter", "text": "Tasks", "value": 3},
        link,
    ]
    page.evaluate("blocks => preview({blocks, tone:'ocean', align:'center'})", blocks)
    expect(root.get_by_role("heading")).to_have_text("Today")
    expect(root.locator("p")).to_have_text(text)
    expect(root.get_by_role("separator")).to_have_count(1)
    expect(root.get_by_role("progressbar", name="Reading")).to_have_js_property("value", 72)
    expect(root.locator("img, a, iframe, script, [href]")).to_have_count(0)
    expect(root.locator("bdi")).to_have_text("xn--mnchen-3ya.example:8443")
    expect(root.get_by_role("button", name="Increase Tasks")).to_be_disabled()
    assert page.locator("#outside").evaluate("button => getComputedStyle(button).backgroundColor") == original
    assert not requests
    page.evaluate("() => preview({blocks:[{kind:'link', text:'Bad', url:'javascript:alert(1)'}]})")
    expect(root.locator("*")).to_have_count(0)

    # A minute boundary also rolls the date over at midnight. Replacing a render stops its timer.
    page.evaluate("""() => {
        preview();
        window.oldClock = root.firstChild.shadowRoot.querySelector('.clock time');
        preview();
    }""")
    expect(root.locator(".clock time")).to_have_text("23:59")
    expect(root.locator(".date time")).to_contain_text("1 May")
    page.clock.fast_forward(61000)
    expect(root.locator(".clock time")).to_have_text("00:00")
    expect(root.locator(".date time")).to_contain_text("2 May")
    assert page.evaluate("oldClock.textContent") == "23:59"
    page.evaluate("preview({blocks: [{kind: 'date', text: 'Today'}]})")
    page.clock.fast_forward(86_400_000)
    expect(root.locator(".date time")).to_contain_text("3 May")

    # Even duplicate counters have independent persisted values, controlled by native buttons.
    counters = [{"kind": "counter", "text": "Cups", "value": 0}] * 2 + [
        {"kind": "counter", "text": "Pages", "value": 99}
    ]
    page.evaluate("blocks => live(blocks)", counters)
    cups = root.get_by_role("button", name="Increase Cups")
    pages = root.get_by_role("button", name="Increase Pages")
    expect(root.get_by_role("button", name="Decrease Cups").first).to_be_disabled()
    cups.first.press("Enter")
    cups.last.press("Space")
    cups.last.press("Enter")
    pages.click()
    expect(pages).to_be_disabled()
    expect(root.locator("output")).to_have_text(["1", "2", "100"])
    page.evaluate("blocks => live(blocks)", [counters[2], blocks[0], *counters[:2]])
    expect(root.locator("output")).to_have_text(["100", "1", "2"])
    page.evaluate("window.failSave = true")
    cups.first.click()
    expect(root.locator("output")).to_have_text(["100", "1", "2"])
    page.evaluate("""blocks => {
        window.failSave = false;
        saved.counters[0].value = -2;
        live(blocks);
    }""", counters)
    expect(root.locator("output")).to_have_text(["0", "2", "100"])
    before = page.evaluate("writes")
    page.evaluate("life.abort()")
    cups.first.click()
    assert page.evaluate("writes") == before

    # Long unbroken text, a narrow dark RTL card, and translated numerals.
    page.evaluate("""blocks => {
        window.life = new AbortController();
        root.dir = 'rtl';
        root.style.cssText = 'width:160px;--surface:#19202a;--ink:#eff4ff;--accent:#bbd4ff';
        live(blocks, {tone:'plum'}, 'ar-EG');
    }""", [{**block, "text": "م" * 180} for block in blocks])
    assert root.evaluate("node => node.scrollWidth <= node.clientWidth")
    assert root.locator(".design").evaluate("node => getComputedStyle(node).direction") == "rtl"
    assert root.locator("bdi").evaluate("node => getComputedStyle(node).direction") == "ltr"
    expect(root.locator("output")).to_have_text(page.evaluate("new Intl.NumberFormat('ar-EG').format(3)"))
    assert not requests
    anchor = root.get_by_role("link")
    expect(anchor).to_contain_text("xn--mnchen-3ya.example:8443")
    with context.expect_page() as opened:
        anchor.press("Enter")
    destination = opened.value
    destination.wait_for_load_state()
    assert requests == ["https://xn--mnchen-3ya.example:8443/path"]
    assert destination.evaluate("window.opener === null && document.referrer === ''")
    destination.close()

    # Exercise the real dashboard host's storage and disconnection lifecycle.
    page.evaluate("""async () => {
        life.abort();
        await import('/dashboard/host.js');
        const {tile} = await import('/dashboard/catalog.js');
        const {design} = tile('custom');
        design.blocks = [{kind: 'counter', text: 'Rounds', value: 5}];
        window.addCopy = id => {
            const host = document.createElement('mynt-widget');
            host.design = design;
            Object.assign(host.dataset, {id, type: 'custom'});
            document.body.append(host);
        };
        addCopy('first');
        addCopy('second');
    }""")
    copies = page.locator("mynt-widget")
    expect(copies.locator("output")).to_have_text(["5", "5"])
    copies.first.get_by_role("button", name="Increase Rounds").click()
    expect(copies.locator("output")).to_have_text(["6", "5"])
    copies.first.evaluate("node => node.remove()")
    page.evaluate("addCopy('first')")
    expect(copies.locator("output")).to_have_text(["5", "6"])
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            browser = engine.launch()
            try:
                check(browser)
                print(engine.name, "custom widgets passed")
            finally:
                browser.close()
