# Back up and restore your new tab

Open **Settings** and choose **Backup**. Pick **Settings** or **Dashboard data**. The two choices create separate JSON files.

**These files are readable by anyone who can open them.** Store private backups somewhere safe. Only restore files you trust. Creating a backup does not upload it or change your saved settings.

## Settings

A settings file includes preferences such as theme, language, clock, layout, search and display options. Review the summary and choose **Download settings**. Each time you open the dialog, all private categories start unchecked.

| Optional category | What travels with the file |
| --- | --- |
| Weather API key | Your saved WeatherAPI key |
| Saved weather location and GPS preference | The location you entered and whether you selected GPS |
| Tasks and completion history | The shared task list used by Today, task status, pins and the daily rollover date |
| Search proxy URLs and proxy preference | Primary and fallback addresses, including any tokens in them, and the proxy switch |
| Shortcuts, icons and custom AI tools | Saved names, links, icons, tool entries and tool order |
| Personal text and favorite bookmark IDs | The text shown on the new tab and references to favorite bookmarks |
| Current wallpaper image | The visible image, its timestamp and whether it was uploaded or randomly selected |

Automatic coordinates, weather and quote caches, translation drafts, dashboard records, wallpaper collections, photo albums and unknown storage keys stay out of new settings exports. A favorite bookmark ID is local to the browser profile. It does not copy the browser's bookmark library.

Choose **Restore**, select the JSON file and review the listed categories. **Restore settings** replaces ordinary preferences and the private categories in the file. Anything omitted by design stays as it was on this device. For example, restoring a default export keeps your current API key, task list and wallpaper. On a new profile, omitted values are unavailable until you enter them.

Older files containing `localStorage` and `indexedDB` are accepted. They may contain private values in plain text. A legacy restore replaces the current wallpaper, including clearing it when the old file contains no image. Whole private categories missing from a legacy file are preserved. A restored wallpaper replaces the current light/dark pairing. The saved image collection is still available in Appearance.

## Dashboard data

Choose **Dashboard data** and review the number of saved widgets and dashboards before choosing **Download archive**. Save any pending edits first. The file contains dashboard names and records from Quick notes, Calendar, Habits, Kanban, Countdown, Code snippets, Sketchpad, Color palette, Meeting planner, Water tracker and Stopwatch. A running stopwatch exports a paused snapshot with its lap history. Water counts apply to their original local day.

If Classic has saved notes or calendar events, select **Classic and dashboards**, **Classic only** or **Dashboards only**. Restored Classic data appears in an inactive dashboard named **Classic widgets**. The current Classic row stays intact. If an archive would exceed 12 dashboards, export the two groups separately.

Your ordinary settings file includes the list of visible Classic widgets. For Today, select **Tasks and completion history** when exporting settings. Focus deadlines and active breathing sessions stay out of both files.

Choose **Restore**, select the archive and choose **Add copies**. The app creates separate inactive dashboards using built-in layouts and new widget identifiers. Existing boards and their data stay intact. The active dashboard stays selected. Opening the same archive again adds another set of copies.

This archive excludes connected widgets, media files, custom designs, layout details, installed packs and settings. Use the [dashboard export](dashboard.md#install-and-share) to share a layout. Dashboard data files can contain personal notes and source code, so keep them private.

## Recovery and verification

- Press **Escape** or choose **Cancel** to leave the review without applying changes.
- If a file is unreadable, choose the original JSON file again. An invalid file does not replace saved settings.
- If a write fails, check browser storage space and dashboard capacity. The restore rolls back its changes on a failed write or aborted image transaction. You can retry from the dialog.
- A successful restore reloads the page after you acknowledge the message.

Skylight names new downloads `Skylight_Backup_*.json` and `Skylight_Dashboard_*.json`. Existing MYNT files still work without renaming. Both generations use version 1 of `mynt-settings` or `mynt-dashboard-data`. A settings file declares private categories in `include`. A dashboard archive contains typed offline widget records. The importer validates their allowed fields and creates layouts from the packaged catalog. It never imports a module path, storage key or active dashboard from an archive.

Run `npx vitest run tests/backup.test.js` for the format and privacy checks. With the [browser test prerequisites](../tests/README.md#browser-checks) installed, run `python -B tests/backup.py` for both Chromium and Firefox. The browser checks use isolated profiles and mocked requests.
