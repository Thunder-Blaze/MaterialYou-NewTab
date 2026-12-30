"""Offline search checks. Run python -B tests/search_picker.py [--screenshots DIR]."""
import argparse
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright
from browser_smoke import open_page


NATIVE_SEARCH = """
    window.nativeQueries = [];
    const search = {query: ({text}) => nativeQueries.push(text)};
    if (navigator.userAgent.includes('Firefox')) window.browser = {search};
    else (window.chrome ??= {}).search = search;
"""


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
    }, init=NATIVE_SEARCH)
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


def assert_answer_fits(page):
    assert page.evaluate("""() => {
        const rect = s => document.querySelector(s).getBoundingClientRect();
        const bar = rect('#searchbar'), answer = rect('#searchAnswer'), field = rect('#searchQ');
        const controls = rect('#searchbar .searchControls');
        const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 ||
            a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
        return answer.width > 0 && field.width > 80 && apart(answer, field) && apart(answer, controls) &&
            answer.top >= bar.top && answer.bottom <= bar.bottom && answer.left >= bar.left &&
            answer.right <= bar.right && bar.left >= 0 && bar.right <= innerWidth + 1;
    }""")


def check_answers(browser, shots):
    page, _, errors = open_page(browser, settings={
        "searchsuggestionscheckboxState": "checked", "useproxyCheckboxState": "checked",
        "proxy": "https://suggest.test/?url=", "fallbackProxy": "https://retry.test/?url=",
    }, init=NATIVE_SEARCH + r"""
        window.copies = [];
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => copies.push(text)}});
        const originalFetch = window.fetch;
        window.suggestions = [];
        window.fetch = (url, options) => {
            if (!/^https:\/\/(suggest|retry)\.test\//.test(url)) return originalFetch(url, options);
            suggestions.push(decodeURIComponent(url));
            if (suggestions.length === 1) return new Promise(resolve => {
                window.finishSuggestion = () => resolve(Response.json(['', ['stale result']]));
            });
            return Promise.resolve(Response.json(['', ['regular result']]));
        };
    """)
    query = page.locator("#searchQ")
    answer = page.locator("#searchAnswer")
    results = page.locator("#resultBox.show")
    query.fill("pending")
    query.fill("  =")
    query.press_sequentially(" 12*7")
    page.evaluate("finishSuggestion()")
    expect(answer).to_have_text("84")
    expect(results).to_have_count(0)
    query.press("ArrowDown")
    query.press("Control+Enter")
    answer.click()
    expect(query).to_be_focused()
    expect(query).to_have_value("  = 12*7")
    query.press("Tab")
    expect(answer).to_be_focused()
    page.keyboard.press("Space")
    assert page.evaluate("copies") == ["84"] * 3
    assert page.evaluate("nativeQueries") == []
    query.press("Enter")
    assert page.evaluate("nativeQueries") == ["= 12*7"]
    query.press("Escape")
    expect(answer).to_be_hidden()
    expect(query).to_have_value("  = 12*7")
    for draft in ["= 1/0", "= invalid", "=" + "2+" * 1000]:
        query.fill(draft)
        expect(answer).to_be_hidden()
    query.fill("5 miles to km")
    expect(answer).to_have_text("8.04672 km")
    query.press("Meta+Enter")
    assert page.evaluate("copies.at(-1)") == "8.04672 km"
    assert page.evaluate("suggestions.length") == 1
    query.fill("2026-12-30")
    expect(answer).to_be_hidden()
    expect(results).to_have_text("regular result")
    assert page.evaluate("suggestions.length === 2 && suggestions[1].includes('q=2026-12-30')")
    query.fill("7*8")
    expect(answer).to_have_text("56")
    expect(page.locator("#resultBox")).to_be_hidden()
    assert page.evaluate("suggestions.length") == 2

    # Answers are independent of provider settings and preserve the selected engine and AI action.
    page.evaluate("document.getElementById('searchsuggestionscheckbox').click()")
    page.locator("#googleEngine").click()
    query.fill("2 + 3 * 4")
    expect(answer).to_have_text("14")
    expect(results).to_have_count(0)
    assert_row(page)
    assert_answer_fits(page)
    snapshot(page, shots, "answer")
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw Error('denied') } }")
    answer.click()
    page.wait_for_function("getSelection().toString() === '14'")
    expect(query).to_have_value("2 + 3 * 4")
    for width in (501, 390, 320):
        page.set_viewport_size({"width": width, "height": 800})
        query.fill("-0.0000032465136945 mph to km/h")
        assert_answer_fits(page)
        query.fill("32f to c")
        expect(answer).to_have_text("0 °C")
        assert_answer_fits(page)
    snapshot(page, shots, "answer-mobile")
    assert_engine(page, 1)
    page.route("https://www.google.com/ai**", lambda route: route.fulfill(body="local AI result"))
    page.locator("#aiModeIcon").click()
    page.wait_for_url("https://www.google.com/ai**")
    assert parse_qs(urlsplit(page.url).query) == {"q": ["32f to c"]}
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
    page.locator("#searchQ").fill("= 72 / 8")
    assert_answer_fits(page)
    page.locator("#searchQ").press("Escape")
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
                check_answers(browser, directory)
                check_layout(browser, directory)
            print(engine.name, "search picker passed")
