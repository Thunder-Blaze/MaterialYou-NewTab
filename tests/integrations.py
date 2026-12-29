"""Offline checks for the five opt-in data widgets. Run with python tests/integrations.py."""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://mynt.test"
WIDGETS = ("github", "hackernews", "rss", "status", "currency")
MODULES = {f"/widgets/{name}.js" for name in WIDGETS} | {
    "/dashboard/host.js", "/dashboard/catalog.js", "/dashboard/design.js", "/dashboard/markup.js", "/dashboard/i18n.js",
}

HARNESS = """() => {
const host = document.querySelector('main').attachShadow({ mode: 'open' });
host.innerHTML = `<style>
    :host { --ink: #1b3041; --surface: #fff; --accent: #3569b2; --soft: #e7f0ff; --line: #ccd4de;
            font: 16px/1.4 sans-serif; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; }
    .stack { display: grid; gap: 8px; }
    input, button, select { box-sizing: border-box; max-width: 100%; min-width: 0; }
</style><section></section>`;
window.root = host.querySelector('section');
// The classic page supplies this lookup to the dashboard's localization layer.
window.getLanguageStatus = () => document.documentElement.lang.replace('-', '_') || 'en';
window.getTranslation = (_key, fallback) => fallback;
let controller;
window.calls = [];
window.heldCalls = 0;
window.writes = [];
window.canSave = true;
window.mountWidget = async (name, seed) => {
    controller?.abort();
    controller = new AbortController();
    window.saved = seed;
    window.widget = name;
    const {mount} = await import('/widgets/' + name + '.js');
    mount({
        root, signal: controller.signal, id: 'test-' + name, locale: document.documentElement.lang || 'en-US',
        read: () => structuredClone(window.saved),
        write: data => {
            writes.push(structuredClone(data));
            if (canSave) window.saved = structuredClone(data);
            return canSave;
        },
    });
};
window.unmount = () => controller.abort();
const browserFetch = window.fetch;
window.fetch = (url, options) => {
    const request = new Request(url, options);
    window.calls.push(request);
    if (!window.hold) return browserFetch(request);
    window.heldCalls++;
    // A request that ignores cancellation and resolves after the widget was removed.
    return new Promise(resolve => {
        window.finish = () => resolve(new Response(window.hold));
    });
};
}
"""


class Fixture:
    def __init__(self, browser):
        self.page = browser.new_page(viewport={"width": 300, "height": 720})
        self.page.set_default_timeout(4000)
        self.errors, self.remote = [], []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.route("**/*", self.route)
        self.page.goto(ORIGIN)
        self.page.evaluate(HARNESS)
        self.root = self.page.locator("section")
        self.message = self.root.locator('[role="status"]')

    def route(self, route):
        url = route.request.url
        if url == ORIGIN + "/":
            return route.fulfill(content_type="text/html", body='<!doctype html><main style="display:block;width:230px"></main>')
        if urlsplit(url).path in MODULES and url.startswith(ORIGIN + "/"):
            return route.fulfill(path=ROOT / urlsplit(url).path[1:], content_type="text/javascript")
        self.remote.append(url)
        if not hasattr(self, "reply"):
            return route.abort()
        return route.fulfill(**self.reply)

    def mount(self, name, seed=None):
        before = self.page.evaluate("[calls.length, writes.length]")
        self.page.evaluate("([name, seed]) => mountWidget(name, seed)", [name, seed])
        assert self.page.evaluate("[calls.length, writes.length]") == before

    def restore(self):
        self.mount(self.page.evaluate("widget"), self.page.evaluate("saved"))

    def button(self, label):
        return self.root.get_by_role("button", name=label, exact=True)

    def load(self, label, data, *, status=200, cors=True, submit=None):
        xml = isinstance(data, str)
        self.reply = dict(status=status, body=data if xml else json.dumps(data),
                          content_type="application/xml" if xml else "application/json",
                          headers={"Access-Control-Allow-Origin": "*" if cors else "https://unrelated.test"})
        before = len(self.remote)
        button = self.button(label)
        if submit is None:
            button.click()
        else:
            submit.press("Enter")
        expect(self.root.get_by_role("button").last).to_be_enabled()
        assert len(self.remote) == before + 1, self.remote
        assert self.page.evaluate("""() => {
            const r = calls.at(-1);
            return r.method === 'GET' && r.credentials === 'omit' && r.referrerPolicy === 'no-referrer' &&
                r.redirect === 'error' && r.mode === 'cors' && r.cache === 'no-store' && r.url.startsWith('https://');
        }""")
        assert self.page.evaluate("root.scrollWidth <= 230"), self.page.evaluate("root.scrollWidth")
        return self.remote[-1]

    def finish(self):
        assert not self.errors, self.errors
        assert self.page.evaluate("calls.length - heldCalls") == len(self.remote)
        self.page.close()


def check_github(f):
    f.mount("github")
    login = f.root.get_by_label("GitHub username")
    view = f.root.get_by_label("GitHub view")
    for invalid in ("alice/issues", "a--b", "-alice", "x" * 40, "alice?token=1"):
        login.fill(invalid)
        expect(f.button("Load")).to_be_disabled()
    login.fill("OctoCat")
    expect(f.root).to_contain_text("api.github.com")
    assert not f.remote
    event = {"type": "PushEvent", "repo": {"name": "octocat/app"}, "created_at": "2026-01-01T10:10:00Z"}
    url = f.load("Load", [event, {"repo": {"name": "../bad"}}], submit=login)
    expect(f.button("Refresh")).to_be_focused()
    assert url == "https://api.github.com/users/octocat/events/public?per_page=10"
    expect(f.root.locator("a")).to_have_attribute("href", "https://github.com/octocat/app")
    expect(f.root).to_contain_text("Push")
    view.select_option("repos")
    expect(f.root.locator("a")).to_have_count(0)
    repo = {"full_name": "octocat/project", "stargazers_count": 45, "language": "Python"}
    url = f.load("Load", [repo, {**repo, "private": True}])
    assert url.startswith("https://api.github.com/users/octocat/repos?")
    expect(f.root.locator("a")).to_have_count(1)
    expect(f.root).to_contain_text("★ 45 · Python")
    view.select_option("issues")
    issue = {"number": 9, "state": "open", "title": "Example issue",
             "repository_url": "https://api.github.com/repos/demo/test"}
    pr = {**issue, "title": "Pull request", "number": 10, "pull_request": {}}
    request = urlsplit(f.load("Load", {"items": [issue, pr]}))
    assert request.path == "/search/issues" and parse_qs(request.query)["q"] == ["author:octocat is:public"]
    f.restore()
    expect(f.root.get_by_text("Example issue")).to_have_attribute("href", "https://github.com/demo/test/issues/9")
    expect(f.root.get_by_text("Pull request")).to_have_attribute("href", "https://github.com/demo/test/pull/10")
    f.load("Refresh", {}, status=403)
    expect(f.message).to_contain_text("rate-limited")
    expect(f.root).to_contain_text("Example issue")
    view.select_option("activity")
    expect(f.root).to_contain_text("Push")
    login.fill("other")
    expect(f.root.locator("a")).to_have_count(0)
    assert len(f.remote) == 4
    f.load("Load", [])
    expect(f.root).to_contain_text("No public results")
    assert f.page.evaluate("Object.keys(saved.cache)") == ["activity"]


def check_hackernews(f):
    f.mount("hackernews")
    expect(f.root).to_contain_text("hn.algolia.com")
    hit = {"objectID": "42", "title": "A story", "points": 10, "num_comments": 5,
           "url": "https://example.org/story", "_highlightResult": "<img>"}
    post = {"objectID": "123", "title": "<img src=x>", "url": "javascript:alert(1)"}
    url = f.load("Load stories", {"hits": [hit, post, {**hit, "objectID": "bad/id"}]},
                 submit=f.button("Load stories"))
    assert url == "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=10"
    assert "_highlightResult" not in f.page.evaluate("JSON.stringify(saved)")
    f.restore()
    expect(f.root.get_by_text("A story")).to_have_attribute("href", hit["url"])
    expect(f.root.get_by_text("5 comments")).to_have_attribute("href", "https://news.ycombinator.com/item?id=42")
    expect(f.root.get_by_text("<img src=x>")).to_have_attribute("href", "https://news.ycombinator.com/item?id=123")
    expect(f.root.locator("img")).to_have_count(0)
    f.load("Refresh", {"hits": [None]})
    expect(f.message).to_contain_text("readable")
    expect(f.root).to_contain_text("A story")
    f.load("Refresh", "<html>Offline</html>")
    expect(f.message).to_contain_text("invalid JSON")
    expect(f.root).to_contain_text("A story")
    f.root.get_by_label("Hacker News feed").select_option("ask_hn")
    expect(f.root.locator("article")).to_have_count(0)
    assert "search_by_date?tags=ask_hn" in f.load("Load stories", {"hits": [hit] * 20})
    expect(f.root.locator("article")).to_have_count(10)
    f.load("Refresh", {"hits": []})
    expect(f.root.get_by_text("No stories found.")).to_be_visible()
    expect(f.root.locator("article")).to_have_count(0)


RSS = """<rss version="2.0"><channel><title>Example feed</title>
<item><title><![CDATA[<img src="https://tracker.test/">]]></title><link>/story</link>
<pubDate>Fri, 20 Mar 2026 10:11:12 GMT</pubDate></item>
<item><title>Text only</title><link>javascript:alert(1)</link></item>
</channel></rss>"""
ATOM = """<feed xmlns="http://www.w3.org/2005/Atom" xml:base="/blog/">
<title>Atom feed</title><entry><title>A post</title><updated>2026-01-01T12:00:00Z</updated>
<link rel="self" href="/wrong"/><link rel="alternate" href="post"/></entry></feed>"""


def check_rss(f):
    f.mount("rss")
    feed = f.root.get_by_label("Public RSS or Atom feed URL")
    for bad in ("http://example.com", "javascript:alert(1)", "file:///feed", "https://user:secret@example.org/",
                "https://localhost/feed", "https://127.0.0.1/x", "data:text/xml,abc"):
        feed.fill(bad)
        expect(f.button("Load feed")).to_be_disabled()
    feed.fill("https://example.org/feed.xml#top")
    expect(f.root).to_contain_text("example.org")
    assert not f.remote
    assert f.load("Load feed", RSS, submit=feed) == "https://example.org/feed.xml"
    expect(f.button("Refresh feed")).to_be_focused()
    f.restore()
    expect(f.root).to_contain_text("Example feed")
    expect(f.root.locator("img")).to_have_count(0)
    expect(f.root.locator("a")).to_have_attribute("href", "https://example.org/story")
    expect(f.root.locator("a")).to_have_attribute("rel", "noopener noreferrer")
    expect(f.root.locator("article time")).to_have_attribute("datetime", "2026-03-20T10:11:12.000Z")
    expect(f.root).to_contain_text("Text only")
    for bad in ("<rss>", "<html/>", '<!DOCTYPE rss SYSTEM "https://tracker.test/">' + RSS):
        f.load("Refresh feed", bad)
        expect(f.message).to_contain_text("RSS or Atom")
        expect(f.root).to_contain_text("Example feed")
    f.load("Refresh feed", "<rss><channel><title>" + "é" * (1024 * 1024) + "</title></channel></rss>")
    expect(f.message).to_contain_text("2 MB limit")
    expect(f.root).to_contain_text("Example feed")
    f.load("Refresh feed", RSS, cors=False)
    expect(f.message).to_contain_text("CORS")
    expect(f.root).to_contain_text("Example feed")
    feed.fill("https://example.org/atom.xml")
    expect(f.root.locator("a")).to_have_count(0)
    f.load("Load feed", ATOM)
    expect(f.root.locator("article time")).to_have_attribute("datetime", "2026-01-01T12:00:00.000Z")
    expect(f.root.locator("a")).to_have_attribute("href", "https://example.org/blog/post")
    assert f.page.evaluate("writes.length") == 2
    saved = f.page.evaluate("saved")
    saved["entries"][0]["url"] = "data:text/html,bad"
    saved["entries"][0]["published"] = {"date": "malformed"}
    f.mount("rss", saved)
    expect(f.root.locator("a")).to_have_count(0)
    expect(f.root.locator("article time")).to_have_count(0)
    expect(f.root).to_contain_text("A post")
    f.load("Refresh feed", "<rss><channel><title>No posts</title></channel></rss>")
    expect(f.root).to_contain_text("No entries in this feed")


def check_status(f):
    f.mount("status")
    expect(f.button("Load status")).to_be_disabled()
    service = f.root.get_by_label("Service", exact=True)
    service.select_option(label="GitHub")
    url = "https://www.githubstatus.com/api/v2/summary.json"
    expect(f.root).to_contain_text(url)
    assert not f.remote
    data = {"status": {"description": "Partial outage"},
            "incidents": [{"name": "Slow requests", "status": "investigating"}],
            "components": [{"name": "Search", "status": "degraded_performance"},
                           {"name": "Pages", "status": "operational"}]}
    assert f.load("Load status", data) == url
    f.restore()
    expect(f.root).to_contain_text("Slow requests")
    expect(f.root.locator(".overview")).to_have_attribute("data-state", "attention")
    expect(f.root).to_contain_text("Search · degraded performance")
    expect(f.root).not_to_contain_text("Pages")
    f.load("Refresh status", {"status": "invalid"})
    expect(f.message).to_contain_text("Statuspage")
    expect(f.root).to_contain_text("Partial outage")
    service.select_option("custom")
    custom = f.root.get_by_label("Public Statuspage URL")
    expect(f.root).not_to_contain_text("Partial outage")
    for bad in ("https://example.org/other", "https://user@example.org", "https://localhost", "file:///x",
                "https://status.example.org/?token=secret", "http://example.org/", "https://[::1]"):
        custom.fill(bad)
        expect(f.button("Load status")).to_be_disabled()
    url = "https://status.example.com/api/v2/summary.json"
    custom.fill(url)
    assert f.load("Load status", {"status": {"description": "Operational", "indicator": "none"}},
                  submit=custom) == url
    expect(f.button("Refresh status")).to_be_focused()
    f.restore()
    expect(custom).to_have_value("https://status.example.com")
    expect(f.root).to_contain_text("Operational")
    expect(f.root.locator(".overview")).to_have_attribute("data-state", "healthy")
    f.load("Refresh status", {"status": {"description": "Waiting for update"}})
    expect(f.root.locator(".overview")).to_have_attribute("data-state", "unknown")


RATE = {"base": "USD", "quote": "EUR", "rate": 0.8, "date": "2025-03-01"}


def check_currency(f):
    f.mount("currency")
    amount = f.root.get_by_label("Amount")
    amount.fill("100.5")
    amount.press("Enter")
    expect(f.root).to_contain_text("api.frankfurter.dev")
    assert not f.remote
    assert f.load("Load rate", RATE, submit=f.button("Load rate")) == "https://api.frankfurter.dev/v2/rate/USD/EUR"
    result = f.root.locator("output")
    expect(result).to_have_text("EUR 80.40")
    expect(f.root.locator(".source time")).to_have_attribute("datetime", RATE["date"])
    assert "100.5" not in f.page.evaluate("JSON.stringify(saved)")
    f.restore()
    expect(result).to_have_text("EUR 0.80")
    amount.fill("-1")
    expect(amount).to_have_attribute("aria-invalid", "true")
    expect(result).to_contain_text("zero or more")
    amount.fill("8")
    expect(amount).to_have_attribute("aria-invalid", "false")
    f.button("Swap currencies").click()
    expect(result).to_have_text("USD 10.00")
    f.root.get_by_label("To currency").select_option("EUR")
    expect(f.button("Load rate")).to_be_disabled()
    expect(f.root.locator(".source time")).to_have_count(0)
    expect(result).to_have_text("EUR 8.00")
    assert len(f.remote) == 1
    f.restore()
    for invalid in ({"base": "GBP"}, {"rate": 0}, {"rate": "2"}, {"date": "2025-02-31"}):
        f.load("Refresh rate", {**RATE, **invalid})
        expect(f.message).to_contain_text("invalid rate")
        expect(result).to_have_text("EUR 0.80")
    f.page.evaluate("canSave = false")
    f.load("Refresh rate", {**RATE, "rate": 0.9})
    expect(f.message).to_contain_text("Saving failed")
    expect(result).to_have_text("EUR 0.90")
    f.restore()
    expect(result).to_have_text("EUR 0.80")


def configure(f, name):
    if name == "github":
        f.root.locator("input").fill("example")
    if name == "status":
        f.root.locator("select").select_option(label="Discord")
    if name == "rss":
        f.root.locator("input").fill("https://example.org/feed")


def check_refresh_states(f):
    """A failed save or refresh never labels a temporary result as saved."""
    for name, load, refresh, data, provider in (
        ("github", "Load", "Refresh", [{"type": "PushEvent", "repo": {"name": "example/app"}}], "api.github.com"),
        ("hackernews", "Load stories", "Refresh", {"hits": [{"objectID": "1", "title": "News"}]}, "hn.algolia.com"),
        ("rss", "Load feed", "Refresh feed", ATOM, "example.org"),
        ("status", "Load status", "Refresh status", {"status": {"description": "Operational"}}, "discordstatus.com"),
        ("currency", "Load rate", "Refresh rate", RATE, "api.frankfurter.dev"),
    ):
        f.mount(name)
        configure(f, name)
        f.page.evaluate("canSave = false")
        f.load(load, data)
        source = f.root.locator(".source")
        expect(source).to_contain_text(provider)
        expect(source).to_contain_text("This tab")
        expect(f.message).to_contain_text("Saving failed")
        content = f.root.locator(".results, output")
        previous = content.inner_text()
        assert previous
        writes = f.page.evaluate("writes.length")
        f.load(refresh, {}, status=503)
        expect(f.message).to_contain_text("503")
        expect(source).to_contain_text("This tab")
        assert content.inner_text() == previous
        assert f.page.evaluate("writes.length") == writes
        f.page.evaluate("canSave = true")
        f.load(refresh, data)
        expect(f.message).to_be_empty()
        expect(source).to_contain_text("Cached")
        expect(source.locator("time")).to_be_visible()
        f.restore()
        expect(source).to_contain_text(provider)
        expect(source).to_contain_text("Cached")
        expect(f.button(refresh)).to_be_enabled()
        assert content.inner_text() == previous


def check_abort(f):
    for name, label, data in (
        ("currency", "Load rate", RATE),
        ("hackernews", "Load stories", {"hits": []}),
        ("github", "Load", []),
        ("rss", "Load feed", RSS),
        ("status", "Load status", {"status": {"description": "Operational"}}),
    ):
        f.mount(name, {"time": {}, "entries": [None], "user": {}, "base": ["EUR"], "feed": {}})
        configure(f, name)
        f.page.evaluate("body => window.hold = body", data if isinstance(data, str) else json.dumps(data))
        f.button(label).click()
        expect(f.button(label)).to_have_attribute("aria-busy", "true")
        expect(f.button(label)).to_be_disabled()
        count = f.page.evaluate("calls.length")
        f.button(label).press("Enter")
        assert f.page.evaluate("calls.length") == count
        before = f.root.inner_text()
        assert f.page.evaluate("() => { unmount(); finish(); return calls.at(-1).signal.aborted; }")
        assert f.root.inner_text() == before
        assert f.page.evaluate("writes.length") == 0
    assert not f.remote


def check_host(f):
    """Mount through the real dashboard in narrow and wide cards with separate storage."""
    f.page.evaluate("""async ([widgets, rate]) => {
        await import('/dashboard/host.js');
        const { DATA } = await import('/dashboard/catalog.js');
        localStorage.setItem(DATA + 'second', JSON.stringify(rate));
        for (const type of [...widgets, 'currency']) {
            const card = document.createElement('mynt-widget');
            card.dataset.type = type;
            card.dataset.id = document.querySelector('[data-type="' + type + '"]') ? 'second' : type;
            card.style.cssText = 'width:230px;height:225px;font:16px/1.5 sans-serif;' +
                '--ink:#1b3041;--surface:white;--accent:#3569b2;--soft:#e7f0ff;--line:#ccd4de';
            document.body.append(card);
        }
    }""", [WIDGETS, RATE])
    cards = f.page.locator("mynt-widget")
    expect(cards.locator("button").first).to_be_visible()
    expect(f.page.locator('mynt-widget[aria-busy="true"]')).to_have_count(0)
    expect(cards.locator("button")).to_have_count(len(WIDGETS) + 3)
    expect(cards.locator("output").first).to_be_empty()
    expect(cards.locator("output").last).to_have_text("EUR 0.80")
    for width, height in ((230, 225), (232, 250), (600, 250)):
        overflow = cards.evaluate_all("""(cards, [width, height]) => cards.filter(card => {
            card.style.width = width + 'px';
            card.style.height = height + 'px';
            const controls = card.shadowRoot.querySelectorAll('button, input, select, output');
            const amount = card.shadowRoot.querySelector('.amount > span');
            return card.scrollWidth > card.clientWidth ||
                (width === 232 && card.scrollHeight > height) ||
                (amount && amount.offsetHeight > parseFloat(getComputedStyle(amount).lineHeight) + 1) ||
                [...controls].some(control => control.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom);
        }).map(card => [card.dataset.id, card.scrollWidth, card.scrollHeight])""", [width, height])
        assert not overflow, overflow
    assert not f.remote and not f.page.evaluate("calls.length")


def check_responsive(f):
    """Exercise restored, long, mixed-direction content using the actual host and localized controls."""
    f.page.evaluate("""async rate => {
        document.documentElement.dir = 'rtl';
        document.documentElement.lang = 'ar-SA';
        await import('/dashboard/host.js');
        const { DATA } = await import('/dashboard/catalog.js');
        const title = 'أخبار ' + 'LongWord'.repeat(28);
        const time = Date.now();
        const data = {
            github: {user: 'example', view: 'issues',
                cache: {issues: {time, rows: [{title, repo: 'example/project', number: 5}]}}},
            hackernews: {feed: 'front_page', time, hits: [{title, objectID: '1', points: 123456, num_comments: 4567}]},
            rss: {source: 'https://example.org/feed', time, title, entries: [{title, url: '/entry'}]},
            status: {origin: 'https://discordstatus.com', time,
                data: {status: {description: title}, incidents: [{name: title, status: 'investigating'}]}},
            currency: rate,
        };
        for (const [type, value] of Object.entries(data)) {
            localStorage.setItem(DATA + type, JSON.stringify(value));
            const card = document.createElement('mynt-widget');
            card.dataset.type = card.dataset.id = type;
            card.style.cssText = 'width:232px;height:250px;font:16px/1.5 sans-serif;color-scheme:dark;' +
                '--ink:#eee8ff;--surface:#2a273a;--soft:#38334c;--accent:#bdacff;--line:#554e6b';
            document.body.append(card);
        }
    }""", RATE)
    cards = f.page.locator("mynt-widget")
    expect(cards.locator(".source")).to_have_count(len(WIDGETS))
    expect(f.page.locator('mynt-widget[aria-busy="true"]')).to_have_count(0)
    expect(cards.locator("img, iframe, script")).to_have_count(0)
    expect(cards.locator('a:not([rel="noopener noreferrer"][target="_blank"])')).to_have_count(0)
    for width in (180, 232, 360, 600):
        issues = cards.evaluate_all("""(cards, width) => cards.filter(card => {
            card.style.width = width + 'px';
            const shadow = card.shadowRoot;
            const controls = shadow.querySelectorAll('button, select, input');
            return getComputedStyle(card).direction !== 'rtl' || !shadow.querySelector('svg[aria-hidden=true]') ||
                !shadow.querySelector('.source') || card.scrollWidth > card.clientWidth ||
                [...controls].some(element => !element.hidden && (element.offsetHeight < 32 ||
                    (width >= 232 && element.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom)));
        }).map(card => [card.dataset.id, width, card.scrollWidth, card.clientWidth])""", width)
        assert not issues, issues
    assert not f.remote and not f.page.evaluate("calls.length")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=["chromium", "firefox", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        for engine in (playwright.chromium, playwright.firefox):
            if args.browser not in ("both", engine.name):
                continue
            browser = engine.launch()
            try:
                for check in (check_github, check_hackernews, check_rss, check_status, check_currency,
                              check_refresh_states, check_abort, check_host, check_responsive):
                    fixture = Fixture(browser)
                    check(fixture)
                    fixture.finish()
                    print(f"{engine.name} {check.__name__} passed", flush=True)
            finally:
                browser.close()
