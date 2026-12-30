<h1 align="center">
  <a href="https://thunder-blaze.github.io/Skylight/"><img src="favicon/skylight.svg" width="84" height="84" alt=""></a><br>
  Skylight
</h1>

<p align="center">
  A new tab with room for your day.<br>
  Search, jot down a thought or start a focus session in Chromium and Firefox.
</p>

<p align="center">
  <a href="https://thunder-blaze.github.io/Skylight/"><strong>Try Skylight</strong></a> ·
  <a href="#installation">Install locally</a> ·
  <a href="#widget-gallery">Explore widgets</a> ·
  <a href="docs/studio.md">Widget Studio</a> ·
  <a href="privacy-policy.html">Privacy</a>
</p>

[![Classic with the waterfall, scalloped clock, week view, search and three compact widgets](docs/classic.png)](docs/dashboard.md)

[Phone view](docs/classic-mobile.png) · [Settings](docs/widget-settings.png) · [Dashboard guide](docs/dashboard.md) · [Build packages](docs/build.md#build-packages)

## Classic

Classic keeps the center of the waterfall in view. The clock and search stay where you expect them, and three compact widgets sit along the bottom. Before you set up weather, select any day in the week view to open your calendar. The week view works offline and needs no location data.

| Widget | What you can do |
| --- | --- |
| **Today** | See task progress at a glance. Open the list to add, complete or pin tasks. |
| **Focus timer** | Start or pause with one click. Open the timer to change session lengths or take a break. |
| **Quick notes** | Search titles and text with Ctrl/⌘+F inside the notebook. Pin a note or download it as a text file. |

Open **Settings → Classic widgets** to add **Calendar** or **Year progress**, or hide any of the five. Turning off the entire row leaves your saved data intact. Select the greeting to edit it. **Settings → Appearance** controls the theme and background across Classic and all dashboards. Turn off **Waterfall background** for a solid color, or upload your own image.

Try `= (125 + 75) / 4` or `5 miles to km` in the main search bar. Click the answer or press **Ctrl/⌘+Enter** to copy it. Start an expression with `=` to keep drafts out of online suggestions. **Enter** still submits a search.

Settings search understands terms like `24 hour`, `city` and `favorites`. When a setting depends on another option, a lock and a short explanation show what to change. For example, turn on **Hide Search Engines** to make room for **Motivational Quotes** under the search bar.

## Widget gallery

Choose **Settings → Widget gallery** to pick from **36 widgets**. Use **Select multiple** to combine widgets across categories and searches. Choose **Add**, arrange the cards, then **Save**. You can undo the whole selection in one step.

[![Selecting three cards in the gallery](docs/widget-gallery.png)](docs/dashboard.md)

To try all six new tools in one dashboard, save [Everyday tools](docs/packs/everyday-tools.skylight.json) using **Download raw file**. Open **Settings → Widgets and dashboards → Import pack**, review the layout and choose **Create dashboard**.

[![Everyday tools with a sample sketch, meeting times, color swatches, breathing guide, water log and lap splits](docs/everyday-tools.png)](docs/dashboard.md#six-new-offline-tools)

| New offline widget | Try it |
| --- | --- |
| **Sketchpad** | Draw with a pen, touch, mouse or keyboard. Undo strokes and download a PNG. |
| **Color palette** | Choose a seed color, lock swatches you like and copy their hex codes. |
| **Meeting planner** | Compare your local time with two other zones and jump to shared working hours. |
| **Stopwatch** | Record laps and splits. The running time survives a reload. |
| **Breathing** | Follow an animated or reduced-motion breathing guide for up to five minutes. |
| **Water tracker** | Set a daily goal, log a glass or undo a tap. The count resets at local midnight. |

**Settings → Widgets and dashboards → Discover packs** offers **10 curated layouts**, including **Sketchbook** and **Desk break**. You can also import [Reading hour](docs/packs/reading-hour.skylight.json) or [Kitchen garden](docs/packs/garden.skylight.json). Layout packs leave private widget contents on your device. Use [Backup and restore](docs/backup.md) to move your data.

<details>
<summary><strong>Build a dashboard or design your own widget</strong></summary>

Use **Edit layout** to move, resize or hide cards. The toolbar and card menus appear while editing. Return to **Widgets and dashboards → Classic** at any time.

[![Productivity dashboard with tasks, a calendar, a focus timer and a notebook](docs/widget-dashboard.png)](docs/dashboard.md)

Preview a design at desktop, tablet and phone sizes in light or dark mode. Open [Widget Studio](docs/studio.md) to combine headings, clocks, dates, counters, progress bars, text, dividers and links. **Code widget** also accepts a supported subset of HTML and CSS. Chromium users can opt in to [personal JavaScript](docs/studio.md#code-widgets). Shared packs and drafts omit scripts.

[![Widget Studio with a live preview and design controls](docs/widget-studio.png)](docs/studio.md)

[Code editor](docs/widget-code.png) · [Dashboard guide](docs/dashboard.md) · [Discover packs](docs/community.md) · [Widget development kit](docs/widget-development.md)

</details>

### Moving from MYNT

Skylight is a fork of [Material You New Tab](https://github.com/prem-k-r/MaterialYouNewTab). Reloading the same installation keeps your settings, wallpaper and dashboards. If you switch extension IDs or browser profiles, [back up your data](docs/backup.md) before removing the old installation. Skylight can open older `.mynt.json` packs. New packs use `.skylight.json`.

The [live demo](https://thunder-blaze.github.io/Skylight/) runs as a website. Features that need extension permissions require a local installation. Screenshots use sample data.

[Branch audit](docs/branch-audit.md) · [Project roadmap](docs/roadmap.md) · [Verification guide](tests/README.md)

## Features

- **Integrated Search**: Search directly from the New Tab using your preferred search engine — Google, DuckDuckGo, Bing, Brave Search, YouTube, Wikipedia, and more, with integrated voice typing.
- **Customizable Themes**: Choose from a selection of themes or use the built-in color picker to match your style.
- **Wallpaper**: Upload your own wallpapers or enable daily random images sourced from [Lorem Picsum](https://picsum.photos).
- **Personalized Greeting**: Add a custom message or your name, so you're greeted each time you open a new tab.
- **Clock & Time Display**: Choose between a modern analog or digital clock.
- **Local weather** — Choose **Set up weather → Use Open-Meteo** for key-free forecasts, then review the location prompt. You can also enter a personal WeatherAPI key. Both providers support Celsius and Fahrenheit, humidity, daily highs and lows, and hourly forecasts.
- **Quick Shortcuts**: Access common platforms (YouTube, Email, WhatsApp, etc.) or add your own shortcuts for instant navigation.
- **AI Tools**: Open ChatGPT, Gemini, Copilot, Perplexity, Claude, DeepSeek, and more with one click.
- **To-Do List**: Manage daily tasks, pin important ones, and enjoy automatic cleanup at the start of each day (pinned tasks reset to pending).
- **Sidebar Bookmarks**: View, delete, and organize bookmarks in either list or grid layout.
- **Google Apps**: Quickly launch Gmail, Drive, Docs, and other Google services.
- **Backup & Reset**: Save or restore your setup anytime, or reset everything to default with one click.
- **Language Support**: Use the extension in your preferred language for better accessibility.
- **Browser Compatibility**: Supports all Chromium-based browsers, including **Chrome**, **Edge**, **Brave**, and **Opera**, as well as Firefox-based browsers like **Firefox** and **Zen**.

### Personalize Skylight

- In **Appearance → Edit palette**, choose six colors or edit their hex values. **Generate from primary** derives a complete palette. **Reset** restores the colors from when the editor opened. **Cancel** or Escape discards the preview. After saving, use **Load saved palette** to retrieve it from another preset.
- In Firefox, **Match Firefox theme** follows installed themes that expose a color. Selecting a preset, picker color or saved palette returns to manual control. Light, Dark and System still control the display mode.
- In **Language**, **System default** follows the browser's preferred supported language. A manual choice survives restarts.
- Use **Set a random wallpaper** while a new tab is active. In Chromium assign it at `chrome://extensions/shortcuts`. Firefox suggests Ctrl+Shift+U or Command+Shift+U on macOS. The command changes the wallpaper immediately. The settings button asks for confirmation.
- Under **Search Suggestions**, leave the second proxy blank to disable retries. If you enable proxying, a distinct HTTPS fallback can retry a failed request once. Use a URL prefix that accepts an encoded destination, such as `https://your-host.example/proxy?url=`. Both providers can see the query.

## Installation

[Download the source ZIP](https://github.com/Thunder-Blaze/Skylight/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/Thunder-Blaze/Skylight.git
```

You can load the source directly or [build separate browser packages](docs/build.md). This fork is distributed through GitHub. The MYNT store listings belong to the upstream project.

### Chromium

1. Open the extensions page in your browser, such as `chrome://extensions`, `edge://extensions` or `brave://extensions`.
2. Enable **Developer mode**, select **Load unpacked** and choose the folder containing Skylight’s `manifest.json`.
3. Open a new tab. When updating, reload the existing extension from the same folder.

For Opera, you can set Skylight as a startup page. Copy its extension ID from `opera://extensions` and add `chrome-extension://YOUR_EXTENSION_ID/index.html` under **On startup**.

### Firefox

1. In a separate copy of the source, replace `manifest.json` with a copy of `manifest(firefox).json`. If you built the Firefox package, use `dist/firefox/` directly.
2. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select that folder’s `manifest.json`. Temporary installations end when Firefox restarts.
3. To use Skylight as your homepage too, copy its **Internal UUID** from the same debugging page. In `about:preferences#home`, select **Custom URLs** for **Homepage and new windows** and enter `moz-extension://YOUR_UUID/index.html`.

For Zen Browser, if the address bar opens in place of a new tab, set `zen.urlbar.replace-newtab` to `false` in `about:config`.

## Languages and translators (33)

| Language                                                                                     | Code  | Translator(s)                                                                         |
| -------------------------------------------------------------------------------------------- | :---: | ------------------------------------------------------------------------------------- |
| <img src='https://flagcdn.com/us.svg' width=20> &nbsp; **English**                           |  en   | [XengShi](https://t.me/XengShi), [Prem](https://github.com/prem-k-r/)          |
| <img src='https://flagcdn.com/sa.svg' width=20> &nbsp; **Arabic** - العربية                     | ar-SA | [Mazen](https://github.com/Mazen3Alharbi), [Moamen](https://github.com/moamen-ui)     |
| <img src='https://flagcdn.com/am.svg' width=20> &nbsp; **Armenian** - Հայերեն              |  hy   | [Robert Levonyan](https://github.com/robertlevonyan)                                  |
| <img src='https://flagcdn.com/az.svg' width=20> &nbsp; **Azerbaijani** - Azərbaycanca        |  az   | [Hasan Bakhtiar](https://github.com/hasanbakhtiar/)                                   |
| <img src='https://flagcdn.com/bd.svg' width=20> &nbsp; **Bangla** - বাংলা                     |  bn   | [It'z RJ](https://github.com/itz-rj-here/), [Prem](https://github.com/prem-k-r/)      |
| <img src='https://flagcdn.com/cn.svg' width=20> &nbsp; **Chinese** (Simplified) - 简体中文    | zh-CN | [Guy Berryman](https://github.com/Guy-Berryman), [Tianli](https://github.com/TIANLI0), [Konsento](http://github.com/kons10), [HdShare](https://github.com/HdShare) |
| <img src='https://flagcdn.com/tw.svg' width=20> &nbsp; **Chinese** (Traditional) - 繁體中文   | zh-TW | [C. Y. Tseng](https://github.com/Eddie40802)                                          |
| <img src='https://flagcdn.com/cz.svg' width=20> &nbsp; **Czech** - Čeština                   |  cz   | [Michal Šmahel](https://github.com/ceskyDJ/)                                          |
| <img src='https://flagcdn.com/fr.svg' width=20> &nbsp; **French** - Français                 |  fr   | [422.io](https://github.com/iamwinner422)                                             |
| <img src='https://flagcdn.com/de.svg' width=20> &nbsp; **German** - Deutsch                  |  de   | [Prem](https://github.com/prem-k-r/)                                                  |
| <img src='https://flagcdn.com/gr.svg' width=20> &nbsp; **Greek** - Ελληνικά                  |  el   | [Lefteris T.](https://github.com/trlef19)                                             |
| <img src='https://flagcdn.com/in.svg' width=20> &nbsp; **Hindi** - हिंदी                       |  hi   | [XengShi](https://t.me/XengShi), [Prem](https://github.com/prem-k-r/)          |
| <img src='https://flagcdn.com/hu.svg' width=20> &nbsp; **Hungarian** - Magyar                |  hu   | [Zan1456](https://github.com/Zan1456/), [smurf11k](https://github.com/smurf11k/)      |
| <img src='https://flagcdn.com/id.svg' width=20> &nbsp; **Indonesian** - Bahasa Indonesia     |  idn  | [Ayyas-RF](https://github.com/Ayyas-RF/)                                              |
| <img src='https://flagcdn.com/it.svg' width=20> &nbsp; **Italian** - Italiano                |  it   | [Claudio Di Maio](https://github.com/ZiClaud/)                                        |
| <img src='https://flagcdn.com/jp.svg' width=20> &nbsp; **Japanese** - 日本語                 |  ja   | [XengShi](https://t.me/XengShi), [S-H-Y-A](https://github.com/S-H-Y-A/), [Konsento](http://github.com/kons10) |
| <img src='https://flagcdn.com/kr.svg' width=20> &nbsp; **Korean** - 한국어                   |  ko   | [XengShi](https://t.me/XengShi), [eunsunglee7385](https://github.com/eunsunglee7385/), [channel101](https://github.com/channel101/) |
| <img src='https://flagcdn.com/in.svg' width=20> &nbsp; **Marathi** - मराठी                   |  mr   | [Prem](https://github.com/prem-k-r/), [Pratik Lokhande](https://github.com/konprtk), [Anand Naik Gaonkar](https://github.com/anndiy)   |
| <img src='https://flagcdn.com/np.svg' width=20> &nbsp; **Nepali** - नेपाली                    |  ne   | [Bikash Shresha](https://github.com/sthaB-kash/)                                      |
| <img src='https://flagcdn.com/ir.svg' width=20> &nbsp; **Persian** - فارسی                  |  fa   | [AMIRHOSSEIN](https://github.com/AMIRHOSSEIN-AHMADI-IRAN)                               |
| <img src='https://flagcdn.com/pl.svg' width=20> &nbsp; **Polish** - Polski                  | pl | [Dawid Warkowski](https://github.com/dawid9707/)                                         |
| <img src='https://flagcdn.com/br.svg' width=20> &nbsp; **Portuguese** - Português            | pt-BR | [Maycon Vitor Correa](https://github.com/MestreWalla/), [Arthur Guedes](https://github.com/arthurhguedes)    |
| <img src='https://flagcdn.com/ru.svg' width=20> &nbsp; **Russian** - Русский                 |  ru   | [giwi](https://github.com/giwih/), [CodWiz](https://github.com/C0dwiz/)               |
| <img src='https://flagcdn.com/si.svg' width=20> &nbsp; **Slovenian** - Slovenščina           | sl-SI | [Linux-Alex](https://github.com/Linux-Alex/)                                          |
| <img src='https://flagcdn.com/es.svg' width=20> &nbsp; **Spanish** - Español                 | es-ES | [XengShi](https://t.me/XengShi), [Isaac Vergara](https://github.com/zRaidev), [Saúl Palacios](https://github.com/palacios22c)  |
| <img src='https://flagcdn.com/se.svg' width=20> &nbsp; **Swedish** - Svenska                 | sv | [HELLOEMPO](https://github.com/empohello-imamempogitub/)                                 |
| <img src='https://flagcdn.com/in.svg' width=20> &nbsp; **Tamil** - தமிழ்                 | ta | [தமிழ்நேரம்](https://TamilNeram.github.io/)                                                |
| <img src='https://flagcdn.com/th.svg' width=20> &nbsp; **Thai** - ภาษาไทย                 | th | [Prin](https://github.com/prinsasina)                                                |
| <img src='https://flagcdn.com/tr.svg' width=20> &nbsp; **Turkish** - Türkçe                  |  tr   | [Nobody](https://github.com/Nobody9512), [Kerim Ölçer](https://github.com/kerimlcr)   |
| <img src='https://flagcdn.com/ua.svg' width=20> &nbsp; **Ukrainian** - Українська            | uk | [Serhii Lozytskyi](https://github.com/lozik4), [smurf11k](https://github.com/smurf11k/)  |
| <img src='https://flagcdn.com/pk.svg' width=20> &nbsp; **Urdu** - اردو                        |  ur   | [Asfandiyar Khan](https://github.com/asfand-dev)                                      |
| <img src='https://flagcdn.com/uz.svg' width=20> &nbsp; **Uzbek** - O'zbek                    |  uz   | [Firdavs](https://github.com/Firdavs9512/), [S0ME2](https://github.com/S0ME2/)                                            |
| <img src='https://flagcdn.com/vn.svg' width=20> &nbsp; **Vietnamese** - Tiếng Việt           |  vn   | [Diep](https://github.com/diepdo1810/), [Tuan](https://github.com/Tuan1-2-3)          |

Open the [translation workbench](tools/translationTool.html) from the checkout to review missing keys, import a locale, edit drafts locally and export a translation. The [previous URL](tools/languagesAnalysis.html) redirects to the workbench.

If you'd like to contribute quotes in any of the languages used in Skylight, check out [Multilingual Quotes](https://github.com/prem-k-r/multilingual-quotes-api).

## Contributing

Read the [contribution guide](CONTRIBUTING.md) and [verification guide](tests/README.md). Use [Skylight Issues](https://github.com/Thunder-Blaze/Skylight/issues/new/choose) to report a bug, suggest a feature or ask a question. You can also [review proposed changes](https://github.com/Thunder-Blaze/Skylight/pulls) or submit a pull request.

## Privacy

- **No commercialization** — absolutely no ads, paid features, or premium tiers
- **No trackers** — no analytics or background reporting to the project
- **Local settings** — your browser stores your preferences. Network features contact their respective providers. Open-Meteo receives rounded coordinates with your permission. WeatherAPI receives precise coordinates when GPS is enabled. The forecast cache uses a local non-exportable key and omits automatically detected coordinates.
- **Private backups** exclude the forecast cache and its key. Tasks, personal text, links, proxy addresses, location and your weather key are opt-in categories. Backup files are readable as plain text. Only import backups you trust.

For details, see the [Skylight privacy policy](privacy-policy.html).

## License and credits

Copyright (C) 2024-2026 Prem Kumar

Copyright (C) 2023-2025 XengShi

> This extension is the continuation of XengShi's Material You NewTab [(_Learn more_)](https://github.com/prem-k-r/MaterialYouNewTab/discussions/28#discussioncomment-13837571).

Skylight is distributed under the [GNU General Public License v3.0](LICENSE).
