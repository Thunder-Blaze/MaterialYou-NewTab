"""Offline bookmarks and Reading List checks. Run python -B tests/bookmarks.py."""
from contextlib import contextmanager
import json
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://bookmarks.test/"
INDEX = (ROOT / "index.html").read_text(encoding="utf-8")
# Use the real sidebar, sprite, menus, edit modal, styles and permission helper.
SIDEBAR = INDEX[INDEX.index('<svg id="bookmarkIconSprite"'):INDEX.index('<div class="googleAppsCont"')]
HTML = f"""<!doctype html><html lang="en"><head><link rel="stylesheet" href="style.css">
<script defer src="locales/en.js"></script>
<script defer src="scripts/browser-utils.js"></script>
<script defer src="scripts/save-load-states.js"></script>
<script defer src="scripts/bookmarks.js"></script></head>
<body><div id="menuBar" style="display:none"><input id="bookmarksCheckbox" type="checkbox"></div>
{SIDEBAR}</body></html>"""
FILES = {"style.css", "locales/en.js", "scripts/browser-utils.js", "scripts/save-load-states.js",
         "scripts/bookmarks.js", "svgs/offline.svg"}
PREFERENCE = "bookmarkShowReadingListCheckboxState"

MOCK = """options => {
    const mock = window.mock = {
        granted: false, loaded: false, allow: true, expose: true, calls: [], alerts: [], reads: 0,
        entries: [{url: 'https://read.test/one', title: 'First article', creationTime: 1, hasBeenRead: false},
                  {url: 'https://read.test/two', title: 'Older article', creationTime: 2, hasBeenRead: true}],
        ...options
    };
    Object.assign(localStorage, {
        bookmarksCheckboxState: 'checked', bookmarksDisplayStatus: 'flex', bookmarkGridCheckboxState: 'unchecked',
        bookmarkShowReadingListCheckboxState: mock.saved ? 'checked' : 'unchecked'
    });
    window.currentLanguage = 'en';
    window.getTranslation = key => en[key];
    window.localizeNumbers = String;
    window.alertPrompt = async text => mock.alerts.push(text);
    window.confirmPrompt = async () => true;
    window.myntDataChoices = {allowed: key => key !== 'browsingActivity'};
    function event() {
        const listeners = new Set();
        return {addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn),
                emit: value => listeners.forEach(fn => fn(value)), count: () => listeners.size};
    }
    const bookmarks = mock.bookmarks = {
        onChanged: event(),
        getTree: async () => [{id: '0', children: [{
            id: '1', title: 'Folder <img src=x>', children: [
                {id: '2', title: 'Example bookmark', url: 'https://example.test/', parentId: '1'}
            ]
        }]}]
    };
    const permissions = mock.permissions = {
        onRemoved: event(),
        request({permissions}, done) {
            if (!permissions.includes('readingList')) return done(true);
            mock.calls.push('request');
            const grant = () => {
                mock.granted = mock.allow;
                mock.loaded = mock.allow && mock.expose;
                done(mock.granted);
            };
            if (mock.delayGrant) mock.finishGrant = grant;
            else grant();
        },
        async contains({permissions}) {
            if (permissions.includes('readingList')) mock.calls.push('contains');
            return mock.granted;
        }
    };
    mock.revoke = () => {
        mock.granted = false;
        permissions.onRemoved.emit({permissions: ['readingList']});
    };
    const api = mock.api = {
        onEntryAdded: event(), onEntryUpdated: event(), onEntryRemoved: event(),
        async query(filter) {
            mock.calls.push('query');
            if (mock.failQuery) throw new Error('Reading List temporarily unavailable');
            const result = mock.entries.filter(item => Object.entries(filter).every(([k,v]) => item[k] === v));
            if (mock.holdQuery) await new Promise(resolve => mock.finishQuery = resolve);
            return result;
        },
        async addEntry(item) { mock.calls.push('add'); mock.entries.push({...item, creationTime: 3}); },
        async updateEntry(item) {
            mock.calls.push('update');
            Object.assign(mock.entries.find(entry => entry.url === item.url), item);
        },
        async removeEntry({url}) {
            mock.calls.push('remove');
            mock.entries = mock.entries.filter(entry => entry.url !== url);
        }
    };
    const extension = mock.firefox ? (window.browser = {}) : (window.chrome ??= {});
    Object.assign(extension, {
        bookmarks, permissions, runtime: {id: 'a'.repeat(32), getManifest: () => mock.manifest}
    });
    Object.defineProperty(extension, 'readingList', {get() {
        mock.reads++;
        if (mock.unsupported || mock.throwGetter) throw new Error('Unavailable namespace');
        return mock.loaded ? api : undefined;
    }});
}"""


@contextmanager
def sidebar(browser, **options):
    firefox = browser.browser_type.name == "firefox"
    manifest = "manifest(firefox).json" if firefox or options.get("undeclared") else "manifest.json"
    options.update(firefox=firefox, manifest=json.loads((ROOT / manifest).read_text(encoding="utf-8")))
    # Firefox rejects even fulfilled navigations in offline mode. The catch-all route
    # below serves the fixture from disk and aborts every other URL on both engines.
    page = browser.new_page(offline=not firefox, service_workers="block", reduced_motion="reduce",
                            user_agent="Chrome/126 OPR/100" if options.get("opera") else None)
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route_local(route):
        url = route.request.url
        if url == ORIGIN:
            return route.fulfill(body=HTML, content_type="text/html")
        if url.removeprefix(ORIGIN) in FILES:
            return route.fulfill(path=ROOT / url.removeprefix(ORIGIN))
        # Fail Chromium's local favicon lookup to exercise the privacy-gated fallback.
        if not url.startswith((ORIGIN, "chrome-extension://")):
            errors.append(f"Unexpected external request: {url}")
        return route.abort()

    page.route("**/*", route_local)
    page.add_init_script(f"({MOCK})({json.dumps(options)})")
    try:
        page.goto(ORIGIN)
        page.keyboard.press("ArrowRight")
        expect(page.get_by_role("link", name=re.compile("Example bookmark"))).to_be_visible()
        yield page
        assert not errors, errors
    finally:
        page.close()


def options_menu(page):
    page.get_by_role("button", name="More options").click()
    return page.get_by_role("menuitemcheckbox", name="Show reading list")


def item_menu(page, row_id):
    row = page.locator(f'li[data-id="{row_id}"]')
    row.get_by_role("button", name="Bookmark options", exact=True).first.click()


def check_unsupported(browser, **options):
    with sidebar(browser, saved=True, unsupported=True, **options) as page:
        expect(options_menu(page)).to_have_count(0)
        expect(page.locator("#bookmarkShowReadingList")).to_be_disabled()
        page.keyboard.press("Escape")
        folder = page.get_by_role("button", name="Folder <img src=x>")
        expect(folder.locator("img")).to_have_count(0)
        folder.press("Enter")
        expect(folder).to_have_attribute("aria-expanded", "false")
        folder.press("Enter")
        expect(folder).to_have_attribute("aria-expanded", "true")
        assert page.locator("#bookmarkList svg").evaluate_all("""icons =>
            icons.length >= 5 && icons.every(icon => icon instanceof SVGSVGElement &&
                icon.getAttribute('aria-hidden') === 'true' && icon.getAttribute('viewBox') === '0 0 52 52' &&
                icon.firstElementChild instanceof SVGUseElement &&
                document.querySelector(icon.firstElementChild.getAttribute('href')) instanceof SVGSymbolElement)
        """)
        expect(page.locator("#bookmarkList img.favicon")).to_have_attribute("src", "./svgs/offline.svg")
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)
        page.keyboard.press("Escape")
        assert page.evaluate("[mock.calls, mock.reads, mock.permissions.onRemoved.count()]") == [[], 0, 0]


def check_access(browser):
    # A stale namespace is not proof of access. Restoring the preference must never prompt.
    with sidebar(browser, saved=True, loaded=True, allow=False) as page:
        assert page.evaluate("[mock.calls, mock.reads]") == [["contains"], 0]
        toggle = options_menu(page)
        expect(toggle).not_to_be_checked()
        toggle.press("Space")
        expect(toggle).not_to_be_checked()
        assert page.evaluate("mock.calls") == ["contains", "request"]

        page.evaluate("() => { mock.allow = true; mock.expose = false; }")
        toggle.press("Space")
        expect(toggle).not_to_be_checked()
        assert page.evaluate("mock.alerts") == ["Reading list is not supported in your browser."]
        assert page.evaluate(f"localStorage.getItem('{PREFERENCE}')") == "unchecked"

        page.evaluate("mock.expose = true")
        toggle.press("Space")
        expect(toggle).to_be_checked()
        page.keyboard.press("Escape")
        expect(page.get_by_role("button", name="Reading List 2")).to_be_visible()
        assert page.evaluate(f"localStorage.getItem('{PREFERENCE}')") == "checked"
        assert page.evaluate("mock.api.onEntryAdded.count()") == 1
        page.evaluate("mock.permissions.onRemoved.emit({permissions: ['topSites']})")
        item_menu(page, "rl:https://read.test/one")
        expect(page.get_by_role("menuitem", name="Mark as read")).to_be_visible()
        page.evaluate("mock.revoke()")
        expect(page.get_by_role("button", name="More options")).to_be_focused()
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        assert page.evaluate(f"localStorage.getItem('{PREFERENCE}')") == "unchecked"
        assert page.evaluate("mock.api.onEntryAdded.count()") == 0
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)
        page.keyboard.press("Escape")

        # Re-grant, exercise live updates and turn off from the section menu.
        options_menu(page).press("Space")
        page.keyboard.press("Escape")
        expect(page.locator(".bm-reading-item")).to_have_count(2)
        page.evaluate("() => { mock.entries[0].title = 'Changed article'; mock.api.onEntryUpdated.emit(); }")
        expect(page.get_by_role("link", name=re.compile("Changed article"))).to_be_visible()
        page.get_by_role("button", name="Section options").click()
        page.get_by_role("menuitem", name="Hide reading list").click()
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        assert page.evaluate("mock.api.onEntryUpdated.count()") == 0


def check_actions(browser):
    with sidebar(browser, saved=True, loaded=True, granted=True) as page:
        assert page.evaluate("mock.calls") == ["contains", "query"]
        item_menu(page, "2")
        page.get_by_role("menuitem", name="Add to reading list").click()
        expect(page.get_by_role("button", name="Reading List 3")).to_be_visible()
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_be_disabled()
        page.keyboard.press("Escape")

        item_menu(page, "rl:https://example.test/")
        page.get_by_role("menuitem", name="Mark as read").click()
        page.get_by_role("button", name="Read", exact=True).click()
        item_menu(page, "rl:https://example.test/")
        page.get_by_role("menuitem", name="Remove from reading list").click()
        expect(page.get_by_role("button", name="Reading List 2")).to_be_visible()
        item_menu(page, "rl-unread")
        page.get_by_role("menuitem", name="Mark all as read").click()
        expect(page.get_by_role("button", name="Unread", exact=True)).to_have_count(0)
        item_menu(page, "rl-read")
        page.get_by_role("menuitem", name="Clear all read").click()
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        assert page.evaluate("mock.calls.filter(c => ['add', 'update', 'remove'].includes(c))") == [
            "add", "update", "remove", "update", "remove", "remove"
        ]
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_be_enabled()


def check_recovery(browser):
    with sidebar(browser, saved=True, loaded=True, granted=True) as page:
        page.evaluate("""() => {
            delete mock.api.addEntry;
            delete mock.api.updateEntry;
            delete mock.api.removeEntry;
        }""")
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)
        page.keyboard.press("Escape")
        item_menu(page, "rl:https://read.test/one")
        expect(page.get_by_role("menuitem", name="Mark as read")).to_be_disabled()
        expect(page.get_by_role("menuitem", name="Remove from reading list")).to_be_disabled()
        expect(page.get_by_role("menuitem", name="Add to bookmarks")).to_be_enabled()

    with sidebar(browser, saved=True, loaded=True, granted=True, holdQuery=True) as page:
        page.wait_for_function("typeof mock.finishQuery === 'function'")
        # An optional query must not block the bookmarks tree. A stale reply after
        # permission loss must not repopulate the section either.
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Edit bookmark")).to_be_visible()
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)
        page.evaluate("() => { mock.revoke(); mock.finishQuery(); }")
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)

    with sidebar(browser, saved=True, loaded=True, granted=True, failQuery=True) as page:
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        item_menu(page, "2")
        expect(page.get_by_role("menuitem", name="Add to reading list")).to_have_count(0)
        page.keyboard.press("Escape")
        page.evaluate("() => { mock.failQuery = false; mock.bookmarks.onChanged.emit(); }")
        expect(page.locator(".bm-reading-item")).to_have_count(2)
        # The namespace can disappear between opening a menu and activating its command.
        item_menu(page, "2")
        page.evaluate("mock.throwGetter = true")
        page.get_by_role("menuitem", name="Add to reading list").click()
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        assert "add" not in page.evaluate("mock.calls")
        expect(page.get_by_role("link", name=re.compile("Example bookmark"))).to_be_visible()

    with sidebar(browser, delayGrant=True) as page:
        toggle = options_menu(page)
        toggle.press("Space")
        page.evaluate("() => { mock.revoke(); mock.finishGrant(); }")
        expect(toggle).not_to_be_checked()
        expect(toggle).to_be_enabled()
        assert page.evaluate("mock.calls") == ["request"]

    with sidebar(browser, saved=True, loaded=True, granted=True) as page:
        item_menu(page, "rl-read")
        page.evaluate("mock.holdQuery = true")
        page.get_by_role("menuitem", name="Clear all read").click()
        page.wait_for_function("typeof mock.finishQuery === 'function'")
        page.evaluate("() => { mock.revoke(); mock.holdQuery = false; }")
        expect(page.locator(".bm-reading-item")).to_have_count(0)
        # Even if the same API object becomes available again, the old confirmation
        # cannot authorize deletion under a new grant.
        options_menu(page).press("Space")
        expect(page.locator(".bm-reading-item")).to_have_count(2)
        page.evaluate("mock.finishQuery()")
        assert "remove" not in page.evaluate("mock.calls")
        expect(page.locator(".bm-reading-item")).to_have_count(2)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        check_unsupported(chromium, opera=True)
        check_unsupported(chromium, undeclared=True)
        check_access(chromium)
        check_actions(chromium)
        check_recovery(chromium)
        chromium.close()
        firefox = playwright.firefox.launch()
        check_unsupported(firefox)
        firefox.close()
        print("Offline bookmark checks passed.")
