"""Check an unpacked Chromium update and Firefox's packaged files without a store."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from upgrade import (
    PROXY, ROOT, TEST_DAY, Site, archive_base, check_fresh, check_https, check_upgrade, classic, old_profile,
)


def build_packages(folder):
    out = folder / "packages"
    subprocess.run([
        "node", "node_modules/vite/bin/vite.js", "build", "--configLoader", "native",
        "--outDir", str(out), "--logLevel", "error",
    ], cwd=ROOT, check=True)
    for engine, manifest in [("chromium", "manifest.json"), ("firefox", "manifest(firefox).json")]:
        with ZipFile(out / f"{engine}.zip") as package:
            assert package.read("manifest.json") == (ROOT / manifest).read_bytes()
            package.extractall(folder / engine)


def chromium_profile(chromium, extension, profile, locale):
    return chromium.launch_persistent_context(
        str(profile), channel="chromium", headless=True, proxy=PROXY, locale=locale, timezone_id="UTC",
        args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}",
              "--disable-background-networking", "--disable-component-update", "--no-first-run"],
    )


def new_tab(context, extension):
    worker = context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker")
    assert worker.url.endswith("/scripts/background.js")
    page = context.new_page()
    page.clock.install(time=TEST_DAY)
    page.goto("chrome://newtab/")
    expect(page.locator("#searchQ")).to_be_visible()
    assert page.url == worker.url.removesuffix("scripts/background.js") + "index.html"
    manifest = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))
    assert page.evaluate("chrome.runtime.getManifest().version") == manifest["version"]
    return page


def release_tabs(context):
    return [page for page in context.pages if page.url.endswith("/docs/whats-new.html")]


def reload_extension(context, extension, folder, identity):
    manager = context.new_page()
    manager.goto("chrome://extensions/")
    developer_mode = manager.locator("extensions-toolbar #devMode")
    if developer_mode.get_attribute("aria-checked") != "true":
        developer_mode.click()
    reload_button = manager.locator(f"extensions-item#{identity} #dev-reload-button")
    expect(reload_button).to_be_visible()

    # The ID depends on the absolute path. Swap only these disposable directories,
    # leaving no files from the previous version to mask an incomplete package.
    package = folder / "chromium"
    if extension.resolve().parent != folder or package.resolve().parent != folder:
        raise ValueError("Both staging directories must be inside the temporary directory")
    extension.rename(folder / "previous")
    package.rename(extension)
    version = json.loads((extension / "manifest.json").read_text(encoding="utf-8"))["version"]

    # Starting a new command-line session alone may not dispatch onInstalled.
    # Use Chromium's actual developer reload for the changed and unchanged version.
    with context.expect_page() as opened, context.expect_event("serviceworker") as updated:
        reload_button.click()
    assert updated.value.evaluate("chrome.runtime.getManifest().version") == version
    news = opened.value
    expect(news).to_have_url(f"chrome-extension://{identity}/docs/whats-new.html")
    expect(news.locator("h2.version").first).to_have_text(f"v{version} CURRENT")
    assert release_tabs(context) == [news]
    news.close()
    with context.expect_event("serviceworker") as restarted:
        reload_button.click()
    assert restarted.value.evaluate("chrome.runtime.getManifest().version") == version
    tab = context.new_page()
    tab.goto("chrome://newtab/")
    classic(tab)
    assert tab.evaluate("chrome.runtime.id") == identity
    assert not release_tabs(context), "Same-version reload reopened What's New"
    print(f"Chromium update to {version} opened What's New once", flush=True)


def check_chromium(chromium, folder, extension):
    profile = folder / "profile"
    with chromium_profile(chromium, extension, profile, "en-US") as context:
        site = Site(context, extension)
        page = new_tab(context, extension)
        identity = page.evaluate("chrome.runtime.id")
        saved = old_profile(page, extension)
        assert not release_tabs(context), "The baseline opened What's New on install"
        page.close()
        reload_extension(context, extension, folder, identity)
        site.check()

    with chromium_profile(chromium, extension, profile, "en-US") as context:
        site = Site(context, extension)
        page = new_tab(context, extension)
        assert page.evaluate("chrome.runtime.id") == identity
        assert page.evaluate("chrome.runtime.getManifest().name") == "Skylight"
        check_upgrade(page, saved)
        assert not release_tabs(context), "Restart reopened What's New"
        site.check()
        print("Chromium unpacked extension upgrade passed", flush=True)

    with chromium_profile(chromium, extension, folder / "fresh", "fr-FR") as context:
        site = Site(context, extension)
        page = new_tab(context, extension)
        assert page.evaluate("chrome.runtime.getManifest().name") == "Skylight"
        check_fresh(page)
        assert not release_tabs(context), "Fresh installation opened What's New"
        site.check()
        print("Chromium unpacked extension fresh install passed", flush=True)


def main():
    with TemporaryDirectory(prefix="mynt-packages-") as temp, sync_playwright() as playwright:
        folder = Path(temp).resolve()
        baseline = archive_base(folder)
        build_packages(folder)
        print("Firefox package over synthetic HTTPS", flush=True)
        with playwright.firefox.launch(proxy=PROXY) as firefox:
            check_https(firefox, baseline, folder / "firefox")
        check_chromium(playwright.chromium, folder, baseline)


if __name__ == "__main__":
    main()
