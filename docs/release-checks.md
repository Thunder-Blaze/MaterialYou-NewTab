# Local release checks

These checks compare the `3.3.1209` baseline at `b036d6a` with the current checkout and its locally built packages. Run them from the repository root with local dependencies already installed. The checks never fetch a revision, start a web server, use an existing browser profile or submit a package.

## Run offline

Use Git, Python 3.10 or later and Playwright with its Chromium and Firefox binaries. The package check also needs Node.js and the locked development dependencies described in [the build guide](build.md). The local verification environment used Python 3.15.2, Playwright 1.65.2 and Node.js 24.6.0.

```sh
git rev-parse --verify "b036d6a^{commit}"
python -B tests/upgrade.py
python -B tests/upgrade_packages.py
```

The first command should print `b036d6a1786a0cb1027fe92b93ab47dc79016d3e`. Both scripts use `git archive` to extract that exact commit into a temporary directory. The checkout and its `dist/` directory stay in place. A shallow clone without that object cannot run the comparison offline.

Use `python -B tests/upgrade.py --browser chromium` or `--browser firefox` to isolate an engine. Require a zero exit code from each script. A missing local resource, uncaught page exception, failed assertion or browser timeout fails the run.

## What the checks exercise

On a fresh profile, check that Classic shows Today, Focus timer and Quick notes below the clock and search. Test **Settings → Classic widgets** with zero, three and five cards. Open and close a note with the keyboard, start the timer and verify a second tab sees it. Import [Everyday tools](packs/everyday-tools.skylight.json) with the network offline. All six cards should work without granting provider access.

| Check | Expected result |
| --- | --- |
| [Source upgrade](../tests/upgrade.py) | Chromium and Firefox load the archived page, save data with the old controls, reload it, close the tab, then open the checkout at the same HTTPS origin in the same context. Classic stays active. |
| Fresh profile | A separate empty context follows the browser’s French locale and starts in Classic with the built-in waterfall. It has no previous tasks, dashboard, custom theme, uploaded wallpaper or shortcuts. A new task can be completed from a dashboard and survives a reload in Classic. |
| [Chromium package](../tests/upgrade_packages.py) | The browser loads the old unpacked extension. The test swaps in the new ZIP contents at the same path, reloads the extension and restarts the same disposable profile. The extension ID stays stable, the background worker starts and `chrome://newtab/` resolves to its own `index.html`. A separate profile checks first installation. |
| Firefox package | Firefox repeats the upgrade and fresh-profile checks against the extracted Firefox ZIP on the synthetic HTTPS origin. The archive must carry the Firefox manifest as `manifest.json`. |
| [Optional Firefox add-on](../tests/upgrade_firefox.py) | Firefox installs the archived add-on, replaces it with the new temporary add-on and opens real new tabs. Another disposable profile tests first installation. |

The upgrade compares the raw task IDs, titles, pins and completion states before and after the legacy date migration. A moving test clock keeps both versions on the same day. The test also checks all six generated theme colors, dark mode, custom text, an uploaded shortcut icon and link, the uploaded wallpaper’s IndexedDB bytes and metadata, hidden weather, the manually selected French locale on an English browser, and the saved search engine. Submitting a synthetic query must produce the expected DuckDuckGo URL, including spaces, accents, an ampersand and a literal plus sign.

The HTTPS and unpacked Chromium checks create a Productivity dashboard, complete a task in Today, save a note, reload the dashboard and switch back to Classic. The task change must appear in the existing list. The upgrade checks the original settings again after switching back.

## Chromium update notification

The package test enables Developer mode in the disposable profile and uses the extension’s **Reload** button on `chrome://extensions/`. This exercises the real `runtime.onInstalled` listener. Replacing files between command-line launches alone did not trigger that listener’s update behavior in the tested Chromium build.

The `3.3.1209` → `3.4.0` update must open exactly one packaged `docs/whats-new.html` tab. The first release heading must match the running manifest version and carry the current marker. Reloading the same version, restarting the browser and installing in a clean profile must leave that page closed.

## Optional native Firefox install

Use a local copy of `web-ext` with its installed dependencies. The check uses the Firefox client from `web-ext` 10.10.0 and the DevTools protocol in Playwright Firefox 159. Pass the package directory containing `lib/firefox/remote.js`. The default is `node_modules/web-ext` in the project.

```sh
python -B tests/upgrade_firefox.py --web-ext node_modules/web-ext
```

If you have the package installed elsewhere, substitute its directory. The script uses the specified local package directly. It never runs `npx` or downloads a dependency.

The [Firefox driver](../tests/upgrade_firefox.mjs) connects to the disposable browser on a temporary loopback port. Firefox must report a temporary WebExtension with the expected Gecko ID and no manifest warnings. The driver asks the extension to create a tab without passing a URL, then uses the Firefox inspector to check the actual override and dashboard button. The upgrade must keep its `moz-extension://` origin, the old profile’s English setting and its selected dark mode. A separate fresh install must resolve French from the browser and start in light mode.

The test reads `data_collection_permissions` from Firefox’s runtime manifest. It expects `required` to contain only `none` and the optional entries to be `locationInfo`, `searchTerms` and `browsingActivity`. The archived tab must lack the new consent buttons. The upgraded and fresh tabs must include **Online features**. A fresh profile must have no data grants and must show **Enable online weather**. The test leaves the permissions unchanged.

## Isolation and release boundaries

Playwright serves files from `https://mynt.test` locally. The HTTPS harness intercepts HTTP and HTTPS, supplies synthetic weather and search responses, aborts other remote requests and closes WebSockets. The native Firefox check aborts HTTP and HTTPS requests and uses loopback only for browser control. A local proxy setting of `127.0.0.1:9` prevents direct fallback traffic. The package build uses the installed Vite executable with a temporary output directory. No account, API key, signing credentials or live search is needed.

The notification check covers Chromium’s developer reload. Firefox’s temporary add-on replacement checks profile compatibility and the new-tab override. Neither path verifies signed-store delivery. Follow [the browser verification guide](../tests/README.md) for live browser themes, optional permissions and physical keyboard checks.
