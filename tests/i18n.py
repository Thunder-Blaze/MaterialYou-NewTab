"""Exercise dashboard localization offline with Python and Playwright."""
import argparse
import json

from playwright.sync_api import expect, sync_playwright

from appearance import picture, upload
from browser_smoke import open_page
from dashboard import import_pack, state
from time_weather import layout


def button(root, name):
    return root.get_by_role("button", name=name, exact=True)


def labeled(control, label):
    expect(control).to_have_attribute("aria-label", label)
    expect(control).to_have_attribute("title", label)


def fits(element):
    expect(element).to_be_visible()
    bounds = element.evaluate("""el => {
        const {left, right} = el.getBoundingClientRect();
        return [left, right - innerWidth, el.scrollWidth - el.clientWidth];
    }""")
    assert bounds[0] >= -1 and max(bounds[1:]) <= 1, bounds


def dashboard_scripts(page):
    return page.evaluate("""performance.getEntriesByType('resource')
        .map(entry => new URL(entry.name).pathname)
        .filter(path => path.startsWith('/dashboard/') && path.endsWith('.js'))""")


def check_english(browser):
    page, _, errors = open_page(browser, locale="en-US")
    launcher = page.locator("#openBoards")
    labeled(launcher, "Widgets and dashboards")
    page.locator("#menuButton").click()
    launcher.click()
    dialog = page.locator("#boardDialog")
    button(dialog, "Widget gallery").click()
    button(dialog, "Add Quick notes").click()
    expect(page.get_by_label("Note text", exact=True)).to_be_visible()
    assert "/dashboard/i18n.js" not in dashboard_scripts(page)
    assert not errors, errors
    page.close()


def check_german(browser):
    # Manual language overrides the browser locale.
    page, _, errors = open_page(browser, locale="en-US", settings={
        "selectedLanguage": "de", "selectedLanguageMode": "manual", "preferredTheme": "light",
    })
    dialog = page.locator("#boardDialog")
    bar = page.locator("#boardBar")
    launcher = page.locator("#openBoards")
    labeled(launcher, "Widgets und Dashboards")
    expect(launcher.locator("svg")).to_have_count(1)
    assert "/dashboard/catalog.js" not in dashboard_scripts(page)
    page.locator("#menuButton").click()
    launcher.click()
    expect(dialog.get_by_role("heading", name="Widget-Studio")).to_be_visible()
    expect(button(dialog, "Widget erstellen")).to_be_visible()
    expect(button(dialog, "Pakete entdecken")).to_be_visible()
    expect(dialog.get_by_role("heading", name="Meine Dashboards")).to_be_visible()
    button(dialog, "Widget erstellen").click()
    studio = page.locator("#widgetStudio")
    expect(studio.locator("#studioTitle")).to_have_text("Widget-Studio")
    expect(button(studio, "Schnellsuche hinzufügen")).to_have_text("Schnellsuche")
    expect(button(studio, "Verknüpfungssammlung hinzufügen")).to_have_text("Verknüpfungssammlung")
    studio.locator(".st-name").fill("Save")
    studio.get_by_label("Widget-Titel", exact=True).fill("Phone")
    widths = studio.get_by_role("tablist", name="Vorschaubreite")
    phone = widths.get_by_role("tab", name="Smartphone")
    labeled(phone, "Smartphone")
    expect(phone).to_have_text("Smartphone")
    phone.click()
    expect(phone).to_have_attribute("aria-selected", "true")
    theme = studio.get_by_role("combobox", name="Vorschaudesign")
    labeled(theme, "Vorschaudesign")
    expect(theme.locator("option")).to_have_text(["Aktuell", "Hell", "Dunkel"])
    theme.select_option(label="Dunkel")
    button(studio, "Vorschau").click()
    expect(theme).to_have_value("dark")
    expect(studio.locator('.st-card[data-type="custom"] h3')).to_have_text("Phone")
    button(studio, "Zurück zum Editor").click()
    expect(button(studio, "Vorschau")).to_be_visible()
    expect(studio.locator(".st-name")).to_have_value("Save")
    page.keyboard.press("Escape")
    expect(studio).to_have_count(0)
    button(dialog, "Widget-Galerie").click()
    search = dialog.get_by_role("searchbox", name="Widgets suchen")
    expect(search).to_have_attribute("placeholder", "Widgets suchen")
    expect(search).to_be_focused()
    # Controls can update attributes independently of a render. Preserve
    # existing nodes, listeners and any editable/output text alongside them.
    dialog.evaluate("""dialog => {
        const row = dialog.querySelector('.board-body > .board-row');
        const title = dialog.querySelector('#boardTitle');
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('width', '12');
        icon.setAttribute('height', '12');
        title.replaceChildren(icon, ' Widget gallery ');
        const group = document.createElement('div');
        group.innerHTML = '<span id="marked" data-board-i18n>  Open Studio <b>Save</b></span>' +
            '<span id="unmarked">Open Studio</span>' +
            '<div data-user-content><button data-board-i18n title="Delete" aria-label="Save">Apply</button></div>';
        row.append(group);
        const action = document.createElement('button');
        action.id = 'test-action';
        action.textContent = 'Apply';
        action.onclick = () => { action.title = 'Delete'; };
        const input = document.createElement('button');
        input.contentEditable = 'true';
        input.textContent = 'Save';
        const output = document.createElement('output');
        output.textContent = 'Save';
        row.append(action, input, output);
    }""")
    action = dialog.locator("#test-action")
    expect(dialog.locator("#boardTitle")).to_have_text("Widget-Galerie")
    expect(dialog.locator("#boardTitle svg")).to_have_count(1)
    expect(dialog.locator("#marked")).to_have_text("Studio öffnen Save")
    expect(dialog.locator("#unmarked")).to_have_text("Open Studio")
    untouched = dialog.locator("[data-user-content] > button")
    expect(untouched).to_have_text("Apply")
    expect(untouched).to_have_attribute("title", "Delete")
    expect(untouched).to_have_attribute("aria-label", "Save")
    expect(action).to_have_text("Übernehmen")
    action.click()
    expect(action).to_have_attribute("title", "Löschen")
    expect(dialog.locator("[contenteditable]")).to_have_text("Save")
    expect(dialog.locator("output")).to_have_text("Save")
    category = dialog.get_by_role("combobox", name="Kategorie")
    search.fill("Eigenes Widget")
    custom = dialog.locator(".board-entry")
    expect(custom.locator("h3")).to_have_text("Eigenes Widget")
    expect(custom.locator("p")).to_have_text("Kombiniere Text, Uhren, Zähler und Links im Widget-Studio.")
    star = button(custom, "Als Favorit markieren")
    star.click()
    search.clear()
    category.select_option(label="Favoriten")
    expect(category).to_have_value("favorites")
    expect(custom).to_have_count(1)
    expect(star).to_have_attribute("aria-pressed", "true")
    category.select_option(label="Produktivität")
    expect(category).to_have_value("Productivity")
    search.fill("no-match-123")
    expect(dialog.locator(".board-list")).to_have_text("Keine passenden Widgets.")
    search.fill("notes")
    expect(search).to_have_value("notes")
    labeled(dialog.locator(".board-entry .board-primary"), "Kurznotizen hinzufügen")
    search.fill("KURZNOTIZEN")
    expect(dialog.locator(".board-entry")).to_have_count(1)
    button(dialog, "Kurznotizen hinzufügen").click()
    card = page.locator('.widget-card[data-type="notes"]')
    expect(card.locator("h3")).to_have_text("Kurznotizen")
    expect(card).to_have_attribute("aria-label", "Kurznotizen")
    labeled(card.locator(".board-grip"), "Kurznotizen mit den Pfeiltasten verschieben")
    labeled(card.locator(".board-resize"), "Größe von Kurznotizen mit den Pfeiltasten ändern")
    # The widget owns its data, even when a note title is a known UI label.
    note = card.get_by_label("Notiztext")
    expect(note).to_have_attribute("placeholder", "Notiz schreiben…")
    note.fill("Search notes\nNo matching notes")
    labeled(button(card, "Notiz als Textdatei herunterladen"), "Notiz als Textdatei herunterladen")
    find = button(card, "Notizen durchsuchen")
    expect(find).to_have_attribute("title", "Notizen durchsuchen (Ctrl/⌘ + F)")
    find.click()
    query = card.get_by_role("searchbox", name="Notizen durchsuchen")
    expect(query).to_have_attribute("placeholder", "Notizen durchsuchen")
    query.fill("no-match-123")
    expect(card.locator(".finder > small")).to_have_text("Keine passenden Notizen")
    button(card, "Suche leeren").click()
    expect(card.locator(".finder > small")).to_have_text("Treffer · 1")
    expect(card.locator(".results strong")).to_have_text("Search notes")
    expect(card.locator(".results small")).to_have_text("No matching notes")
    button(card, "Suche schließen").click()
    expect(note).to_have_value("Search notes\nNo matching notes")
    note.fill("Save")
    labeled(button(card, "Anheften"), "Anheften")
    button(card, "Anheften").click()
    labeled(button(card, "Lösen"), "Lösen")
    expect(card.get_by_label("Notiz auswählen").locator("option:checked")).to_have_text("★ Save")
    button(card, "Kurznotizen anpassen").click()
    expect(dialog.locator("#boardTitle")).to_have_text("Kurznotizen")
    expect(dialog.locator(".board-field:has(input[type=range]) span").first).to_have_text("Spalten")
    slider = dialog.locator('input[type="range"]').first
    slider.press("ArrowRight")
    expect(dialog.locator("output").first).to_have_text("2")
    button(dialog, "Übernehmen").click()
    button(bar, "Layout-Einstellungen").click()
    name = dialog.get_by_label("Dashboard-Name")
    name.fill("Save")
    dialog.locator("select").select_option(value="mono")
    button(dialog, "Übernehmen").click()
    expect(bar.locator(".board-name")).to_have_text("Save")
    button(bar, "Speichern").click()
    expect(bar).to_be_hidden()
    expect(page.locator("#activeBoard")).to_have_text("Save")
    saved = state(page)["boards"][0]
    assert saved["name"] == "Save" and saved["font"] == "mono" and saved["tiles"][0]["width"] == 2
    expect(note).to_have_value("Save")
    page.reload()
    expect(card.locator("h3")).to_have_text("Kurznotizen")
    expect(note).to_have_value("Save")
    page.set_viewport_size({"width": 360, "height": 740})
    page.locator("#menuButton").click()
    launcher.click()
    expect(dialog.locator(".board-name").last).to_have_text("Save")
    button(dialog, "Aussehen").click()
    panel = dialog.locator(".appearance-panel")
    expect(panel).to_be_visible()
    # The panel appears before the initial IndexedDB read. Its upload
    # handler ignores changes while that read is in progress.
    expect(panel.locator(".appearance-gallery > small")).to_be_visible()
    expect(panel).not_to_have_attribute("aria-busy", "true")
    expect(button(dialog, "Palette bearbeiten")).to_be_visible()
    expect(panel.get_by_label("Modus", exact=True)).to_have_value("light")
    collection = panel.get_by_label("Sammlung", exact=True)
    collection.fill("Save")
    upload(panel, "Bilder hinzufügen", [picture(page, "$& Apply.png", "#cc8844", 20)])
    expect(collection).to_have_value("Save")
    expect(panel.locator("h4")).to_have_text("Save")
    expect(panel.locator(".appearance-name")).to_have_text("$& Apply.png")
    labeled(panel.locator(".appearance-image"), "$& Apply.png für beide Modi verwenden")
    labeled(panel.locator(".appearance-remove"), "$& Apply.png entfernen")
    fits(dialog)
    # Exercise the same abort signal used by a disconnected widget. A button
    # outside the named controls and a marked subtree must remain untouched.
    result = page.evaluate("""async () => {
        const {localizeWidget} = await import('/dashboard/i18n.js');
        const host = document.createElement('div');
        host.dataset.type = 'notes';
        const root = document.createElement('div');
        host.attachShadow({mode: 'open'}).append(root);
        root.innerHTML = '<div class="actions"><button title="Pin">Save</button>' +
            '<div data-user-content><button title="Pin">Save</button></div></div>' +
            '<button title="Pin">Save</button>';
        const life = new AbortController();
        localizeWidget(root, life.signal);
        const actions = root.querySelector('.actions');
        const button = actions.firstElementChild;
        const initial = [...root.querySelectorAll('button')].map(b => [b.title, b.textContent]);
        const added = document.createElement('button');
        added.textContent = 'Delete';
        actions.append(added);
        button.title = 'Unpin';
        await Promise.resolve();
        const changed = [button.title, added.textContent];
        life.abort();
        button.title = 'Pin';
        added.textContent = 'Save';
        await Promise.resolve();
        return [initial, changed, [button.title, added.textContent]];
    }""")
    assert result == [
        [["Anheften", "Speichern"], ["Pin", "Save"], ["Pin", "Save"]],
        ["Lösen", "Löschen"], ["Pin", "Save"],
    ], result
    assert not errors, errors
    page.close()


def check_arabic(browser):
    page, _, errors = open_page(browser, locale="ar-SA", width=360, height=740)
    launcher = page.locator("#openBoards")
    dialog = page.locator("#boardDialog")
    bar = page.locator("#boardBar")
    grid = page.locator("#widgetGrid")
    labeled(launcher, "الأدوات ولوحات التحكم")
    for surface in (page.locator("#dashboardSettings"), dialog, bar, grid):
        expect(surface).to_have_attribute("dir", "rtl")
    page.locator("#menuButton").click()
    launcher.click()
    expect(dialog.locator("#boardTitle")).to_have_text("لوحات التحكم")
    expect(button(dialog, "إنشاء أداة")).to_be_visible()
    expect(button(dialog, "استكشاف الحزم")).to_be_visible()
    fits(dialog)
    # A layout, installed pack and its entries can all be named like UI labels.
    button(dialog, "Today").click()
    expect(dialog.locator("#boardTitle")).to_have_text("Today")
    expect(dialog.locator(".board-details")).to_contain_text("اليوم")
    button(dialog, "رجوع").click()
    pack = {
        "name": "Save", "format": "mynt-layout", "version": 1, "font": "default",
        "search": True, "shortcuts": False, "gap": 16,
        "tiles": [{"type": "facts", "width": 1, "height": 1, "radius": 28, "opacity": 94,
                   "blur": 12, "entries": [["Search", "Apply"], ["Today", "Save"]]}],
    }
    import_pack(page, pack)
    expect(dialog.locator("#boardTitle")).to_have_text("Save")
    expect(dialog.locator(".board-details small")).to_contain_text("Search · Apply")
    button(dialog, "تثبيت في المكتبة").click()
    expect(button(dialog, "Save")).to_be_visible()
    button(dialog, "معرض الأدوات").click()
    expect(dialog.get_by_role("searchbox")).to_have_attribute("placeholder", "البحث عن الأدوات")
    category = dialog.get_by_role("combobox", name="الفئة")
    category.select_option(value="installed")
    expect(dialog.locator(".board-entry h3")).to_have_text("Save")
    labeled(dialog.locator(".board-entry > button"), "إضافة حقائق عشوائية من Save")
    fits(dialog)
    category.select_option(value="Productivity")
    button(dialog, "إضافة ملاحظات سريعة").click()
    expect(grid.locator("h3")).to_have_text("ملاحظات سريعة")
    expect(grid.get_by_label("نص الملاحظة")).to_have_attribute("placeholder", "اكتب ملاحظة…")
    fits(bar)
    fits(grid)
    button(grid, "تخصيص ملاحظات سريعة").click()
    fits(dialog)
    button(dialog, "إخفاء").click()
    button(grid, "إظهار الأداة").click()
    button(grid, "تخصيص ملاحظات سريعة").click()
    button(dialog, "تكرار").click()
    expect(grid.locator(".widget-card")).to_have_count(2)
    button(bar, "تراجع").click()
    expect(grid.locator(".widget-card")).to_have_count(1)
    button(bar, "إعادة").click()
    expect(grid.locator(".widget-card")).to_have_count(2)
    button(bar, "حفظ").click()
    assert state(page)["library"] == [pack]
    assert not errors, errors
    page.close()


def check_japanese(browser):
    saved = json.loads(layout(["kanban", "search", "shortcuts", "pomodoro", "calendar", "custom"]))
    custom = saved["boards"][0]["tiles"][-1]
    custom["design"] = {"title": "Save", "tone": "theme", "align": "start",
                        "blocks": [{"kind": "heading", "text": "Preview"}]}
    saved["library"] = [{
        "name": "Delete", "format": "mynt-layout", "version": 1, "font": "default",
        "search": False, "shortcuts": False, "gap": 16,
        "tiles": [{key: value for key, value in custom.items() if key != "id"}],
    }]
    page, _, errors = open_page(browser, locale="ja-JP", settings={
        "mynt.dashboard.v1": json.dumps(saved),
        "shortcutAmount": "1", "shortcutName0": "Save", "shortcutURL0": "https://example.org/",
    })

    def widget(kind):
        return page.locator(f'mynt-widget[data-type="{kind}"]')

    kanban = widget("kanban")
    title = kanban.get_by_label("カード名")
    expect(title).to_have_attribute("placeholder", "新しいカード…")
    title.fill("Save")
    title.press("Enter")
    expect(kanban.locator("article .card-title")).to_have_text("Save")
    # Kanban reads the option text as the stored stage. “Done” is also a UI action.
    stages = kanban.locator("article select")
    stages.select_option(value="Done")
    expect(stages).to_have_value("Done")
    expect(kanban.locator("article .card-title")).to_have_text("Save")

    search = widget("search")
    expect(search.get_by_label("検索エンジン")).to_be_visible()
    query = search.get_by_label("検索キーワード")
    query.fill("Save")
    expect(query).to_have_value("Save")
    shortcuts = widget("shortcuts")
    expect(shortcuts.get_by_role("link", name="Save")).to_be_visible()
    button(shortcuts, "ショートカットを選択").click()
    expect(shortcuts.get_by_label("Save")).to_be_checked()
    button(shortcuts, "完了").click()
    expect(shortcuts.get_by_role("link", name="Save")).to_be_visible()

    timer = widget("pomodoro")
    button(timer, "開始").click()
    button(timer, "一時停止").click()
    expect(button(timer, "再開")).to_be_visible()
    calendar = widget("calendar")
    calendar.get_by_label("予定のタイトル").fill("Upcoming")
    calendar.get_by_label("週間スケジュール").select_option("2")
    button(calendar, "予定を追加").click()
    upcoming = button(calendar, "今後の予定")
    labeled(upcoming, "今後の予定")
    expect(upcoming).to_have_text("今後")
    upcoming.click()
    expect(calendar.locator(".upcoming bdi")).to_have_text("Upcoming")
    export = button(calendar, "カレンダーをエクスポート")
    expect(export).to_have_text("エクスポート")
    expect(export).to_have_attribute("title", "すべての予定を .ics ファイルとしてエクスポート")
    card = page.locator('.widget-card[data-type="custom"]')
    expect(card).to_have_accessible_name("Save")
    expect(card.locator("h3")).to_have_text("Save")
    expect(card.locator("h3")).to_have_attribute("title", "Save")
    expect(widget("custom").locator("h4")).to_have_text("Preview")
    page.locator("#menuButton").click()
    page.locator("#openBoards").click()
    dialog = page.locator("#boardDialog")
    button(dialog, "ウィジェットギャラリー").click()
    dialog.get_by_role("combobox").select_option(value="installed")
    expect(dialog.locator(".board-entry h3")).to_have_text("Delete")
    expect(dialog.locator(".board-entry p")).to_have_text("Save")
    assert state(page)["library"] == saved["library"]
    assert not errors, errors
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
                for check in (check_english, check_german, check_arabic, check_japanese):
                    check(browser)
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
