"""Offline backup, restore and rollback checks. Run python -B tests/backup.py."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ROOT, check_backups_and_wallpaper, open_page


def download(page, action, prefix="Skylight_Backup_"):
    with page.expect_download() as result:
        action()
    assert result.value.suggested_filename.startswith(prefix)
    return json.loads(result.value.path().read_text(encoding="utf-8"))


def select_file(page, backup):
    with page.expect_file_chooser() as chooser:
        page.locator("#restoreBtn").click()
    chooser.value.set_files({
        "name": "backup.json", "mimeType": "application/json",
        "buffer": json.dumps(backup).encode(),
    })


def check_settings(browser):
    page, queries, errors = open_page(browser, width=350, height=640, settings={"selectedTheme": "red"})
    sensitive = {
        "weatherApiKey": "secret-key", "weatherLocation": "secret-town", "useGPS": "false",
        "todoList": json.dumps({"1": {"title": "secret-task", "status": "pending", "pinned": False}}),
        "proxy": "https://secret-proxy.test/", "fallbackProxy": "https://secret-fallback.test/",
        "useproxyCheckboxState": "checked", "userText": "secret-text", "bookmarkFavorites": '["secret-id"]',
        "shortcutAmount": "1", "shortcutURL0": "https://secret-url.test/", "shortcutName0": "secret-name",
        "shortcutIcon0": "https://secret-icon.test/", "aiCustomTools": '[{"name":"secret-ai"}]',
    }
    protected = {
        "mynt.dashboard.v1": '{"boards":[],"active":null,"library":[]}',
        "mynt.widget.test": "secret-widget", "mynt-lka-drafts-v1": "secret-draft",
        "mynt-theme-mode": "secret-mode", "mynt.wallpapers.v1": "secret-pair",
        "oauthToken": "secret-token", "unrelated": "secret-unknown",
    }
    cache = {"weatherCacheV1": "secret-forecast", "cryptoKey": "secret-cache-key",
             "weatherParsedLocation": "secret-gps", "quotes_en": "secret-cache"}
    page.evaluate("values => Object.assign(localStorage, values)", {**sensitive, **protected, **cache})
    assert not page.locator("#backupStyles").count()
    ordinary = download(page, lambda: page.evaluate("backupData()"))
    assert ordinary["include"] == [] and ordinary["indexedDB"] == {}
    assert ordinary["localStorage"]["selectedTheme"] == "red"
    assert "secret-" not in json.dumps(ordinary)
    assert "todoLastUpdateDate" not in ordinary["localStorage"]

    page.locator("#menuButton").click()
    launcher = page.locator("#backupBtn")
    launcher.click()
    dialog = page.get_by_role("dialog", name="Create a backup")
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role("radio", name="Settings")).to_be_checked()
    assert "secret-" not in dialog.inner_text()
    assert dialog.locator("input[type=checkbox]:checked").count() == 0
    for direction in ("rtl", "ltr"):
        page.evaluate("dir => document.documentElement.dir = dir", direction)
        assert dialog.evaluate("""node => [node, node.querySelector('.backup-body')].every(el =>
            el.scrollWidth <= el.clientWidth + 1) && node.getBoundingClientRect().bottom <= innerHeight""")
    page.keyboard.press("Tab")
    # Firefox also gives the scrollable contents region a native tab stop.
    if dialog.locator(".backup-body").evaluate("node => node === document.activeElement"):
        page.keyboard.press("Tab")
    expect(dialog.get_by_label("Weather API key")).to_be_focused()
    page.keyboard.press("Space")
    expect(dialog.get_by_label("Weather API key")).to_be_checked()
    expect(dialog.locator(".backup-summary")).to_have_text("1 private category included")
    page.keyboard.press("Escape")
    expect(launcher).to_be_focused()
    launcher.click()
    expect(dialog.get_by_label("Weather API key")).not_to_be_checked()
    dialog.get_by_label("Weather API key").check()
    selected = download(page, dialog.get_by_role("button", name="Download settings").click)
    assert selected["include"] == ["weatherKey"]
    assert set(selected["localStorage"]) - set(ordinary["localStorage"]) == {"weatherApiKey"}
    assert selected["localStorage"]["weatherApiKey"] == "secret-key"
    expect(launcher).to_be_focused()

    launcher.click()
    for checkbox in dialog.locator("input[type=checkbox]:enabled").all():
        checkbox.check()
    full = download(page, dialog.get_by_role("button", name="Download settings").click)
    assert all(full["localStorage"][key] == value for key, value in sensitive.items())
    assert not (protected.keys() | cache.keys()) & full["localStorage"].keys()
    assert page.evaluate("() => Object.keys(localStorage).includes('weatherCacheV1')")

    # Defaults preserve later private edits and the current wallpaper selection,
    # including values that an older installation did not know about.
    page.evaluate("""async backup => {
        localStorage.selectedTheme = 'green';
        localStorage.weatherApiKey = 'later-key';
        await restoreData(backup);
    }""", ordinary)
    values = page.evaluate("() => ({...localStorage})")
    assert values["selectedTheme"] == "red" and values["weatherApiKey"] == "later-key"
    assert all(values[key] == value for key, value in {**sensitive, **protected, "weatherApiKey": "later-key"}.items())
    assert not cache.keys() & values.keys()
    page.evaluate("file => restoreData(file)", full)
    assert page.evaluate("localStorage.weatherApiKey") == "secret-key"

    # A cancelled review and invalid file both leave the profile untouched.
    select_file(page, {**ordinary, "localStorage": {"selectedTheme": "pink"}})
    page.locator("#backupDialog .backup-cancel").click()
    expect(page.locator("#restoreBtn")).to_be_focused()
    assert page.evaluate("localStorage.selectedTheme") == "red"
    select_file(page, {**ordinary, "localStorage": {"weatherApiKey": "injected"}})
    expect(page.locator("#prompt-modal-message")).to_have_text("Invalid backup file selected.")
    page.locator(".prompt-modal-ok").click()
    assert page.evaluate("localStorage.weatherApiKey") == "secret-key"
    assert page.locator("#fileInput").input_value() == ""

    # The same file picker accepts a second file. Legacy files can restore
    # private values but cannot write into dashboards or the translation tool.
    legacy = {"localStorage": {
        "selectedTheme": "green", "weatherApiKey": "legacy-key", "hideWeatherVisible": "true",
        "mynt.dashboard.v1": "bad", "mynt.widget.test": "bad", "mynt-lka-drafts-v1": "bad",
        "mynt-theme-mode": "bad", "weatherCacheV1": "old", "weatherParsedLocation": "old",
    }, "indexedDB": {}}
    select_file(page, legacy)
    expect(page.locator("#backupDialog")).to_contain_text("Legacy backup")
    page.locator("#backupDialog .backup-submit").click()
    expect(page.locator("#prompt-modal-message")).to_have_text("Restore completed successfully!")
    with page.expect_navigation():
        page.locator(".prompt-modal-ok").click()
    values = page.evaluate("() => ({...localStorage})")
    assert values["selectedTheme"] == "green" and values["weatherApiKey"] == "legacy-key"
    for key in ("mynt.dashboard.v1", "mynt.widget.test", "mynt-lka-drafts-v1", "mynt-theme-mode"):
        assert values[key] == protected[key]
    assert "weatherCacheV1" not in values and "weatherParsedLocation" not in values
    assert not errors and not queries, (errors, queries)
    page.close()


def check_wallpaper_failures(browser):
    page, _, errors = open_page(browser, settings={"selectedTheme": "red"})
    page.locator("#imageUpload").set_input_files(ROOT / "favicon/icon128.png")
    page.wait_for_function("document.querySelector('#bg-img').naturalWidth === 128")
    original = page.evaluate("backupIndexedDB()")
    page.evaluate("""async () => {
        const db = await openDatabase();
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put('unrelated', 'otherRecord');
                tx.oncomplete = () => resolve();
                tx.onabort = () => reject(tx.error);
            });
        } finally { db.close(); }
    }""")
    ordinary = page.evaluate("createSettingsBackup()")
    assert ordinary["indexedDB"] == {} and "hasWallpaper" not in ordinary["localStorage"]
    page.evaluate("file => restoreData(file)", ordinary)
    assert page.evaluate("backupIndexedDB()") == original
    page.locator("#menuButton").click()
    page.locator("#backupBtn").click()
    page.locator("#backupDialog").get_by_label("Current wallpaper image").check()
    with_image = download(page, page.locator("#backupDialog .backup-submit").click)
    assert with_image["indexedDB"] == original
    assert with_image["include"] == ["wallpaper"]
    page.evaluate("restoreData({localStorage: {selectedTheme:'pink'}, indexedDB:{}})")
    assert page.evaluate("backupIndexedDB()") == {}
    page.evaluate("file => restoreData(file)", with_image)
    assert page.evaluate("backupIndexedDB()") == original

    # Abort after the transaction has accepted the final successful request.
    # No request error is needed to make a transaction abort.
    for mode in ("readonly", "readwrite"):
        assert page.evaluate("""async mode => {
            const proto = IDBObjectStore.prototype;
            const method = mode === 'readonly' ? 'get' : 'delete';
            const original = proto[method];
            proto[method] = function(...args) {
                const request = original.apply(this, args);
                if (this.name === 'backgroundImages' && this.transaction.mode === mode && args[0] === imageTypeKey) {
                    request.addEventListener('success', () => this.transaction.abort(), {once:true});
                    proto[method] = original;
                }
                return request;
            };
            try {
                if (mode === 'readonly') await backupIndexedDB();
                else await restoreData({localStorage: {selectedTheme:'pink'}, indexedDB:{}});
                return false;
            } catch { return true; }
            finally { proto[method] = original; }
        }""", mode)
        assert page.evaluate("localStorage.selectedTheme") == "red"
        assert page.evaluate("backupIndexedDB()") == original

    # A persistent error on an existing key must not delete the old value.
    assert page.evaluate("""async () => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'selectedTheme') throw new DOMException('full', 'QuotaExceededError');
            original.call(this, key, value);
        };
        try {
            await restoreData({localStorage: {weatherApiKey:'new', selectedTheme:'green'}, indexedDB:{}});
            return false;
        } catch { return localStorage.weatherApiKey === 'test-only' && localStorage.selectedTheme === 'red'; }
        finally { Storage.prototype.setItem = original; }
    }""")
    assert page.evaluate("backupIndexedDB()") == original
    assert page.evaluate("""async () => {
        const db = await openDatabase();
        try { return await getFromStore(db, 'otherRecord'); }
        finally { db.close(); }
    }""") == "unrelated"
    assert not errors, errors
    page.close()


def check_recovery_ui(browser):
    page, _, errors = open_page(browser, settings={"selectedTheme": "red"})
    page.locator("#menuButton").click()
    initial = page.evaluate("createSettingsBackup()")
    changed = {**initial, "localStorage": {**initial["localStorage"], "selectedTheme": "green"}}
    page.evaluate("""() => {
        const read = File.prototype.text;
        File.prototype.text = async function() {
            File.prototype.text = read;
            throw new DOMException("private fixture", "AbortError");
        };
    }""")
    select_file(page, changed)
    expect(page.locator("#prompt-modal-message")).to_contain_text("Could not read the selected file")
    expect(page.locator("#prompt-modal-message")).not_to_contain_text("private fixture")
    page.locator(".prompt-modal-ok").click()
    assert page.evaluate("localStorage.selectedTheme") == "red"

    select_file(page, changed)
    page.evaluate("""() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === "selectedTheme") {
                Storage.prototype.setItem = write;
                throw new DOMException("private fixture", "QuotaExceededError");
            }
            write.call(this, key, value);
        };
    }""")
    action = page.locator("#backupDialog .backup-submit")
    action.click()
    expect(page.locator("#backupDialog [role=alert]")).to_contain_text("Could not restore")
    expect(action).to_be_focused()
    assert page.evaluate("createSettingsBackup()") == initial
    action.click()
    expect(page.locator(".prompt-modal-ok")).to_be_focused()
    with page.expect_navigation():
        page.keyboard.press("Enter")
    assert page.evaluate("localStorage.selectedTheme") == "green"

    page.locator("#imageUpload").set_input_files(ROOT / "favicon/icon128.png")
    page.wait_for_function("document.querySelector('#bg-img').naturalWidth === 128")
    page.locator("#menuButton").click()
    page.locator("#backupBtn").click()
    page.locator("#backupDialog").get_by_label("Current wallpaper image").check()
    page.evaluate("""() => {
        const read = FileReader.prototype.readAsDataURL;
        FileReader.prototype.readAsDataURL = function(blob) {
            FileReader.prototype.readAsDataURL = read;
            read.call(this, blob);
            this.abort();
        };
    }""")
    downloads = []
    page.on("download", lambda item: downloads.append(item.suggested_filename))
    action.click()
    expect(page.locator("#backupDialog [role=alert]")).to_contain_text("Could not create")
    assert downloads == []
    assert download(page, action.click)["indexedDB"]["backgroundImage"]["isBlob"]
    assert len(downloads) == 1
    assert not errors, errors
    page.close()


def check_offline_widgets(browser):
    page, queries, errors = open_page(browser)
    page.evaluate("""async pack => {
        const {KEY, DATA, install} = await import("./dashboard/catalog.js");
        const board = install(pack);
        localStorage.setItem(KEY,JSON.stringify({active:board.id,boards:[board],library:[]}));
        localStorage.setItem(DATA+"classic-notes",JSON.stringify({
            notes:[{id:"post",text:"Private reminder",pinned:true}],active:"post"
        }));
        localStorage.setItem(DATA+"classic-calendar",JSON.stringify({events:[
            {id:"e",title:"Field trip",date:"2026-06-08",time:"10:20"}
        ]}));
    }""",json.loads((ROOT/"docs/packs/everyday-tools.skylight.json").read_text(encoding="utf8")))
    page.reload()
    expect(page.locator("mynt-widget:not([aria-busy])")).to_have_count(6)
    page.get_by_label("Drawing canvas").click()
    page.get_by_role("button",name="Lock color",exact=True).first.click()
    page.get_by_role("button",name="Now",exact=True).click()
    page.get_by_role("button",name="Add glass",exact=True).click()
    watch = page.locator('mynt-widget[data-type="stopwatch"]')
    watch.get_by_role("button",name="Start",exact=True).click()
    watch.get_by_role("button",name="Lap",exact=True).click()
    archive = page.evaluate("createDashboardArchive()")
    assert [board["name"] for board in archive["boards"]] == ["Everyday tools","Classic widgets"]
    assert "Private reminder" not in json.dumps(page.evaluate("createSettingsBackup()"))
    saved = {item["type"]:item["data"] for item in archive["boards"][0]["widgets"]}
    assert saved["stopwatch"]["startedAt"] is None and len(saved["stopwatch"]["laps"]) == 1
    expect(watch.get_by_role("button",name="Pause")).to_be_visible()
    assert saved["sketch"]["strokes"][0]["points"] and saved["palette"]["swatches"][0]["locked"]
    assert saved["water"]["count"] == 1 and len(saved["meeting"]["zones"]) == 2
    page.locator("#menuButton").click()
    page.locator("#backupBtn").click()
    dialog = page.locator("#backupDialog")
    dialog.get_by_role("radio", name="Dashboard data").check()
    expect(dialog).to_contain_text("7 saved widgets across 2 dashboards")
    selector = dialog.get_by_label("Widget data to include")
    selector.select_option("boards")
    expect(dialog).to_contain_text("5 saved widgets across 1 dashboard")
    selector.select_option("classic")
    expect(dialog).to_contain_text("2 saved widgets across 1 dashboard")
    exported = download(page, dialog.get_by_role("button", name="Download archive").click, "Skylight_Dashboard_")
    assert exported["boards"] == archive["boards"][1:]
    page.evaluate("file => restoreDashboardArchive(file)", archive)
    state = page.evaluate("JSON.parse(localStorage.getItem('mynt.dashboard.v1'))")
    assert state["active"] == state["boards"][0]["id"] and len(state["boards"]) == 3
    for board, source in zip(state["boards"][1:],archive["boards"]):
        for item, record in zip(board["tiles"],source["widgets"]):
            assert page.evaluate("id=>JSON.parse(localStorage.getItem('mynt.widget.'+id))",item["id"]) == record["data"]
    assert not errors and not queries,(errors,queries)
    page.close()


def check_dashboard_archive(browser):
    page, queries, errors = open_page(browser)
    state = page.evaluate("""async () => {
        const {KEY,DATA,preset,tile,install} = await import('./dashboard/catalog.js');
        const entries = {
            notes: {active:'one',notes:[{id:'one',text:'<script>Example only</script>',pinned:true}]},
            calendar: {events:[{id:'e',title:'Meeting',date:'2024-02-29',time:'13:00'}]},
            habits: {habits:[{id:'h',title:'Walk',days:['2024-02-29']}]},
            kanban: {cards:[{id:'k',title:'Plan',stage:'To do'}]},
            countdown: {title:'Trip',target:1800000000000},
            snippets: {snippets:[{title:'Example',code:'console.log(1)'}]},
            rss: {url:'https://secret-feed.test/'},
            weather: {location:'secret-location'}
        };
        const board = install({...preset('Custom'),name:'Archive test',tiles:Object.keys(entries).map(tile)});
        const state = {active:null,boards:[board],library:[preset('Minimal')]};
        localStorage.setItem(KEY, JSON.stringify(state));
        for(const item of board.tiles) localStorage.setItem(DATA+item.id, JSON.stringify(entries[item.type]));
        return state;
    }""")
    page.locator("#menuButton").click()
    page.locator("#backupBtn").click()
    dialog = page.locator("#backupDialog")
    dialog.get_by_role("radio", name="Dashboard data").check()
    expect(dialog).to_contain_text("6 saved widgets across 1 dashboard")
    archive = download(page, dialog.get_by_role("button", name="Download archive").click, "Skylight_Dashboard_")
    assert archive["format"] == "mynt-dashboard-data" and archive["version"] == 1
    assert "secret-" not in json.dumps(archive) and "mynt.widget." not in json.dumps(archive)
    assert len(archive["boards"][0]["widgets"]) == 6

    # No foreign module, active flag, storage ID or connected widget is permitted.
    assert page.evaluate("""async file => {
        const before = JSON.stringify({...localStorage});
        const bad = [
            {...file,active:1}, {...file,version:2},
            ...[{type:'rss',data:{}}, {type:'../evil.js',data:{}}, {type:'weather',data:{}},
                {type:'notes',data:{notes:[],active:'id'},module:'https://evil.test/'},
                {type:'calendar',data:{events:[{title:'Bad',date:'2023-02-29',id:'e',time:''}]}},
                {type:'snippets',data:{snippets:[{title:'Code',code:3}]}}
            ].map(widget => ({...file,boards:[{name:'Invalid',widgets:[widget]}]}))
        ];
        for(const item of bad) {
            try { await restoreDashboardArchive(item); return false; } catch {}
            if (JSON.stringify({...localStorage}) !== before) return false;
        }
        return true;
    }""", archive)
    assert page.evaluate("""async file => {
        const before = {...localStorage};
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'mynt.dashboard.v1') throw new DOMException('full', 'QuotaExceededError');
            original.call(this, key, value);
        };
        try { await restoreDashboardArchive(file); return false; }
        catch {
            return Object.keys(localStorage).length === Object.keys(before).length &&
                Object.entries(before).every(([key, value]) => localStorage.getItem(key) === value);
        } finally { Storage.prototype.setItem = original; }
    }""", archive)

    select_file(page, archive)
    expect(dialog).to_contain_text("inactive")
    dialog.get_by_role("button", name="Add copies").click()
    expect(page.locator("#prompt-modal-message")).to_have_text("Restore completed successfully!")
    with page.expect_navigation():
        page.locator(".prompt-modal-ok").click()
    after = page.evaluate("JSON.parse(localStorage.getItem('mynt.dashboard.v1'))")
    assert after["active"] is None and after["boards"][0] == state["boards"][0]
    assert after["library"] == state["library"] and len(after["boards"]) == 2
    copy = after["boards"][1]
    assert copy["id"] != state["boards"][0]["id"] and len(copy["tiles"]) == 6
    assert all(item["type"] not in ("rss", "weather") for item in copy["tiles"])
    for i, item in enumerate(copy["tiles"]):
        previous = state["boards"][0]["tiles"][i]
        assert previous["id"] != item["id"]
        assert page.evaluate("""ids => ids.every(id => localStorage.getItem('mynt.widget.'+id) ===
            localStorage.getItem('mynt.widget.'+ids[0]))""", [previous["id"], item["id"]])
    assert not errors and not queries, (errors, queries)
    page.close()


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
                for check in (check_settings, check_wallpaper_failures, check_recovery_ui, check_dashboard_archive, check_offline_widgets,
                              check_backups_and_wallpaper):
                    check(browser)
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
