"""Offline Classic settings keyboard checks. Run python tests/settings.py."""
from playwright.sync_api import expect, sync_playwright

from browser_smoke import open_page


def open_settings(page, key="Enter"):
    launcher = page.locator("#menuButton")
    launcher.focus()
    page.keyboard.press(key)
    expect(launcher).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#settingsSearch")).to_be_focused()


def jump(page, query):
    search = page.locator("#settingsSearch")
    search.fill(query)
    expect(search).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("Enter")
    expect(search).to_have_attribute("aria-expanded", "false")


def settle(page):
    page.wait_for_function("""() => !menuBar.getAnimations({subtree:true})
        .some(a => a instanceof CSSTransition && a.playState === 'running')""")


def check_drawer_motion(browser):
    page, _, errors = open_page(browser)
    page.emulate_media(reduced_motion="no-preference")
    for width in (1280, 360):
        page.set_viewport_size({"width": width, "height": 720})
        open_settings(page)
        settle(page)
        # Sample the middle of a real exit without depending on machine speed.
        assert page.evaluate("""() => {
            const left = menuCont.getBoundingClientRect().left;
            optCont.scrollTop = 80;
            const scroll = optCont.scrollTop;
            document.getElementById('settingsDismiss').click();
            const slide = menuCont.getAnimations().find(a => a.transitionProperty === 'transform');
            if (!slide) return false;
            slide.pause();
            slide.currentTime = slide.effect.getTiming().duration / 2;
            const x = menuCont.getBoundingClientRect().left;
            return menuBar.inert && x > left && x < innerWidth &&
                Math.abs(optCont.getBoundingClientRect().left - x) < 1 &&
                optCont.scrollTop === scroll && getComputedStyle(menuBar).opacity === "1" &&
                getComputedStyle(optCont).opacity === "1" && getComputedStyle(optCont).transform === "none";
        }""")
        expect(page.locator("#menuButton")).to_be_focused()
        page.keyboard.press("Enter")
        settle(page)
        expect(page.locator("#settingsSearch")).to_be_focused()
        page.keyboard.press("Escape")
        expect(page.locator("#menuBar")).to_be_hidden()
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    assert page.evaluate("""() => {
        closeMenuBar();
        return menuBar.style.display === "none";
    }""")
    assert not errors, errors
    page.close()


def check_navigation(browser):
    page, _, errors = open_page(browser)
    page.emulate_media(reduced_motion="reduce")
    launcher = page.get_by_role("button", name="Settings", exact=True)
    expect(launcher).to_have_id("menuButton")
    expect(launcher).to_have_attribute("aria-expanded", "false")
    assert not page.locator("#settingsSearch").count()
    launcher.focus()
    page.keyboard.press("Shift+Tab")
    page.keyboard.press("Tab")
    expect(launcher).to_be_focused()
    assert launcher.evaluate("el => getComputedStyle(el).outlineStyle === 'solid'")
    open_settings(page, "Space")
    drawer = page.get_by_role("dialog", name="Settings")
    expect(drawer).to_have_attribute("aria-modal", "true")
    search = drawer.get_by_role("combobox", name="Search settings")
    page.keyboard.press("Shift+Tab")
    expect(drawer.locator("#menuCloseButton")).to_be_focused()
    page.keyboard.press("Tab")
    expect(search).to_be_focused()
    page.keyboard.press("ArrowDown")
    expect(drawer.get_by_role("option")).to_have_count(7)
    page.keyboard.press("ArrowUp")
    expect(drawer.get_by_role("option", selected=True)).to_have_text("Settings")
    page.keyboard.press("Enter")
    headers = drawer.locator(".sectionHeader")
    expect(headers.last).to_be_focused()
    for key, index in [("ArrowDown", 0), ("End", 6), ("Home", 0), ("ArrowDown", 1), ("ArrowUp", 0)]:
        page.keyboard.press(key)
        expect(headers.nth(index)).to_be_focused()

    page.keyboard.press("Space")
    expect(headers.first).to_have_attribute("aria-expanded", "false")
    expect(drawer.locator("#shortcutsCheckbox")).to_have_count(1)
    assert not drawer.get_by_role("checkbox", name="Shortcuts", exact=True).count()
    page.keyboard.press("Tab")
    expect(headers.nth(1)).to_be_focused()
    page.keyboard.press("/")
    expect(search).to_be_focused()
    jump(page, "SHORTCUTS")
    expect(headers.first).to_be_focused()
    expect(headers.first).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("Tab")
    switch = drawer.get_by_role("checkbox", name="Shortcuts", exact=True)
    expect(switch).to_be_focused()
    expect(switch).to_have_accessible_description("Show saved shortcuts")
    expect(drawer.locator("#shortcutsCheckbox + .toggle")).to_have_css("outline-style", "solid")
    page.keyboard.press("Tab")
    expect(drawer.locator("#mostVisitedCheckbox")).to_be_focused()
    page.keyboard.press("Tab")
    expect(headers.nth(1)).to_be_focused()  # inactive adaptive icons
    page.keyboard.press("/")
    search.fill("no such setting")
    expect(drawer.get_by_role("status")).to_have_text("No matching settings")
    page.keyboard.press("Escape")
    expect(search).to_have_value("")
    expect(search).to_be_focused()
    page.keyboard.press("Escape")
    expect(launcher).to_be_focused()
    expect(launcher).to_have_attribute("aria-expanded", "false")
    open_settings(page)
    page.keyboard.press("Shift+Tab")
    page.keyboard.press("Enter")
    expect(launcher).to_be_focused()
    page.evaluate("document.getElementById('searchQ').focus(); menuButton.click()")
    expect(search).to_be_focused()  # the extension command activates with click()
    page.keyboard.press("Escape")
    launcher.click()
    expect(page.locator("#settingsDismiss")).to_be_focused()
    page.keyboard.press("Escape")
    assert not errors, errors
    page.close()


def check_finder(browser):
    page, queries, errors = open_page(browser)
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    search = page.locator("#settingsSearch")
    results = page.locator("#settingsResults")
    options = results.get_by_role("option")
    selected = results.get_by_role("option", selected=True)
    page.evaluate("""() => {
        userAPI.value = userLoc.value = userproxy.value = 'private-field-value';
        activeBoard.textContent = 'private-board-name';
    }""")
    for query, first in (
        ("suggestions SEARCH", "Search Suggestions"),
        ("clock format", "12-Hour Format"),
        ("weather api key", "Enter your WeatherAPI key"),
        ("theme", "Appearance"),
        ("time", "Clock"),
        ("autocomplete", "Search Suggestions"),
        ("night-mode", "Dark"),
        ("ai", "AI Tools"),
    ):
        search.fill(query)
        expect(selected.locator("span")).to_have_text(first)
        expect(search).to_have_attribute("aria-activedescendant", options.first.get_attribute("id"))
    expect(options).to_have_count(3)
    page.keyboard.press("PageDown")
    expect(options.last).to_have_attribute("aria-selected", "true")
    page.keyboard.press("PageUp")
    expect(options.first).to_have_attribute("aria-selected", "true")
    for query in ("private-field-value", "private-board-name"):
        search.fill(query)
        expect(results).to_be_hidden()
        expect(options).to_have_count(0)
        expect(search).to_have_attribute("aria-expanded", "false")
        assert not search.get_attribute("aria-activedescendant")
    page.keyboard.press("Tab")
    expect(page.locator(".settingsEmpty button")).to_be_focused()
    page.keyboard.press("Enter")
    expect(search).to_be_focused()
    expect(search).to_have_value("")
    expect(options).to_have_count(7)
    original_theme = page.evaluate("localStorage.selectedTheme")
    jump(page, "mode night")
    expect(page.locator("#darkThemed")).to_be_focused()
    assert page.evaluate("localStorage.selectedTheme") == original_theme
    jump(page, "notes quick")
    expect(page.locator("#classicWidgetOptions").get_by_label("Quick notes")).to_be_focused()
    assert not queries and not errors, (queries, errors)
    page.close()


def check_finder_prerequisites(browser):
    page, queries, errors = open_page(browser, settings={"hideClockVisible": "true"})
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    search = page.locator("#settingsSearch")
    selected = page.locator("#settingsResults").get_by_role("option", selected=True)
    for query, message, control in (
        ("visited count", "Turn on Most Visited first.", "#mostVisitedCheckbox"),
        ("fallback proxy", "Turn on Search Suggestions first.", "#searchsuggestionscheckbox"),
        ("format clock", "Turn off Hide Clock first.", "#hideClock"),
        ("city weather", "Turn off Hide Weather first.", "#hideWeatherCheckbox"),
        ("wallpaper transparency", "Select a custom wallpaper first.", "#uploadTrigger"),
    ):
        search.fill(query)
        expect(selected).to_contain_text(message)
        page.keyboard.press("Enter")
        note = page.locator(".setting-reason:focus")
        expect(note).to_contain_text(message)
        expect(note).to_be_in_viewport(ratio=1)
        page.keyboard.press("Tab")
        expect(page.locator(control)).to_be_focused()
    expect(page.locator("#hideWeatherCheckbox")).to_be_checked()
    expect(page.locator("#searchsuggestionscheckbox")).not_to_be_checked()
    jump(page, "edit shortcuts")
    expect(page.locator(".setting-reason:focus")).to_contain_text("Turn on Shortcuts first.")
    page.locator("#shortcutsCheckbox + .toggle").click()
    expect(page.locator("#shortcutsCheckbox")).to_be_checked()
    jump(page, "edit shortcuts")
    expect(page.locator("#shortcutEditButton")).to_be_focused()
    assert not queries and not errors, (queries, errors)
    page.close()


def check_finder_locale(browser):
    page, _, errors = open_page(browser, locale="fr-FR", width=360, height=640)
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    search = page.locator("#settingsSearch")
    search.fill("NUMERIQUE horl")
    option = page.locator("#settingsResults").get_by_role("option", selected=True)
    expect(option.locator("span")).to_have_text("Horloge Numérique")
    expect(option.locator("small")).to_have_text("Horloge")
    assert option.evaluate("el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth")
    option.locator("small").click()
    expect(page.locator("#digitalCheckbox")).to_be_focused()
    assert not errors, errors
    page.close()


def check_editor(browser):
    page, _, errors = open_page(browser)
    open_settings(page)
    jump(page, "Shortcuts")
    page.keyboard.press("Tab")
    page.keyboard.press("Space")
    expect(page.locator("#shortcutsCheckbox")).to_be_checked()
    page.keyboard.press("Tab")
    edit = page.get_by_role("button", name="Edit Shortcuts")
    expect(edit).to_be_focused()
    # Switch back during the animation, then reopen. Older delayed callbacks
    # could leave both pages hidden or make the outgoing one keyboard accessible.
    page.keyboard.press("Enter")
    expect(page.locator("#backButton")).to_be_focused()
    page.keyboard.press("Escape")
    expect(edit).to_be_focused()
    page.keyboard.press("Enter")
    editor = page.locator("#shortcutEditPage")
    back = editor.get_by_role("button", name="Back", exact=True)
    expect(back).to_be_focused()
    page.keyboard.press("Tab")
    expect(editor.locator("#newShortcutButton")).to_be_focused()
    page.keyboard.press("Tab")
    expect(editor.locator("#resetButton")).to_be_focused()
    page.keyboard.press("Tab")
    expect(editor.locator(".shortcutName").first).to_be_focused()
    expect(editor.locator(".shortcutName").first).to_have_accessible_name("Shortcut Name")
    page.keyboard.press("Enter")
    expect(editor.locator(".URL").first).to_be_focused()
    editor.locator(".shortcutDelete button").first.press("Space")
    expect(editor.locator(".shortcutName").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(edit).to_be_focused()
    page.keyboard.press("Escape")
    page.keyboard.press("Enter")
    expect(page.locator("#settingsSearch")).to_be_focused()
    settle(page)
    expect(page.locator("#overviewPage")).to_be_visible()
    expect(editor).to_be_hidden()
    assert page.evaluate("optCont.scrollTop === 0 && optCont.scrollLeft === 0")
    page.mouse.click(30, 300)  # backdrop
    expect(page.locator("#menuButton")).to_be_focused()
    assert not errors, errors
    page.close()


def check_shortcut_order(browser):
    state = {
        "shortcutsCheckboxState": "checked", "shortcutEditField": "active", "shortcutAmount": "2",
        "shortcutName0": "First", "shortcutURL0": "https://one.test/", "shortcutIcon0": "https://one.test/a.png",
        "shortcutName1": "Second", "shortcutURL1": "https://two.test/", "shortcutIcon1": "https://two.test/b.png",
    }
    page, _, errors = open_page(browser, settings=state)
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    jump(page, "Edit Shortcuts")
    page.keyboard.press("Enter")
    names = page.locator("#shortcutList .shortcutName")
    names.first.focus()
    page.keyboard.press("Alt+ArrowUp")  # first row stays put
    expect(names.first).to_be_focused()
    for key, moved in [("Alt+ArrowDown", 1), ("Alt+ArrowUp", 0), ("Alt+ArrowDown", 1)]:
        page.keyboard.press(key)
        expect(names.nth(moved)).to_be_focused()
        expect(names.nth(moved)).to_have_value("First")
        for field in ("shortcutName", "shortcutURL", "shortcutIcon"):
            assert page.evaluate("key => localStorage.getItem(key)", field + str(moved)) == state[field + "0"]
            assert page.evaluate("key => localStorage.getItem(key)", field + str(1 - moved)) == state[field + "1"]
    page.reload()
    expect(names.first).to_have_value("Second")
    expect(page.locator("#shortcutList .URL").first).to_have_value(state["shortcutURL1"])
    expect(page.locator("#shortcutList .iconURL").first).to_have_value(state["shortcutIcon1"])
    assert not errors, errors
    page.close()


def check_dependencies(browser):
    page, _, errors = open_page(browser, settings={"aiToolsCheckboxState": "checked"})
    open_settings(page)
    jump(page, "Edit palette")
    settle(page)
    expect(page.locator("#themeButton")).to_be_in_viewport(ratio=1)
    jump(page, "Search")
    page.keyboard.press("Enter")  # collapse the section
    settle(page)
    jump(page, "Search Suggestions")
    settle(page)
    expect(page.locator("#searchsuggestionscheckbox")).to_be_focused()
    expect(page.locator("#searchsuggestionscheckbox")).to_be_in_viewport(ratio=1)
    jump(page, "Digital Clock")
    page.keyboard.press("Space")
    page.keyboard.press("Tab")
    expect(page.locator('[id="12hourcheckbox"]')).to_be_focused()
    page.keyboard.press("Shift+Tab")
    page.keyboard.press("Space")
    page.keyboard.press("Tab")
    expect(page.locator("#userTextCheckbox")).to_be_focused()
    jump(page, "AI Tools Settings")
    page.keyboard.press("Enter")
    expect(page.locator("#aiToolsForm input").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.locator("#menuButton")).to_have_attribute("aria-expanded", "true")
    page.locator("#closeAISettingsBtn").click()
    expect(page.locator("#aiToolsEditButton")).to_be_focused()
    page.locator("#settingsDismiss").click()
    expect(page.locator("#menuButton")).to_be_focused()
    assert not errors, errors
    page.close()


def check_locked_settings(browser):
    page, _, errors = open_page(browser,settings={"searchsuggestionscheckboxState":"checked"})
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    for row, dependency in [
        ("adaptiveIconField", "Shortcuts or Most Visited"),
        ("aiToolsEditField", "AI Tools"),
        ("timeformatField", "Digital Clock"),
        ("greetingField", "Digital Clock"),
        ("proxyField", "Proxy Bypass"),
        ("quotesToggle", "Hide Search Engines"),
    ]:
        hint = page.locator("#" + row + "Reason")
        expect(hint).to_be_visible()
        expect(hint).to_contain_text(dependency)
    jump(page, "Motivational Quotes")
    reason = page.locator("#quotesToggleReason")
    expect(reason).to_be_focused()
    expect(reason).to_be_in_viewport()
    quotes = page.locator("#motivationalQuotesCheckbox")
    switch = page.locator("#shortcut_switchcheckbox")
    expect(quotes).to_be_disabled()
    expect(quotes).not_to_be_checked()
    switch.press("Space")
    expect(reason).to_be_hidden()
    expect(quotes).to_be_checked()
    expect(page.locator("#motivationalQuotesCont")).to_be_visible()
    quotes.press("Space")
    switch.press("Space")
    expect(reason).to_be_visible()
    switch.press("Space")
    expect(quotes).not_to_be_checked()
    expect(page.locator("#search-with-container")).to_be_hidden()
    page.locator("#digitalCheckbox").press("Space")
    expect(page.locator("#greetingFieldReason")).to_be_hidden()
    expect(page.locator("#timeformatFieldReason")).to_be_hidden()
    page.locator("#shortcutsCheckbox").press("Space")
    expect(page.locator("#adaptiveIconFieldReason")).to_be_hidden()
    page.locator("#aiToolsCheckbox").press("Space")
    expect(page.locator("#aiToolsEditFieldReason")).to_be_hidden()
    page.reload()
    open_settings(page)
    expect(quotes).not_to_be_checked()
    expect(reason).to_be_hidden()
    assert not errors, errors
    page.close()


def check_subdialogs(browser):
    page, _, errors = open_page(browser, settings={"searchsuggestionscheckboxState": "checked"})
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    for name, action, popup in (
        ("Edit palette", "#themeButton", "#customThemeModal"),
        ("Backup", "#backupBtn", "#backupDialog"),
        ("Reset Settings", "#resetsettings", "#prompt-modal-container"),
        ("Proxy Bypass", "#useproxyCheckbox", "#prompt-modal-container"),
        ("Language", ".languageSelector.cs-trigger", ".cs-menu.cs-visible"),
    ):
        jump(page, name)
        expect(page.locator(action)).to_be_focused()
        page.keyboard.press("Space" if action == "#useproxyCheckbox" else "Enter")
        expect(page.locator(popup)).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator(popup)).to_be_hidden()
        expect(page.locator(action)).to_be_focused()
        expect(page.locator("#menuButton")).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("Escape")
    expect(page.locator("#menuButton")).to_be_focused()
    assert not errors, errors
    page.close()


def check_location(browser):
    page, _, errors = open_page(browser, settings={"hideWeatherVisible": "false", "weatherLocation": "LA"})
    page.emulate_media(reduced_motion="reduce")
    page.route("https://api.weatherapi.com/v1/search.json?**", lambda route: route.fulfill(
        json=[{"name": "Los Angeles", "region": "California", "country": "US"},
              {"name": "Los Altos", "region": "California", "country": "US"}],
        headers={"Access-Control-Allow-Origin": "*"}))
    open_settings(page)
    jump(page, "Enter your Location")
    location = page.get_by_role("combobox", name="Enter your Location")
    expect(location).to_be_focused()
    location.fill("Los")
    expect(location).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("ArrowDown")
    expect(page.get_by_role("option", selected=True)).to_have_text("Los Angeles, California, US")
    page.keyboard.press("Escape")
    expect(location).to_have_attribute("aria-expanded", "false")
    expect(location).to_be_focused()
    location.fill("Los A")
    expect(location).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("ArrowDown")
    with page.expect_navigation():
        page.keyboard.press("Enter")
    assert page.evaluate("localStorage.weatherLocation") == "Los Altos, California, US"
    assert not errors, errors
    page.close()


def check_appearance(browser):
    page, _, errors = open_page(browser, width=360, height=640, locale="ar-SA",
                                settings={"selectedTheme": "dark"})
    page.emulate_media(reduced_motion="reduce")
    open_settings(page)
    search = page.locator("#settingsSearch")
    expect(search).to_have_css("direction", "rtl")
    expect(search).to_have_css("background-color", "rgb(33, 33, 33)")
    expect(search).to_have_accessible_name("البحث في الإعدادات")
    search.click()
    options = page.locator("#settingsResults [role=option]")
    expect(options).to_have_count(7)
    assert options.all_text_contents() == page.locator("#menuBar .sectionTitle").all_text_contents()
    options.nth(5).click()
    expect(page.locator("#menuBar .sectionHeader").nth(5)).to_be_focused()
    for width, height in ((360, 640), (320, 640), (720, 360), (768, 640)):
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => {
            const r = menuCont.getBoundingClientRect();
            return r.left >= -1 && r.right <= innerWidth + 1 &&
                optCont.scrollWidth <= optCont.clientWidth + 1;
        }""")
    opacity = page.locator("#opacitySlider")
    expect(opacity).to_be_hidden()
    page.evaluate("document.body.dataset.bg = 'wallpaper'")
    title = page.locator("#opacityTitle").text_content()
    jump(page, title)
    expect(opacity).to_be_focused()
    expect(opacity).to_have_accessible_name(title)
    for key, value in [("Home", 20), ("ArrowRight", 20), ("ArrowLeft", 21),
                       ("PageUp", 31), ("End", 100), ("ArrowDown", 99)]:
        page.keyboard.press(key)
        expect(opacity).to_have_attribute("aria-valuenow", str(value))
        assert page.evaluate("Number(localStorage.bgOpacity)") == value
    track = page.locator(".opacityBar").bounding_box()
    page.mouse.click(track["x"] + track["width"] * .25, track["y"] + track["height"] / 2)
    assert abs(int(opacity.get_attribute("aria-valuenow")) - 75) <= 1
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            browser = engine.launch()
            try:
                for check in (check_drawer_motion, check_navigation, check_finder, check_finder_prerequisites,
                              check_finder_locale, check_editor, check_shortcut_order, check_dependencies,
                              check_locked_settings, check_subdialogs, check_location, check_appearance):
                    check(browser)
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
