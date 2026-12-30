"""Offline functional and layout checks for Classic's optional compact cards."""
import json

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route, open_page
from dashboard import click

ROW = "#classicWidgets"
PANEL = "#classicWidgetDialog"
TIMER = "mynt.widget.classic-pomodoro"
NOTES = "mynt.widget.classic-notes"


def summary(page, kind):
    return page.locator(f'{ROW} [data-type="{kind}"] .classic-open')


def show(page, kind):
    summary(page, kind).click()
    panel = page.locator(PANEL)
    expect(panel).to_be_visible()
    expect(panel.locator("mynt-widget:not([aria-busy])")).to_have_count(1)
    return panel


def close(page, kind):
    page.keyboard.press("Escape")
    expect(page.locator(PANEL)).to_be_hidden()
    expect(page.locator(PANEL + " mynt-widget")).to_have_count(0)
    expect(summary(page, kind)).to_be_focused()


def check_week(browser):
    page, queries, errors = open_page(browser, width=360, height=740,
        settings={"hideWeatherVisible":"false","weatherApiKey":"","classicWidgets":"[]"})
    page.emulate_media(reduced_motion="reduce")
    page.clock.set_fixed_time("2026-12-30T12:00:00")
    page.reload()
    dates = page.locator("#weekDates")
    expect(dates.locator("button")).to_have_count(7)
    expect(dates.locator('[aria-current="date"]')).to_contain_text("30")
    expect(page.locator(ROW)).to_be_hidden()
    assert not page.evaluate("""performance.getEntriesByType('resource')
        .some(e => e.name.includes('/widgets/') || e.name.endsWith('open-meteo.js'))""")
    dates.locator('[aria-current="date"]').focus()
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    january = dates.get_by_role("button", name="Friday, January 1, 2027")
    expect(january).to_be_focused()
    page.keyboard.press("Enter")
    panel = page.locator(PANEL)
    expect(panel.locator(".days [aria-pressed=true]")).to_have_accessible_name("Friday, January 1, 2027")
    page.keyboard.press("Escape")
    expect(january).to_be_focused()
    page.clock.set_fixed_time("2027-01-01T12:00:00")
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    expect(page.locator("#weekTitle")).to_have_text("January 2027")
    expect(january).to_have_attribute("aria-current", "date")
    page.locator("#weatherAction").click()
    expect(page.locator("#meteoToggle")).to_be_focused()
    assert not queries and not errors, (queries,errors)
    page.close()


def check_default(browser):
    page, queries, errors = open_page(browser)
    expect(page.locator(f"{ROW} .classic-widget:visible")).to_have_count(3)
    expect(page.locator("#widgetGrid")).to_be_hidden()
    assert page.evaluate(r"""!performance.getEntriesByType("resource").some(e =>
        e.name.includes("/widgets/") || /dashboard\/(catalog|host|main)\.js/.test(e.name))""")
    assert page.evaluate("""!Object.keys(localStorage).some(k =>
        k.startsWith("mynt.widget.") || k.startsWith("mynt.dashboard."))""")
    expect(summary(page,"notes")).to_contain_text("Write a note")
    expect(summary(page,"pomodoro")).to_contain_text("25:00")
    tasks = show(page,"today")
    field = tasks.get_by_label("Task title")
    expect(field).to_be_focused()
    field.fill("My private task")
    field.press("Enter")
    close(page,"today")
    expect(summary(page,"today")).to_contain_text("0 / 1")
    expect(page.locator(ROW)).not_to_contain_text("My private task")
    # Both task views use the existing task IDs.
    page.evaluate("""() => myntTodos.update(Object.keys(JSON.parse(localStorage.todoList))[0],
        {status:"completed"})""")
    expect(summary(page,"today")).to_contain_text("1 / 1")
    note = show(page,"notes").get_by_label("Note text")
    expect(note).to_be_focused()
    note.fill("First line\nPrivate second line")
    note.press("End")
    note.press("/")
    expect(note).to_have_value("First line\nPrivate second line/")
    close(page,"notes")
    expect(summary(page,"notes")).to_contain_text("First line")
    expect(summary(page,"notes")).not_to_contain_text("second line")
    ordinary = page.evaluate("createSettingsBackup()")
    assert "First line" not in json.dumps(ordinary)
    assert "My private task" not in json.dumps(ordinary)
    page.reload()
    expect(summary(page,"notes")).to_contain_text("First line")
    assert page.evaluate("localStorage.getItem('mynt.dashboard.v1')") is None
    click(page,"Widgets and dashboards")
    click(page,"Productivity")
    click(page,"Create dashboard")
    expect(page.locator(ROW)).to_be_hidden()
    expect(page.locator("#widgetGrid").get_by_label("Note text")).to_have_value("")
    click(page,"Switch dashboard")
    click(page,"Classic")
    expect(summary(page,"notes")).to_contain_text("First line")
    assert not errors and not queries,(errors,queries)
    page.close()


def check_timer(browser):
    page, _, errors = open_page(browser)
    page.clock.set_fixed_time("2026-06-08T10:00:00")
    timer = summary(page,"pomodoro")
    play = page.locator("#classicTimerToggle")
    play.click()
    expect(play).to_have_accessible_name("Pause · Focus timer")
    assert page.evaluate("key=>!!JSON.parse(localStorage.getItem(key)).end", TIMER)
    page.clock.set_fixed_time("2026-06-08T10:01:03")
    panel = show(page,"pomodoro")
    expect(panel.get_by_role("timer")).to_have_text("23:57")
    panel.get_by_role("button", name="Pause", exact=True).click()
    close(page,"pomodoro")
    expect(play).to_have_accessible_name("Resume · Focus timer")
    expect(timer).to_contain_text("23:57")
    page.reload()
    expect(timer).to_contain_text("23:57")
    play.click()
    page.clock.set_fixed_time("2026-06-08T10:26:00")
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(timer).to_contain_text("Break")
    expect(timer).to_contain_text("05:00")
    play.click()
    expect(play).to_have_accessible_name("Pause · Break")
    show(page,"pomodoro").get_by_role("button", name="Reset", exact=True).click()
    page.locator(PANEL + " header button").click()
    expect(play).to_have_accessible_name("Start · Break")
    assert not errors,errors
    page.close()


def check_options(browser):
    page, _, errors = open_page(browser)
    page.locator("#menuButton").click()
    search = page.locator("#settingsSearch")
    search.fill("Classic widgets")
    search.press("Enter")
    options = page.locator("#classicWidgetOptions")
    expect(options).to_be_visible()
    expect(options.get_by_role("checkbox", checked=True)).to_have_count(3)
    for widget in ["Today","Focus timer","Quick notes"]:
        options.get_by_label(widget, exact=True).uncheck()
    expect(page.locator(ROW)).to_be_hidden()
    page.keyboard.press("Escape")
    page.reload()
    page.locator("#menuButton").click()
    page.locator("#classicWidgetSettings summary").click()
    expect(options.get_by_role("checkbox", checked=True)).to_have_count(0)
    for widget in ["Calendar","Year progress"]:
        options.get_by_label(widget, exact=True).check()
    page.keyboard.press("Escape")
    expect(page.locator(f"{ROW} .classic-widget:visible")).to_have_count(2)
    settings = page.evaluate("createSettingsBackup()")
    assert json.loads(settings["localStorage"]["classicWidgets"]) == ["calendar","progress"]
    panel = show(page,"calendar")
    panel.get_by_label("Event title").fill("Weekend")
    panel.get_by_role("button", name="Add event", exact=True).click()
    close(page,"calendar")
    page.reload()
    expect(show(page,"calendar")).to_contain_text("Weekend")
    close(page,"calendar")
    expect(summary(page,"progress")).to_contain_text("%")
    expect(show(page,"progress").get_by_role("progressbar").first).to_be_attached()
    close(page,"progress")
    assert not errors,errors
    page.close()


def check_sizes(browser):
    for settings in [{}, {"shortcutsCheckboxState":"checked","shortcutsDisplayStatus":"flex",
                          "classicWidgets":json.dumps(["today","pomodoro","notes","calendar","progress"])}]:
        page, _, errors = open_page(browser,settings={"hideWeatherVisible":"false",**settings})
        page.emulate_media(reduced_motion="reduce")
        expect(page.locator(ROW)).to_be_visible()
        page.evaluate("document.fonts.ready")
        for width,height in [(1440,900),(1280,720),(1024,700),(901,750),(820,800),(680,770),
                             (501,720),(430,880),(390,844),(360,670),(320,640)]:
            page.set_viewport_size({"width":width,"height":height})
            page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            check = page.evaluate("""() => {
                const rect = e => e.getBoundingClientRect();
                const cards = [...document.querySelectorAll('.classic-widget:not([hidden])')].map(rect);
                const other = ['#menuButton','#analogClock','#searchbar','.lrectangle','#search-with-container',
                    '#shortcutsContainer','#date'].map(q=>rect(document.querySelector(q))).filter(r=>r.height && r.width);
                const fits = r=>r.left>=-1 && r.right<=innerWidth+1;
                const apart = (a,b)=>a.right<=b.left+1 || b.right<=a.left+1 || a.bottom<=b.top+1 || b.bottom<=a.top+1;
                return {width:document.documentElement.scrollWidth <= innerWidth+1,
                    cards: cards.every((c,i)=>fits(c) && cards.slice(i+1).every(d=>apart(c,d))),
                    controls: cards.every(c=>other.every(o=>apart(c,o)))};
            }""")
            assert all(check.values()),(width,settings,check)
        assert not errors, errors
        page.close()


def check_translation_and_sync(browser):
    context = browser.new_context(locale="de-DE")
    context.set_default_timeout(6000)
    errors, queries = [], []
    context.route("**/*", lambda route:local_route(route, queries))
    context.add_init_script("localStorage.hideWeatherVisible='true'")
    page, peer = context.new_page(), context.new_page()
    for tab in (page, peer):
        tab.on("pageerror",lambda exc: errors.append(str(exc)))
        tab.goto(ORIGIN+"/index.html")
        expect(summary(tab,"today")).to_contain_text("Aufgabe hinzufügen")
        expect(summary(tab,"notes")).to_contain_text("Kurznotizen")
        expect(tab.locator("#classicTimerToggle")).to_have_accessible_name("Starten · Fokus-Timer")
    show(page,"notes").locator("textarea").fill("Save")
    close(page,"notes")
    expect(summary(peer,"notes").locator(".classic-value")).to_have_text("Save")
    page.locator("#classicTimerToggle").click()
    expect(peer.locator("#classicTimerToggle")).to_have_class("running")
    peer.locator("#classicTimerToggle").click()
    expect(page.locator("#classicTimerToggle")).not_to_have_class("running")
    page.locator("#menuButton").click()
    page.locator("#classicWidgetSettings summary").click()
    page.locator('#classicWidgetOptions input[value="notes"]').uncheck()
    expect(summary(peer,"notes")).to_be_hidden()
    assert peer.evaluate("key=>JSON.parse(localStorage.getItem(key)).notes[0].text",NOTES) == "Save"
    assert not errors and not queries,(errors,queries)
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in (pw.chromium, pw.firefox):
            with engine.launch() as browser:
                for check in [check_week,check_default,check_timer,check_options,check_sizes,check_translation_and_sync]:
                    check(browser)
                    print(engine.name,check.__name__,"passed",flush=True)
