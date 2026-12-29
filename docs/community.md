# Discover packs

Open **Settings → Widgets and dashboards → Discover packs**. The ten starter layouts ship with Skylight. Browsing, filtering and previewing them works offline. Their illustrations show the desktop card arrangement, search bar and shortcuts without running widgets or reading your widget data. Installed layouts use your theme and adapt to the available screen width.

| Category | Pack | What you get |
| --- | --- | --- |
| Study | Exam sprint | An exam countdown, focus timer, tasks, notes and six recall prompts |
| Study | Lab partner | A calculator and unit converter beside a double-width notebook |
| Work | Project desk | A Kanban board paired with today's tasks and meeting notes |
| Work | Sketchbook | A drawing canvas, color palette and notebook |
| Work | Team calendar | A calendar, world clock and countdown for planning across time zones |
| Wellbeing | Slow mornings | Seven reflection prompts, habit tracking and ambient sounds |
| Wellbeing | Desk break | A breathing guide, water tracker, stopwatch and habit tracker |
| Coding | Code bench | Developer tools and code snippets in a compact monospace layout |
| Coding | Release watch | GitHub, Hacker News, service status and tasks |
| Reading | Margin notes | An RSS reader, notes and seven literary terms with example sentences |

Choose **Preview** to review the widgets, their sizes and their access needs. **Install in library** saves a copy for later. **Create dashboard** opens the layout as a new dashboard. When you already have a dashboard, **Add to dashboard** lets you edit the placement before saving. Configure feeds, accounts, dates and time zones on your device.

## Share a file

For a tour of all six new cards, download [Everyday tools](packs/everyday-tools.skylight.json). This separate sample file opens in **Import pack** and contains only a layout. See the [offline tools guide](dashboard.md#six-new-offline-tools) for controls and keyboard shortcuts.

Choose **Download** on a pack or **Download pack** in its preview. Send the resulting **.skylight.json** file to someone you trust. They can open **Widgets and dashboards → Import pack** to review it locally. Skylight also imports older **.mynt.json** packs. Try the [Kitchen garden example](packs/garden.skylight.json) to see how a reading collection travels with a layout.

Check the contents before sharing. Layouts include the name, card types, styling, visibility settings and any custom reading entries or Studio designs. Text and links you put in a design travel with it. Saved tasks, notes, photos, widget settings and account data stay separate. See the [pack format](widget-development.md) for details.

## Open a public link

1. Choose **Import from URL** and paste a direct public HTTPS file link ending in **.json**. Use the final file address, without a username, password, custom port, query string or fragment. IP addresses, single-label hosts and common local domain suffixes are rejected.
2. Read **Destination**. It shows the normalized host and path the browser will contact. Pasting and editing a link make no request. Use only a host you trust, since the browser resolves its hostname and the host can see your IP address.
3. Choose **Fetch preview**. **Cancel**, **Back** or closing the dialog stops the request. Review the layout and any link destinations before installing. Opening a preview never installs a pack.

Skylight requests the file directly, without cookies, HTTP credentials or a referrer. It declines redirects, asks the browser to bypass the cache and requests no new host permissions. The request times out after 12 seconds. The file must be UTF-8 JSON up to 65,536 bytes. Skylight checks the streamed bytes even when the server omits the file size, then applies the same version 1 layout validation as local import. Pack data cannot supply executable code or widget modules.

## Host a pack

Publish the JSON file at a public HTTPS address that returns it directly. For example, a file at **https://example.org/packs/reading.skylight.json** would need to return the JSON itself. A repository's HTML file viewer or a login page will fail validation.

The host must allow cross-origin reads (CORS). For a deliberately public file, the following response headers work.

~~~http
Content-Type: application/json
Access-Control-Allow-Origin: *
~~~

If a host redirects, requires sign-in or blocks CORS, download the file yourself and use **Import pack**. You can always share a file directly without publishing it.

## Verify locally

Run **npx vitest run tests/community.test.js** for the catalog, destination, response size and cancellation checks. Run **python tests/community.py** with Playwright's Chromium and Firefox installed for the dialog, download, network error and library installation checks. The browser harness intercepts external requests.
