"""Exercise the native pack editor and the real dashboard handoff offline."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route, open_page

DRAFTS = "mynt.dashboard.studio.v1"
BOARD = "mynt.dashboard.v1"
PREVIEW_MODULES = ["/widgets/code.js", "/widgets/custom.js"]


def button(root, name):
    return root.get_by_role("button", name=name, exact=True)


def tab(root, name):
    return root.get_by_role("tab", name=name, exact=True)


def field(root, name):
    return root.get_by_label(name, exact=True)


def studio(page):
    dialog = page.locator("#widgetStudio")
    expect(dialog).to_have_accessible_name("Widget Studio")
    expect(dialog).to_have_css("display", "grid")
    return dialog


def read(page, key):
    return page.evaluate("key => JSON.parse(localStorage.getItem(key))", key)


def upload(root, data):
    field(root, "Import JSON file").set_input_files({
        "name": "pack.mynt.json", "mimeType": "application/json",
        "buffer": data if isinstance(data, bytes) else json.dumps(data).encode()
    })


def enter(browser):
    page, _, errors = open_page(browser)
    page.locator("#menuButton").click()
    launcher = page.locator("#menuBar #overviewPage #openStudio")
    expect(launcher).to_have_accessible_name("Widget Studio")
    launcher.click()
    expect(page.locator("#menuBar")).to_be_hidden()
    expect(page.locator("#boardDialog")).to_be_hidden()
    return page, studio(page), errors


def check_install(browser):
    page, root, errors = enter(browser)
    button(root, "Start blank pack").click()
    button(root, "New custom widget").click()
    field(root, "Pack name").fill("Field kit")
    field(root, "Widget title").fill("Notebook")
    field(root, "Heading text").fill("The coast")
    button(root, "Ocean").click()
    button(root, "Center").click()

    for name in ["Text", "Date", "Clock", "Link", "Divider", "Counter", "Progress"]:
        button(root, "Add block").click()
        button(root.locator(".st-palette"), name).click()
        if name == "Text":
            field(root, "Text").fill("<strong>plain / text</strong>")
        if name == "Link":
            field(root, "HTTPS address").fill("http://example.com")
            button(root, "Install pack").click()
            expect(field(root, "HTTPS address")).to_be_focused()
            assert not read(page, BOARD)
            field(root, "HTTPS address").fill("https://example.com/path")
        if name == "Counter":
            field(root, "Start value").fill("4")
        if name == "Progress":
            root.get_by_role("slider", name="Progress", exact=True).fill("73")

    button(root, "Move block 8 up").click()
    button(root, "Remove block 2").click()
    button(root, "Undo").click()
    button(field(root, "Width"), "2").click()
    button(field(root, "Height"), "2").click()
    field(root, "Opacity").fill("83")
    field(root, "Blur").fill("17")
    field(root, "Corners").fill("35")
    tab(root, "Layout").click()
    field(root, "Font").select_option("serif")
    field(root, "Spacing").fill("24")
    expect(field(root, "Search engines")).to_be_disabled()
    expect(field(root, "Search engines")).to_have_accessible_description("Turn on Show search first.")
    field(root, "Show search").check()
    expect(root.locator("#studioSearchHint")).to_be_hidden()
    field(root, "Search engines").uncheck()
    field(root, "Show shortcuts").check()
    expect(root.locator(".st-search-preview")).to_be_visible()
    expect(root.locator(".st-engines")).to_have_count(0)
    expect(root.locator(".st-shortcuts")).to_be_visible()
    assert not read(page, DRAFTS)
    button(root, "Preview").click()
    expect(root.locator(".design.ocean.center")).to_be_visible()
    expect(root.locator(".design p")).to_have_text("<strong>plain / text</strong>")
    expect(root.locator(".design a")).to_have_count(0)
    expect(root.locator(".design .counter button:enabled")).to_have_count(0)
    expect(root.locator("mynt-widget")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(button(root, "Preview")).to_be_focused()
    with TemporaryDirectory() as folder, page.expect_download() as download:
        button(root, "Download JSON").click()
        assert download.value.suggested_filename == "Field-kit.skylight.json"
        path = Path(folder) / "pack.json"
        download.value.save_as(path)
        pack = json.loads(path.read_text("utf-8"))
    assert pack["name"] == "Field kit" and pack["gap"] == 24 and pack["font"] == "serif"
    assert pack["search"] and pack["shortcuts"] and pack["engines"] is False
    item, = pack["tiles"]
    assert (item["width"], item["height"], item["opacity"], item["blur"], item["radius"]) == (2, 2, 83, 17, 35)
    blocks = item["design"]["blocks"]
    assert [b["kind"] for b in blocks] == ["heading", "text", "date", "clock", "link", "divider", "progress", "counter"]
    assert [b["value"] for b in blocks[-2:]] == [73, 4]
    button(root, "Install pack").click()
    expect(root).to_have_count(0)
    assert read(page, BOARD)["library"] == [pack]
    button(page, "Remix").click()
    root = studio(page)
    field(root, "Widget title").fill("Unpublished edit")
    page.keyboard.press("Escape")
    expect(root).to_have_count(0)
    assert read(page, BOARD)["library"] == [pack]
    button(page, "Create dashboard").click()
    expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
    expect(page.locator("#boardDialog")).to_be_hidden()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator(".widget-card .board-options")).to_be_hidden()
    card = page.locator("mynt-widget[data-type=custom]")
    expect(card.locator(".design a")).to_have_attribute("href", "https://example.com/path")
    expect(card.locator(".counter output")).to_have_text("4")
    expect(page.locator(".widget-card h3")).to_have_text("Notebook")
    before = read(page, BOARD)
    page.locator("#menuButton").click()
    edit = page.locator("#menuBar #overviewPage #editBoard")
    expect(edit).to_have_accessible_name("Edit layout")
    edit.click()
    expect(page.locator("#menuBar")).to_be_hidden()
    expect(page.locator("#boardBar")).to_be_visible()
    page.locator(".widget-card .board-options").click()
    button(page, "Edit design").click()
    root = studio(page)
    field(root, "Widget title").fill("Field journal")
    button(root, "Install pack").click()
    expect(root).to_have_count(0)
    expect(page.locator(".widget-card h3")).to_have_text("Field journal")
    assert read(page, BOARD)["boards"] == before["boards"]
    button(page.locator("#boardBar"), "Save").click()
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator(".widget-card .board-options")).to_be_hidden()
    after = read(page, BOARD)
    changed = after["boards"][0]["tiles"][0]
    assert changed["id"] == before["boards"][0]["tiles"][0]["id"]
    assert changed["design"]["title"] == "Field journal"
    assert after["library"][0] == pack
    assert not errors, errors
    page.close()


def check_collections(browser):
    page, root, errors = enter(browser)
    button(root, "Start blank pack").click()
    field(root, "Pack name").fill("Read / learn")
    cases = [
        ("Random facts", ["Topic", "Fact"], ["Sound", "Echoes reflect sound."]),
        ("Daily quote", ["Quote", "Author", "Source"], ["Remember / tomorrow", "A. Reader", "Notes"]),
        ("Vocabulary", ["Word", "Part of speech", "Definition", "Example"], ["map", "noun", "A chart.", "Open a map."]),
    ]
    for title, labels, values in cases:
        field(root, "Search templates").fill(title)
        button(root, "Add " + title).click()
        button(root, "Create collection").click()
        expect(button(root, "Remove entry")).to_be_disabled()
        button(root, "Add entry").click()
        button(root, "Save draft").click()
        expect(field(root, labels[0])).to_be_focused()
        for label, value in zip(labels, values):
            field(root, label).fill(value)
        expect(root.locator(".st-card[aria-pressed=true]")).to_contain_text(values[0])
        button(root, "Move entry earlier").click()
        field(root, "Current entry").select_option("0")
        button(root, "Remove entry").click()
        expect(field(root, labels[0])).to_have_value(values[0])
    button(root, "Duplicate widget").click()
    button(root, "Remove widget").click()
    expect(root.locator(".st-card")).to_have_count(3)
    button(root, "Move earlier").click()
    button(root, "Undo").click()
    button(root, "Redo").click()
    root.locator(".st-card").nth(1).press("Alt+ArrowUp")
    expect(root.locator(".st-card").first).to_have_attribute("data-type", "vocabulary")
    field(root, "Show on dashboard").uncheck()
    button(root, "Preview").click()
    expect(root.locator(".st-card")).to_have_count(2)
    button(root, "Back to editor").click()
    page.keyboard.press("Control+s")
    draft, = read(page, DRAFTS)
    assert [t["type"] for t in draft["tiles"]] == ["vocabulary", "facts", "quotes"]
    assert draft["tiles"][0]["hidden"]
    assert [t["entries"][0] for t in draft["tiles"]] == [cases[i][2] for i in [2, 0, 1]]
    field(root, "Pack name").fill("Version two")
    button(root, "Save draft").click()
    assert len(read(page, DRAFTS)) == 2
    button(root, "Open drafts").click()
    button(root, "Load Read / learn").click()
    expect(field(root, "Pack name")).to_have_value("Read / learn")
    button(root, "Open drafts").click()
    button(root, "Delete Version two").click()
    button(root, "Delete draft").click()
    page.keyboard.press("Escape")
    assert read(page, DRAFTS) == [draft]
    expect(root).to_be_visible()
    for payload in [b"{", b" " * 65537, dict(draft, name="Invalid", script="alert(0)"),
                    dict(draft, name="Invalid", tiles=[dict(draft["tiles"][0], entries=[["bad"]])])]:
        upload(root, payload)
        expect(root.locator(".st-toast")).to_contain_text("64 KB" if isinstance(payload, bytes) and len(payload) > 65536 else "Invalid")
        expect(field(root, "Pack name")).to_have_value("Read / learn")
    upload(root, dict(draft, name="From file"))
    expect(field(root, "Pack name")).to_have_value("From file")
    page.keyboard.press("Control+z")
    expect(field(root, "Pack name")).to_have_value("Read / learn")
    page.keyboard.press("Control+Shift+z")
    expect(field(root, "Pack name")).to_have_value("From file")
    assert not errors, errors
    page.close()


def standalone(browser, batch=None):
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    errors, remote, modules = [], [], []
    page.set_default_timeout(6000)
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route(request):
        url = urlsplit(request.request.url)
        if url.hostname != "mynt.test":
            remote.append(url.hostname)
            return request.abort()
        if url.path == "/":
            return request.fulfill(content_type="text/html", body='<!doctype html><html lang="en"><button id="launch">Open</button></html>')
        if url.path.startswith("/widgets/"):
            modules.append(url.path)
        return local_route(request, [])

    page.route("**/*", route)
    page.goto(ORIGIN + "/")
    page.evaluate("""async batch => {
        const {openStudio} = await import('/dashboard/studio.js');
        const {catalog, preset, tile, MAX_TILES} = await import('/dashboard/catalog.js');
        for (const definition of catalog.values()) {
            definition.load = () => { throw new Error("A preview tried to load a module"); };
        }
        const pack = preset('Custom');
        pack.name = 'Portable';
        // Every batch must include a code frame and stay within the pack limit.
        const others = [...catalog.keys()].filter(type => type !== "code");
        const size = MAX_TILES - 1;
        window.batches = Math.ceil(others.length / size);
        const types = batch === null ? ["custom"] :
            [...others.slice(batch * size, (batch + 1) * size), "code"];
        pack.tiles = types.map(tile);
        window.expectedCards = types;
        const code = pack.tiles.find(item => item.type === 'code');
        if (code) code.markup = {html: '<output id="sample">Static</output>', css: ''};
        const scripts = pack.tiles.map(item => item === code ? "widget.text('sample', 'Running')" : "");
        const original = JSON.stringify(pack);
        const get = Storage.prototype.getItem;
        window.reads = [];
        Storage.prototype.getItem = function(key) {
            reads.push(key);
            return get.call(this, key);
        };
        window.unchanged = () => original === JSON.stringify(pack);
        window.backs = 0;
        window.calls = 0;
        window.launchStudio = () => openStudio({
            pack, scripts, onBack() { backs++; },
            onInstall(result, activeScripts) {
                calls++;
                window.installedScripts = activeScripts;
                result.name = 'Mutated by host';
                return false;
            }
        });
        document.getElementById("launch").onclick = launchStudio;
    }""", batch)
    button(page, "Open").click()
    return page, studio(page), errors, remote, modules


def check_privacy_and_failures(browser):
    batch = 0
    while True:
        page, root, errors, remote, modules = standalone(browser, batch)
        batches = page.evaluate("batches")
        check_preview_batch(page, root, errors, remote, modules)
        batch += 1
        if batch >= batches:
            break


def check_preview_batch(page, root, errors, remote, modules):
    cards = root.locator(".st-card").count()
    assert root.locator(".st-card").evaluate_all("cards=>cards.map(c=>c.dataset.type)") == page.evaluate("expectedCards")

    def check_static_preview():
        # Only the code tile renders a frame. Its local script still needs consent.
        expect(root.locator("mynt-widget, img, video, audio, a")).to_have_count(0)
        expect(root.locator("iframe")).to_have_count(1)
        frame = root.locator('.st-card[data-type="code"] iframe')
        expect(frame).to_have_attribute("sandbox", "")
        expect(frame).to_have_attribute("referrerpolicy", "no-referrer")
        expect(frame.content_frame.locator("#sample")).to_have_text("Static")
        ink = root.locator('.st-card[data-type="code"]').evaluate("node => getComputedStyle(node).color")
        expect(frame.content_frame.locator("body")).to_have_css("color", ink)

    check_static_preview()
    button(root, "Preview").click()
    tab(root, "Phone").click()
    field(root, "Preview theme").select_option("dark")
    check_static_preview()
    page.keyboard.press("Escape")
    assert not remote and sorted(modules) == PREVIEW_MODULES, (remote, modules)
    assert page.evaluate("reads") == []
    field(root, "Pack name").fill("Edited")
    button(root, "Install pack").click()
    expect(root).to_be_visible()
    expect(field(root, "Pack name")).to_have_value("Edited")
    assert page.evaluate("calls === 1 && backs === 0 && unchanged()")
    assert page.evaluate("installedScripts") == [""] * cards
    page.evaluate("key => localStorage.setItem(key,'broken')", DRAFTS)
    button(root, "Save draft").click()
    expect(root.locator(".st-toast")).to_contain_text("unavailable")
    assert page.evaluate("key => localStorage.getItem(key)", DRAFTS) == "broken"
    page.evaluate("""key => {
        localStorage.removeItem(key);
        Storage.prototype.setItem = () => {throw new Error('quota')};
    }""", DRAFTS)
    button(root, "Save draft").click()
    expect(root.locator(".st-toast")).to_contain_text("Couldn’t save")
    assert set(page.evaluate("reads")) == {DRAFTS}
    page.evaluate("launchStudio()")
    expect(root).to_have_count(1)
    page.keyboard.press("Escape")
    expect(root).to_have_count(0)
    expect(button(page, "Open")).to_be_focused()
    button(page, "Open").click()
    expect(page.locator("link[data-studio]")).to_have_count(1)
    button(root, "Back").click()
    assert page.evaluate("backs === 2 && unchanged()")
    assert not errors and not remote and sorted(modules) == PREVIEW_MODULES, (errors, remote, modules)
    page.close()


def check_preview_controls(browser):
    page, root, errors = enter(browser)
    theme = field(root, "Preview theme")
    board = root.locator(".st-board")
    card = board.locator(".st-card").first
    expect(theme).to_have_value("current")
    button(field(root, "Width"), "4").click()
    button(root, "Save draft").click()
    field(root, "Pack name").fill("A different name")
    button(root, "Undo").click()

    def host_state():
        return page.evaluate("""keys => ({
            saved: keys.map(key => localStorage.getItem(key)),
            theme: document.querySelector('#themeSegment').dataset.active,
            ink: getComputedStyle(document.querySelector('.studio .st-header')).color,
            surface: getComputedStyle(document.body).getPropertyValue('--accentLightTint-blue')
        })""", [BOARD, DRAFTS, "themeColors", "preferredTheme"])

    before = host_state()
    expect(card).to_have_css("grid-column-start", "span 4")
    tab(root, "Desktop").press("ArrowRight")
    expect(tab(root, "Tablet")).to_be_focused()
    expect(tab(root, "Tablet")).to_have_attribute("aria-selected", "true")
    expect(root.get_by_role("tabpanel", name="Tablet")).to_be_visible()
    expect(card).to_have_css("grid-column-start", "span 2")
    expect(board).to_have_css("width", "692px")
    page.keyboard.press("Tab")
    expect(theme).to_be_focused()
    theme.select_option("dark")
    expect(card).to_have_css("color-scheme", "dark")
    dark = card.evaluate("node => getComputedStyle(node).color")
    assert host_state() == before

    button(root, "Preview").click()
    tab(root, "Tablet").press("End")
    expect(tab(root, "Phone")).to_be_focused()
    expect(card).to_have_css("grid-column-start", "span 1")
    expect(board).to_have_css("width", "352px")
    expect(card).to_have_css("color", dark)
    theme.select_option("light")
    expect(card).to_have_css("color-scheme", "light")
    assert card.evaluate("node => getComputedStyle(node).color") != dark
    tab(root, "Phone").press("Home")
    expect(card).to_have_css("grid-column-start", "span 4")
    page.keyboard.press("Escape")
    expect(button(root, "Preview")).to_be_focused()
    expect(theme).to_have_value("light")
    theme.select_option("current")
    expect(card).to_have_css("color", before["ink"])
    assert host_state() == before
    button(root, "Redo").click()
    expect(field(root, "Pack name")).to_have_value("A different name")
    button(root, "Undo").click()
    button(root, "Undo").click()
    expect(card).to_have_css("grid-column-start", "span 1")
    assert not errors, errors
    page.close()


def check_responsive(browser):
    page, root, errors, remote, _ = standalone(browser)
    for width, height in [(1440, 880), (1280, 720), (960, 600), (820, 460), (390, 844), (320, 600)]:
        page.set_viewport_size({"width": width, "height": height})
        # Chromium can return from set_viewport_size before ResizeObserver runs.
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        if width <= 580:
            expect(tab(root, "Phone")).to_have_attribute("aria-selected", "true")
        for panel in ["Templates", "Properties", "Canvas"]:
            if width <= 950:
                tab(root, panel).click()
                expect(tab(root, panel)).to_have_attribute("aria-selected", "true")
            overflow = root.evaluate("""dialog => [dialog, ...dialog.querySelectorAll(
                '.st-header,.st-workspace,.st-library,.st-templates,.st-inspector,.st-properties,.st-toolbar,.st-mobile,.st-stage'
            )].filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)""")
            assert not overflow, (width, panel, overflow)
        assert root.locator(".st-toolbar").evaluate("""bar => {
            const boxes = [...bar.children].map(el => el.getBoundingClientRect()).sort((a,b) => a.left-b.left);
            return boxes.every((box, i) => box.width > 0 && (!i || box.left >= boxes[i-1].right));
        }"""), width
    page.evaluate("document.querySelector('#widgetStudio').dir = 'rtl'")
    tab(root, "Phone").press("ArrowRight")
    expect(tab(root, "Tablet")).to_be_focused()
    field(root, "Preview theme").select_option("dark")
    tab(root, "Templates").click()
    button(root, "New custom widget").click()
    expect(tab(root, "Properties")).to_have_attribute("aria-selected", "true")
    field(root, "Widget title").fill("مثال")
    tab(root, "Canvas").click()
    expect(button(root, "Edit مثال")).to_be_in_viewport()
    button(root, "Edit مثال").click()
    expect(field(root, "Widget title")).to_have_value("مثال")
    tab(root, "Canvas").click()
    button(root, "Preview").click()
    expect(button(root, "Back to editor")).to_be_in_viewport()
    expect(field(root, "Preview theme")).to_have_value("dark")
    page.set_viewport_size({"width": 960, "height": 600})
    expect(tab(root, "Tablet")).to_have_attribute("aria-selected", "true")
    button(root, "Back to editor").click()
    page.keyboard.press("Escape")
    expect(root).to_have_count(0)
    assert page.evaluate("backs === 1 && unchanged()")
    assert not errors and not remote, (errors, remote)
    page.close()


def check_canvas(browser):
    page, root, errors, remote, modules = standalone(browser)
    root.locator(".st-card .design .counter").click()
    expect(field(root, "Counter label")).to_be_focused()
    field(root, "Counter label").fill("Sessions")
    for i in range(7):
        button(root, "Add block").click()
        button(root.locator(".st-palette"), "Clock").click()
    expect(button(root, "Add block")).to_be_disabled()
    field(root, "Clock label").fill("Current time")
    expect(root.locator(".st-card .design .clock").last).to_contain_text("Current time")
    assert root.locator(".st-content").evaluate("node => node.scrollTop > 0")
    button(root, "Add Quick notes").click()
    cards = root.locator(".st-card")
    cards.last.drag_to(cards.first)
    expect(cards.first).to_have_attribute("data-type", "notes")
    page.keyboard.press("Control+z")
    expect(cards.first).to_have_attribute("data-type", "custom")
    tab(root, "Layouts").click()
    button(root, "Use Today layout").click()
    expect(cards).to_have_count(3)
    button(root, "Undo").click()
    expect(cards).to_have_count(2)
    button(root, "Save draft").click()
    saved, = read(page, DRAFTS)
    assert len(saved["tiles"][0]["design"]["blocks"]) == 10
    assert saved["tiles"][0]["design"]["blocks"][2]["text"] == "Sessions"
    page.evaluate("""key => {
        const drafts = JSON.parse(localStorage.getItem(key));
        drafts[0].gap = 29;
        localStorage.setItem(key, JSON.stringify(drafts));
    }""", DRAFTS)
    button(root, "Save draft").click()
    expect(root.get_by_role("heading", name="Replace draft?")).to_be_visible()
    button(root, "Cancel").click()
    assert read(page, DRAFTS)[0]["gap"] == 29
    assert page.evaluate("unchanged()")
    page.evaluate("document.getElementById('widgetStudio').close()")
    expect(root).to_have_count(0)
    assert page.evaluate("backs === 1")
    assert not errors and not remote and sorted(modules) == PREVIEW_MODULES, (errors, remote, modules)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in [playwright.chromium, playwright.firefox]:
            browser = engine.launch()
            try:
                for check in [check_install, check_collections, check_privacy_and_failures,
                              check_preview_controls, check_responsive, check_canvas]:
                    check(browser)
                    print(engine.name, check.__name__, "passed", flush=True)
            finally:
                browser.close()
