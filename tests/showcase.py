"""Refresh the product screenshots with local sample data, never a personal profile."""
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

from browser_smoke import ROOT, ORIGIN, WEATHER, local_route


def capture(page, name):
    page.mouse.move(0, 0)
    page.evaluate("document.fonts.ready")
    page.screenshot(path=ROOT / "docs" / name, animations="disabled", caret="hide")


def showcase(browser):
    page = browser.new_page(locale="en-US", timezone_id="UTC", reduced_motion="reduce",
                            viewport={"width": 1440, "height": 930})
    queries, errors = [], []
    page.route("**/*",lambda route:local_route(route,queries))
    def forecast(route):
        queries.append("Lisbon")
        sample = {**WEATHER,"location":{**WEATHER["location"],"name":"Lisbon"}}
        route.fulfill(json=sample,headers={"Access-Control-Allow-Origin":"*"})
    page.route("https://api.weatherapi.com/v1/forecast.json**",forecast)
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.clock.set_fixed_time(datetime(2026,6,8,9,24,tzinfo=timezone.utc))
    page.add_init_script("""
        if (location.hostname === "mynt.test") Object.assign(localStorage,{
            hideWeatherVisible:"false", weatherLocation:"Lisbon", selectedLanguage:"en",
            hideTips:"true", todoLastUpdateDate:"2026-06-08"
        });
    """)
    page.goto(ORIGIN + "/index.html")
    def click(label):
        page.get_by_role("button",name=label,exact=True).click()

    expect(page.locator("#weekDates button")).to_have_count(7)
    expect(page.locator("#wIcon svg")).to_be_visible()
    expect(page.locator("#userText")).to_have_text("Good morning!")
    expect(page.locator("#classicWidgets .classic-widget:visible")).to_have_count(3)
    page.evaluate("""async () => {
        const wallpaper = new Image();
        wallpaper.src = "images/classic-waterfall.webp";
        await wallpaper.decode();
    }""")
    capture(page,"classic.png")
    page.set_viewport_size({"width":390,"height":844})
    capture(page,"classic-mobile.png")
    page.set_viewport_size({"width":1440,"height":930})
    page.locator("#menuButton").click()
    page.locator("#openGallery").click()
    click("Select multiple")
    for name in ["Today", "Quick notes", "Calendar"]:
        page.get_by_role("checkbox",name=name,exact=True).check()
    capture(page,"widget-gallery.png")
    page.keyboard.press("Escape")
    page.evaluate("localStorage.weatherApiKey='offline-test'")
    page.reload()
    expect(page.locator("#location")).to_contain_text("Lisbon")
    expect(page.locator("#wIcon svg")).to_be_visible()
    page.locator("#menuButton").click()
    expect(page.locator("#openStudio")).to_be_visible()
    page.locator("#classicWidgetSettings summary").click()
    capture(page,"widget-settings.png")
    click("Widgets and dashboards")
    click("Create widget")
    expect(page.locator("#widgetStudio .st-card").first).to_be_visible()
    expect(page.locator("#widgetStudio .st-canvas").first).to_be_visible()
    capture(page,"widget-studio.png")
    click("Start blank pack")
    click("Code widget")
    expect(page.locator("#widgetStudio .st-card iframe").content_frame.locator("#increment")).to_be_visible()
    expect(page.locator("#widgetStudio .st-toast")).to_be_hidden(timeout=7500)
    capture(page,"widget-code.png")
    page.keyboard.press("Escape")
    page.evaluate("""() => {
        localStorage.todoList = JSON.stringify({
            t1:{title:"Sketch cover",status:"completed"},
            t2:{title:"Edit field notes",status:"pending"},
            t3:{title:"Select photographs",status:"pending"},
            t4:{title:"Send a proof",status:"pending"}
        });
        window.dispatchEvent(new StorageEvent('storage', {key:'todoList'}));
    }""")
    click("Productivity")
    click("Create dashboard")
    page.get_by_label("Note text").fill(
        "Coastal field guide\n\nIdeas for the next edition\n\n"
        "• Map the walking route\n• Add a tide chart\n• Label the seabirds\n\n"
        "Ask Sam about the lighthouse archive."
    )
    calendar = page.locator('mynt-widget[data-type="calendar"]')
    for title, time in [("Editorial check-in","10:00"), ("Walk the north trail","15:30")]:
        calendar.get_by_label("Event title").fill(title)
        calendar.get_by_label("Event time (optional)").fill(time)
        click("Add event")
    page.locator("#date").click()
    page.evaluate("scrollTo(0,0)")
    expect(calendar.locator("[data-event]")).to_have_count(2)
    page.set_viewport_size({"width":1440,"height":1280})
    capture(page,"widget-dashboard.png")
    page.locator("#menuButton").click()
    page.locator("#openBoards").click()
    page.locator('#boardDialog input[type=file]').set_input_files(ROOT/"docs/packs/everyday-tools.skylight.json")
    click("Create dashboard")
    expect(page.locator("mynt-widget:not([aria-busy])")).to_have_count(6)
    page.set_viewport_size({"width":1440,"height":1170})
    page.clock.set_fixed_time(datetime(2026,6,8,14,0,tzinfo=timezone.utc))
    page.get_by_label("Local time",exact=True).fill("14:00")
    page.get_by_label("Local time",exact=True).blur()
    for _ in range(5):
        click("Add glass")
    watch = page.locator('mynt-widget[data-type="stopwatch"]')
    watch.get_by_role("button",name="Start").click()
    page.clock.set_fixed_time(datetime(2026,6,8,14,0,48,tzinfo=timezone.utc))
    watch.get_by_role("button",name="Lap").click()
    page.clock.set_fixed_time(datetime(2026,6,8,14,1,23,tzinfo=timezone.utc))
    watch.get_by_role("button",name="Pause").click()
    sketch_wireframe(page)
    page.evaluate("scrollTo(0,0)")
    capture(page,"everyday-tools.png")
    assert queries == ["Lisbon"] and not errors,(queries,errors)
    page.close()


def sketch_wireframe(page):
    """Exercise the real canvas with sample pen strokes for a new-tab wireframe."""
    sketch = page.locator('mynt-widget[data-type="sketch"]')
    canvas = sketch.locator("canvas")
    bounds = canvas.bounding_box()
    def draw(color, *strokes):
        sketch.get_by_label("Pen color").fill(color)
        for stroke in strokes:
            for i, (x,y) in enumerate(stroke):
                page.mouse.move(bounds["x"]+x*bounds["width"]/100, bounds["y"]+y*bounds["height"]/100)
                if not i:
                    page.mouse.down()
            page.mouse.up()
    draw("#534782",
         [(13,19),(9,19),(9,26),(8,72),(9,79),(16,79),(85,80),(91,79),(91,73),(92,26),(91,20),(86,19),(12,19)],
         [(9,29),(38,29),(90,29)],
         [(31,38),(22,38),(18,45),(18,54),(24,60),(34,60),(40,55),(41,46),(37,39),(31,38)],
         [(30,43),(30,51),(36,51)],
         [(54,40),(51,40),(51,44),(51,51),(52,53),(61,53),(78,53),(82,52),(82,44),(82,40),(77,40),(55,40)],
         [(77,60),(54,60),(50,61),(50,68),(55,69),(78,69),(83,68),(83,61),(77,60)])
    draw("#CE6689",[(15,24),(16,24)],[(22,24),(23,24)],[(29,24),(30,24)],
         [(21,66),(36,66)],[(25,71),(34,71)],[(56,45),(65,45)],[(56,49),(61,49)],
         [(78,64),(76,64),(74,64)])
    draw("#458C91",[(74,43),(70,45),(71,49),(75,50),(78,47),(76,43),(74,43)],
         [(56,64),(63,64)],[(17,86),(25,88),(38,88),(48,86)])
    expect(sketch.get_by_label("Download PNG")).to_be_enabled()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        with playwright.chromium.launch() as browser:
            showcase(browser)
