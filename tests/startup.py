"""Compare offline page startup to an available Git commit, without changing the checkout."""
import argparse
from collections import defaultdict
from io import BytesIO
from math import ceil
from pathlib import Path
from statistics import median
from subprocess import check_output
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
INIT = """
    localStorage.setItem("hideWeatherVisible", "true");
    localStorage.setItem("selectedLanguage", "en");
    window.addEventListener("DOMContentLoaded", () => {
        requestAnimationFrame(function checkFrame() {
            const input = document.getElementById("searchQ");
            if (!input?.getClientRects().length || input.disabled ||
                getComputedStyle(document.getElementById("LoadingScreen")).display !== "none") {
                requestAnimationFrame(checkFrame);
                return;
            }
            window.testSearchFrame = performance.now();
        });
    });
"""


def time_pair(browser, directory):
    directory = directory.resolve()
    # A file: origin can block ES modules. Route both builds through the same
    # synthetic secure origin and refuse all other requests.
    def route_asset(route):
        url = urlsplit(route.request.url)
        if url.hostname != "mynt.test":
            return route.abort()
        path = (directory / unquote(url.path.lstrip("/"))).resolve()
        if path.is_relative_to(directory) and path.is_file():
            return route.fulfill(path=path)
        return route.fulfill(status=404)

    context = browser.new_context(viewport={"width": 1280, "height": 800})
    try:
        page = context.new_page()
        page.route("**/*", route_asset)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.add_init_script(INIT)
        response = page.goto("https://mynt.test/index.html", wait_until="domcontentloaded")
        assert response.ok, directory
        for kind in ("fresh", "reload"):
            if kind == "reload":
                page.reload(wait_until="domcontentloaded")
            page.wait_for_function("!!window.testSearchFrame", timeout=8000)
            assert not errors, errors
            if (directory / "dashboard/main.js").exists():
                # Check readiness without opening Settings and loading the editor.
                assert page.locator("#menuButton").is_visible()
                assert page.locator("#openBoards:not([hidden])").count() == 1
            yield kind, page.evaluate("window.testSearchFrame")
    finally:
        context.close()


def compare(browser, base, count, packages=False):
    results = defaultdict(list)
    variant = ("package", ROOT / "dist" / browser.browser_type.name) if packages else ("working", ROOT)
    if not (variant[1] / "index.html").is_file():
        raise FileNotFoundError("Build the browser packages with npm run build first.")
    variants = [("upstream", base), variant]
    for i in range(count + 1):
        for name, directory in variants:
            for kind, value in time_pair(browser, directory):
                if i:  # Discard one warm-up pair per variant.
                    results[kind, name].append(value)
        variants.reverse()
    for (kind, name), values in sorted(results.items()):
        p95 = sorted(values)[ceil(0.95 * len(values)) - 1]
        print(browser.browser_type.name, browser.version, kind, name,
              f"n={count} median={median(values):.1f}ms p95={p95:.1f}ms", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="b036d6a1786a0cb1027fe92b93ab47dc79016d3e")
    parser.add_argument("--runs", type=int, default=30)
    parser.add_argument("--packages",action="store_true",help="Use the corresponding dist folder for each engine")
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    with TemporaryDirectory(prefix="mynt-baseline-") as temp, sync_playwright() as pw:
        commit = check_output(["git", "rev-parse", "--verify", "--end-of-options",
                               args.base + "^{commit}"], cwd=ROOT, text=True).strip()
        assets = ["index.html", "style.css", "scripts", "locales", "fonts", "favicon", "images",
                  "svgs", "dashboard", "widgets"]
        present = check_output(["git","ls-tree","--name-only",commit,"--",*assets], cwd=ROOT, text=True).splitlines()
        archive = check_output(["git", "archive", "--format=zip", commit, *present], cwd=ROOT)
        with ZipFile(BytesIO(archive)) as files:
            files.extractall(temp)
        for engine in (pw.chromium, pw.firefox):
            browser = engine.launch()
            try:
                compare(browser, Path(temp), args.runs,args.packages)
            finally:
                browser.close()
