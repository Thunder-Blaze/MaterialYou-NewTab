"""Exercise offline calendar downloads, reimport and compact day navigation."""
import argparse

from playwright.sync_api import expect, sync_playwright

from productivity_widgets import add, button, fits, mount, open_page, session, stored


def check_export(browser):
    # Local time is March 9, the night before the New York DST change.
    with session(browser) as context:
        page = open_page(context, """
            window.revoked = [];
            const revoke = URL.revokeObjectURL.bind(URL);
            URL.revokeObjectURL = url => { revoked.push(url); revoke(url) };
        """)
        requests = []
        page.on("request", lambda request: requests.append(request.url))
        calendar = mount(page, "calendar", width=232)
        export = button(calendar, "Export calendar")
        expect(export).to_be_disabled()
        calendar.get_by_label("Event time (optional)").fill("09:45")
        calendar.get_by_label("Weekly schedule").select_option("4")
        title = "Tea, coffee; 東京 🌻 \\ notes"
        add(calendar, title)
        expect(export).to_be_enabled()
        upcoming = button(calendar, "Upcoming events")
        upcoming.press("Enter")
        rows = calendar.locator(".upcoming button")
        expect(rows).to_have_count(3)
        expect(rows.first).to_contain_text("Mar 16")
        rows.first.press("Escape")
        expect(upcoming).to_be_focused()
        expect(upcoming).to_have_attribute("aria-expanded", "false")
        upcoming.click()
        rows.nth(1).press("Enter")
        selected = calendar.locator('[aria-pressed="true"]')
        expect(selected).to_be_focused()
        expect(selected).to_have_text("23")
        expect(calendar.locator("[data-event]")).to_have_count(1)
        button(calendar, "Delete " + title).click()
        add(calendar, "Day off")
        fits(calendar)

        before = stored(page, "widget:calendar")
        assert not any(url.endswith("/widgets/ical.js") for url in requests)
        with page.expect_download() as saving:
            export.press("Enter")
        file = saving.value
        assert file.suggested_filename == "Skylight-calendar.ics"
        payload = file.path().read_bytes()
        assert payload.count(b"BEGIN:VEVENT\r\n") == 4
        assert payload.count(b"T094500\r\n") == 3
        assert b"DTSTART;VALUE=DATE:20240323\r\n" in payload
        assert b"DTSTART:20240323T" not in payload
        assert stored(page, "widget:calendar") == before
        expect(calendar.locator(".export-result")).to_have_text("4 events exported.")
        context.clock.fast_forward(31_000)
        assert len(page.evaluate("revoked")) == 1

        other = mount(page, "calendar", "copy", width=188)
        other.locator("summary").press("Enter")
        upload = {"name": file.suggested_filename, "mimeType": "text/calendar", "buffer": payload}
        picker = other.get_by_label("Open calendar file")
        picker.set_input_files(upload)
        expect(other.get_by_role("status")).to_contain_text("4 new")
        assert stored(page, "widget:copy") is None
        button(other, "Import events").click()
        copied = stored(page, "widget:copy")
        values = ("title", "date", "time")
        assert [[event[key] for key in values] for event in copied["events"]] == [
            [event[key] for key in values] for event in before["events"]]
        picker.set_input_files(upload)
        expect(other.get_by_role("status")).to_contain_text("0 new · 4 duplicates")
        expect(button(other, "Import events")).to_be_hidden()
        fits(other)


def check_initial_date(browser):
    with session(browser) as context:
        page = open_page(context)
        # Use the same initialDate contract as the Classic week shortcuts.
        page.evaluate("""async () => {
            document.documentElement.lang = 'en';
            await import('/dashboard/host.js');
            const widget = document.createElement('mynt-widget');
            widget.dataset.type = 'calendar';
            widget.dataset.id = 'classic-calendar';
            widget.initialDate = new Date(2024, 2, 10, 12);
            widget.style.width = '232px';
            document.querySelector('main').append(widget);
        }""")
        calendar = page.locator("mynt-widget")
        expect(calendar.locator('[aria-pressed="true"]')).to_have_text("10")
        expect(calendar.locator("[aria-current=date]")).to_have_text("9")
        calendar.get_by_label("Event time (optional)").fill("02:30")
        add(calendar, "Skipped hour")
        # Display the floating time as entered, even on a day when clocks jump.
        expect(calendar.locator("[data-event]")).to_contain_text("2:30")
        add(calendar, "All day")
        button(calendar, "Go to today").click()
        button(calendar, "Upcoming events").click()
        rows = calendar.locator(".upcoming button")
        expect(rows.first).to_contain_text("All day")
        expect(rows.last).to_contain_text("Skipped hour")
        rows.first.click()
        expect(calendar.locator('[aria-pressed="true"]')).to_be_focused()
        expect(button(calendar, "Upcoming events")).to_be_hidden()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "firefox", "both"), default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            with engine.launch() as browser:
                for check in (check_export, check_initial_date):
                    check(browser)
                    print(engine.name, check.__name__, "passed", flush=True)
