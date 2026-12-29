"""Keep the AI launcher independent of Classic, shortcuts and most visited."""
import json
from playwright.sync_api import expect, sync_playwright
from browser_smoke import open_page


TOOLS = ["chatGPT", "gemini", "copilot", "claude", "grok", "metaAI", "deepseek"]
SETTINGS = {
    "aiToolsCheckboxState": "checked", "aiToolsDisplayStatus": "flex",
    "aiToolsSettings": json.dumps(TOOLS),
    "shortcutsCheckboxState": "checked", "shortcutsDisplayStatus": "flex",
    "selectedTheme": "pink", "preferredTheme": "dark", "hideTips": "true",
}


def check_layout(browser):
    page, _, errors = open_page(browser, settings={**SETTINGS, "hideWeatherVisible": "false"})
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_selector("#classicWidgets")
    page.wait_for_selector("#wIcon svg")
    page.wait_for_selector("#shortcutsContainer a")
    page.evaluate("document.fonts.ready")
    launcher = page.get_by_role("button", name="AI Tools", exact=True)
    panel = page.locator("#toolsCont")
    expect(panel).to_be_hidden()
    for width, height in [(1440,900), (1280,720), (1024,768), (800,800), (390,844), (320,640)]:
        page.set_viewport_size({"width":width, "height":height})
        page.evaluate("scrollTo(0,document.body.scrollHeight)")
        # Sample every frame so a transient collapse can't hide behind a stable end state.
        result = page.evaluate("""async () => {
            const trigger = document.querySelector("#aiToolsIcon");
            const panel = document.querySelector("#toolsCont");
            const dock = document.querySelector("#shortcutsContainer");
            const elements = [dock, trigger, ...document.querySelectorAll(
                '#analogClock,#searchbar,.classic-widget:not([hidden]),#shortcutsContainer .shortcuts')];
            const frame = () => new Promise(requestAnimationFrame);
            const geometry = () => JSON.stringify([scrollY,document.body.scrollHeight,
                ...elements.map(el => el.getBoundingClientRect().toJSON())]);
            await frame(); await frame();
            const before = geometry();
            let fixed = true, faded = false, clear = true;
            for (const opening of [true,false]) {
                trigger.click();
                const start = performance.now();
                do {
                    await frame();
                    fixed &&= geometry() === before && dock.offsetWidth > 0;
                    const opacity = Number(getComputedStyle(panel).opacity);
                    faded ||= opacity > 0 && opacity < 1;
                } while (performance.now()-start < 280);
                if (opening) {
                    const r = panel.getBoundingClientRect();
                    clear = r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 1 &&
                        r.bottom <= innerHeight + 1 && [dock,...document.querySelectorAll('.classic-widget:not([hidden])')]
                        .every(el => {const o = el.getBoundingClientRect(); return o.top >= r.bottom ||
                            o.right <= r.left || o.left >= r.right || o.bottom <= r.top;});
                }
            }
            return {fixed, clear, faded};
        }""")
        assert result["fixed"] and result["clear"], (width,result)
        if width == 1440:
            assert result["faded"], result
        expect(panel).to_be_hidden()
        expect(launcher).to_have_attribute("aria-expanded","false")
    assert not errors, errors
    page.close()


def check_interactions(browser):
    page, _, errors = open_page(browser, settings=SETTINGS)
    trigger = page.locator("#aiToolsIcon")
    panel = page.locator("#toolsCont")
    trigger.focus()
    trigger.press("Enter")
    expect(trigger).to_have_attribute("aria-expanded","true")
    expect(panel.get_by_role("link")).to_have_count(7)
    page.keyboard.press("Tab")
    expect(panel.get_by_role("link",name="ChatGPT")).to_be_focused()
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    expect(panel).to_be_hidden()

    # Reverse in both directions during the transition. No delayed callback
    # should be able to hide an already reopened panel.
    trigger.click()
    page.wait_for_timeout(70)
    trigger.click()
    expect(trigger).to_have_attribute("aria-expanded","false")
    trigger.click()
    page.wait_for_timeout(550)
    expect(panel).to_be_visible()
    page.locator("#searchQ").click()
    expect(panel).to_be_hidden()
    expect(page.locator("#searchQ")).to_be_focused()
    page.emulate_media(reduced_motion="reduce")
    trigger.press("Space")
    expect(panel).to_be_visible()
    assert panel.evaluate("el=>el.getAnimations().length") == 0
    trigger.click(button="right")
    expect(page.locator("#aiToolsSettingsModal")).to_be_visible()
    expect(panel).to_be_hidden()
    assert not errors,errors
    page.close()


def check_long_list(browser):
    extra = [{"id":f"custom_{i}", "name":f"My longer custom tool name {i}",
              "url":f"https://example.test/tool/{i}"} for i in range(20)]
    page, _, errors = open_page(browser, width=360, height=680, settings={
        **SETTINGS, "shortcutsCheckboxState":"unchecked", "shortcutsDisplayStatus":"none",
        "aiCustomTools":json.dumps(extra)
    })
    launcher = page.locator("#aiToolsIcon")
    launcher.click()
    panel = page.locator("#toolsCont")
    expect(panel.get_by_role("link")).to_have_count(27)
    expect(panel.locator("[data-shortcut]")).to_have_count(9)
    expect(page.locator("#shortcuts-section")).to_be_hidden()
    assert panel.evaluate("el => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth")
    panel.get_by_role("link").last.focus()
    expect(panel.get_by_role("link").last).to_be_in_viewport()
    expect(launcher).to_be_in_viewport()
    page.keyboard.press("Escape")
    launcher.click()
    expect(panel.get_by_role("link").first).to_be_in_viewport()
    page.keyboard.press("Escape")
    expect(page.locator("#shortcuts-section")).to_be_hidden()
    assert not errors,errors
    page.close()


def check_most_visited(browser):
    page, _, errors = open_page(browser, settings={
        **SETTINGS, "shortcutsCheckboxState":"unchecked", "mostVisitedCheckboxState":"checked",
    }, init="""
        const sites = [{title:"Local test",url:"https://example.test/"}];
        if (navigator.userAgent.includes("Firefox")) window.browser = {topSites:{get: async()=>sites}};
        else {
            window.chrome ??= {};
            chrome.runtime ??= {};
            chrome.topSites = {get: callback=>callback(sites)};
        }
    """)
    site = page.locator("#shortcutsContainer .most-visited-shortcut").first
    expect(site).to_be_visible()
    for _ in range(2):
        page.locator("#aiToolsIcon").click()
        expect(site).to_be_visible()
    assert not errors,errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in (pw.chromium,pw.firefox):
            with engine.launch() as browser:
                for check in (check_layout,check_interactions,check_long_list,check_most_visited):
                    check(browser)
                    print(engine.name,check.__name__,"passed",flush=True)
