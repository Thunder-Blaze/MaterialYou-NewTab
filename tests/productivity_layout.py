"""Offline size and interaction checks. Pass --screenshots DIR for visual review."""
import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from productivity_widgets import add, button, mount, open_page, session


KINDS = ("today", "notes", "habits", "calendar", "kanban")

# Keep the real dashboard's control styles, font metrics and scroll container.
# Keep the fixture's isolated local storage and write failure simulation.
STAGE = """async ([width, rtl]) => {
    await import('/dashboard/host.js');
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    const style = document.createElement('style');
    style.textContent = `
        @font-face { font-family: Poppins; src: url('/fonts/Poppins-Regular.ttf') }
        body { margin: 0; padding: 12px; background: #c7d8f1; color: #1b3041; font: 14.4px/1.5 Poppins, sans-serif }
        body > :not(main) { display:none !important }
        main { display: grid !important; gap: 12px !important;
            grid-template-columns: repeat(${width > 400 ? 3 : 5}, max-content) }
        main > div { padding: 14px; border-radius: 26px; background: var(--surface);
            --surface: color-mix(in srgb, #e2eeff 40%, white); --ink: #1b3041; --accent: #3569b2;
            --soft: color-mix(in srgb, var(--accent) 11%, var(--surface));
            --line: color-mix(in srgb, var(--ink) 16%, transparent) }
        main > div > b { display: block; margin: 0 4px 10px }
        html:dir(rtl) body { background: #17151d; color-scheme: dark; color: #f0e7fb }
        html:dir(rtl) main > div { --surface: #272432; --ink: #f0e7fb; --accent: #c4abef }
    `;
    document.head.append(style);
    await document.fonts.load('14.4px Poppins');
}"""

SIZE = """(host, [height, name]) => {
    const shadow = host.shadowRoot;
    const model = document.createElement('mynt-widget').shadowRoot;
    shadow.querySelector('style').remove();
    shadow.adoptedStyleSheets = [...model.adoptedStyleSheets];
    shadow.querySelector('div').className = 'content';
    host.style.height = height + 'px';
    const card = document.createElement('div');
    const heading = document.createElement('b');
    heading.textContent = name;
    host.before(card);
    card.append(heading, host);
}"""


def scene(page, width, rtl):
    columns = 3 if width > 400 else 5
    page.set_viewport_size({"width": columns * (width + 40) + 12, "height": 1400})
    page.evaluate(STAGE, [width, rtl])
    widgets = {}
    for kind in KINDS:
        widget = mount(page, kind, width=width, locale="ar-EG" if rtl else "en-US")
        height = 600 if width > 400 or kind in ("calendar", "kanban") else 250
        widget.evaluate(SIZE, [height, "Quick notes" if kind == "notes" else kind.title()])
        widgets[kind] = widget
    return widgets


def populate(widgets):
    today, notes, habits, calendar, board = (widgets[kind] for kind in KINDS)
    for title in ("Read a chapter", "Send the brief", "Water plants", "Book a train"):
        add(today, title)
    button(today, "Pin Read a chapter").click()
    today.get_by_role("checkbox", name="Send the brief").click()
    notes.get_by_role("textbox").fill("Weekend ideas\nWalk the coastal trail\nPack a picnic and a sketchbook")
    button(notes, "Pin").click()
    add(habits, "Morning walk")
    for i in (0, 2, 4, 5, 6):
        habits.get_by_role("checkbox").nth(i).check()
    calendar.get_by_label("Event time (optional)").fill("13:15")
    add(calendar, "Lunch with Erin")
    add(calendar, "Studio day")
    for title, stage in (("Gather references", "Done"), ("Sketch a cover", "In progress"), ("Choose a palette", "To do")):
        add(board, title)
        if stage != "To do":
            board.get_by_label("Move " + title).select_option(label=stage)
    for widget in widgets.values():
        widget.evaluate("host => { host.shadowRoot.activeElement?.blur(); host.scrollTop = 0 }")


def check_size(widgets):
    for name, widget in widgets.items():
        size = widget.evaluate("""host => ({
            x: host.scrollWidth - host.clientWidth, y: host.scrollHeight - host.clientHeight
        })""")
        assert size["x"] <= 1 and size["y"] <= 1, (name, size)
        assert not widget.locator("svg:not([aria-hidden=true])").count(), name
        assert not widget.locator("button:not([aria-label])").evaluate_all(
            "buttons => buttons.some(button => !button.textContent.trim())"), name


def check_keyboard(widgets, rtl):
    today, notes, habits, calendar, board = (widgets[kind] for kind in KINDS)
    expect(today.get_by_role("progressbar")).to_have_js_property("value", 1)
    button(today, "All tasks").press("Enter")
    button(today, "Edit Read a chapter").press("Space")
    field = today.get_by_label("Task title")
    expect(field).to_be_focused()
    field.press("Escape")
    expect(field).to_have_value("")
    button(today, "Show less").press("Enter")
    for _ in range(3):
        today.get_by_role("checkbox").first.press("Space")
    expect(today.get_by_text("All tasks complete", exact=True)).to_be_visible()
    expect(today.get_by_role("progressbar")).to_have_js_property("value", 4)
    button(today, "Undo completion").press("Enter")
    expect(today.get_by_role("checkbox")).to_have_count(1)
    button(notes, "New note").press("Enter")
    expect(notes.get_by_role("textbox")).to_be_focused()

    # A week runs from oldest to newest in the reading direction.
    boxes = habits.get_by_role("checkbox")
    boxes.nth(6).press("ArrowRight" if rtl else "ArrowLeft")
    expect(boxes.nth(5)).to_be_focused()
    boxes.nth(5).press("Space")
    expect(boxes.nth(5)).not_to_be_checked()
    expect(boxes.nth(5)).to_be_focused()
    boxes.nth(5).press("ArrowLeft" if rtl else "ArrowRight")
    expect(boxes.nth(6)).to_be_focused()

    selected = calendar.locator('[aria-pressed="true"]')
    expect(selected).to_have_attribute("data-day", "9")
    selected.press("ArrowLeft" if rtl else "ArrowRight")
    expect(selected).to_have_attribute("data-day", "10")
    selected.press("PageDown")
    expect(selected).to_be_focused()
    expect(calendar.locator("[aria-current=date]")).to_have_count(0)
    selected.press("PageUp")
    selected.press("ArrowRight" if rtl else "ArrowLeft")
    expect(selected).to_have_attribute("aria-current", "date")
    button(calendar, "Edit Lunch with Erin").press("Enter")
    calendar.get_by_label("Event title").press("Escape")
    expect(calendar.get_by_label("Weekly schedule")).to_be_visible()
    expect(calendar.get_by_label("Event title")).to_have_value("")
    expect(calendar.get_by_label("Event title")).to_be_focused()

    button(board, "Edit Choose a palette").press("Space")
    expect(board.get_by_label("Card title")).to_be_focused()
    board.get_by_label("Card title").press("Escape")
    move = board.get_by_label("Move Choose a palette")
    move.select_option(label="In progress")
    expect(move).to_be_focused()
    expect(board.get_by_role("status")).to_have_text("Moved to In progress")
    check_size(widgets)


def check_recovery(page, widgets):
    # Undo and retry can be available at the same time when a write fails
    # just after deleting the last note or habit.
    notes, habits = widgets["notes"], widgets["habits"]
    button(notes, "Delete").click()
    button(habits, "Delete Morning walk").click()
    page.evaluate("window.failWrites = true")
    notes.get_by_role("textbox").fill("Keep this draft")
    add(habits, "Keep this habit")
    expect(notes.get_by_role("status")).to_contain_text("Couldn’t save")
    expect(habits.get_by_role("alert")).to_be_visible()
    check_size({"notes": notes, "habits": habits})
    page.evaluate("window.failWrites = false")
    button(notes, "Retry save").click()
    button(notes, "Undo delete").click()
    expect(notes.locator("option")).to_have_count(2)
    button(habits, "Undo delete").click()
    expect(habits.get_by_label("Habit name")).to_have_value("Keep this habit")


def check_layout(browser, width, rtl, screenshots):
    with session(browser) as context:
        page = open_page(context)
        widgets = scene(page, width, rtl)
        for state in ("empty", "filled"):
            if state == "filled":
                populate(widgets)
            if screenshots:
                file = f"{browser.browser_type.name}-{width}-{'rtl' if rtl else 'ltr'}-{state}.png"
                page.locator("main").screenshot(path=screenshots / file, animations="disabled")
            check_size(widgets)
        if width == 232:
            check_recovery(page, widgets)
        check_keyboard(widgets, rtl)
        if width == 232:
            # Both tall widgets can also be resized to one row. Their contents
            # scroll vertically, with a full month still visible on first load.
            for name in ("calendar", "kanban"):
                widget = widgets[name]
                widget.evaluate("host => { host.style.height = '250px'; host.scrollTop = 0 }")
                assert widget.evaluate("host => host.scrollWidth <= host.clientWidth + 1"), name
            assert widgets["calendar"].evaluate("""host =>
                host.shadowRoot.querySelector('[aria-label="Calendar days"]').getBoundingClientRect().bottom
                    <= host.getBoundingClientRect().bottom + 1""")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for width, rtl in ((232, False), (500, False), (188, True)):
                    check_layout(browser, width, rtl, args.screenshots)
                    print(engine.name, width, "rtl" if rtl else "ltr", "passed", flush=True)
            finally:
                browser.close()
