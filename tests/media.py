"""Offline checks for six media and reading widgets. Run with python tests/media.py."""
import argparse
import base64
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
import wave

from playwright.sync_api import expect, sync_playwright


WIDGETS = Path(__file__).resolve().parents[1] / "widgets"
ORIGIN = "https://media.test"
MODULES = ("photos", "music", "ambient", "quotes", "vocabulary", "facts")
GIF = base64.b64decode("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==")


def setup(browser):
    page = browser.new_page(timezone_id="America/New_York")
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route(request):
        url = request.request.url
        if url == ORIGIN + "/":
            return request.fulfill(content_type="text/html", body="""<!doctype html>
                <meta charset="utf-8">
                <meta http-equiv="Content-Security-Policy"
                      content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; font-src 'self'; media-src blob:; img-src blob:">
                <style>
                    @font-face { font-family: Poppins; src: url(/Poppins-Regular.ttf); }
                    main {
                        --surface:#e2eeff; --ink:#1b3041; --accent:#3569b2;
                        --soft:color-mix(in srgb,var(--accent) 12%,var(--surface));
                        --line:color-mix(in srgb,var(--ink) 18%,transparent);
                        font: .9rem/1.5 Poppins, sans-serif; color:var(--ink); background:var(--surface);
                        width:232px; height:250px; overflow:auto; scrollbar-width:thin;
                    }
                </style>
                <main></main>""")
        if url == ORIGIN + "/Poppins-Regular.ttf":
            return request.fulfill(content_type="font/ttf", path=WIDGETS.parent / "fonts" / "Poppins-Regular.ttf")
        for name in MODULES:
            if url == f"{ORIGIN}/{name}.js":
                return request.fulfill(content_type="text/javascript", path=WIDGETS / f"{name}.js")
        errors.append(f"Unexpected request to {url}")
        request.abort()

    page.route("**/*", route)
    page.goto(ORIGIN)
    page.evaluate("""() => {
        const shadow = document.querySelector("main").attachShadow({mode: "open"});
        shadow.innerHTML = `<style>
            * {box-sizing:border-box; min-width:0}
            .content {height:100%; overflow-wrap:anywhere; font-variant-numeric:tabular-nums}
            .row {display:flex; gap:8px; flex-wrap:wrap}
            .stack {display:grid; gap:8px}
            .muted {font-size:.875em; opacity:.8}
            input,button,select {font:inherit; color:inherit; max-width:100%; padding:8px 11px;
                border:1px solid var(--line); border-radius:13px; background:var(--surface)}
            button {border:none; border-radius:24px; background:var(--soft); cursor:pointer}
            button:disabled {opacity:.5; cursor:default}
            [hidden] {display:none !important}
        </style><section class="content"></section>`;
        window.root = shadow.querySelector("section");
        window.data = {};
        window.canSave = true;
        window.render = async (name, id = name, entries) => {
            window.controller?.abort();
            window.controller = new AbortController();
            root.replaceChildren();
            const {mount} = await import("/" + name + ".js");
            mount({root, id, entries, locale:"en-US", signal:controller.signal,
                read: () => structuredClone(data[id] ?? null),
                write: value => {
                    if (canSave) data[id] = JSON.parse(JSON.stringify(value));
                    return canSave;
                }
            });
        };
        window.urls = new Set();
        const {createObjectURL, revokeObjectURL} = URL;
        URL.createObjectURL = blob => {
            const url = createObjectURL(blob);
            urls.add(url);
            return url;
        };
        URL.revokeObjectURL = url => {
            urls.delete(url);
            revokeObjectURL(url);
        };
    }""")
    page.evaluate("document.fonts.load('14px Poppins')")
    return page, errors


def fits(page):
    assert page.evaluate("root.scrollWidth <= root.clientWidth"), "Widget overflows its host"


def check_sizes(page):
    # Full-size entries and the two file pickers should fit without scrolling.
    # A long custom pack or an error message may legitimately need vertical space.
    overflow = page.evaluate("""() => {
        const host = root.getRootNode().host;
        const errors = [];
        for (const [width, rtl] of [[202], [232], [300], [328], [232, true], [456, true]]) {
            host.style.width = width + "px";
            host.dir = rtl ? "rtl" : "ltr";
            if (rtl) {
                host.style.cssText += ";--surface:#223043;--ink:#e6edf6;--accent:#a4caff;color-scheme:dark";
            }
            if (host.scrollWidth > host.clientWidth || host.scrollHeight > host.clientHeight) {
                errors.push([width, host.dir, host.scrollWidth, host.scrollHeight, root.innerText.slice(0, 50)]);
            }
        }
        host.removeAttribute("style");
        host.removeAttribute("dir");
        return errors;
    }""")
    assert not overflow, overflow


def check_layout(page):
    page.clock.install(time=datetime(2026, 12, 15, 12, tzinfo=timezone.utc))
    for name in ("photos", "music", "ambient"):
        page.evaluate("render", name)
        if name == "photos":
            expect(page.get_by_role("status")).to_contain_text("Choose local")
        check_sizes(page)

    # All three bundled collections have 32 entries, selected by local day.
    for _ in range(32):
        for name in ("facts", "vocabulary", "quotes"):
            page.evaluate("render", name)
            check_sizes(page)
        page.clock.fast_forward(86400000)


def check_photos(page):
    page.clock.install()
    page.evaluate("render('photos')")
    picker = page.locator("input[type=file]")
    image = page.locator("img")
    expect(page.get_by_role("status")).to_contain_text("Choose local")
    first = {"name": "A" * 100 + ".gif", "mimeType": "image/gif", "buffer": GIF}
    second = dict(first, name="Second.gif")
    picker.set_input_files([first, second])
    expect(image).to_have_attribute("alt", first["name"])
    expect(image).to_have_js_property("naturalWidth", 1)
    check_sizes(page)
    expect(page.locator("figcaption")).to_contain_text(first["name"])
    page.get_by_role("button", name="Previous").click()
    expect(image).to_have_attribute("alt", second["name"])
    page.get_by_role("button", name="Next").click()
    page.get_by_role("button", name="Play").click()
    expect(page.locator("figcaption")).to_have_attribute("aria-live", "off")
    page.get_by_label("Time per photo").select_option("10")
    page.clock.fast_forward(5100)
    expect(image).to_have_attribute("alt", first["name"])
    page.clock.fast_forward(5000)
    expect(image).to_have_attribute("alt", second["name"])
    page.get_by_role("button", name="Pause").click()
    expect(page.locator("figcaption")).to_have_attribute("aria-live", "polite")
    page.clock.fast_forward(10100)
    expect(image).to_have_attribute("alt", second["name"])
    assert page.evaluate("urls.size") == 1
    assert page.evaluate("data.photos") == {"seconds": 10}

    page.evaluate("render('photos', 'other-album')")
    expect(page.get_by_role("status")).to_contain_text("Choose local")
    assert page.evaluate("urls.size") == 0
    page.evaluate("render('photos')")
    expect(image).to_have_attribute("alt", first["name"])
    expect(page.get_by_label("Time per photo")).to_have_value("10")
    page.get_by_role("button", name="Clear").click()
    expect(page.get_by_role("button", name="Choose photos")).to_be_focused()
    assert page.evaluate("urls.size") == 0
    page.evaluate("render('photos')")
    expect(page.get_by_role("status")).to_contain_text("Choose local")

    page.evaluate("Object.defineProperty(window, 'indexedDB', {value: undefined})")
    page.evaluate("render('photos')")
    picker.set_input_files(first)
    expect(page.get_by_role("button", name="Play")).to_have_count(0)
    expect(image).to_have_attribute("alt", first["name"])
    picker.set_input_files([first, second])
    expect(page.get_by_role("status")).to_contain_text("this tab only")
    page.get_by_role("button", name="Play").click()
    page.evaluate("controller.abort()")
    page.clock.fast_forward(11000)
    assert page.evaluate("urls.size") == 0
    assert image.get_attribute("src") is None


def silent_wav(name, seconds):
    stream = BytesIO()
    with wave.open(stream, "wb") as wav:
        wav.setparams((1, 2, 8000, 0, "NONE", ""))
        wav.writeframes(bytes(int(16000 * seconds)))
    return {"name": name, "mimeType": "audio/wav", "buffer": stream.getvalue()}


def check_music(page):
    page.evaluate("render('music')")
    picker = page.locator("input[type=file]")
    audio = page.locator("audio")
    picker.set_input_files({"name": "list.m3u", "mimeType": "audio/x-mpegurl", "buffer": b"#EXTM3U"})
    assert audio.get_attribute("src") is None

    # Exercise real decoding and the end-of-track event with a silent WAV.
    first = silent_wav("Long track " * 12 + ".wav", 0.5)
    second = dict(first, name="Second.wav")
    picker.set_input_files([first, second])
    expect(audio).to_have_js_property("duration", 0.5)
    assert audio.evaluate("a => a.controls && a.paused && a.src.startsWith('blob:')")
    check_sizes(page)
    audio.evaluate("a => a.play()")
    expect(page.get_by_label("Local track")).to_have_value("1")
    assert page.evaluate("urls.size") == 1
    page.get_by_role("button", name="Clear").click()
    assert page.evaluate("urls.size") == 0
    picker.set_input_files(dict(first, name="Broken.wav", buffer=b"invalid data"))
    expect(page.get_by_role("status")).to_contain_text("could not be played")
    picker.set_input_files(second)
    audio.evaluate("a => a.play()")
    page.evaluate("controller.abort()")
    assert audio.evaluate("a => a.paused && !a.hasAttribute('src')")
    assert page.evaluate("urls.size") == 0
    assert page.evaluate("data") == {}


def check_transport(page):
    page.evaluate("render('music')")
    audio = page.locator("audio")
    first = silent_wav("First.wav", 12)
    page.locator("input[type=file]").set_input_files([first, dict(first, name="Second.wav")])
    expect(audio).to_have_js_property("duration", 12)
    seek = page.get_by_role("slider", name="Seek")
    seek.fill("4")
    expect(audio).to_have_js_property("currentTime", 4)
    expect(seek).to_have_attribute("aria-valuetext", "0:04 / 0:12")
    seek.press("Home")
    expect(audio).to_have_js_property("currentTime", 0)
    page.get_by_role("slider", name="Volume").fill("35")
    expect(audio).to_have_js_property("volume", .35)
    page.get_by_role("button", name="Mute", exact=True).click()
    expect(audio).to_have_js_property("muted", True)
    page.get_by_role("button", name="Unmute").click()
    expect(audio).to_have_js_property("muted", False)
    page.get_by_label("Playback speed").select_option("1.5")
    page.get_by_role("button", name="Next track").click()
    expect(page.get_by_label("Local track")).to_have_value("1")
    expect(audio).to_have_js_property("playbackRate", 1.5)
    assert audio.evaluate("a => a.paused")
    page.get_by_role("button", name="Play", exact=True).press("Space")
    expect(audio).to_have_js_property("paused", False)
    page.get_by_role("button", name="Previous track").click()
    expect(page.get_by_label("Local track")).to_have_value("0")
    expect(audio).to_have_js_property("paused", False)
    page.get_by_role("button", name="Pause").press("Enter")
    expect(audio).to_have_js_property("paused", True)
    assert page.evaluate("urls.size") == 1
    page.emulate_media(forced_colors="active")
    expect(audio).to_be_visible()
    page.emulate_media(forced_colors="none")
    expect(seek).to_be_visible()
    page.get_by_role("button", name="Clear").click()
    expect(page.get_by_role("button", name="Choose audio")).to_be_focused()
    assert page.evaluate("urls.size") == 0


def check_ambient(page):
    page.evaluate("""() => {
        window.contexts = [];
        window.AudioContext = class extends AudioContext {
            constructor() {
                super();
                const index = contexts.push(this) - 1;
                this.addEventListener("statechange", () => root.dataset["state" + index] = this.state);
            }
            createBufferSource() {
                root.dataset.sources = contexts.length;
                this.source = super.createBufferSource();
                return this.source;
            }
        };
    }""")
    page.evaluate("render('ambient')")
    page.get_by_label("Ambient sound").select_option("white")
    expect(page.locator("[data-sound=white]")).to_be_visible()
    page.get_by_label("Ambient sound").select_option("brown")
    check_sizes(page)
    page.get_by_role("slider").fill("0")
    expect(page.get_by_role("slider", name="Volume")).to_have_attribute("aria-valuetext", "0%")
    assert page.evaluate("contexts.length") == 0
    assert page.evaluate("data.ambient") == {"sound": "brown", "volume": 0}
    fits(page)
    page.get_by_role("button", name="Play").click()
    panel = page.locator("section")
    expect(panel).to_have_attribute("data-sources", "1")
    assert page.evaluate("contexts[0].source.loop && contexts[0].source.buffer.getChannelData(0).some(x => x !== 0)")
    page.get_by_label("Ambient sound").select_option("rain")
    expect(panel).to_have_attribute("data-state0", "closed")
    expect(panel).to_have_attribute("data-sources", "2")
    page.get_by_role("button", name="Stop").click()
    expect(panel).to_have_attribute("data-state1", "closed")
    page.get_by_role("button", name="Play").click()
    page.evaluate("controller.abort()")
    expect(panel).to_have_attribute("data-state2", "closed")
    page.evaluate("render('ambient')")
    expect(page.get_by_role("slider")).to_have_value("0")
    expect(page.get_by_role("button", name="Play")).to_be_visible()
    assert page.evaluate("contexts.length") == 3

    # Stop while a browser permission decision is still pending.
    page.evaluate("""() => {
        const Native = window.AudioContext;
        window.AudioContext = class extends Native {
            resume() { return new Promise(resolve => { window.resumeLater = resolve; }); }
        };
    }""")
    page.evaluate("render('ambient')")
    page.get_by_role("button", name="Play").click()
    page.evaluate("() => { controller.abort(); resumeLater(); }")
    expect(panel).to_have_attribute("data-state3", "closed")
    assert page.evaluate("!contexts[3].source")

    page.evaluate("() => { window.AudioContext = class { constructor() { throw new Error('Unavailable'); } }; }")
    page.evaluate("render('ambient')")
    page.get_by_role("button", name="Play").click()
    expect(page.get_by_role("status")).to_contain_text("Could not start")
    expect(page.get_by_role("button", name="Play")).to_be_enabled()


def check_quotes(page):
    # New York is about to enter a 23-hour calendar day.
    page.clock.install(time=datetime(2026, 3, 8, 4, 59, 30, tzinfo=timezone.utc))
    page.evaluate("render('quotes')")
    quote = page.locator("blockquote")
    first = quote.inner_text()
    page.evaluate("render('quotes')")
    expect(quote).to_have_text(first)
    page.clock.fast_forward(31000)
    expect(quote).not_to_have_text(first)
    second = quote.inner_text()
    page.clock.fast_forward(23 * 3600000)
    expect(quote).not_to_have_text(second)
    third = quote.inner_text()
    page.evaluate("controller.abort()")
    page.clock.fast_forward(24 * 3600000)
    expect(quote).to_have_text(third)
    fits(page)


def check_reading(page):
    page.clock.install()
    for name in ("vocabulary", "facts"):
        page.evaluate("render", name)
        entry = page.locator("[aria-live=polite]")
        initial = entry.text_content()
        page.get_by_role("button", name="Previous").click()
        previous = entry.text_content()
        assert previous != initial
        page.evaluate("render", name)
        expect(entry).to_have_text(previous)
        page.get_by_role("button", name="Next").click()
        expect(entry).to_have_text(initial)
        fits(page)
        page.evaluate("canSave = false")
        page.get_by_role("button", name="Previous").click()
        expect(page.get_by_role("status")).to_contain_text("tab only")
        page.evaluate("controller.abort()")
        page.get_by_role("button", name="Next").click()
        expect(entry).to_have_text(previous)
        page.evaluate("canSave = true")
        page.clock.fast_forward(24 * 3600000)
        page.evaluate("render", name)
        expect(entry).not_to_have_text(initial)


def check_local_rows(page):
    # User-supplied strings must remain literal and retain their own direction.
    long_text = "عبارة " + "س" * 160 + " <img src=x>"
    rows = {
        "quotes": [[long_text, "كاتب", "كتاب"], [long_text, "مؤلف", "نص"]],
        "vocabulary": [["كتاب", "اسم", long_text, "مثال"], ["قلم", "اسم", long_text, "مثال"]],
        "facts": [["علوم", long_text], ["رياضيات", long_text]],
    }
    for name, entries in rows.items():
        page.evaluate("([name, rows]) => render(name, name, rows)", [name, entries])
        content = page.locator("section").text_content()
        assert any(all(field in content for field in row) for row in entries)
        expect(page.locator("img")).to_have_count(0)
        item = page.locator("blockquote" if name == "quotes" else "[aria-live=polite]")
        expect(item).to_have_attribute("dir", "auto")
        expect(item).to_have_css("direction", "rtl")
        fits(page)
        if name != "quotes":
            first = item.text_content()
            page.get_by_role("button", name="Next").click()
            assert first != item.text_content()
            page.get_by_role("button", name="Next").click()
            assert first == item.text_content()
        page.evaluate("name => render(name, name, [])", name)
        assert long_text not in item.text_content()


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
                for check in (check_photos, check_music, check_transport, check_ambient, check_quotes,
                              check_reading, check_local_rows, check_layout):
                    page, errors = setup(browser)
                    check(page)
                    assert not errors, errors
                    print(f"{engine.name} {check.__name__} passed", flush=True)
                    page.close()
            finally:
                browser.close()
