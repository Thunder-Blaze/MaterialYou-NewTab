"""Exercise the five productivity modules in isolated shadow roots. Run with Python and Playwright."""
import argparse
from contextlib import contextmanager
from datetime import datetime

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ORIGIN, local_route, open_page as open_new_tab


# Use the production to-do script with just the controls it owns. Keep the
# widget fixtures independent of the layout, installed widgets and network.
FIXTURE = """<!doctype html><meta charset="utf-8">
<style>.todolistitem button { width: 24px; height: 24px }</style>
<script defer src="/scripts/save-load-states.js"></script>
<script defer src="/scripts/todo-list.js"></script>
<input id="search"><input id="todoListCheckbox" type="checkbox">
<button id="todoListCont">Tasks</button><div id="todoContainer" style="display:none">
<input id="todoInput"><button id="todoAdd">Add</button><ul id="todoullist"></ul></div>
<main style="display:flex;gap:8px;align-items:start"></main>"""

MOUNT = """async ([kind, id, width, locale]) => {
    const { mount } = await import('/widgets/' + kind + '.js');
    window.controllers ??= {};
    controllers[id]?.abort();
    const controller = controllers[id] = new AbortController();
    document.getElementById(id)?.remove();
    const host = document.createElement('section');
    host.id = id;
    host.style.width = width + 'px';
    document.querySelector('main').append(host);
    const shadow = host.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = `
        :host { --accent: #63418d; --surface: white; --ink: #261d32; font: 15px sans-serif }
        * { box-sizing: border-box }
        .stack { display: grid; gap: 8px }
        .row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px }
        button, input, select, textarea { padding: 6px; font: inherit }
        [hidden] { display: none !important }
    `;
    const root = document.createElement('div');
    shadow.append(style, root);
    mount({ root, signal: controller.signal, id, locale,
        read: () => JSON.parse(localStorage.getItem('widget:' + id)),
        write: value => {
            if (window.failWrites) return false;
            localStorage.setItem('widget:' + id, JSON.stringify(value));
            return true;
        }
    });
}"""


@contextmanager
def session(browser, when="2024-03-10T04:30:00+00:00"):
    context = browser.new_context(locale="en-US", timezone_id="America/New_York")
    context.set_default_timeout(4000)
    context.route("**/*", lambda route: local_route(route, []))
    context.route(ORIGIN + "/fixture", lambda route: route.fulfill(content_type="text/html", body=FIXTURE))
    context.add_init_script("if (location.pathname === '/fixture') localStorage.setItem('todoListDisplayStatus', 'flex')")
    context.clock.install(time=datetime.fromisoformat(when))
    errors = []
    context.on("page", lambda page: page.on("pageerror", lambda exc: errors.append(str(exc))))
    try:
        yield context
        assert not errors, errors
    finally:
        context.close()


def open_page(context, init=""):
    page = context.new_page()
    if init:
        page.add_init_script("if (location.pathname === '/fixture') {" + init + "}")
    page.goto(ORIGIN + "/fixture")
    return page


def mount(page, kind, instance=None, width=230, locale="en-US"):
    name = instance or kind
    page.evaluate(MOUNT, [kind, name, width, locale])
    return page.locator("#" + name)


def stored(page, key):
    return page.evaluate("key => JSON.parse(localStorage.getItem(key))", key)


def button(widget, name):
    return widget.get_by_role("button", name=name, exact=True)


def add(widget, title):
    field = widget.locator("form input").first
    field.fill(title)
    field.press("Enter")


def fits(widget):
    assert widget.evaluate("""host => {
        const root = host.shadowRoot.querySelector('div');
        return root.scrollWidth <= host.clientWidth + 1;
    }"""), widget.inner_text()


def check_today(browser):
    with session(browser) as context:
        first = open_page(context)
        other = open_page(context)
        first.locator("#search").focus()
        today = mount(first, "today")
        expect(first.locator("#search")).to_be_focused()
        second = mount(other, "today")
        expect(today.get_by_role("checkbox")).to_have_count(0)
        for text in ("Read", "Stretch", "Plan", "Call"):
            add(today, text)
        expect(second.get_by_role("checkbox")).to_have_count(3)
        expect(second.get_by_role("status")).to_have_text("4 left · 0 done")
        first_task = other.locator("#todoullist li").first
        expect(first_task).to_contain_text("Read")
        button(today, "Pin Read").click()
        expect(first_task).to_have_class("todolistitem pinned")
        today.get_by_role("checkbox", name="Read").press("Space")
        expect(first_task).to_contain_class("todolistitem checked pinned")
        expect(today.get_by_role("checkbox", name="Stretch")).to_be_focused()
        button(today, "Undo completion").click()
        expect(first_task).to_have_class("todolistitem pinned")

        other.locator("#todoListCont").click()
        first_task.locator(".todoeditbtn").click()
        other.locator(".edit-input").fill("Fish & <chips>")
        add(today, "New in another tab")
        expect(other.locator(".edit-input")).to_have_value("Fish & <chips>")
        other.locator(".edit-input").press("Enter")
        expect(today.get_by_role("checkbox", name="Fish & <chips>")).to_be_visible()
        first_task.locator('[role="checkbox"]').click()
        button(today, "All tasks").click()
        expect(today.get_by_role("checkbox", name="Fish & <chips>")).to_be_checked()
        button(today, "Edit Stretch").click()
        add(today, "مهمة " + "Planung" * 20)
        fits(today)
        button(today, "Delete Plan").click()
        expect(other.locator("#todoullist li")).to_have_count(4)
        other.locator("#todoInput").fill("From popover")
        other.locator("#todoAdd").click()
        expect(today.get_by_role("checkbox", name="From popover")).to_be_visible()
        other.reload()
        second = mount(other, "today")
        button(second, "All tasks").click()
        expect(second.get_by_role("checkbox", name="Fish & <chips>")).to_be_checked()
        first.evaluate("controllers.today.abort()")
        add(second, "After unmount")
        expect(first.locator("#todoullist li")).to_have_count(6)
        expect(today.get_by_role("checkbox", name="After unmount")).to_have_count(0)
        assert stored(first, "widget:today") is None


def check_rollover(browser):
    with session(browser) as context:
        page = open_page(context, """
            if (!localStorage.todoList) {
                localStorage.todoLastUpdateDate = new Date().toLocaleDateString();
                localStorage.todoList = JSON.stringify({
                    t1:{title:"Finished", pinned:false, status:"completed"},
                    t2:{title:"Pending", pinned:false, status:"pending"},
                    t3:{title:"Daily", pinned:true, status:"completed"}
                });
            }
        """)
        today = mount(page, "today")
        second = mount(open_page(context), "today")
        expect(today.get_by_role("checkbox")).to_have_count(1)
        assert page.evaluate("localStorage.todoLastUpdateDate") == "2024-03-09"
        context.clock.fast_forward(31 * 60 * 1000)
        for widget in (today, second):
            expect(widget.get_by_role("checkbox")).to_have_count(2)
            expect(widget.get_by_role("checkbox", name="Daily")).not_to_be_checked()
        assert list(stored(page, "todoList")) == ["t2", "t3"]
        today.get_by_role("checkbox", name="Daily").click()
        page.evaluate("localStorage.todoLastUpdateDate = '2024-02-25'")
        page.reload()
        expect(mount(page, "today", locale="de-DE").get_by_role("checkbox", name="Daily")).not_to_be_checked()


def check_notes(browser):
    with session(browser) as context:
        page = open_page(context)
        notes = mount(page, "notes")
        text = notes.get_by_role("textbox")
        text.fill("<strong>No HTML</strong>\nSecond line")
        button(notes, "Pin").click()
        button(notes, "New note").click()
        text.fill("Second note")
        notes = mount(page, "notes")
        expect(text).to_have_value("Second note")
        options = notes.locator("option").all_text_contents()
        assert options == ["★ <strong>No HTML</strong>", "Second note"], options
        expect(notes.locator("strong")).to_have_count(0)
        button(notes, "Delete").click()
        button(notes, "Undo delete").click()
        expect(text).to_have_value("Second note")
        page.evaluate("window.failWrites = true")
        text.fill("Recover me")
        expect(notes.get_by_role("status")).to_contain_text("Couldn’t save")
        button(notes, "New note").click()
        expect(text).to_have_value("Recover me")
        page.evaluate("window.failWrites = false")
        button(notes, "Retry save").click()
        second = mount(open_page(context), "notes")
        expect(second.get_by_role("textbox")).to_have_value("Recover me")
        text.fill("Change A")
        second.get_by_role("textbox").fill("Change B")
        saved = stored(page, "widget:notes")["notes"]
        assert {item["text"] for item in saved} >= {"Change A", "Change B"}
        stale = mount(open_page(context), "notes")
        second.get_by_role("textbox").fill("A newer version")
        button(stale, "Delete").click()
        expect(stale.get_by_role("textbox")).to_have_value("A newer version")
        expect(stale.get_by_role("status")).to_contain_text("Review before deleting")
        assert any(note["text"] == "A newer version" for note in stored(page, "widget:notes")["notes"])
        fits(second)
        separate = mount(page, "notes", "personal")
        expect(separate.get_by_role("textbox")).to_have_value("")
        page.evaluate("controllers.personal.abort()")
        separate.get_by_role("textbox").fill("Should not persist")
        assert stored(page, "widget:personal") is None


def check_note_search(browser):
    with session(browser) as context:
        page = open_page(context)
        notes = mount(page, "notes", width=188)
        text = notes.get_by_role("textbox", name="Note text")
        search = notes.get_by_role("searchbox", name="Search notes")
        results = notes.locator(".results button")
        button(notes, "Search notes").click()
        expect(search).to_be_focused()
        expect(notes.get_by_text("No notes yet")).to_be_visible()
        search.press("Escape")
        expect(text).to_be_focused()
        expect(button(notes, "Download note as text")).to_be_disabled()
        assert stored(page, "widget:notes") is None

        first = "Packing list\n" + "Extra layers " * 12 + "Café <b>map</b>"
        text.fill(first)
        button(notes, "Pin").click()
        button(notes, "New note").click()
        text.fill("Café stops\nMonday")
        before = stored(page, "widget:notes")
        text.press("Control+f")
        expect(search).to_be_focused()
        search.fill("  CAFÉ  ")
        expect(results).to_have_count(2)
        expect(results.first).to_contain_text("★ Packing list")
        expect(results.first).to_contain_text("Café <b>map</b>")
        expect(notes.locator(".results b")).to_have_count(0)
        expect(results.last).to_have_attribute("aria-current", "true")
        fits(notes)
        search.press("ArrowDown")
        expect(results.first).to_be_focused()
        page.keyboard.press("ArrowDown")
        expect(results.last).to_be_focused()
        page.keyboard.press("Escape")
        expect(text).to_have_value("Café stops\nMonday")
        assert stored(page, "widget:notes") == before

        button(notes, "Search notes").click()
        expect(search).to_have_value("")
        search.fill("absent")
        expect(notes.get_by_text("No matching notes")).to_be_visible()
        search.press("Enter")
        expect(search).to_be_focused()
        button(notes, "Clear search").click()
        expect(search).to_be_focused()
        expect(search).to_have_value("")
        expect(results).to_have_count(2)
        search.fill("map")
        search.press("Enter")
        expect(text).to_be_focused()
        expect(text).to_have_value(first)
        expect(notes.locator("option:checked")).to_have_text("★ Packing list")
        expect(notes.locator("option")).to_have_count(2)
        expect(button(notes, "Unpin")).to_be_visible()


def check_note_draft(browser):
    with session(browser) as context:
        page = open_page(context)
        notes = mount(page, "notes")
        text = notes.get_by_role("textbox")
        text.fill("Stored note")
        saved = stored(page, "widget:notes")
        button(notes, "New note").click()
        picker = notes.get_by_role("combobox", name="Choose note")
        draft_id = picker.input_value()
        page.evaluate("window.failWrites = true")
        draft = "Plan: A/B?\n  café & tea\n"
        text.fill(draft)
        picker.select_option(label="Stored note")
        expect(picker).to_have_value(draft_id)
        expect(text).to_have_value(draft)
        text.press("Control+f")
        search = notes.get_by_role("searchbox")
        search.fill("tea")
        expect(notes.locator(".results button")).to_have_count(1)
        search.fill("stored")
        notes.locator(".results strong").click()
        expect(text).to_be_focused()
        expect(text).to_have_value(draft)
        expect(notes.get_by_role("status")).to_contain_text("Couldn’t save")
        expect(button(notes, "Retry save")).to_be_visible()
        with page.expect_download() as pending:
            button(notes, "Download note as text").click()
        download = pending.value
        assert download.suggested_filename == "Note - Plan- A-B-.txt"
        assert download.path().read_bytes() == draft.encode("utf-8")
        assert stored(page, "widget:notes") == saved
        expect(notes.get_by_role("status")).to_contain_text("Couldn’t save")
        page.evaluate("window.failWrites = false")
        button(notes, "Retry save").click()
        assert [item["text"] for item in stored(page, "widget:notes")["notes"]] == [draft, "Stored note"]


def check_calendar(browser):
    # It is already February in UTC, but the local calendar is still January.
    with session(browser, "2024-02-01T02:00:00+00:00") as context:
        page = open_page(context)
        calendar = mount(page, "calendar")
        expect(calendar.locator('[aria-current="date"]')).to_have_text("31")
        button(calendar, "Next month").click()
        selected = calendar.locator('[aria-pressed="true"]')
        expect(selected).to_have_text("29")
        selected.press("ArrowRight")
        expect(selected).to_have_text("1")
        selected.press("ArrowLeft")
        calendar.get_by_label("Event time (optional)").fill("13:15")
        page.evaluate("window.failWrites = true")
        add(calendar, "Lunch")
        expect(calendar.get_by_label("Event title")).to_have_value("Lunch")
        expect(calendar.get_by_role("alert")).to_contain_text("Couldn’t save")
        assert stored(page, "widget:calendar") is None
        page.evaluate("window.failWrites = false")
        add(calendar, "Lunch")
        add(calendar, "Holiday")
        saved = stored(page, "widget:calendar")["events"]
        assert [event["date"] for event in saved] == ["2024-02-29"] * 2
        assert "Holiday" in calendar.locator("[data-event]").first.inner_text()
        button(calendar, "Edit Lunch").click()
        add(calendar, "Lunch & tea")
        fits(calendar)
        calendar = mount(page, "calendar")
        expect(calendar.locator("[data-event]")).to_have_count(0)
        button(calendar, "Next month").click()
        expect(calendar.locator("[data-event]")).to_have_count(2)
        button(calendar, "Delete Holiday").click()
        expect(calendar.locator("[data-event]")).to_have_count(1)
        assert stored(page, "widget:calendar")["events"][0]["time"] == "13:15"
        button(calendar, "Go to today").click()
        get_day = calendar.locator('[aria-pressed="true"]')
        expect(get_day).to_have_text("31")
        calendar = mount(page, "calendar", locale="ar-EG")
        expect(calendar.locator('[aria-current="date"]')).to_have_text("٣١")
        fits(calendar)

        # The disclosure and its icon must leave the local file picker, review
        # step and explicit import operable by keyboard.
        calendar.locator("summary").press("Enter")
        calendar.get_by_label("Open calendar file").set_input_files({
            "name": "schedule.ics", "mimeType": "text/calendar",
            "buffer": b"BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20240131\r\n"
                      b"SUMMARY:<em>Studio</em>\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
        })
        expect(calendar.get_by_role("status")).to_contain_text("1 new")
        expect(calendar.locator("[data-event]")).to_have_count(0)
        button(calendar, "Import events").press("Enter")
        expect(calendar.locator("[data-event]")).to_contain_text("<em>Studio</em>")
        expect(calendar.locator("em")).to_have_count(0)
        expect(calendar.locator("[aria-current=date]")).to_have_attribute("data-marked", "")
        fits(calendar)


def check_habits(browser):
    with session(browser) as context:
        page = open_page(context)
        habits = mount(page, "habits")
        add(habits, "Walk")
        today = habits.get_by_role("checkbox", name="Walk, today")
        page.evaluate("window.failWrites = true")
        today.click()
        expect(today).not_to_be_checked()
        expect(habits.get_by_role("alert")).to_contain_text("Couldn’t save")
        page.evaluate("window.failWrites = false")
        today.check()
        habits.get_by_role("checkbox").nth(5).check()
        expect(habits).to_contain_text("2-day streak")
        fits(habits)
        context.clock.fast_forward(31 * 60 * 1000)
        expect(today).not_to_be_checked()
        expect(habits).to_contain_text("2-day streak")
        today.check()
        expect(habits).to_contain_text("3-day streak")
        # The local date advances again after just 23 hours (DST spring forward).
        context.clock.fast_forward(23 * 60 * 60 * 1000)
        expect(today).not_to_be_checked()
        today.check()
        expect(habits).to_contain_text("4-day streak")
        habits = mount(page, "habits")
        expect(habits).to_contain_text("4-day streak")
        button(habits, "Delete Walk").click()
        expect(today).to_have_count(0)
        button(habits, "Undo delete").click()
        expect(today).to_be_checked()


def check_kanban(browser):
    with session(browser) as context:
        page = open_page(context)
        board = mount(page, "kanban")
        add(board, "Task")
        board.get_by_label("Move Task").select_option(label="In progress")
        expect(board.get_by_role("region", name="In progress")).to_contain_text("Task")
        button(board, "Edit Task").click()
        add(board, "Revised")
        fits(board)
        board = mount(page, "kanban", width=600)
        in_progress = board.get_by_role("region", name="In progress")
        done = board.get_by_role("region", name="Done")
        expect(in_progress).to_contain_text("Revised")
        in_progress.locator("article").drag_to(done)
        expect(done).to_contain_text("Revised")
        button(board, "Delete Revised").click()
        expect(board.locator("article")).to_have_count(0)
        button(board, "Undo delete").click()
        expect(done).to_contain_text("Revised")
        separate = mount(page, "kanban", "work")
        expect(separate.locator("article")).to_have_count(0)
        page.evaluate("window.failWrites = true")
        add(separate, "Keep draft")
        expect(separate.get_by_role("textbox")).to_have_value("Keep draft")
        expect(separate.get_by_role("status")).to_contain_text("Couldn’t save")
        fits(board)


def check_host(browser):
    """The production dashboard host, shortcuts and popover share one document."""
    page, _, errors = open_new_tab(browser, settings={"todoListCheckboxState": "checked", "todoListDisplayStatus": "flex"})
    try:
        page.locator("#menuButton").click()
        gallery = page.locator("#menuBar #overviewPage #openGallery")
        expect(gallery).to_have_accessible_name("Widget gallery")
        gallery.click()
        expect(page.locator("#menuBar")).to_be_hidden()
        page.get_by_role("button", name="Add Today", exact=True).click()
        expect(page.locator("#boardDialog")).to_be_hidden()
        page.locator("#boardBar").get_by_role("button", name="Save", exact=True).click()
        expect(page.locator("body.mynt-dashboard #widgetGrid")).to_be_visible()
        expect(page.locator("#boardBar")).to_be_hidden()
        today = page.locator('mynt-widget[data-type="today"]')
        task = today.get_by_role("textbox", name="Task title")
        task.fill("Review ")
        task.press("End")
        task.press("/")
        task.press_sequentially(" release")
        task.press("Enter")
        page.locator("#todoListCont").click()
        row = page.locator("#todoullist li").first
        expect(row).to_contain_text("Review / release")
        row.locator(".todoeditbtn").click()
        page.locator(".edit-input").fill("Check A & B")
        page.locator(".edit-input").press("Enter")
        today.get_by_role("checkbox", name="Check A & B").click()
        expect(row).to_contain_class("checked")
        expect(page.locator("#searchQ")).not_to_be_focused()
        assert not errors, errors
    finally:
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
                for check in (check_today, check_rollover, check_notes, check_note_search, check_note_draft,
                              check_calendar, check_habits, check_kanban, check_host):
                    check(browser)
                    print(engine.name, check.__name__, "passed", flush=True)
            finally:
                browser.close()
