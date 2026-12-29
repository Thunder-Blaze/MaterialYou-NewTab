"""Verify the quiet new-tab surface separately from the settings and edit modes."""
from playwright.sync_api import expect, sync_playwright
from browser_smoke import ROOT, open_page
from dashboard import click


def backdrop(page):
    return page.evaluate("getComputedStyle(document.body, '::before').backgroundImage")


def check_classic(browser):
    page, _, errors = open_page(browser, settings={"hideWeatherVisible": "false", "weatherLocation": "Test City"})
    ordinary_tab(page)
    expect(page.locator("#themeSegment")).to_have_attribute("data-active", "dark")
    expect(page.locator("#menuButton .settings-gear")).to_be_visible()
    expect(page.locator("#wIcon svg")).to_be_visible()
    assert "classic-waterfall.webp" in backdrop(page)
    assert page.evaluate("""async () => {
        const photo = new Image();
        photo.src = "images/classic-waterfall.webp";
        await photo.decode();
        return photo.naturalWidth === 1920 && photo.naturalHeight === 1080;
    }""")
    assert not page.evaluate("localStorage.hasWallpaper || localStorage.userText")

    greeting = page.locator("#userText")
    page.clock.set_fixed_time("2026-09-30T09:00:00")
    expect(greeting).to_have_text("Good morning!")
    expect(page.locator("#date")).to_have_text("Wednesday, September 30")
    page.clock.set_fixed_time("2026-09-30T12:00:00")
    expect(greeting).to_have_text("Good afternoon!")
    greeting.click()
    expect(greeting).to_be_empty()
    greeting.fill("Good afternoon!")
    greeting.blur()
    greeting.focus()
    expect(greeting).to_have_text("Good afternoon!")
    page.clock.set_fixed_time("2026-09-30T18:00:00")
    greeting.fill("Welcome home")
    greeting.blur()
    expect(greeting).to_have_text("Welcome home")
    greeting.fill("")
    greeting.blur()
    expect(greeting).to_have_text("Good evening!")
    assert not page.evaluate("localStorage.userText")

    # The digital face shows the date itself, so it needs only one greeting.
    page.evaluate("document.querySelector('#digitalCheckbox').click()")
    expect(page.locator("#digitalClock")).to_be_visible()
    expect(greeting).to_have_text("Good evening!")
    expect(page.locator("#date")).to_be_hidden()
    greeting.fill("Welcome home")
    greeting.blur()
    expect(page.locator("#date")).to_have_text("Good evening!")
    page.evaluate("document.querySelector('#greetingcheckbox').click()")
    expect(page.locator("#date")).to_be_hidden()
    page.evaluate("document.querySelector('#greetingcheckbox').click()")
    expect(page.locator("#date")).to_be_visible()
    greeting.fill("")
    greeting.blur()
    page.evaluate("document.querySelector('#digitalCheckbox').click()")
    expect(page.locator("#analogClock")).to_be_visible()
    expect(page.locator("#date")).to_have_text("Wednesday, September 30")

    for width, height in [(1920,1080),(1280,720),(1024,700),(800,800),(501,720),(390,844),(320,640)]:
        page.set_viewport_size({"width":width,"height":height})
        page.evaluate("document.fonts.ready")
        bounds = page.evaluate("""() => {
            const items = ['#analogClock','#userText','#date','#searchbar','.lrectangle','.rAndakar','#menuButton'];
            const rects = items.map(q => document.querySelector(q).getBoundingClientRect());
            return {
                fit: document.documentElement.scrollWidth <= innerWidth + 1,
                visible: rects.every(r => r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1),
                separate: rects.every((a,i) => rects.slice(i+1).every(b =>
                    a.right <= b.left+1 || b.right <= a.left+1 || a.bottom <= b.top+1 || b.bottom <= a.top+1)),
                feels: document.querySelector('#feelsLike').scrollWidth <= document.querySelector('#feelsLike').clientWidth + 1
            }
        }""")
        assert all(bounds.values()),(width,bounds)

    page.set_viewport_size({"width":1280,"height":800})
    page.emulate_media(reduced_motion="reduce")
    page.locator(".tiles.location").focus()
    page.keyboard.press("Tab")
    expect(page.locator("#searchQ")).to_be_focused()
    expect(page.locator("#searchbar")).to_have_css("outline-width", "3px")
    page.locator("#menuButton").click()
    toggle = page.get_by_label("Waterfall background")
    toggle.uncheck()
    assert "classic-waterfall.webp" not in backdrop(page)
    page.reload()
    assert "classic-waterfall.webp" not in backdrop(page)
    page.locator("#menuButton").click()
    toggle.check()
    assert "classic-waterfall.webp" in backdrop(page)
    page.locator("#lightThemed").click()
    page.reload()
    expect(page.locator("#lightThemed")).to_have_attribute("aria-pressed", "true")
    assert "classic-waterfall.webp" in backdrop(page)
    page.evaluate("document.body.dataset.bg = 'wallpaper'")
    assert "classic-waterfall.webp" not in backdrop(page)
    assert not errors,errors
    page.close()


def check_custom_backdrop(browser):
    page, _, errors = open_page(browser,settings={"hideWeatherVisible":"false","weatherLocation":"Test City"})
    page.emulate_media(reduced_motion="reduce")
    expect(page.locator("#classicWidgets")).to_be_visible()
    scene = backdrop(page)
    assert "classic-waterfall.webp" in scene
    page.locator("#menuButton").click()
    page.locator("#openGallery").click()
    click(page, "Add Custom widget")
    expect(page.locator("#boardBar")).to_be_visible()
    assert backdrop(page) == scene
    click(page, "Save")
    card = page.locator('mynt-widget[data-type="custom"]')
    expect(card).to_be_visible()
    assert backdrop(page) == scene
    page.reload()
    expect(card).to_be_visible()
    assert backdrop(page) == scene
    for width in [1440, 1100, 1001, 1000, 820, 580, 501, 500, 390, 320]:
        page.set_viewport_size({"width": width, "height": 820})
        page.evaluate("document.fonts.ready")
        bounds = page.evaluate("""() => {
            const parts = ['#analogClock','#userText','#date','.lrectangle','.rAndakar',
                '#searchbar','#widgetGrid','#menuButton'].map(q=>document.querySelector(q).getBoundingClientRect());
            const separate = (a,b) => a.bottom <= b.top+1 || b.bottom <= a.top+1 ||
                a.right <= b.left+1 || b.right <= a.left+1;
            return {
                fit: document.documentElement.scrollWidth <= innerWidth+1,
                visible: parts.every(a=>a.width && a.height && a.left>=-1 && a.right<=innerWidth+1),
                apart: parts.every((a,i)=>parts.slice(i+1).every(b=>separate(a,b)))
            };
        }""")
        assert all(bounds.values()),(width,bounds)
    page.locator("#menuButton").click()
    toggle = page.locator("#classicBackdropToggle")
    toggle.uncheck()
    assert "classic-waterfall.webp" not in backdrop(page)
    page.keyboard.press("Escape")
    click(page,"Switch dashboard")
    click(page,"Classic")
    expect(card).to_have_count(0)
    assert "classic-waterfall.webp" not in backdrop(page)
    page.locator("#menuButton").click()
    toggle.check()
    page.keyboard.press("Escape")
    assert backdrop(page) == scene
    page.locator("#imageUpload").set_input_files(ROOT / "favicon/icon128.png")
    # The wallpaper controller swaps the image element after decoding.
    ready = """() => {
        const image = document.querySelector('#bg-img');
        return document.body.dataset.bg === 'wallpaper' && image.complete && image.naturalWidth === 128;
    }"""
    page.wait_for_function(ready)
    click(page,"Switch dashboard")
    click(page,"My dashboard")
    expect(card).to_be_visible()
    page.reload()
    expect(card).to_be_visible()
    page.wait_for_function(ready)
    assert "classic-waterfall.webp" not in backdrop(page)
    assert not errors,errors
    page.close()


def ordinary_tab(page):
    for target in ["#dashboardSettings","#openBoards","#openStudio","#openGallery","#editBoard",
                   "#boardBar","#boardDialog","#widgetStudio"]:
        expect(page.locator(target)).to_be_hidden()
    expect(page.locator("#menuButton")).to_be_visible()
    expect(page.locator(".board-options,.board-grip,.board-resize,.board-empty")).to_have_count(0)


def check_layout(browser):
    page, queries, errors = open_page(browser,settings={
        "hideWeatherVisible":"false","weatherLocation":"Test City","userText":"Good morning",
        "shortcutsCheckboxState":"checked","shortcutsDisplayStatus":"flex","hideTips":"true"
    }, width=1440,height=900)
    page.emulate_media(reduced_motion="reduce")
    ordinary_tab(page)
    expect(page.locator("#widgetGrid")).to_be_hidden()
    expect(page.locator("#location")).to_contain_text("Test City")
    expect(page.locator("#analogClock")).to_be_visible()
    expect(page.locator("#userText")).to_have_text("Good morning")
    page.locator("#menuButton").click()
    expect(page.locator("#dashboardSettings")).to_be_visible()
    for name in ["#openStudio","#openGallery","#editBoard","#openBoards"]:
        expect(page.locator(name)).to_be_visible()
    page.locator("#openBoards").click()
    click(page,"Productivity")
    click(page,"Create dashboard")
    ordinary_tab(page)
    assert "classic-waterfall.webp" in backdrop(page)
    for name in ["#analogClock","#userText","#location","#searchQ","#shortcutsContainer","#widgetGrid"]:
        expect(page.locator(name)).to_be_visible()
    assert queries == ["Test City"],queries
    page.reload()
    expect(page.locator("#widgetGrid")).to_be_visible()
    ordinary_tab(page)
    expect(page.locator("#userText")).to_have_text("Good morning")
    for width in [1440,1280,1024,900,801,740,580,501,390,320]:
        page.set_viewport_size({"width":width,"height":850})
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        bounds = page.evaluate("""() => {
            const rect = q => document.querySelector(q).getBoundingClientRect();
            const settings = rect('#menuButton');
            return {
                fit:document.documentElement.scrollWidth <= innerWidth + 1,
                menu:document.elementFromPoint(settings.x+settings.width/2,settings.y+settings.height/2)?.closest('#menuButton') != null,
                search:rect('#searchbar').bottom < rect('#widgetGrid').top,
                dock:rect('#shortcutsContainer').top >= rect('.lrectangle').bottom - 1,
                cards:rect('#widgetGrid').top >= rect('#shortcuts-section').bottom - 1,
                icons:[...document.querySelectorAll('#shortcutsContainer .shortcuts')].every(icon =>
                    icon.getBoundingClientRect().bottom <= rect('#shortcuts-section').bottom + 1)
            }
        }""")
        assert all(bounds.values()),(width,bounds)
    page.locator("#menuButton").click()
    page.locator("#editBoard").click()
    expect(page.locator("#boardBar")).to_be_visible()
    expect(page.locator(".board-options").first).to_be_visible()
    page.keyboard.press("Escape")
    ordinary_tab(page)
    page.locator("#menuButton").click()
    page.locator("#openGallery").click()
    expect(page.locator("#boardTitle")).to_have_text("Widget gallery")
    page.keyboard.press("Escape")
    ordinary_tab(page)
    assert not errors,errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine in (pw.chromium,pw.firefox):
            with engine.launch() as browser:
                check_classic(browser)
                check_layout(browser)
                check_custom_backdrop(browser)
                print(engine.name,"home, settings, and original widgets passed",flush=True)
