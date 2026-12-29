# Material You NewTab roadmap

## Implementation status

The local **3.4.0** build includes 36 card types, a [visual creator](studio.md), ten [curated packs](community.md) and the [developer kit](widget-development.md). Classic starts with three compact widgets. Management controls stay in Settings. Start with the [dashboard guide](dashboard.md) or import the [Everyday tools sample](packs/everyday-tools.mynt.json).

| Milestone | Implemented locally | How to verify |
| --- | --- | --- |
| Release preparation | Reproducible Chromium, Firefox and hosted demo builds, private export controls, 3.4.0 release notes | [Build](build.md), [upgrades](release-checks.md), [backups](backup.md) |
| Foundation | Typed API, validated versioned layouts, independent storage, lazy module loading, error recovery and cancellation | [Catalog tests](../tests/dashboard.test.ts), [host tests](../tests/dashboard.py) |
| Widget migration | Shared task and forecast controllers, standalone clock, search and saved link cards, compatibility with Classic | [Productivity](../tests/productivity_widgets.py), [weather](../tests/time_weather.py), [native cards](../tests/native_cards.py) |
| Editor | Switchable layouts, keyboard and pointer editing, undo, reset, responsive cards, theme and wallpaper collections | [Editor](../tests/dashboard.py), [appearance](../tests/appearance.py), [settings](../tests/settings.py) |
| Classic | Optional summaries, one-click timer, shared tasks, on-demand cards and per-profile visibility | [Classic checks](../tests/classic_widgets.py) |
| Productivity and utilities | Notes, agenda, weekly dates, timers, habits, Kanban, local tools and media | [Widget guide](dashboard.md#available-cards), [browser runner](../tests/run_browser.py) |
| Offline tools | Sketchpad, Color palette, Meeting planner, Stopwatch, Breathing and Water tracker | [Creative tools](../tests/creative_widgets.py), [time tools](../tests/time_tools.py), [daily routines](../tests/wellness.py) |
| Gallery and integrations | Search, favorites, pack preview and installation, explicit online refresh, local music and calendar import | [Community checks](../tests/community.py), [provider checks](../tests/integrations.py) |
| Community development | Visual design, drafts, remix, direct link and file sharing, CLI validation, scaffolding and isolated preview | [Studio checks](../tests/studio.py), [kit checks](../tests/widgetkit.py) |

Widget modules ship inside the extension and load when mounted. Downloaded packs describe layouts, reading collections and validated blocks. The widget API uses Web Components, Shadow DOM, native modules and incremental TypeScript checks. Vite preserves direct loading of the checkout.

### Release boundaries

The library uses local storage and file or URL sharing. A hosted submission service with accounts and moderation would require a hosting decision and moderation process. Separate future work includes recurring calendar imports, account sync and translations for remaining explanatory text. Live provider availability, assistive technology testing with users, signing and store publication remain external checks.

Firefox declares location, search terms and browsing activity as optional data permissions. The browser controls weather transmission, typed suggestions and remote icons separately. Before store submission, compare the listing with the [privacy policy](../privacy-policy.html) and [Mozilla’s data permission guidance](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).

### Classic startup in 3.4.0

The release build combines 33 local language files into a single catalog. Only languages used by the page are decoded. The no-build checkout keeps individual language files so contributors can edit them directly. Both paths defer the catalog scripts until after HTML parsing.

The [startup benchmark](../tests/startup.py) compared the packages containing the compact Classic row and all 36 gallery cards with upstream `b036d6a`. It alternated 60 pairs of fresh contexts and reloads per engine after a warm-up. The metric is the first usable search frame in milliseconds. The harness uses an already running browser at 1280 × 800 with English selected, weather hidden and remote traffic blocked. The measurement excludes browser launch, live provider latency and opening a full widget.

| Browser and navigation | Upstream median | Package median | Upstream p95 | Package p95 |
| --- | ---: | ---: | ---: | ---: |
| Chromium 159 fresh | 143.8 | 117.3 | 167.2 | 131.3 |
| Chromium 159 reload | 115.0 | 91.9 | 126.9 | 100.0 |
| Firefox 159 fresh | 190.0 | 191.0 | 231.0 | 227.0 |
| Firefox 159 reload | 155.5 | 145.0 | 209.0 | 183.0 |

Classic reads the compact summaries locally. Opening a card loads the widget host, catalog and selected card. The board editor remains deferred until needed. Timing varies with machine load, so compare variants inside a run. Reproduce with `npm run build` and `python tests/startup.py --packages --runs 60`.

### Classic startup during the first dashboard build

The [updated benchmark](../tests/startup.py) serves local files on a synthetic HTTPS origin in both builds so browser module rules apply. External requests are blocked. It measures a usable search field on Classic. It does not measure a populated dashboard, an installed extension or live services.

The initial 30 pairs loaded the editor and gallery at startup. Firefox fresh-tab medians were 193.5 ms upstream and 224 ms in the fork. The editor now loads when opened or when a saved dashboard needs it. The following repeat alternated 60 fresh contexts and 60 reloads per build and browser, comparing the checkout with `b036d6a`.

| Browser and navigation | Upstream median | Fork median | Upstream p95 | Fork p95 |
| --- | ---: | ---: | ---: | ---: |
| Chromium 159 fresh | 149.1 ms | 155.1 ms | 196.1 ms | 181.1 ms |
| Chromium 159 reload | 123.1 ms | 123.4 ms | 154.4 ms | 164.7 ms |
| Firefox 159 fresh | 181.5 ms | 184.5 ms | 291 ms | 262 ms |
| Firefox 159 reload | 155 ms | 154.5 ms | 226 ms | 251 ms |

The median gaps narrowed. Firefox reload p95 was 25 ms higher in the repeat and only 3 ms higher in the first run. Recheck the slowest reloads in a packaged profile before release. The earlier measurements below used file URLs, so compare changes within each run.

## Original research and priorities

The original recommendation was to build an optional Today panel first, preserve search and follow with reversible layouts and an hourly weather view that reuses the existing request.

**Keep the page in HTML, CSS and JavaScript.** Start checking the riskiest data flows with TypeScript now. Decide on compiled modules after measuring the first migration. Leave React and Bun out of the initial change.

This proposal follows the [branch integration](branch-audit.md) based on [upstream `b036d6a`](https://github.com/prem-k-r/MaterialYouNewTab/tree/b036d6a1786a0cb1027fe92b93ab47dc79016d3e). The inventory and research below reflect 26 December 2026 UTC and predate the dashboard implementation.

## What people asked for

| Need | Evidence | Product decision |
| --- | --- | --- |
| See tasks without a click | [Issue #30](https://github.com/prem-k-r/MaterialYouNewTab/issues/30), [discussion #130](https://github.com/prem-k-r/MaterialYouNewTab/discussions/130) and [discussion #146](https://github.com/prem-k-r/MaterialYouNewTab/discussions/146) independently describe this problem. [Momentum](https://momentumdash.com/) puts the top task in view. | Show up to three pending tasks. Keep a compact mode for people who want an uncluttered tab. |
| Put widgets where they fit | [Layout presets #41](https://github.com/prem-k-r/MaterialYouNewTab/issues/41), [dragging #242](https://github.com/prem-k-r/MaterialYouNewTab/issues/242) and [discussion #228](https://github.com/prem-k-r/MaterialYouNewTab/discussions/228) describe related needs. People also asked about [hiding search](https://github.com/prem-k-r/MaterialYouNewTab/issues/51) and [the mobile clock](https://github.com/prem-k-r/MaterialYouNewTab/issues/132). [Bonjourr](https://bonjourr.fr/docs/customisation/layout-and-fonts/) offers alternate arrangements. | Start with three presets, visibility controls and undo. Test whether people still need free positioning. |
| See useful weather offline | [Issue #116](https://github.com/prem-k-r/MaterialYouNewTab/issues/116) asks for hourly offline forecasts. [Discussion #147](https://github.com/prem-k-r/MaterialYouNewTab/discussions/147) asks about rain and upcoming temperatures. | Use today's hours and rain probabilities. A longer forecast would need a separate evaluation of provider coverage and requests. |
| Reduce distractions | [Issue #52](https://github.com/prem-k-r/MaterialYouNewTab/issues/52) requests control over startup animation. | Apply reduced motion consistently to startup, menus and wallpaper changes. |

These are qualitative reports. Related requests overlap, and a similar feature in another product establishes feasibility. Neither gives a reliable adoption estimate. Test the proposed default with existing and first-time users before changing anyone's layout.

## Delivery order

Each milestone can ship independently after its checks pass. Effort estimates are relative to this codebase. Small means one isolated surface, medium spans UI and stored state, and large touches multiple browser targets or migrations.

| Order | Scope | Effort | Exit condition |
| --- | --- | --- | --- |
| 0 | Package and test the integrated fork | Medium | Both browser packages pass an upgrade and a clean install. Backup restoration and offline search entry survive failures. |
| 1 | Shared settings and task data, keyboard support | Medium | An old profile renders identically. A failed migration leaves it recoverable. All setting sections can be operated by keyboard. |
| 2 | Today panel | Medium | A task can be completed from the new tab with one action. The popover, a second tab and a reload show the same result. |
| 3 | Layout presets and visibility | Large | Preview, cancel, apply, undo, reset and restore work in narrow and right-to-left layouts. |
| 4 | Hourly weather | Medium | Offline hours are correctly dated and labelled. The feature adds no provider calls or permission prompts. |
| 5 | One optional widget experiment at a time | Small to large | Keep each experiment only if users complete its core task and the startup and privacy checks still pass. |

### 0. Make the next release reproducible

- Add a small packaging script with an allowlist for Chromium, Firefox and the hosted demo. Copy the correct manifest to the archive root, preserve `index.html`, the Gecko ID, background entry point, icons, locale metadata, feedback page and update page. Keep the workbench on the site. Exclude development files, test data and local profiles. Build twice from one commit and compare archive contents. Follow [Mozilla's source submission guidance](https://extensionworkshop.com/documentation/publish/source-code-submission/).
- Run the [verification guide](../tests/README.md) in CI, including the [unpacked Chromium test](../tests/chromium_extension.py). Automate a temporary Firefox install. Extend the [Playwright checks](https://playwright.dev/docs/chrome-extensions) to cover a restarted Chromium worker and denied or revoked optional permissions. Try Firefox themes with and without colors, test actual keyboard bindings and exercise the site beneath a URL subdirectory without extension APIs.
- Inventory outbound requests for weather, location, icons, suggestions, proxies, quotes and wallpapers. Record when each starts, which data leaves the device and how to stop it. Compare the actual flows with the [privacy policy](../privacy-policy.html), store disclosures and [Firefox consent guidance](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/). The Firefox manifest currently declares `none` for required data collection. Resolve any mismatch before publication.
- Give exports an explicit contents summary. The [current exporter](../scripts/backup-restore.js) excludes weather cache records and translation drafts, but a user-entered weather key and tasks still travel with the file. Make sensitive fields opt-in for new exports. Accept legacy files, validate before replacement and test quota errors and aborted image transactions. Preserve a key omitted by design when restoring on the same profile.
- Align version labels, store descriptions and release notes only when preparing a release. Keep manual source installation usable.

### 1. Establish one source of truth for each setting

Start with the task list and layout preferences. Add a small storage adapter with typed reads, defaults, validation, versioned migrations and subscriptions. Keep existing keys readable. Exercise migrations twice on copies of old profiles, verify unknown fields survive, and retain the last valid settings when storage is full. Test another tab changing a task mid-edit. The [storage event](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event) informs other tabs, so the writing tab must also update its own view.

Replace the click-only [settings section handlers](../scripts/menu-shortcut-page.js) with native buttons that expose expanded state and control their panels. Follow the [WAI accordion pattern](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/). Group controls under Appearance, Layout, Search, Widgets and Data. Keep the existing labels searchable and reveal a matching section without changing any preference. Show dependency explanations next to disabled options. Put a visible keyboard focus ring on every control and restore focus to the launcher after closing a dialog.

### 2. Make daily tasks visible

1. Extract add, edit, complete, pin, delete and daily rollover from [the current task list](../scripts/todo-list.js). Keep the existing task IDs and storage format. Write tests for completed unpinned tasks disappearing, unfinished tasks carrying over and pinned tasks resetting to pending at the local day boundary. Verify reopening after several days, a language change, and two tabs open at midnight.
2. Offer **Off**, **Popover** and **Today**. Migrate the existing enabled switch to Popover and preserve Off. Render both views from the same task list. Show the first three pending tasks in the existing order, a remaining count, quick add and a link to all tasks. When empty, offer one quiet add action. Keep the user's cursor in search until they choose to edit a task.
3. On wide screens, place the panel beside the search area. Below the space needed by both, use one collapsible summary below search. Allow long titles to wrap and provide accessible names for completion and pinning. Provide undo for completion and keep focus predictable when a row disappears.
4. Test with keyboard-only input, touch, a long German title and Arabic text. Compare time and clicks to finish a task against the popover. Revert by switching views without deleting any tasks.

### 3. Make layout changes reversible

Use CSS Grid with named areas and logical properties. **Classic** preserves the current page. **Minimal** starts with search and shortcuts. **Today** adds the task panel and compact weather if enabled. Applying a layout should never grant permissions, enable GPS or turn on a network service. Explain any missing prerequisite in the preview.

Store visibility and order per preset, reusing the existing clock and weather controls. Distinguish the search field from the existing search-engine controls. Keep Settings reachable with everything hidden. Preview changes in memory. Apply saves once, Cancel or Escape restores the prior view, Undo restores the previous layout, and Reset affects only the active layout. A small screen should rearrange the same preferences without overwriting the desktop arrangement.

Only add free positioning if the preset trial reveals repeatable unmet needs. Start with move-before and move-after buttons, then add drag handles as a second way to move. Keep the reading and tab order aligned with the visual order.

### 4. Use the forecast already fetched

[Weather](../scripts/weather.js) requests one day of data. Its filtered record currently keeps current conditions and daily minimum and maximum temperatures. Extend the [protected cache](../scripts/weather-cache.js) with only the [hourly fields](https://www.weatherapi.com/docs/forecast-api/) needed for the next few hours, such as epoch time, temperature, condition code and rain probability. Keep the current freshness limit for live conditions separate from the forecast's valid hours.

Show a compact rain indicator and expand to the next available hours on demand. Distinguish a measured value from a forecast with an update time and an offline label. Stop at the last available hour. Use the forecast location's local date and epoch timestamps across midnight, time zones and daylight-saving changes. Handle missing rain data as unavailable. Never invent zero percent.

Keep automatic coordinates out of persistent data, backups and logs. Reuse the existing location and language checks, cancel stale work on restore or disable, and clear obsolete data on provider or location change. If storage is blocked, the current response can still render. Test a denied location request, an offline reload, changed coordinates and stale responses. Compare network traces with the widget expanded, collapsed and disabled.

### 5. Trial additional widgets in this order

| Candidate | Smallest useful version | What would justify more work |
| --- | --- | --- |
| Agenda, medium | Start with a local date on a task and a link to open the user's calendar. Keep future tasks out of daily cleanup. Then test an explicitly imported, read-only calendar file. | [Discussion #140](https://github.com/prem-k-r/MaterialYouNewTab/discussions/140) and its replies describe checking events throughout the day. Test all-day events, recurring events and time zones before offering a feed. [Google treats private iCal URLs as secrets](https://support.google.com/calendar/answer/37648?hl=en). Keep them out of exports, logs and proxies. |
| Quick note, small | Offer a plain-text scratchpad with a character limit, save state, undo and a clear action. Preserve both versions on conflicting edits. Exclude the note from ordinary backups. | [Wishlist #266](https://github.com/prem-k-r/MaterialYouNewTab/discussions/266) mentions notes. Check whether people use the scratchpad for information that would otherwise clutter tasks. |
| World clock, small | Offer up to two additional zones in the existing clock using [Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat). Show a day offset when the date differs. Reuse the existing timer. | The same wishlist mentions a world clock. Verify 12 and 24 hour formats, changes in daylight saving time and narrow layouts. No new network access is needed. |

Keep [music playback](https://github.com/prem-k-r/MaterialYouNewTab/issues/63), [account-based task synchronization](https://github.com/prem-k-r/MaterialYouNewTab/issues/274) and [a full Pomodoro timer](https://github.com/prem-k-r/MaterialYouNewTab/issues/170) for later. Reconsider them when evidence warrants the cost of authentication, conflict resolution, or reliable timers across tabs. Avoid adding a second task database, a general plugin system or third-party scripts to support an experiment.

## Technology decisions

The integrated [entry page](../index.html) has 435 distinct IDs, 24 deferred scripts, 33 synchronous locale scripts and one synchronous [theme preload](../scripts/preload.js). Twenty scripts mention local storage. [Language initialization](../scripts/languages.js) and the theme, clock and search controls depend on order and shared bindings. A framework migration would have to preserve all of those contracts before it delivered a user-facing improvement.

| Technology | Recommendation | Decision test |
| --- | --- | --- |
| JavaScript and TypeScript | Keep direct loading. Add a development-only TypeScript check with `allowJs`, [`checkJs`](https://www.typescriptlang.org/tsconfig/checkJs.html) on a scoped file list, and [`noEmit`](https://www.typescriptlang.org/tsconfig/noEmit.html). Begin with JSDoc for persisted data, parsed locale values, URLs and browser APIs. | Convert a pure module to `.ts` if type checking the JavaScript still leaves meaningful data-shape errors. Require an automated build and parity with the source checkout first. |
| Node and npm | Keep the existing Node tests. Pin a supported Node LTS, lock dependencies when tooling is added and run the same commands on Windows and Linux. Keep Python Playwright while it covers both engines. | A clean clone must run checks and build each package without global development dependencies or editing the source manifests. |
| Bun | Optional tooling experiment. Bun's [Node compatibility guide](https://bun.sh/docs/runtime/nodejs-compat) lists partial support for `node:test`. The browser still executes the packaged JavaScript. | Time ten clean installs and CI runs per tool on the same runners. Adopt only for a repeatable material saving, such as 20% of the whole job, with identical artifacts and test coverage. Keep one canonical lockfile. |
| Vite or WXT | Begin with direct file packaging. Try [Vite](https://vite.dev/guide/features.html) for emitted modules if needed, keeping a separate type check and relative asset URLs. Consider [WXT](https://wxt.dev/guide/essentials/target-different-browsers.html) if maintaining two browser packages becomes a recurring source of defects. | Compare generated manifest fields, entry URLs, background behavior, permissions, command names, site paths and archive reproducibility against the current builds. Try one tool at a time. |
| React | Keep the search field, clock, theme preload and startup path in native DOM code. If layout preview, undo and multiple editors become difficult to maintain, test [a React root confined to the settings editor](https://react.dev/learn/add-react-to-an-existing-project). | Load it only on opening settings. Give it exclusive control of that subtree. Compare interaction tests, keyboard support, code complexity and bytes loaded at startup. Remove it if the simpler implementation works as well. |

### Migration sequence and rollback

1. **Define browser boundaries.** Put storage, permissions, theme events, active-tab commands and page-only fallbacks behind small functions. Preserve the differences between [Chromium MV3](../manifest.json) and [Firefox MV2](../manifest%28firefox%29.json), including split and spanning private browsing, the seven command identifiers and Chromium's four default bindings. Keep executable code local under the [extension content security policy](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy). Use only [supported worker imports](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/basics).
2. **Separate state from rendering.** Start with the shared task operations and backup schema. Move one caller at a time. Keep an adapter for older keys until a legacy profile can upgrade and a backup can round-trip. Check absence, malformed values, denied permissions, cancellation and full storage.
3. **Measure locale loading.** The integrated page references 842,921 bytes of raw JavaScript, including 440,548 bytes of locales. The upstream equivalents are 802,812 and 417,233 bytes. These are source sizes. Profile parsing and startup before optimizing. Try loading only English and the selected locale from a fixed local map. Keep all 33 locales available offline and in the [workbench](../tools/translationTool.html). Preserve manual choices, system language, right-to-left direction and English fallback. In the integration snapshot, 27 locales lack at least one top-level English key.
4. **Protect first paint.** Keep the small synchronous theme preload independent of optional widgets. Delay editor setup and hidden panel work until needed. If a migration introduces a wrong-color frame, a flash of English, a missing shortcut or a slower search field, restore the old loader and keep the independent tests.

## How to decide whether a change ships

### Startup baseline

The [benchmark](../tests/startup.py) alternates the upstream and working versions in the same running browser with one warm-up pair discarded. It uses a 1280 × 800 viewport, local files, English, hidden weather and offline networking. It records the first animation-frame callback after DOM readiness at which search has a layout box, is enabled and the loading screen is hidden. This is a proxy for search readiness. It excludes browser launch, installed-extension startup and live service latency.

Each cell shows **median / p95 in milliseconds**. Each pair compares the two builds on the same machine. The first two runs were taken during integration. The last run includes the review fixes.

| Browser and action | Initial 30 pairs, upstream → fork | Repeat 60 pairs, upstream → fork | Final 60 pairs, upstream → fork |
| --- | --- | --- | --- |
| Chromium fresh context | 112.9 / 183.9 → 114.0 / 186.6 | 90.9 / 105.0 → 81.1 / 99.8 | 99.8 / 126.8 → 98.1 / 117.9 |
| Chromium reload | 68.4 / 143.4 → 82.7 / 135.8 | 57.5 / 71.0 → 59.8 / 72.3 | 71.1 / 99.9 → 69.6 / 95.2 |
| Firefox fresh context | 151.0 / 184.0 → 148.0 / 174.0 | 209.0 / 251.0 → 197.5 / 228.0 | 191.0 / 247.0 → 188.0 / 203.0 |
| Firefox reload | 58.0 / 83.0 → 55.0 / 70.0 | 84.5 / 125.0 → 82.5 / 107.0 | 80.0 / 101.0 → 74.0 / 86.0 |

Chromium 159.0.8154.6 and Firefox 159.0 were tested. The first Chromium reload median increased by 14.3 ms. That gap fell to 2.3 ms in the repeat and reversed by 1.5 ms in the last run. The results do not establish a consistent speedup or slowdown. Compare within each paired run. Rebaseline after changes to browser versions or hardware.

### Proposed acceptance checks

- **Responsiveness.** Run at least 30 pairs per engine. If the median or p95 regresses by both 10% and 10 ms, repeat with 60 pairs and investigate a repeated regression before release. Profile the slow path on a lower-end machine and in an installed extension. Record settings-open latency separately.
- **Accessibility.** Exercise keyboard navigation, visible focus, Escape, a screen reader, reduced motion, 200% zoom, a 320 CSS-pixel layout, long German labels, Arabic or Persian, forced colors and a high-detail wallpaper. Use [WCAG 2.2](https://www.w3.org/TR/WCAG22/) for normal text contrast of 4.5 to 1, minimum target size of 24 × 24 CSS pixels where applicable and alternatives to dragging. Check the final composited background under translucent text.
- **Privacy and recovery.** A disabled widget must start no requests and ask for no permissions. Test hiding it during a slow operation. Verify settings survive an invalid backup, a rejected write, an offline start and an upgrade from an older profile. Test the demo separately from installed extensions.
- **Usefulness.** Invite a small mix of current users and newcomers to complete a task, recover the original layout and interpret an offline forecast without coaching. A proposed first trial is five people, with at least four succeeding on each task. Record confusion and re-test fixes. Use opt-in feedback and synthetic fixtures. Avoid collecting searches, tasks, URLs or location data.
- **Release scope.** Ship one reversible change at a time. Record the checks, known limits and rollback steps in the release notes. Keep new widgets off for existing profiles until a user opts in.

The original first step is now covered by the [shared task controller](../scripts/todo-list.js) and [daily rollover tests](../tests/productivity_widgets.py). Keep the archived priorities above as the rationale for the current milestone order.
