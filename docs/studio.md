# Widget Studio

Open **Settings → Widget Studio**. The editor starts with *Morning light*, a small example pack. Choose **Blank pack** to start from scratch, or choose **Remix** on a pack to edit a copy.

## Build a widget

1. Edit the pack name beside **Widget Studio**. This is the name that appears in your library.
2. Choose **New custom widget**. Give the card its own title, then choose its tone and alignment. To rename a built-in card, select it and edit **Widget title**. Clear the field to use its translated name again.
3. Select a block on the canvas or in **Properties** to edit it. **Add block** offers headings, plain text, clocks, dates, links, dividers, progress bars and counters. Use the arrows to change the order. A card holds 1–10 blocks.
4. Set the width, height, opacity, background blur and corner radius in **Widget**. Use **Layout** to adjust the whole pack’s font, spacing, search bar, engine choices and shortcuts.
5. Use the width and theme controls above the canvas to [check the layout](#preview-a-design). **Preview** hides the editor panels and any widgets you’ve hidden. Press Escape or choose **Back to editor** to return.

For example, a reading tracker could contain a heading for the book, a date, a counter labeled *Chapters read*, and a link to your reading list. Links need a complete HTTPS address without credentials. Progress and counter values run from 0 to 100. The pack includes the counter’s starting value. After installation, each dashboard keeps its own count.

## Preview a design

Choose **Desktop** (up to four columns), **Tablet** (up to two) or **Phone** (one). Wide cards shrink to fit while keeping their saved widths. The footer shows the grid width and the scale used to fit it on screen. Studio starts in Phone on screens up to 580 pixels wide. Once you choose a width, it stays selected as you resize the editor.

Use **Preview theme** to compare the **Light** and **Dark** sample palettes. **Current** follows your page colors. The palette applies to the canvas and to **Run preview** for code widgets. Switching palettes keeps JavaScript stopped on the canvas.

Both controls work in the editor and in **Preview**. Focus the width tabs and use Left or Right to switch, or Home and End for Desktop and Phone. Press Tab to reach the theme menu. These choices last until you close Studio and leave your dashboard, saved theme, pack, drafts and undo history unchanged.

## Code widgets

Select **Code widget** in the template list. Edit HTML and CSS for a live static preview. The example includes a button with the ID `increment` and an output named `count`. On Chromium, open the JavaScript pane and choose **Run preview** to test the following behavior.

```js
let count = 0;
widget.text("count", count);
widget.on("increment", () => widget.text("count", ++count));
```

Check **Install JavaScript on this device** before **Install pack** to retain the script locally. Changing the script clears approval. Open **Settings → Edit layout**, choose the card menu and **Disable local JavaScript**, then save to stop that instance. Each installed card runs independently. A reload starts a fresh script, so in-memory variables reset.

- The HTML and CSS panes accept up to 12,000 characters each. Use quoted attributes, IDs, classes, headings, paragraphs, lists, tables, buttons, progress and output elements. The [allowed elements and attributes](../dashboard/markup.js) exclude scripts, embedded pages, links, forms, event attributes and external resources. Put styles in the CSS pane. The variables `--ink`, `--surface`, `--accent` and `--font` match the page.
- Scripts are limited to 8,000 characters. The worker has no page DOM, extension API or network access. Use `widget.text(id, value)` for plain text updates and `widget.on(id, callback)` for clicks. Timers can update a display. A watchdog stops unresponsive code. Only run scripts you trust.
- HTML and CSS travel with a pack. JavaScript stays out of shared files, URL imports, drafts and normal backups. Keep your own copy of your script before leaving the editor. Reinstalling a shared file with the same name does not restore an earlier script.
- Firefox uses the static renderer. The [Chromium sandbox](https://developer.chrome.com/docs/extensions/reference/manifest/sandbox) runs the isolated script worker only in a supported Chromium extension or web preview. The Firefox package omits that runner.

## Combine and arrange cards

**Templates** lets you search bundled widgets by name, description or category. Selecting a widget adds it to the current pack. Choosing a preset under **Layouts** replaces the current design. **Undo** can reverse either action.

Select a card on the canvas or choose it from the widget selector in **Properties**. Drag it onto another card, use the move buttons, or focus it and press Alt+Up or Alt+Down. You can also reorder cards under **Layout**.

On a small screen, switch between **Templates**, **Canvas** and **Properties** with the tabs at the bottom.

### Reading collections

Add **Random facts**, **Daily quote** or **Vocabulary**. Each uses its built-in collection until you choose **Create collection**. Replace the two examples, switch entries with the entry selector and use **Add entry** for more. The selected entry appears in the preview. Each collection requires 2–32 complete rows, with up to 200 characters per field.

| Widget | Fields |
| --- | --- |
| Random facts | Topic, fact |
| Daily quote | Quote, author, source |
| Vocabulary | Word, part of speech, definition, example |

**Use built-in** removes the custom rows from the current design. You can undo this change.

## Save, install and share

- **Save draft** or Ctrl/Command+S saves a named draft on this device. Use **Open drafts** to reopen or delete drafts. Change the pack name before saving to keep another version.
- **Undo** and **Redo** work during this editing session. Keyboard shortcuts include Ctrl/Command+Z and Ctrl/Command+Shift+Z.
- **Back** or Escape closes the editor. Save a draft first to retain your changes.
- **Install pack** adds a validated copy to your library. Choose **Create dashboard** from the pack details to use it. Remixing leaves the original pack intact.
- To change an existing custom widget or reading collection, choose **Edit layout**, open the card’s options, then choose **Edit design**. Install the updated single card and choose **Save** in the layout editor to apply the change to that dashboard.
- **Download JSON** saves a portable `.skylight.json` file. **Import JSON** opens a validated version 1 layout in the editor, including older `.mynt.json` files. Files can contain up to 32 cards and 64 KB of JSON. Invalid files leave the current work intact.

The canvas uses local samples for bundled widgets. It never mounts a connected widget or reads your tasks, files, weather settings or account data. Custom cards use the dashboard renderer with navigation and counter changes disabled. Review custom text, reading entries and full link addresses before sharing. All of these are included in the pack.

## Contributor checks

With the browsers from the [verification guide](../tests/README.md) installed, run `python tests/studio.py` from the project root. The tests exercise the dashboard handoff and standalone editor in Chromium and Firefox with external traffic intercepted.

The editor stores an array of validated layout packs under `mynt.dashboard.studio.v1`. It passes a separate copy to the dashboard on installation. A failed installation keeps the dialog open.
