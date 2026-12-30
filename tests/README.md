# Verification guide

The extension still loads directly from this checkout. These tools are for contributors. They add no JavaScript libraries to the new tab.

## Fast checks

Run from the repository root with a current Node LTS. The suite uses the built-in test runner.

```sh
node --test tests/extension.test.mjs
git -c core.whitespace=cr-at-eol diff --check
```

This checks both manifests, command parity and Chromium's default shortcut limit, asset paths, unique HTML IDs, classic script syntax, locale metadata, the new strings, the data-only locale parser and round trips of all bundled locale files.

For the full [build and type checks](../docs/build.md), run `npm ci` followed by `npm run check`. The Vitest suites validate dashboard state, closed pack schemas, local module imports, calendar parsing, both browser ZIPs and reproducible output. The Git whitespace command accounts for the existing CRLF files.

## Browser checks

Use Python 3.10 or later and Playwright in a development environment. The tested version was 1.65.2. Installing the browser binaries requires a download. The tests themselves route requests locally. Run `npm run check` first to populate the browser packages and hosted demo. See the [release checks](../docs/release-checks.md) for the Git history requirement and separate native Firefox profile test.

```sh
python -m pip install playwright==1.65.2
python -m playwright install chromium firefox
npm run test:browser
```

Use `--browser chromium` or `--browser firefox` with `browser_smoke.py` to run a single engine. Each scenario starts in an isolated context. The tests serve files through Playwright's request handler with a synthetic HTTPS origin so Web Crypto and IndexedDB work. Remote responses are mocked or blocked. The Firefox theme API is a stand-in. No personal browser profile, live GPS, service credentials or real search terms are required.

The suite exercises palette editing and cancel, first-paint restoration, malformed settings, system and manual languages, RTL, Firefox color matching, protected forecast reuse and invalidation, GPS denial, blocked storage, backup filtering, failed-restore rollback, a wallpaper round trip, reduced motion, proxy retry and the local icon fallback.

The [suite runner](run_browser.py) accepts one or more suite names, for example `python tests/run_browser.py dashboard studio custom community`. The [dashboard tests](dashboard.py) exercise Classic, preset previews, editor undo, hide and restore, the complete catalog, keyboard and pointer interaction, concurrent edits, protected note data, album recovery, local calendars and the sample JSON pack. The [calendar exchange tests](calendar_export.py) cover iCalendar downloads and reimport. The [demo check](demo.py) mounts the web build at a nested URL without extension APIs. The feature-specific checks use synthetic provider replies and mock device APIs when needed. Verify live integrations separately before release.

Run `python tests/run_browser.py classic_widgets creative_widgets time_tools wellness` to check the compact Classic row and six new offline cards. These suites cover lazy loading, keyboard focus, tab synchronization, local midnight, time zone transitions, pen and keyboard strokes, PNG export, clipboard behavior, storage failures and narrow cards.

Run `python tests/showcase.py` to refresh the product screenshots using the bundled app, a fixed clock and example data in a temporary profile. It captures desktop and phone views, the Settings chooser, Studio, Productivity and the imported Everyday tools layout. This updates the images in `docs/` and is excluded from the regression suite.

The [Chromium extension check](chromium_extension.py) copies the runtime files into a temporary directory and loads them in a fresh profile. It opens `chrome://newtab/`, verifies a saved palette and language, checks command registration and follows the packaged feedback links. It sends the wallpaper command's message through the service worker and verifies that only the active tab fetches and displays the test image. It mounts widgets under the extension security policy and checks layout updates in a second tab. The physical key binding still needs the manual check below.

## Startup comparison

```sh
python tests/startup.py --runs 30
python tests/startup.py --packages --runs 60
```

The default comparison is the integration base `b036d6a`. Supply `--base <commit>` for another locally available Git revision with the same asset directories. The script reads a Git archive into a temporary directory. It does not check out a different revision or change the working tree. The second command compares the same base to the current `dist/chromium` and `dist/firefox` files. Rebuild first to pick up changes.

Each engine uses a running headless browser at 1280 × 800 with English, Classic and weather hidden. Both variants load local assets from a synthetic HTTPS origin with all external requests blocked. Earlier file-URL timings predate ES modules and are not directly comparable. The two versions alternate order. After one discarded pair, each run measures a fresh browser context and its reload. The metric is elapsed navigation time at the first animation-frame callback after DOMContentLoaded when the search input has a box, is enabled, and the loading screen is hidden. The script reports median and nearest-rank p95. It does not measure a full browser launch, real network behavior, or the time to paint a particular pixel. Keep other machine load similar. Compare repeated runs within each engine.

## Extension and release checks

1. Load the checkout as an unpacked Chromium extension in a disposable profile. Open a new tab, check that it uses this extension, and inspect the service worker for startup errors. Confirm there are four default shortcuts and a configurable random-wallpaper command in `chrome://extensions/shortcuts`.
2. In a disposable copy for Firefox, use [the Firefox manifest](../manifest(firefox).json) as the root manifest. Keep the Gecko ID, metadata folders, assets and background script. Run `web-ext lint` against that directory, then use `about:debugging` to install it temporarily. Test a built-in theme and an installed theme that provides a frame color.
3. With two new tabs open, change the wallpaper by keyboard. Only the active tab should react. A failed download should keep the current image. Verify repeated commands, the confirmation button, dark mode, clear, and reduced motion.
4. Deny optional permissions. Search, manual shortcuts and settings should remain usable. Test enabled and disabled proxy settings with controlled endpoints and check that disabling suggestions cancels pending work.
5. Open [the workbench](../tools/translationTool.html) and [the feedback page](../docs/feedback.html) offline. Test importing a locale, editing a draft, refreshing, downloading and reopening the exported file. Check keyboard navigation and the [old workbench URL](../tools/languagesAnalysis.html).
6. Before publishing, check update behavior using a previous-version profile, both store declarations and versioned release notes. Do not include local test profiles, source-control data, credentials or test fixtures in store archives.
