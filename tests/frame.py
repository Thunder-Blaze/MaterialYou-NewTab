"""Run with python tests/frame.py. Exercise the local widget sandbox without a server or network."""
import json
from pathlib import Path
import re
from shutil import copyfile
from tempfile import TemporaryDirectory
from time import monotonic

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, ROOT


def load_frame(page, sandbox="allow-scripts"):
    page.evaluate("""sandbox => new Promise(resolve => {
        const frame = document.createElement("iframe");
        if (sandbox) frame.setAttribute("sandbox", sandbox);
        frame.src = "widgets/frame.html";
        frame.onload = () => resolve();
        document.body.replaceChildren(frame);
        document.body.dataset.replies = 0;
        window.replies = [];
        window.init = options => {
            const {port1, port2} = new MessageChannel();
            window.control = port1;
            port1.onmessage = event => document.body.dataset.replies = replies.push(event.data);
            const message = {type: "mynt-init", html: '<span id="out"></span>', ...options};
            frame.contentWindow.postMessage(message, "*", [port2]);
        };
    })""", sandbox)
    return page.frames[1]


def initialize(page, **options):
    page.evaluate("options => init(options)", options)
    expect(page.locator("body")).to_have_attribute("data-replies", "1")
    return page.evaluate("replies[0]")


def send_ignored_init(page, frame):
    # Wait for actual delivery before asserting that the frame stayed unchanged.
    frame.evaluate("""() => addEventListener("message", () => {
        document.documentElement.dataset.delivered = "yes";
    }, {once: true})""")
    page.evaluate("init({html: '<p>unexpected</p>', javascript: 'throw Error()'})")
    expect(frame.locator("html")).to_have_attribute("data-delivered", "yes")


def expect_stopped(page):
    deadline = monotonic() + 3
    while page.workers and monotonic() < deadline:
        page.wait_for_timeout(20)
    assert not page.workers, "Widget worker is still alive"


def check_isolation(page):
    frame = load_frame(page)
    assert frame.evaluate("""() => {
        const denied = fn => { try { fn(); return false } catch { return true } };
        return self.origin === "null" && !globalThis.chrome?.storage && !globalThis.chrome?.runtime?.id
            && denied(() => parent.document) && denied(() => localStorage) && denied(() => indexedDB.open("test"));
    }""")
    result = initialize(page, html="""
        <a href="https://outside.invalid/leave" id="link">Link</a>
        <meta http-equiv="refresh" content="0;url=https://outside.invalid/refresh">
        <img src="https://outside.invalid/img" onerror="document.body.replaceChildren()">
        <button id="go"><span>Run</span></button><span id="out"></span><div id="other">Other</div>
        """, css="""
        @import "https://outside.invalid/styles";
        #go { color: var(--accent); background: var(--surface) url(https://outside.invalid/pixel); }
        """, theme={"ink": "#123456", "surface": "#ffffff", "accent": "#aabbcc", "font": "monospace"},
        javascript="""
        globalThis.postMessage?.({type: "escape"});
        widget.on("go", () => widget.text("out", "<img src=x>"));
        widget.on("other", () => setTimeout(() => widget.text("out", 42), 10));
        (async () => {
            const denied = async fn => { try { await fn(); return false } catch { return true } };
            const checks = [
                self.origin === "null", typeof document === "undefined", typeof window === "undefined",
                typeof parent === "undefined", typeof localStorage === "undefined", !globalThis.chrome?.storage,
                typeof Worker === "undefined", typeof postMessage === "undefined",
                await denied(() => indexedDB.open("test")),
                await denied(() => fetch("https://outside.invalid/data")),
                await denied(() => fetch("https://mynt.test/data")),
                await denied(() => importScripts("https://mynt.test/same-site.js")),
                await denied(() => import("https://mynt.test/dynamic.js")),
                await denied(() => Function("return 1")())
            ];
            widget.text("out", checks.every(Boolean) ? "isolated" : JSON.stringify(checks));
        })();
        """)
    assert result == {"type": "ready"}, result
    output = frame.locator("#out")
    expect(output).to_have_text("isolated")
    expect(output).to_have_css("color", "rgb(18, 52, 86)")
    expect(output).to_have_css("font-family", "monospace")
    expect(frame.locator("#go")).to_have_css("color", "rgb(170, 187, 204)")
    expect(frame.locator("#go")).to_have_css("background-color", "rgb(255, 255, 255)")
    frame.locator("#link").click()
    frame.locator("#go span").click()
    expect(output).to_have_text("<img src=x>")
    expect(output.locator("img")).to_have_count(0)
    frame.locator("#other").click()
    expect(output).to_have_text("42")
    frame.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))")
    frame.locator("#go").press("Escape")
    expect(page.locator("body")).to_have_attribute("data-replies", "2")
    assert len(page.workers) == 1
    page.evaluate("control.postMessage({type: 'dispose'})")
    expect_stopped(page)
    assert page.evaluate("replies") == [{"type": "ready"}, {"type": "escape"}]


def check_protocol(page):
    frame = load_frame(page)
    frame.evaluate("""() => {
        const {port2} = new MessageChannel();
        self.postMessage({type: "mynt-init", html: "wrong source"}, "*", [port2]);
    }""")
    page.evaluate("""() => {
        const message = {type: "mynt-init", html: "wrong ports"};
        frames[0].postMessage(message, "*");
        frames[0].postMessage(message, "*", [new MessageChannel().port2, new MessageChannel().port2]);
    }""")
    assert initialize(page, html="<p>Static</p>") == {"type": "ready"}
    send_ignored_init(page, frame)
    expect(frame.locator("#widget")).to_have_text("Static")
    assert page.evaluate("replies") == [{"type": "ready"}]
    assert not page.workers

    frame = load_frame(page)
    assert initialize(page, javascript="""
        let n = 0;
        const timer = setInterval(() => {
            widget.text("out", ++n);
            if (n === 3) clearInterval(timer);
        }, 20);
    """) == {"type": "ready"}
    expect(frame.locator("#out")).to_have_text("3")
    frame.evaluate("dispatchEvent(new Event('pagehide'))")
    expect_stopped(page)

    for script, reason in [
        ("const ;", "SyntaxError"),
        ("throw new Error('broken')", "broken"),
        ("widget.text('missing', 1)", "not found"),
        ("widget.on('out', 123)", "callback"),
        ("widget.text('out', 'x'.repeat(4097))", "too long"),
        ("for(let i=0; i<101; i++) widget.text('out', i)", "Too many"),
        ({"type": "escape"}, "Invalid"),
        ("x" * 65537, "oversized"),
        ("while (true) {}", "stopped responding"),
    ]:
        load_frame(page)
        result = initialize(page, javascript=script)
        assert result["type"] == "error" and reason in result["message"], result
        expect_stopped(page)

    for handler, reason in [("Promise.reject('failed')", "promise rejection"), ("while (true) {}", "stopped responding")]:
        frame = load_frame(page)
        script = f"widget.on('out', () => {{ {handler} }})"
        assert initialize(page, javascript=script) == {"type": "ready"}
        frame.locator("#out").evaluate("node => node.click()")
        expect(page.locator("body")).to_have_attribute("data-replies", "2")
        result = page.evaluate("replies[1]")
        assert result["type"] == "error" and reason in result["message"], result
        expect_stopped(page)


def check_inert(page, sandbox):
    frame = load_frame(page, sandbox)
    send_ignored_init(page, frame)
    expect(frame.locator("#widget")).to_be_empty()
    assert not page.evaluate("replies") and not page.workers


def check_hosted(engine):
    browser = engine.launch()
    try:
        page = browser.new_page()
        page.set_default_timeout(8000)
        requests, errors = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def offline(route):
            url = route.request.url
            if url == ORIGIN + "/demo/":
                return route.fulfill(content_type="text/html", body="<!doctype html><body></body>")
            for filename in ("frame.html", "frame.js"):
                if url == ORIGIN + "/demo/widgets/" + filename:
                    return route.fulfill(path=ROOT / "widgets" / filename)
            requests.append(url)
            route.abort()

        page.context.route("**/*", offline)
        page.goto(ORIGIN + "/demo/")
        if engine.name == "chromium":
            check_isolation(page)
            check_protocol(page)
            check_inert(page, "allow-scripts allow-same-origin")
        else:
            check_inert(page, "allow-scripts")
        assert not requests and not errors, (requests, errors)
    finally:
        browser.close()


def check_extension(engine):
    with TemporaryDirectory(prefix="mynt-widget-") as temp:
        extension = Path(temp) / "extension"
        (extension / "widgets").mkdir(parents=True)
        for name in ("frame.html", "frame.js"):
            copyfile(ROOT / "widgets" / name, extension / "widgets" / name)
        manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
        (extension / "manifest.json").write_text(json.dumps({
            "manifest_version": 3, "name": "Widget sandbox test", "version": "1.0", "permissions": ["storage"],
            "background": {"service_worker": "background.js"},
            "sandbox": manifest["sandbox"], "content_security_policy": manifest["content_security_policy"],
        }))
        (extension / "background.js").write_text("chrome.runtime.onInstalled.addListener(() => {});")
        (extension / "index.html").write_text("<!doctype html><body></body>")
        context = engine.launch_persistent_context(
            str(Path(temp) / "profile"), channel="chromium", headless=True,
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}",
                  "--disable-background-networking", "--no-first-run"],
        )
        try:
            context.set_default_timeout(8000)
            requests = []

            def offline(route):
                requests.append(route.request.url)
                route.abort()

            context.route(re.compile(r"^https?://"), offline)
            service = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
            page = context.new_page()
            page.goto(service.url.removesuffix("background.js") + "index.html")
            assert page.evaluate("!!chrome.storage.local")
            check_isolation(page)
            assert not requests, requests
        finally:
            context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        check_hosted(playwright.chromium)
        check_hosted(playwright.firefox)
        check_extension(playwright.chromium)
    print("Local widget frame, worker isolation, lifecycle, Firefox guard and Chromium extension passed")
