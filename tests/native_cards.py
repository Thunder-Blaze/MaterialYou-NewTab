"""Browser checks for pluggable search, saved shortcuts and gallery favorites."""
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright
from browser_smoke import open_page
from dashboard import click, import_pack, state


def check_sources(browser):
    page, queries, errors = open_page(browser,settings={
        "shortcutAmount":"3", "shortcutName0":"Editor", "shortcutURL0":"https://editor.example.org/work",
        "shortcutName1":"Reading", "shortcutURL1":"library.example.org",
        "shortcutName2":"Private", "shortcutURL2":"https://login:private@example.org/"
    })
    click(page,"Widgets and dashboards")
    pack = page.evaluate("""async () => {
        const {preset,tile} = await import("./dashboard/catalog.js");
        return {...preset("Custom"),name:"Desk",tiles:["search","shortcuts","search","shortcuts"].map(tile)};
    }""")
    import_pack(page,pack)
    click(page,"Create dashboard")
    first, second = [page.locator("mynt-widget[data-type=shortcuts]").nth(i) for i in range(2)]
    expect(first.get_by_role("link")).to_have_count(2)
    expect(first.get_by_role("link", name="Editor")).to_have_attribute("href","https://editor.example.org/work")
    first.get_by_role("button",name="Choose shortcuts").click()
    first.get_by_label("Editor").uncheck()
    first.get_by_role("button",name="Done").click()
    expect(first.get_by_role("link")).to_have_count(1)
    expect(second.get_by_role("link")).to_have_count(2)
    page.evaluate("""() => {
        localStorage.shortcutName1 = "Research";
        dispatchEvent(new Event("mynt-shortcuts"));
    }""")
    expect(first.get_by_role("link", name="Research")).to_be_visible()
    searches = page.locator("mynt-widget[data-type=search]")
    provider = searches.first.get_by_role("combobox")
    provider.select_option("engine2")
    expect(searches.last.get_by_role("combobox")).not_to_have_value("engine2")
    assert page.evaluate("document.querySelector('[name=search-engine]:checked').value") != "engine2"
    page.reload()
    expect(provider).to_have_value("engine2")
    expect(first.get_by_role("link")).to_have_count(1)
    assert "example.org" not in str(state(page))
    query = searches.first.get_by_role("searchbox")
    query.fill("alpha & beta")
    query.press("End")
    query.press("/")
    expect(query).to_have_value("alpha & beta/")
    assert not queries and not errors, (queries,errors)
    page.route("https://duckduckgo.com/**",lambda route: route.fulfill(body="ok"))
    with page.expect_navigation():
        query.press("Enter")
    url = urlsplit(page.url)
    assert url.hostname == "duckduckgo.com" and parse_qs(url.query)["q"] == ["alpha & beta/"]
    page.close()


def check_favorites(browser):
    page, _, errors = open_page(browser,width=390,height=780)
    click(page,"Widgets and dashboards")
    click(page,"Widget gallery")
    page.locator(".board-entry").first.get_by_role("button",name="Favorite",exact=True).click()
    page.reload()
    click(page,"Widgets and dashboards")
    click(page,"Widget gallery")
    page.get_by_label("Category").select_option("favorites")
    expect(page.locator(".board-entry")).to_have_count(1)
    click(page,"Add Today")
    click(page,"Save")
    page.locator("#menuButton").click()
    expect(page.locator("#menuBar")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#menuBar")).to_be_hidden()
    click(page,"Edit layout")
    click(page,"Layout settings")
    search = page.locator("#boardDialog").get_by_label("Search",exact=True)
    search.uncheck()
    expect(page.locator("#layoutSearchHint")).to_have_text("Turn on Search first.")
    expect(page.get_by_label("Search engines",exact=True)).to_be_disabled()
    search.check()
    expect(page.locator("#layoutSearchHint")).to_be_hidden()
    page.get_by_label("Search engines",exact=True).uncheck()
    click(page,"Apply")
    expect(page.locator("#search-with-container")).to_be_hidden()
    page.keyboard.press("Escape")
    expect(page.locator("#boardBar")).to_be_hidden()
    expect(page.locator("#editBoard")).to_be_hidden()
    click(page,"Switch dashboard")
    click(page,"Classic")
    expect(page.locator("body > #menuButton")).to_be_visible()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in (pw.chromium,pw.firefox):
            with engine.launch() as browser:
                for check in (check_sources,check_favorites):
                    check(browser)
                    print(engine.name,check.__name__,"passed",flush=True)
