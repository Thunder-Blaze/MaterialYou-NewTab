# Contribute a widget

Share a **JSON pack** to publish a layout, reading collection or Widget Studio design. Contribute a **bundled module** when you need new behavior. Both the dashboard and the development kit run only reviewed modules registered in the [catalog](../dashboard/catalog.js).

## Try the widget kit

Run commands from the repository root with a [supported Node.js version](../package.json). The [CLI](../tools/widget-kit/cli.mjs) uses Node's built-in modules and the same `validatePack` function as the dashboard. It needs no package installation.

```sh
node tools/widget-kit/cli.mjs validate docs/packs/garden.skylight.json
node tools/widget-kit/cli.mjs validate docs/packs
```

Pass one or more files or directories. A directory check reads every `.json` file directly inside it. It skips subdirectories and reports failures alongside valid files. An empty directory, missing file or invalid pack returns a nonzero exit code. A diagnostic like `tiles[1]` points to the second tile.

For the [interactive preview](../tools/widget-kit/index.html), follow the [development setup](build.md) once, then run the following command.

```sh
npm run dev
```

Open `/tools/widget-kit/` on the printed local URL. The page also works from a static server serving the repository root on localhost. Use HTTP so the browser can load native ES modules. The preview is a separate development page and is excluded from the Chromium and Firefox packages.

1. Select a bundled widget or choose **Open pack** to validate a local JSON file and preview its visible tiles one at a time. A rejected file leaves the current preview in place. Opening a pack does not install it.
2. Try **Narrow** at 230 px, **Default** for the tile's grid span, **Wide** at 1180 px, or adjust both sliders. On small screens open **Size and test settings**. Try **Dark mode** and **Right-to-left** without restarting the widget.
3. Set **Instances** to two or three. Type in one Quick notes card and check that the others stay blank. The byte count above each card measures its stored JSON. **Block writes** makes `write()` fail while previous data remains readable.
4. **Remount** restarts each card with its in-memory JSON. **Clear data** starts fresh. Removing a card discards its data. Switching widgets or reloading clears all instances. The [production host](../dashboard/host.js) aborts disconnected widgets, including modules still loading.

The [preview](../tools/widget-kit/preview.js) replaces the host's storage in its own document only. It disables the photo album database, so local photo selections last until unmount. Today, Weather, Quick search and Shortcut collection show fallback states because the new tab's shared controllers are absent. Test these integrations in an unpacked extension. Network and device actions in bundled code can still make real requests. Use only reviewed source.

## Make a pack

Download a dashboard with **Export** or start from [Kitchen garden](packs/garden.skylight.json). Skylight exports `.skylight.json` files and still imports `.mynt.json` files. Both use the same version 1 format.

```json
{
  "format": "mynt-layout",
  "version": 1,
  "name": "Studio",
  "search": true,
  "shortcuts": false,
  "font": "system",
  "gap": 16,
  "tiles": [
    {
      "type": "facts",
      "width": 2,
      "height": 1,
      "opacity": 94,
      "blur": 12,
      "radius": 28,
      "entries": [
        ["Focus", "Pick a single task for the next 25 minutes."],
        ["Break", "Stand up and look away from the screen."]
      ]
    }
  ]
}
```

The [catalog](../dashboard/catalog.js) contains the authoritative widget IDs and validation code. Files must be UTF-8 JSON up to 64 KiB, including whitespace. Use a name of 1–48 characters, boolean search and shortcuts flags, a font of `default`, `system`, `serif` or `mono`, an integer gap of 8–32 and up to 32 tiles. The optional boolean `engines` controls the search engine picker. Each tile needs a known type and integer width (1–4), height (1–3), opacity (45–100), blur (0–32) and radius (0–48). An optional boolean `hidden` keeps a card inactive until shown in the layout editor.

Use the optional `title` field on a built-in card to give it a name of 1–48 characters. A custom card keeps its name in `design.title`. The [Reading hour example](packs/reading-hour.skylight.json) includes a custom page counter, a focus timer, a notebook and a renamed reading collection.

Only three types accept `entries`. Provide 2–32 rows with nonempty plain text cells of at most 200 characters each.

| Type | Fields in each row |
| --- | --- |
| `facts` | Topic, fact |
| `quotes` | Quotation, author, source |
| `vocabulary` | Word, part of speech, definition, example |

For a `custom` tile, create a card in Widget Studio and export the dashboard to get its required `design`. The [design schema](../dashboard/design.js) validates the title, tone, alignment and up to ten content blocks. Links must use HTTPS. Text, link destinations and starting counter values travel with the design.

Share only material you have permission to distribute. Custom rows and designs are public content in a shared file. The importer rejects unknown fields, code locations, instance IDs, arbitrary settings and provider destinations. Installation assigns fresh local IDs. Entries are displayed as text. A pack cannot register a new reader or run logic.

To test, import your file, review its preview, install it in the library and add it twice. Change the first card and confirm the second stays independent. Export and import again in a fresh profile.

### HTML and CSS cards

For a `code` tile, use a `markup` object with exactly two strings, `html` and `css`. Each accepts up to 12,000 characters. The [markup validator](../dashboard/markup.js) checks tags and attributes and rejects remote resources, embedded pages and scripts. Use quoted attributes and separate CSS. See the [code editor example](studio.md#code-widgets) for a click handler.

The [renderer](../widgets/code.js) places static markup in a scriptless sandbox. On a supported browser, choosing to run a local script creates a separate [opaque frame](../widgets/frame.html) and [worker](../widgets/frame.js). The script receives `widget.text` and `widget.on` and has no DOM or extension API. Its updates are rate limited. The extension does not load JavaScript from pack files, URL imports or the developer kit. A script runs only in the current preview or after explicit local installation.

## Add a bundled widget

Start with the small offline counter in the [starter template](../tools/widget-kit/starter.js.txt).

```sh
node tools/widget-kit/cli.mjs create reading-log
```

This creates `reading-log/reading-log.js` and `reading-log/README.md`. An optional final argument selects an existing parent directory. Choose a new lowercase ID starting with a letter, using letters, digits and single hyphens, up to 40 characters. The generator refuses existing files, folders, registered IDs and module names. It leaves the catalog and build configuration alone.

1. Edit the generated module. Export `mount` using the [TypeScript contract](../dashboard/api.d.ts). The starter's JSDoc type resolves in a folder directly under the checkout or after copying the module to `widgets/`. See [Year progress](../widgets/progress.js) and [Quick notes](../widgets/notes.js) for working examples.
2. Review the code and copy the file into `widgets/reading-log.js`. The extension packages top-level widget modules. Keep the source as a native ES module.
3. Follow the generated README to add the group row and literal loader below to [dashboard/catalog.js](../dashboard/catalog.js). The group row holds the ID, display name, description, icon and optional initial height. Describe network or device access in the catalog.

```js
// In the appropriate groups array
["reading-log", "Reading Log", "Count books as you finish them.", "+"],

// In the modules object
"reading-log": () => import("../widgets/reading-log.js"),
```

Run `npm run typecheck` and reload the preview. Select **Reading Log** from the widget list. The preview has no module URL or script upload field. Bundling a new widget requires explicit registration.

### Host guarantees and limits

The [host](../dashboard/host.js) provides an element inside an open shadow root, a BCP 47 locale, a local ID, a cancellation signal, optional validated reading entries or a Widget Studio design, and two synchronous JSON helpers. `read()` returns the last stored value or null. `write(value)` returns false on cancellation or failure. Treat stored data as untrusted. Avoid persisting credentials, precise locations, large files or other people's data without explicit consent.

Pass `{signal}` to event listeners and fetches. Stop timers, close streams and revoke object URLs on abort. Check for cancellation after asynchronous work.

The shared classes `.row`, `.stack` and `.muted` support compact controls. Colors come from `--surface`, `--ink` and `--accent`. A card may be as narrow as 230 CSS pixels. Use accessible controls and allow content to wrap. Each module can mount more than once per page. Keep instance state in the mount function.

Shadow DOM scopes CSS. All bundled JavaScript still has the privileges of the extension page. Review every new module, keep provider access explicit, and never evaluate imported data. A failed mount displays a local retry action. Modules own errors in later callbacks.

## Verify and distribute

After installing the [development tools](build.md) and [Playwright browsers](../tests/README.md), run the kit checks from the repository root.

```sh
npm exec -- vitest run tests/widgetkit.test.js
python -B tests/widgetkit.py
```

The first command checks validation and scaffolding. The second exercises the preview offline in Chromium and Firefox. Test keyboard access, narrow layouts, right-to-left text, independent instances, cancellation, reload and storage failure. Add labels to [dashboard translations](../dashboard/i18n.js). Update the [privacy policy](../privacy-policy.html) before adding data transfers.

Run `npm run check` before submitting a module. Use a disposable profile for new packs. Publish JSON files for manual installation or submit new modules with source, tests and documentation for inclusion in the next extension build.
