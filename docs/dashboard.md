# Using the widget dashboard

Click the round **Settings** button. Open **Widget gallery** to add one or more cards or **Widgets and dashboards** to select a starting layout. A preview lists the cards and their data requirements. **Create dashboard** adds a new dashboard and selects it. Return to **Settings → Widgets and dashboards → Classic** to switch back. Changing dashboards leaves your saved cards intact.

Choose **Select multiple** to build a layout from several cards at once. Selecting a card adds it to the list at the top. The list follows your selection order and survives changes to search or category. Select a name in the list to remove it. **Add** places all selected cards in the editor. **Undo** removes them together. Choose **Save** to keep the layout.

Use the star on a card to save it to **Favorites**. Gallery search matches translated names as well as English names. To make your own card, open [Widget Studio](studio.md). You can also [browse ten ready-to-use packs](community.md) or remix an installed pack.

## Classic widgets

Until weather is set up, the local week view highlights today. Select another day to open that date in Classic’s calendar, even if you’ve hidden the bottom row. Use the arrow keys to move between dates, Home and End to reach the edges of the week, and Enter to open a date.

Open **Settings → Classic widgets**. Check the cards you want to see, or uncheck all five to remove the row. These choices apply only to Classic and sync across open tabs in the same browser profile.

| Widget | On the new tab | When opened |
| --- | --- | --- |
| Today | Completed count and progress. Task titles stay inside the list. | Add, pin, complete or edit shared tasks. |
| Focus timer | Start, pause or resume without opening the card. | Set focus and break lengths, reset the clock or switch phases. |
| Quick notes | The first line of the saved note is visible on the new tab. | Write, pin, search or download notes as plain text. |
| Calendar | Today's date in the selected language. | Plan events, add weekly dates or import a calendar. |
| Year progress | The portion of this year that has passed. | Check the current month and year together. |

The first three are on by default. Select a card to open it. Press **Escape** or choose **Close** to return to the tab. Hiding a card keeps its data. The full widget loads only when you open it. Today shares your to-do list across layouts. Classic has its own notebook, event list and timer, separate from the copies you add to a dashboard.

## Choose a starting layout

Classic starts with a locally bundled waterfall background and dark controls. The background stays in place when you add cards, edit a dashboard or switch layouts. Your saved theme and any wallpaper you upload take priority. Clear an uploaded wallpaper to see the built-in scene again. For a solid color, turn off **Settings → Appearance → Waterfall background**. This preference applies to every layout.

The analog clock greets you in the current language. Select the greeting to edit it. Clearing the text and leaving the field brings back the automatic greeting.

| Layout | Starting contents |
| --- | --- |
| Classic | Waterfall, clock, editable greeting, weather, search, Today, Focus timer and Quick notes |
| Minimal | Search and the existing shortcut bar |
| Today | Shared tasks, clock and weather |
| Productivity | Tasks, calendar, notes and focus timer |
| Developer | Public GitHub activity, snippets, Hacker News and developer tools |
| Student | Calendar, countdown, tasks, focus timer and notes |
| Custom | Empty grid with search and shortcuts hidden |

Keep **Original clock and weather** selected to show the familiar clock, greeting and weather above your cards. Dedicated clock or weather cards take the place of their original counterpart. This preference belongs to your dashboard and is excluded from shared packs. The search field, search engine row and shortcut bar have separate visibility controls. Use the **Search With** button to switch between web engines and site search. Small screens retain the dropdown. To see the original shortcut bar, also enable it in Settings. Hiding weather in Settings takes precedence.

**Set up weather** opens **Settings → Weather**. To use forecasts without a key, enable **Use Open-Meteo** and approve the location prompt. You can save a city before enabling the switch. Otherwise IPinfo estimates your location, or Skylight uses GPS if you enabled it. Skylight rounds coordinates to one decimal place before sending them to Open-Meteo. Forecast data comes from [Open-Meteo](https://open-meteo.com/) and city search uses [GeoNames](https://www.geonames.org/). This integration uses the [free non-commercial service](https://open-meteo.com/en/terms).

For WeatherAPI, leave Open-Meteo off and [add your own key](Get_WeatherAPI_Key.html). Turning off Open-Meteo clears its cached forecast and turns off GPS. An existing WeatherAPI key is retained. **Try again** retries a temporary failure without reloading your tab.

In Firefox, open **Settings → Online features** to allow local weather, typed suggestions or remote icons. Firefox stores each grant separately. Turn one off to stop its requests. If your Firefox version lacks data permission support, these transfers stay off. Explicitly submitted searches and local cards remain available.

## Edit a layout

1. Choose **Settings → Edit layout**. Select the name on the left to rename the dashboard or change the original widgets, search, shortcut visibility, spacing and typeface.
2. Drag the dotted handle onto another card to reorder it. Move toward the top or bottom edge to scroll. Press Escape during a drag to cancel it. With keyboard focus on the handle, use the arrow keys. Cards flow in that order, with one to four columns depending on available space.
3. Drag the lower corner to resize or focus it and use the arrow keys. Open **•••** to rename a card or change its row, column, corner radius, opacity and blur settings. Right-click or hold a card heading to open the same controls.
4. **Hide** preserves the card's data and stops its module. Use **Show widget** while editing to restore it. **Duplicate** starts a separate instance. Both copies of Today show the same tasks.
5. Use **Undo** and **Redo** for layout changes. **Restore defaults** under layout settings resets sizing, visibility and style while keeping your cards. **Save** locks the layout. **Cancel** or Escape discards the layout edits. Changes made inside existing cards, such as completing a task or editing a note, save separately.

Keep up to 12 dashboards with 32 cards each and 48 installed packs. Browser storage quotas can impose lower limits. A change saved in another tab updates open dashboards. If you are editing a layout, cancel the edit to see the latest version.

## Available cards

The gallery contains 36 card types. The [Everyday tools pack](packs/everyday-tools.skylight.json) collects the six latest additions into one offline layout.

| Group | Cards and behavior |
| --- | --- |
| Productivity | Today, Quick notes, Calendar, Focus timer, **Stopwatch**, **Meeting planner**, Countdown, Habits and Kanban help you track work and dates. |
| Essentials | World clock supports analog or digital display and up to six extra time zones. Weather shows hourly data, sunrise, sunset and air quality when available. Calculator, Unit converter, Battery and Year progress run locally. Battery requires browser support. |
| Search and links | Quick search remembers its own provider and sends queries only on submission. Shortcut collection lets you choose a subset of your saved links, even with the original shortcut bar hidden. Collections use local initials and exclude browsing history. |
| Connected | GitHub reads public activity, repositories, issues and pull requests. Hacker News, RSS reader, Currency and Service status fetch data when requested. The cards show the destination and reuse cached results. |
| Developer | Developer tools formats JSON, converts Base64 and generates UUIDs. Code snippets stores text locally. |
| Personal | Photo frame plays local slideshows. Music plays files selected on this device. Ambient sounds generates background noise on request. Daily quote, Vocabulary and Random facts include offline reading material. |
| Personal tools | **Sketchpad**, **Color palette**, **Breathing** and **Water tracker** work offline. |
| Custom widget | Build a card with up to ten blocks in Studio. Combine headings, text, links, clocks, dates, counters, dividers and progress bars. Select **Edit design** on an existing custom card or reading collection to reopen it in Studio. |
| Code widget | Write HTML and CSS inside an isolated card. See [the code editor guide](studio.md#code-widgets) for the supported markup and optional local JavaScript. |

Connected cards require the provider to allow the request. Use public HTTPS feed addresses and Statuspage-compatible status sites. Rate limits, unavailable services and cross-origin restrictions can prevent refreshes. The extension does not use a proxy to bypass them. Music controls apply to the selected files. The timer displays its deadline when a tab is reopened. It does not run a background alarm when every tab is closed.

### Six new offline tools

![Everyday tools with example data](everyday-tools.png)

- **Sketchpad** accepts mouse, touch and pen input. With the canvas focused, move with the arrow keys and press **Space** to start or stop drawing. Undo, redo and clear work on whole strokes. Choose **PNG** to download the drawing. Each card holds up to 180 strokes and 4,800 points. Undo remembers up to 50 changes in the current session.
- **Color palette** builds four swatches around a seed color. Type a six-digit hex value or choose a color, lock any swatches you want to keep, and regenerate the others. **Copy** puts the selected hex code on your clipboard. The dashboard theme stays unchanged.
- **Meeting planner** compares your local date and time with two selected time zones. Move the slider or enter a local time. **Shared hours** highlights the intersection of 09:00–17:00 in all three zones on that date. Check the weekday as well as the hour when planning across midnight. The planner sends no invitations.
- **Stopwatch** keeps time across reloads. **Lap** records both the most recent interval and total elapsed time. Pause to review the list, resume or reset.
- **Breathing** guides a four-second inhale and six-second exhale. Choose a one-, two-, three- or five-minute session. The duration is saved. An active session stays in its tab. Reduced-motion mode keeps the cues without the expanding animation.
- **Water tracker** counts glasses toward a goal you choose. Use **Undo** to remove the last glass. Local midnight resets the count and keeps your goal.

### Find a note

Open **Quick notes** and select the magnifier or press **Ctrl/⌘+F** while the notebook has focus. Search looks through each note’s title and text. Use the arrow keys and Enter to open a match. Escape returns to the editor. The download button saves the current editor text, even if browser storage is full.

### Plan a week or import a calendar

Select a date, enter a title and optionally a local time. Choose **Weekly × 4** to make four independently editable dates. The first date counts as the first week.

**Upcoming** shows up to three events after the selected date. Pick an event to jump to its day. **Export calendar** downloads the saved events as an iCalendar (`.ics`) file with local times and all-day dates. Weekly entries are independent occurrences so edits and deletions are preserved.

Open **Import calendar** and choose an iCalendar file of up to 1 MB and 1,000 events. Review the count before choosing **Import events**. Only titles and single start dates or times are copied. UTC times are converted to device time on import. Floating local times and all-day dates retain their values. Recurrence rules, named time zones, cancelled entries and unsupported formats are skipped. The importer ignores alarms, attachments, links, descriptions and event duration. Importing the same date, time and title again skips duplicates. No calendar account is connected.

## Install and share

1. Save [Everyday tools](packs/everyday-tools.skylight.json), [Reading hour](packs/reading-hour.skylight.json) or [Kitchen garden](packs/garden.skylight.json) locally. On GitHub, use **Download raw file**.
2. Choose **Import pack** and select the file. Review the cards and example text. **Install in library** makes its cards available from the gallery. **Create dashboard** uses the complete layout.
3. Choose **Download pack** on a gallery item to share that card. Choose **Export** beside a dashboard to share its layout. Both options save a `.skylight.json` file. You can still import `.mynt.json` packs. Uninstalling a pack leaves existing dashboards intact.

Packs include layout names, card types and styles, visibility preferences, reading entries, custom text, link destinations, HTML, CSS and initial counter values. Review those fields before sharing. Notes, events, snippet contents, local JavaScript, photos, API keys and feed addresses stay separate. See the [pack format and contribution guide](widget-development.md).

## Appearance and data

**Appearance** manages local wallpaper collections, light and dark pairs, optional image-derived colors and theme files. The collection supports 32 images of up to 12 MB each. A theme export shares colors and mode. It excludes wallpaper files.

Widget contents live in the browser profile. A general settings backup saves which Classic widgets are visible. Today follows the shared to-do list's backup and daily rollover rules. Use **Backup → Dashboard data** for private widget content, including Classic notes and events. See [backup and restore](backup.md) for the supported data and recovery procedure.

Removing a widget and saving, or deleting its dashboard, clears its private card data. Shared tasks and photo albums remain. To delete album images, choose **Clear** inside the photo frame. If the frame has already been removed, open **Saved albums** to recover it first. Clearing browser site data or removing the extension can erase the local libraries.
