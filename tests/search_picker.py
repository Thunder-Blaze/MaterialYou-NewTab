"""Offline selector checks. Run python -B tests/search_picker.py [--screenshots DIR]."""
import argparse
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from browser_smoke import open_page


def snapshot(page, directory, name):
    if directory:
        page.mouse.move(0, 0)
        page.screenshot(path=directory / f"{name}.png", animations="disabled")


def assert_engine(page, number):
    value = f"engine{number}"
    category = "search-with" if number < 5 else "search-on"
    expect(page.locator("input[name=search-engine]:checked")).to_have_value(value)
    expect(page.locator("#default-dropdown-item [data-engine]")).to_have_attribute("data-engine", str(number))
    assert page.evaluate("""mode => [localStorage.activeSearchMode, localStorage['selectedSearchEngine-' + mode]]""",
                         category) == [category, value]


def assert_row(page):
    expect(page.locator("#search-with-container").get_by_role("radio")).to_have_count(5)
    assert page.evaluate("""() => {
        const bar = document.getElementById('searchbar').getBoundingClientRect();
        const row = document.getElementById('search-with-container').getBoundingClientRect();
        const chips = document.querySelectorAll('#searchWithHint, .search-engine:not([hidden])');
        return Math.abs(row.left - bar.left) < 1 && Math.abs(row.width - bar.width) < 1 &&
            row.left >= 0 && row.right <= innerWidth + 1 && row.top > bar.bottom &&
            [...chips].every(chip => {
                const rect = chip.getBoundingClientRect();
                const label = chip.querySelector('.engine-name,span');
                return chip.offsetTop === 0 && rect.left >= row.left - 1 &&
                    rect.right <= row.right + 1 && label.scrollWidth <= label.clientWidth + 1;
            });
    }""")


def check_selection(browser, shots):
    page, _, errors = open_page(browser, width=1440, height=900, settings={
        "hideWeatherVisible": "false", "searchsuggestionscheckboxState": "checked",
        "useproxyCheckboxState": "checked", "proxy": "https://suggest.test/?url=",
    }, init="""
        window.nativeQueries = [];
        const search = {query: ({text}) => nativeQueries.push(text)};
        if (navigator.userAgent.includes('Firefox')) window.browser = {search};
        else (window.chrome ??= {}).search = search;
    """)
    page.route("https://suggest.test/**", lambda route: route.fulfill(
        json=["", ["café & tea"]], headers={"Access-Control-Allow-Origin": "*"}))
    page.evaluate("document.fonts.ready")
    hint = page.locator("#searchWithHint")
    query = page.locator("#searchQ")
    trigger = page.locator("#default-dropdown-item")
    expect(hint).to_have_accessible_name("Search With")
    expect(page.get_by_role("radio", name="Default", exact=True)).to_be_checked()
    assert_row(page)
    snapshot(page, shots, "classic")

    query.fill("café")
    expect(page.locator("#resultBox.show .resultItem")).to_have_count(1)
    query.press("ArrowDown")
    query.press("Enter")
    assert page.evaluate("nativeQueries") == ["café & tea"]
    query.fill("")
    page.locator("#googleEngine").click()
    assert_engine(page, 1)
    expect(query).to_be_focused()
    expect(page.locator("#aiModeIcon")).to_be_visible()
    page.get_by_role("radio", name="Google", exact=True).press("ArrowRight")
    assert_engine(page, 2)
    expect(page.get_by_role("radio", name="Duck", exact=True)).to_be_focused()
    expect(page.locator("#aiModeIcon")).to_be_hidden()

    hint.press("Space")
    expect(hint).to_have_accessible_name("Search On")
    assert_engine(page, 5)
    assert_row(page)
    page.keyboard.press("Tab")
    expect(page.get_by_role("radio", name="YouTube", exact=True)).to_be_focused()
    page.keyboard.press("ArrowLeft")
    assert_engine(page, 9)
    page.keyboard.press("Enter")
    expect(query).to_be_focused()
    snapshot(page, shots, "search-on")
    page.reload()
    assert_engine(page, 9)
    hint.click()
    assert_engine(page, 2)
    page.evaluate("performSearch('per-card query', 'engine0')")
    assert page.evaluate("nativeQueries") == ["per-card query"]
    assert_engine(page, 2)

    page.evaluate("document.getElementById('shortcut_switchcheckbox').click()")
    expect(page.locator("#search-with-container")).to_be_hidden()
    expect(trigger).to_have_accessible_name("Duck")
    query.fill("unfinished")
    expect(page.locator("#resultBox.show .resultItem")).to_have_count(1)
    trigger.press("ArrowDown")
    expect(page.locator("#resultBox.show")).to_have_count(0)
    expect(query).to_have_value("unfinished")
    expect(page.get_by_role("menuitem", name="Default", exact=True)).to_be_focused()
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    expect(trigger).to_have_attribute("aria-expanded", "false")
    page.evaluate("window.originalWiki = document.getElementById('wikipediaEngineDD')")
    trigger.click()
    page.get_by_role("menuitem", name="Wikipedia", exact=True).click()
    assert_engine(page, 8)
    assert page.evaluate("document.querySelector('#default-dropdown-item .engine-name') === originalWiki")
    trigger.press("ArrowUp")
    page.keyboard.press("Enter")
    assert_engine(page, 9)
    trigger.hover()
    page.mouse.wheel(0, 100)
    assert_engine(page, 0)
    page.evaluate("document.getElementById('shortcut_switchcheckbox').click()")
    assert_row(page)
    hint.click()
    assert_engine(page, 9)
    page.route("https://duckduckgo.com/**", lambda route: route.fulfill(body="local result"))
    page.evaluate("performSearch('tea & coffee', 'engine2')")
    page.wait_for_url("https://duckduckgo.com/**")
    assert parse_qs(urlsplit(page.url).query) == {"q": ["tea & coffee"]}
    assert not errors, errors
    page.close()


def check_layout(browser, shots):
    page, _, errors = open_page(browser, locale="ar-SA", width=1440, height=940, settings={
        "selectedTheme": "purple", "preferredTheme": "dark", "hideWeatherVisible": "false",
        "activeSearchMode": "obsolete", "selectedSearchEngine-search-with": "engine7",
    })
    page.evaluate("document.fonts.ready")
    expect(page.locator("#search-with-container")).to_have_attribute("dir", "rtl")
    page.locator("input[name=search-engine]:checked").press("ArrowLeft")
    assert_engine(page, 1)
    assert_row(page)
    snapshot(page, shots, "rtl")
    page.locator("#searchWithHint").click()
    assert_engine(page, 5)
    page.set_viewport_size({"width": 390, "height": 860})
    trigger = page.locator("#default-dropdown-item")
    trigger.click()
    expect(page.get_by_role("menu")).to_be_visible()
    snapshot(page, shots, "classic-mobile")
    page.keyboard.press("Escape")
    page.set_viewport_size({"width": 1440, "height": 940})
    page.evaluate("""async () => {
        const {install, preset} = await import('./dashboard/catalog.js');
        const board = install({...preset('Productivity'), engines:true});
        board.originals = true;
        localStorage['mynt.dashboard.v1'] = JSON.stringify({active:board.id, boards:[board], library:[]});
    }""")
    page.reload()
    page.wait_for_selector("body.mynt-dashboard")
    page.evaluate("document.fonts.ready")
    for width in [1440, 801, 501, 390, 320]:
        page.set_viewport_size({"width": width, "height": 940})
        if width > 500:
            assert_row(page)
        else:
            expect(page.locator("#search-with-container")).to_be_hidden()
            expect(page.locator("#default-dropdown-item")).to_be_visible()
        snapshot(page, shots, f"dashboard-{width}")
    page.locator("#default-dropdown-item").click()
    page.locator(".dropdown-content [data-engine='3']").click()
    assert_engine(page, 3)
    page.set_viewport_size({"width": 1440, "height": 940})
    assert_row(page)
    page.evaluate("""() => {
        const state = JSON.parse(localStorage['mynt.dashboard.v1']);
        state.boards[0].engines = false;
        localStorage['mynt.dashboard.v1'] = JSON.stringify(state);
    }""")
    page.reload()
    page.wait_for_selector("body.board-no-engines")
    expect(page.locator("#search-with-container")).to_be_hidden()
    expect(trigger).to_be_visible()
    page.emulate_media(reduced_motion="reduce")
    trigger.dispatch_event("wheel", {"deltaY": 100})
    assert_engine(page, 4)
    assert not page.locator("#searchbar.engine-switching").count()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            directory = args.screenshots / engine.name if args.screenshots else None
            with engine.launch() as browser:
                check_selection(browser, directory)
                check_layout(browser, directory)
            print(engine.name, "search picker passed")
