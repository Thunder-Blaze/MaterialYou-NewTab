"""Firefox data choices using controlled permission and provider responses."""
import json
from playwright.sync_api import expect, sync_playwright
from browser_smoke import ROOT, open_page

MANIFEST = json.loads((ROOT/"manifest(firefox).json").read_text(encoding="utf8"))
INIT = """
    const listeners = {added:[],removed:[]};
    const grants = new Set();
    window.granted = grants;
    window.denied = false;
    window.browser = {
        runtime: {getManifest: () => (%s)},
        permissions: {
            getAll: async () => ({permissions:[],data_collection:[...grants]}),
            onAdded:{addListener(fn){listeners.added.push(fn)}},
            onRemoved:{addListener(fn){listeners.removed.push(fn)}},
            request:async query => {
                if (window.denied) return false;
                query.data_collection.forEach(k => grants.add(k));
                listeners.added.forEach(fn=>fn(query));
                return true;
            },
            remove:async query => {
                query.data_collection.forEach(k=>grants.delete(k));
                listeners.removed.forEach(fn=>fn(query));
                return true;
            }
        }
    };
""" % json.dumps(MANIFEST)


def check_opt_in(browser):
    settings = {"hideWeatherVisible":"false", "weatherLocation":"Test City",
                "searchsuggestionscheckboxState":"checked", "useproxyCheckboxState":"unchecked",
                "shortcutsCheckboxState":"checked","shortcutAmount":"1",
                "shortcutName0":"Test","shortcutURL0":"https://mysite.example.org/"}
    page, queries, errors = open_page(browser, settings=settings, init=INIT)
    expect(page.locator("#weatherConsent")).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    expect(page.locator("#weatherConsent")).to_be_in_viewport(ratio=1)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 1280, "height": 800})
    assert not queries
    icon = page.locator("#shortcutsContainer img").first
    expect(icon).to_have_attribute("data-icon-type","letter")
    calls = []
    page.route("https://duckduckgo.com/**",lambda route: (
        calls.append(route.request.url), route.fulfill(json=[{"phrase":"suggestion"}],headers={"Access-Control-Allow-Origin":"*"})))
    page.locator("#searchQ").fill("local only")
    assert not calls
    page.locator("#weatherConsent").click()
    dialog = page.locator("#firefoxDataChoices")
    weather = dialog.get_by_role("button",name="Local weather")
    page.evaluate("denied = true")
    weather.click()
    expect(dialog.get_by_role("status")).to_contain_text("unchanged")
    assert not queries
    page.evaluate("denied = false")
    weather.click()
    expect(weather).to_have_attribute("aria-pressed","true")
    page.wait_for_function("document.getElementById('temp').textContent.includes('21')")
    assert queries == ["Test City"],queries
    with page.expect_request("https://s2.googleusercontent.com/**"):
        dialog.get_by_role("button",name="Online icons").click()
    dialog.get_by_role("button",name="Search suggestions").click()
    page.keyboard.press("Escape")
    with page.expect_request("https://duckduckgo.com/**"):
        page.locator("#searchQ").fill("example request")
    page.evaluate("""browser.permissions.remove({data_collection:['locationInfo','searchTerms','browsingActivity']})""")
    expect(page.locator("#weatherConsent")).to_be_visible()
    expect(icon).to_have_attribute("data-icon-type","letter")
    page.locator("#searchQ").fill("private again")
    assert len(calls) == 1 and "local%20only" not in calls[0],calls
    assert len(queries) == 1
    assert not errors,errors
    page.close()


def check_unavailable(browser):
    init = INIT + "browser.permissions.getAll = async () => ({permissions:[]});"
    page, queries, errors = open_page(browser, settings={"hideWeatherVisible":"false"}, init=init)
    page.locator("#weatherConsent").click()
    expect(page.locator("#firefoxDataChoices").get_by_role("button",name="Local weather")).to_be_disabled()
    page.keyboard.press("Escape")
    expect(page.locator("#searchQ")).to_be_enabled()
    page.locator("#menuButton").click()
    page.locator("#menuBar #overviewPage #openBoards").click()
    expect(page.locator("#menuBar")).to_be_hidden()
    page.get_by_role("button",name="Today",exact=True).click()
    page.get_by_role("button",name="Create dashboard",exact=True).click()
    expect(page.locator('mynt-widget[data-type="weather"]')).to_contain_text("Weather is private.")
    assert not queries and not errors, (queries,errors)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in (pw.chromium,pw.firefox):
            with engine.launch() as browser:
                for check in [check_opt_in,check_unavailable]:
                    check(browser)
                    print(engine.name,check.__name__,"passed")
