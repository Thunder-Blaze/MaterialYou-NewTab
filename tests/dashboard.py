"""Exercise real dashboard controls with external traffic intercepted in both browsers."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright
from browser_smoke import open_page, ROOT, local_route, ORIGIN

KEY = "mynt.dashboard.v1"


def click(page, label):
    if label in ("Widgets and dashboards", "Switch dashboard", "Edit layout"):
        page.locator("#menuButton").click()
        page.locator("#editBoard" if label == "Edit layout" else "#openBoards").click()
        expect(page.locator("#boardBar" if label == "Edit layout" else "#boardDialog")).to_be_visible()
        return
    if label in ("Save","Undo","Redo","Cancel","Layout settings","＋ Widget"):
        page.locator("#boardBar").get_by_role("button", name=label, exact=True).click()
        return
    page.get_by_role("button", name=label, exact=True).click()


def state(page):
    return page.evaluate("key => JSON.parse(localStorage[key])", KEY)


def import_pack(page, pack):
    page.locator('#boardDialog input[type=file]').set_input_files({
        "name": "layout.json", "mimeType": "application/json", "buffer": json.dumps(pack).encode()
    })


def check_editor(browser):
    page, queries, errors = open_page(browser)
    loaded = []
    page.on("request", lambda req: loaded.append(req.url) if "/widgets/" in req.url else None)
    expect(page.locator("#openBoards")).to_be_hidden()
    assert not page.evaluate("""performance.getEntriesByType("resource").some(e =>
        e.name.includes("/widgets/") || e.name.endsWith("/dashboard/main.js"))""")
    assert not loaded
    click(page,"Widgets and dashboards")
    click(page,"Productivity")
    assert not loaded
    click(page,"Create dashboard")
    expect(page.locator("mynt-widget")).to_have_count(4)
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator("#analogClock")).to_be_visible()
    expect(page.locator(".board-options")).to_have_count(0)
    note = page.get_by_label("Note text")
    note.fill("private/example")
    note.press("End")
    note.press("/")
    expect(note).to_have_value("private/example/")
    assert not page.locator("#searchQ").evaluate("e => document.activeElement === e")
    click(page,"Edit layout")
    grip = page.get_by_role("button",name="Move Quick notes with arrow keys")
    grip.press("ArrowLeft")
    expect(page.locator(".widget-card").nth(1)).to_have_attribute("data-type","notes")
    click(page,"Undo")
    expect(page.locator(".widget-card").nth(2)).to_have_attribute("data-type","notes")
    click(page,"Redo")
    click(page,"Customize Quick notes")
    click(page,"Duplicate")
    expect(page.get_by_label("Note text")).to_have_count(2)
    expect(page.get_by_label("Note text").last).to_have_value("")
    click(page,"Cancel")
    expect(note).to_have_value("private/example/")
    click(page,"Edit layout")
    click(page,"Customize Quick notes")
    click(page,"Hide")
    click(page,"Save")
    expect(note).to_have_count(0)
    click(page,"Edit layout")
    click(page,"Show widget")
    click(page,"Save")
    expect(note).to_have_value("private/example/")
    click(page,"Edit layout")
    click(page,"Layout settings")
    page.get_by_label("Dashboard name").fill("Studio")
    page.locator("#boardDialog input[type=checkbox]").first.uncheck()
    click(page,"Apply")
    click(page,"Save")
    page.reload()
    expect(page.locator("#searchQ")).to_be_hidden()
    expect(page.get_by_label("Note text")).to_have_value("private/example/")
    click(page,"Switch dashboard")
    with TemporaryDirectory() as folder:
        with page.expect_download() as info:
            click(page,"Export")
        path = Path(folder) / "pack.json"
        info.value.save_as(path)
        text = path.read_text()
        assert "private/example" not in text and '"id"' not in text
        pack = json.loads(text)
    import_pack(page,{**pack,"script":"malicious"})
    expect(page.locator(".board-error")).to_be_visible()
    assert len(state(page)["boards"]) == 1
    import_pack(page,pack)
    click(page,"Install in library")
    assert len(state(page)["library"]) == 1
    click(page,"Classic")
    expect(page.locator("#widgetGrid")).to_be_hidden()
    expect(page.locator("#searchQ")).to_be_visible()
    assert page.evaluate("""() => Object.keys(localStorage).filter(k => k.startsWith('mynt.widget.')
        || k.startsWith('mynt.dashboard.')).every(k => !isBackupSetting(k))""")
    page.evaluate("replaceSettings([['hideWeatherVisible','true']])")
    page.reload()
    click(page,"Widgets and dashboards")
    page.locator("#boardDialog .board-name").last.click()
    expect(note).to_have_value("private/example/")
    assert not errors and not queries, (errors,queries)
    page.close()


def check_gallery_selection(browser):
    page, queries, errors = open_page(browser, width=360, height=740)
    page.emulate_media(reduced_motion="reduce")
    page.locator("#menuButton").click()
    page.locator("#openGallery").click()
    dialog = page.locator("#boardDialog")
    search = dialog.get_by_role("searchbox")
    click(page, "Select multiple")
    search.fill("notes pin")
    notes = dialog.get_by_role("checkbox", name="Quick notes")
    notes.press("Space")
    expect(notes).to_be_checked()
    search.fill("nothing-found")
    click(page, "Clear filters")
    expect(notes).to_be_checked()
    dialog.get_by_role("combobox").select_option("Personal")
    search.fill("sketch")
    dialog.get_by_role("checkbox", name="Sketchpad").check()
    click(page, "Remove · Quick notes")
    dialog.get_by_role("combobox").select_option("Productivity")
    search.fill("notes")
    notes.check()
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 740})
        assert dialog.evaluate("d => d.scrollWidth <= d.clientWidth + 1")
    expect(dialog.locator(".gallery-count")).to_have_text("2 / 32")
    assert not page.evaluate("localStorage.getItem('mynt.dashboard.v1')")
    dialog.locator(".gallery-filter .board-primary:visible").click()
    expect(page.locator("#widgetGrid .widget-card")).to_have_count(2)
    click(page,"Undo")
    expect(page.locator("#widgetGrid .widget-card")).to_have_count(0)
    click(page,"Redo")
    click(page,"Save")
    tiles = state(page)["boards"][0]["tiles"]
    assert [tile["type"] for tile in tiles] == ["sketch", "notes"]
    assert tiles[0]["id"] != tiles[1]["id"]
    assert not errors and not queries, (errors, queries)
    page.close()


def check_catalog(browser):
    page, queries, errors = open_page(browser,width=390,height=760)
    console_errors = []
    page.on("console",lambda m: console_errors.append(m.text) if "Unable to mount widget" in m.text else None)
    click(page,"Widgets and dashboards")
    click(page,"Widget gallery")
    expect(page.locator(".board-entry")).to_have_count(36)
    page.get_by_role("searchbox").fill("note")
    click(page,"Add Quick notes")
    click(page,"Save")
    assert state(page)["boards"][0]["tiles"][0]["type"] == "notes"
    # Exercise every module through the same validated file import and host.
    packs = page.evaluate("""async () => {
        const {catalog,preset,tile,MAX_TILES} = await import('./dashboard/catalog.js');
        const tiles = [...catalog.keys()].map(tile), packs = [];
        while (tiles.length) packs.push({...preset('Minimal'), name:'Gallery ' + (packs.length+1),
            tiles:tiles.splice(0,MAX_TILES)});
        return packs;
    }""")
    assert sum(len(pack["tiles"]) for pack in packs) == 36
    for pack in packs:
        click(page,"Switch dashboard")
        import_pack(page,pack)
        click(page,"Create dashboard")
        page.wait_for_function("""count => document.querySelectorAll('mynt-widget').length === count &&
            [...document.querySelectorAll('mynt-widget')].every(e => !e.hasAttribute('aria-busy'))""",
            arg=len(pack["tiles"]))
        assert not console_errors, console_errors
        assert not errors and not queries, (errors,queries)
        for width in [390,1280,780,320]:
            page.set_viewport_size({"width":width,"height":760})
            bounds = page.evaluate("""() => [...document.querySelectorAll('.widget-card')].filter(
              el => el.getBoundingClientRect().right > innerWidth+1 || el.getBoundingClientRect().left < -1
            ).map(el => el.dataset.type)""")
            assert not bounds, (width,bounds)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),width
    click(page,"Switch dashboard")
    click(page,"Classic")
    expect(page.locator("mynt-widget")).to_have_count(0)
    assert not errors, errors
    page.close()


def check_disabled_weather(browser):
    page, _, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    click(page,"Minimal")
    click(page,"Create dashboard")
    settings = state(page)
    page.close()
    page, queries, errors = open_page(browser,settings={KEY:json.dumps(settings),"hideWeatherVisible":"false"})
    expect(page.locator("#activeBoard")).to_have_text("Minimal")
    expect(page.locator("#boardBar")).to_be_hidden()
    assert not queries, queries
    click(page,"Switch dashboard")
    click(page,"Classic")
    page.wait_for_function("document.querySelector('#temp').textContent.includes('21')")
    assert len(queries) == 1 and not errors, (queries,errors)
    page.close()


def check_packs_and_drag(browser):
    page, queries, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    pack = json.loads((ROOT / "docs/packs/garden.skylight.json").read_text(encoding="utf8"))
    sample = "<img src=x onerror=alert('bad')>"
    for entry in pack["tiles"][0]["entries"]:
        entry[1] = sample
    import_pack(page,pack)
    click(page,"Install in library")
    click(page,"Widget gallery")
    click(page,"Add Random facts from Kitchen garden")
    expect(page.locator("mynt-widget")).to_contain_text(sample)
    assert not page.locator("mynt-widget img").count()
    click(page,"＋ Widget")
    click(page,"Add Vocabulary from Kitchen garden")
    click(page,"Save")
    click(page,"Edit layout")
    grip = page.get_by_role("button",name="Move Vocabulary with arrow keys")
    grip.drag_to(page.locator(".widget-card").first)
    expect(page.locator(".widget-card").first).to_have_attribute("data-type","vocabulary")
    handle = page.get_by_role("button",name="Resize Vocabulary with arrow keys")
    box = handle.bounding_box()
    page.mouse.move(box["x"]+6,box["y"]+6)
    page.mouse.down()
    page.mouse.move(box["x"]-300,box["y"],steps=8)
    page.mouse.up()
    click(page,"Save")
    assert state(page)["boards"][0]["tiles"][0]["width"] == 1
    assert not queries and not errors, (queries,errors)
    page.close()


def check_recovery(browser):
    page, _, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    click(page,"Widget gallery")
    click(page,"Add Photo frame")
    click(page,"Save")
    page.locator("mynt-widget input[type=file]").set_input_files(ROOT / "favicon/icon48.png")
    expect(page.locator("mynt-widget img")).to_have_js_property("naturalWidth",48)
    page.wait_for_function("""async () => (await (await import('./widgets/photos.js')).listAlbums()).length === 1""")
    click(page,"Switch dashboard")
    click(page,"Delete")
    click(page,"Delete")
    click(page,"Widgets and dashboards")
    click(page,"Saved albums")
    click(page,"Recover album 1")
    # Let the IndexedDB read finish and wait for the restored blob URL
    # before inspecting the decoded image in the new shadow root.
    page.wait_for_function("""() => {
        const image = document.querySelector('mynt-widget[data-type="photos"]')?.shadowRoot.querySelector("img");
        return image?.src.startsWith("blob:") && image.complete;
    }""")
    expect(page.locator("mynt-widget img")).to_have_js_property("naturalWidth",48)
    click(page,"Clear")
    page.wait_for_function("""async () => (await (await import('./widgets/photos.js')).listAlbums()).length === 0""")
    assert not errors, errors
    page.close()


def check_schedule(browser):
    page, queries, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    click(page,"Student")
    click(page,"Create dashboard")
    calendar = page.locator('mynt-widget[data-type="calendar"]')
    calendar.get_by_label("Event title").fill("Seminar")
    calendar.get_by_label("Weekly schedule").select_option("4")
    click(page,"Add event")
    def schedule():
        return page.evaluate("""() => JSON.parse(localStorage['mynt.widget.' +
            document.querySelector('mynt-widget[data-type="calendar"]').dataset.id]).events""")
    assert len(schedule()) == 4
    calendar.locator("summary").click()
    sample = b"BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20300401T130000\nSUMMARY:Lunch\nEND:VEVENT\nEND:VCALENDAR"
    calendar.locator("input[type=file]").set_input_files({"name":"events.ics","mimeType":"text/calendar","buffer":sample})
    expect(calendar.get_by_role("status")).to_contain_text("1 new")
    assert len(schedule()) == 4
    click(page,"Import events")
    assert len(schedule()) == 5 and schedule()[-1]["title"] == "Lunch"
    assert not queries and not errors, (queries,errors)
    page.close()


def check_conflicting_edits(browser):
    context = browser.new_context()
    page, queries, errors = context.new_page(), [], []
    context.route("**/*",lambda route: local_route(route,queries))
    context.on("weberror",lambda error: errors.append(str(error.error)))
    context.add_init_script("if (location.hostname === 'mynt.test') localStorage.hideWeatherVisible='true'")
    page.goto(ORIGIN + "/index.html")
    click(page,"Widgets and dashboards")
    click(page,"Minimal")
    click(page,"Create dashboard")
    second = page.context.new_page()
    second.goto(ORIGIN + "/index.html")
    click(page,"Edit layout")
    click(second,"Switch dashboard")
    click(second,"Classic")
    click(page,"Save")
    expect(page.locator("#boardMessage")).to_contain_text("changed")
    assert state(page)["active"] is None
    click(page,"Cancel")
    expect(page.locator("#openBoards")).to_be_hidden()
    expect(page.locator("#activeBoard")).to_have_text("Classic")
    assert not errors,errors
    second.close()
    page.close()
    context.close()


def check_failures(browser):
    page, _, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    click(page,"Productivity")
    page.evaluate("""() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'mynt.dashboard.v1') throw new DOMException('Full','QuotaExceededError');
            return set.call(this,key,value);
        };
        window.restoreWrites = () => Storage.prototype.setItem = set;
    }""")
    click(page,"Create dashboard")
    expect(page.locator(".board-error")).to_contain_text("Could not save")
    assert page.evaluate("localStorage.getItem('mynt.dashboard.v1')") is None
    page.evaluate("""async () => {
        window.restoreWrites();
        const {catalog} = await import('./dashboard/catalog.js');
        const def = catalog.get("calendar");
        const load = def.load;
        def.load = async () => {
            def.load = load;
            throw new Error('Test mount failure');
        };
    }""")
    click(page,"Create dashboard")
    expect(page.get_by_label("Note text")).to_be_visible()
    expect(page.locator("#searchQ")).to_be_visible()
    click(page,"Try again")
    expect(page.get_by_label("Event title")).to_be_visible()
    assert not errors, errors
    page.close()


def check_long_board(browser):
    page, _, errors = open_page(browser, width=390, height=680)
    click(page,"Widgets and dashboards")
    pack = page.evaluate("""async () => {
        const {preset,tile} = await import("./dashboard/catalog.js");
        return {...preset('Custom'),tiles:['clock','facts','notes','progress','today','ambient'].map(tile)};
    }""")
    import_pack(page,pack)
    click(page,"Create dashboard")
    click(page,"Edit layout")
    grip = page.locator(".board-grip").first
    box = grip.bounding_box()
    page.mouse.move(box["x"]+12,box["y"]+12)
    page.mouse.down()
    page.mouse.move(180,670,steps=5)
    page.wait_for_function("window.scrollY > 420")
    expect(page.locator(".board-drag-label")).to_contain_text("World clock")
    page.keyboard.press("Escape")
    page.mouse.up()
    expect(page.locator(".board-drag-label")).to_have_count(0)
    expect(page.locator(".widget-card").first).to_have_attribute("data-type","clock")
    expect(page.get_by_role("button", name="Undo",exact=True)).to_be_disabled()
    assert not errors,errors
    page.close()


def check_reading_pack(browser):
    page, queries, errors = open_page(browser)
    click(page,"Widgets and dashboards")
    page.locator("#boardDialog input[type=file]").set_input_files(ROOT / "docs/packs/reading-hour.skylight.json")
    click(page,"Create dashboard")
    expect(page.locator("[data-type=facts] h3")).to_have_text("Reading prompts")
    click(page,"Increase Pages read")
    expect(page.locator(".counter output")).to_have_text("1")
    click(page,"Edit layout")
    click(page,"Customize Random facts")
    page.get_by_label("Widget title",exact=True).fill("Book club")
    click(page,"Apply")
    click(page,"Save")
    page.reload()
    expect(page.locator("[data-type=facts] h3")).to_have_text("Book club")
    expect(page.locator(".counter output")).to_have_text("1")
    click(page,"Edit layout")
    click(page,"Customize Random facts")
    page.get_by_label("Widget title",exact=True).fill("")
    click(page,"Apply")
    click(page,"Save")
    expect(page.locator("[data-type=facts] h3")).to_have_text("Random facts")
    assert not errors and not queries,(errors,queries)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        for engine in [p.chromium,p.firefox]:
            browser = engine.launch()
            try:
                for check in [check_editor,check_gallery_selection,check_catalog,check_disabled_weather,check_packs_and_drag,
                              check_recovery,check_schedule,check_conflicting_edits,check_failures,check_long_board,
                              check_reading_pack]:
                    check(browser)
                    print(engine.name,check.__name__,"passed",flush=True)
            finally:
                browser.close()
