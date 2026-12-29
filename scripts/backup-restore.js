/*
 * Skylight
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// -------------------- Backup-Restore Settings ----------------------
document.getElementById("backupBtn").addEventListener("click", showBackupDialog);
document.getElementById("restoreBtn").addEventListener("click", () => document.getElementById("fileInput").click());
document.getElementById("fileInput").addEventListener("change", validateAndRestoreData);

// New exports are allowlisted. An unfamiliar key on this origin may belong to
// another tool or contain credentials, even if its name sounds innocuous.
const publicSettings = new Set([
    "selectedTheme", "themeColors", "customThemeColor", "customColorVariables", "preferredTheme", "enableDarkModeCheckboxState",
    "firefoxAdaptiveToggleState", "classicBackdropState", "classicWidgets", "bgOpacity", "selectedLanguage", "selectedLanguageMode", "hideTips",
    "hideClockVisible", "digitalCheckboxState", "clocktype", "hourcheckboxState", "hourformat",
    "greetingEnabled", "timeformatField", "greetingField", "userTextVisible",
    "hideWeatherVisible", "hideWeatherCardState", "fahrenheitCheckboxState", "minMaxTempEnabled", "locationHidden",
    "activeSearchMode", "selectedSearchEngine", "selectedSearchEngine-search-on", "selectedSearchEngine-search-with",
    "searchsuggestionscheckboxState", "showShortcutSwitch", "micIconVisible", "aiModeIconVisible",
    "shortcutsCheckboxState", "shortcutsDisplayStatus", "shortcutEditField", "adaptiveIconToggle", "adaptiveIconField",
    "mostVisitedCheckboxState", "mostVisitedCount", "aiToolsCheckboxState", "aiToolsDisplayStatus",
    "bookmarkSortMethod", "bookmarkShowRecentCheckboxState", "bookmarkShowFavoritesCheckboxState",
    "bookmarkShowReadingListCheckboxState", "bookmarkShowFolderCountCheckboxState", "bookmarkRecentCount",
    "bookmarkGridCheckboxState", "bookmarksCheckboxState", "bookmarksDisplayStatus",
    "googleAppsCheckboxState", "googleAppsDisplayStatus", "todoListCheckboxState", "todoListDisplayStatus",
    "motivationalQuotesVisible", "dailyQuoteEnabled"
]);

const privateSettings = {
    weatherKey: { label: "Weather API key", keys: ["weatherApiKey"] },
    location: { label: "Saved weather location and GPS preference", keys: ["weatherLocation", "useGPS"] },
    tasks: { label: "Tasks and completion history", keys: ["todoList", "todoLastUpdateDate"] },
    proxies: { label: "Search proxy URLs and proxy preference", keys: ["proxy", "fallbackProxy", "useproxyCheckboxState"] },
    links: { label: "Shortcuts, icons and custom AI tools", keys: ["shortcutAmount", "aiToolsSettings", "aiCustomTools"] },
    personal: { label: "Personal text and favorite bookmark IDs", keys: ["userText", "bookmarkFavorites"] },
    wallpaper: { label: "Current wallpaper image", keys: ["hasWallpaper"] }
};

function privateGroup(key) {
    if (/^shortcut(?:Name|URL|Icon)\d+$/.test(key)) return "links";
    return Object.keys(privateSettings).find(group => privateSettings[group].keys.includes(key));
}

function isIndependentData(key) {
    // A settings file can never grant permission to contact another weather provider.
    return key === "skylight.meteoConsent.v1" || key.startsWith("mynt-lka-") || key === "mynt-theme-mode" ||
        key.startsWith("mynt.widget.") || key.startsWith("mynt.dashboard.") || key === "mynt.wallpapers.v1";
}

function isBackupSetting(key, include = []) {
    return publicSettings.has(key) || include.includes(privateGroup(key));
}

function isBackupCache(key) {
    return weatherCache.isCacheKey(key) || key.startsWith("quotes_") || key.startsWith("daily_quote_");
}

function isPlainObject(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function hasBackupFields(value, fields) {
    return isPlainObject(value) && Object.keys(value).length === fields.length &&
        fields.every(key => Object.hasOwn(value, key));
}

function validStoredSetting([key, value]) {
    if (typeof value !== "string" || ["__proto__", "constructor", "prototype"].includes(key)) return false;
    // Guard the loop bound used by the shortcut editor and the compound
    // records whose consumers would otherwise discard unparseable data.
    if (key === "shortcutAmount") return /^\d+$/.test(value) && Number(value) <= 50;
    try {
        if (key === "classicWidgets") {
            const selected = JSON.parse(value);
            return Array.isArray(selected) && selected.length <= 5 && new Set(selected).size === selected.length &&
                selected.every(type => ["today", "pomodoro", "notes", "calendar", "progress"].includes(type));
        }
        if (key === "todoList") {
            const tasks = JSON.parse(value);
            return (isPlainObject(tasks) || Array.isArray(tasks)) &&
                Object.values(tasks).every(task => isPlainObject(task) && typeof task.title === "string");
        }
        if (["aiToolsSettings", "aiCustomTools", "bookmarkFavorites"].includes(key)) {
            return Array.isArray(JSON.parse(value));
        }
        return true;
    } catch {
        return false;
    }
}

function isValidBackupFile(backup) {
    if (!isPlainObject(backup) || !isPlainObject(backup.localStorage) || !isPlainObject(backup.indexedDB)) return false;
    const settings = Object.entries(backup.localStorage);
    if (!settings.every(validStoredSetting)) return false;

    // Legacy backups are full snapshots with just these two dictionaries.
    if (!hasBackupFields(backup, ["localStorage", "indexedDB"])) {
        if (!hasBackupFields(backup, ["format", "version", "include", "localStorage", "indexedDB"]) ||
            backup.format !== "mynt-settings" || backup.version !== 1 || !Array.isArray(backup.include) ||
            new Set(backup.include).size !== backup.include.length ||
            !backup.include.every(group => typeof group === "string" && Object.hasOwn(privateSettings, group) &&
                (group === "wallpaper" || settings.some(([key]) => privateGroup(key) === group))) ||
            !settings.every(([key]) => isBackupSetting(key, backup.include)) ||
            backup.include.includes("wallpaper") !== !!backup.indexedDB.backgroundImage) return false;
    }

    const { backgroundImage, lastUpdateTime, imageType } = backup.indexedDB;
    if (!Object.keys(backup.indexedDB).length) return true;
    // Older uploads can omit imageType. All usable images need a timestamp.
    return Object.keys(backup.indexedDB).every(key => ["backgroundImage", timestampKey, imageTypeKey].includes(key)) &&
        hasBackupFields(backgroundImage, ["blob", "isBlob"]) && backgroundImage.isBlob === true &&
        typeof backgroundImage.blob === "string" && /^data:image\/[\w.+-]+;base64,[\da-z+/]+={0,2}$/i.test(backgroundImage.blob) &&
        (typeof lastUpdateTime === "string" || typeof lastUpdateTime === "number") &&
        !!lastUpdateTime && Number.isFinite(new Date(lastUpdateTime).getTime()) &&
        (imageType === undefined || imageType === "random" || imageType === "upload");
}

// Read just the three classic wallpaper records, and only after explicit consent.
// Even a transaction where every individual request succeeded can still abort.
async function backupIndexedDB() {
    const db = await openDatabase();
    const data = {};
    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(storeName, "readonly");
            const store = transaction.objectStore(storeName);
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error || new Error("Image read cancelled."));
            for (const key of ["backgroundImage", timestampKey, imageTypeKey]) {
                const request = store.get(key);
                request.onsuccess = () => {
                    if (request.result !== undefined) data[key] = request.result;
                };
            }
        });
    } finally {
        db.close();
    }
    if (data.backgroundImage instanceof Blob) {
        const blob = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reader.onabort = () => reject(reader.error || new Error("Image read cancelled."));
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(data.backgroundImage);
        });
        data.backgroundImage = { blob, isBlob: true };
    }
    return data;
}

async function createSettingsBackup(include = []) {
    const settings = Object.fromEntries(Object.keys(localStorage)
        .filter(key => isBackupSetting(key, include)).map(key => [key, localStorage.getItem(key)]));
    const images = include.includes("wallpaper") ? await backupIndexedDB() : {};
    const backup = { format: "mynt-settings", version: 1, include, localStorage: settings, indexedDB: images };
    if (!isValidBackupFile(backup)) throw new Error("Unable to read selected data.");
    return backup;
}

function downloadBackup(backup) {
    const date = new Date();
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const type = backup.format === "mynt-dashboard-data" ? "Dashboard" : "Backup";
    const link = document.createElement("a");
    link.download = "Skylight_" + type + "_" + day + month + date.getFullYear() + ".json";
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    try {
        link.href = url;
        document.body.append(link);
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

// The programmatic entry point still downloads immediately. No saved choices
// or ambient click events can silently opt the next export into private data.
async function backupData({ include = [] } = {}) {
    try {
        downloadBackup(await createSettingsBackup(include));
        return true;
    } catch {
        void alertPrompt(getTranslation("failedbackup") + "Could not read the selected data.");
        return false;
    }
}

// Keep a journal of successful writes only. A persistent quota error on a
// replacement must leave its original value intact. Roll back in reverse order.
function applyBackupChanges(changes) {
    const journal = [];
    const write = (key, value) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    function undo() {
        for (const [key, before, after] of journal.reverse()) {
            if (localStorage.getItem(key) === after) write(key, before);
        }
    }
    try {
        for (const [key, value] of changes) {
            const before = localStorage.getItem(key);
            if (before === value) continue;
            write(key, value);
            journal.push([key, before, value]);
        }
    } catch (error) {
        undo();
        throw error;
    }
    return undo;
}

function replaceSettings(entries, include = Object.keys(privateSettings)) {
    const changes = new Map(entries.filter(([key]) => !isIndependentData(key) && !isBackupCache(key)));
    for (const key of Object.keys(localStorage)) {
        if (changes.has(key) || isIndependentData(key)) continue;
        if (isBackupSetting(key, include) || isBackupCache(key)) changes.set(key, null);
    }
    // Restoring an actual image detaches the old light/dark pairing. The
    // wallpaper library stays on this device and can be selected again.
    if (include.includes("wallpaper")) changes.set("mynt.wallpapers.v1", null);
    return applyBackupChanges(changes);
}

// Validate and decode first. Commit local settings only after the final image
// request succeeds, while the transaction can still be aborted on a quota error.
async function restoreData(backup) {
    if (!isValidBackupFile(backup)) throw new Error(getTranslation("invalidBackup"));
    const settings = Object.entries(backup.localStorage);
    // Legacy files have no consent metadata. Restore their wallpaper as a
    // snapshot, but leave whole private categories absent from the file alone.
    const include = backup.include || ["wallpaper", ...settings.map(([key]) => privateGroup(key)).filter(Boolean)];
    const { backgroundImage, lastUpdateTime, imageType } = backup.indexedDB;
    if (!include.includes("wallpaper")) {
        replaceSettings(settings, include);
        cancelWeatherRequests();
        return;
    }

    const images = new Map();
    if (backgroundImage) {
        const preview = new Image();
        preview.src = backgroundImage.blob;
        await preview.decode();
        images.set("backgroundImage", base64ToBlob(backgroundImage.blob));
        images.set(timestampKey, lastUpdateTime);
        images.set(imageTypeKey, imageType || "upload");
    }

    const db = await openDatabase();
    let undo;
    try {
        await new Promise((resolve, reject) => {
            const transaction = db.transaction(storeName, "readwrite");
            const store = transaction.objectStore(storeName);
            let failure;
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(failure || transaction.error || new Error("Image write cancelled."));
            try {
                invalidateWallpaper();
                // Leave any unrelated records in the store untouched.
                let last;
                for (const key of ["backgroundImage", timestampKey, imageTypeKey]) {
                    last = images.has(key) ? store.put(images.get(key), key) : store.delete(key);
                }
                last.onsuccess = () => {
                    try {
                        undo = replaceSettings(settings, include);
                    } catch (error) {
                        failure = error;
                        transaction.abort();
                    }
                };
            } catch (error) {
                failure = error;
                transaction.abort();
            }
        });
    } catch (error) {
        undo?.();
        throw error;
    } finally {
        db.close();
    }
    cancelWeatherRequests();
}

function base64ToBlob(base64) {
    const [metadata, data] = base64.split(",");
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: metadata.slice(5, -7) });
}

// A private dashboard archive is data only. Never restore an active board,
// module URL, raw storage key, network widget, or executable configuration.
function validOfflineData(type, data) {
    const text = value => typeof value === "string";
    const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
    const hex = color => text(color) && /^#[\da-f]{6}$/i.test(color);
    const day = value => text(value) && /^\d{4}-\d\d-\d\d$/.test(value) &&
        Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
    const id = value => text(value) && /^[\w-]{1,80}$/.test(value);
    const records = (key, fields, valid) => {
        const items = data[key];
        return Array.isArray(items) && items.length <= 10000 && items.every(item =>
            hasBackupFields(item, fields) && valid(item)) &&
            (!fields.includes("id") || (items.every(item => id(item.id)) &&
                new Set(items.map(item => item.id)).size === items.length));
    };

    switch (type) {
        case "notes":
            return hasBackupFields(data, ["notes", "active"]) && id(data.active) &&
                records("notes", ["id", "text", "pinned"], item =>
                    text(item.text) && item.text.length <= 20000 && typeof item.pinned === "boolean") &&
                (!data.notes.length || data.notes.some(item => item.id === data.active));
        case "calendar":
            return hasBackupFields(data, ["events"]) && records("events", ["id", "date", "time", "title"], item =>
                text(item.title) && day(item.date) && text(item.time) &&
                (item.time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)));
        case "habits":
            return hasBackupFields(data, ["habits"]) && records("habits", ["id", "title", "days"], item =>
                text(item.title) && Array.isArray(item.days) && item.days.every(day));
        case "kanban":
            return hasBackupFields(data, ["cards"]) && records("cards", ["id", "title", "stage"], item =>
                text(item.title) && ["To do", "In progress", "Done"].includes(item.stage));
        case "countdown":
            return hasBackupFields(data, ["title", "target"]) && text(data.title) &&
                Number.isInteger(data.target) && Number.isFinite(new Date(data.target).getTime());
        case "snippets":
            return hasBackupFields(data, ["snippets"]) && records("snippets", ["title", "code"], item =>
                text(item.title) && text(item.code));
        case "sketch": {
            if (!hasBackupFields(data, ["aspect", "strokes", "size", "color"]) || !hex(data.color) ||
                !integer(data.size, 1, 24) || !Array.isArray(data.strokes) || data.strokes.length > 180) return false;
            if (!data.strokes.length) return data.aspect === 0;
            let count = 0;
            return Number.isFinite(data.aspect) && data.aspect >= .02 && data.aspect <= 50 &&
                records("strokes", ["color","size","points"], stroke => {
                    if (!Array.isArray(stroke.points)) return false;
                    count += stroke.points.length;
                    return count <= 9600 && hex(stroke.color) && integer(stroke.size, 1, 4095) &&
                        stroke.points.length > 0 && stroke.points.length % 2 === 0 &&
                        stroke.points.every(point => integer(point, 0, 4095));
                });
        }
        case "palette":
            return hasBackupFields(data, ["seed", "variation", "swatches"]) && hex(data.seed) &&
                integer(data.variation, 0, 5) && records("swatches", ["hex", "locked"],
                    swatch => hex(swatch.hex) && typeof swatch.locked === "boolean") && data.swatches.length === 4;
        case "water":
            return hasBackupFields(data, ["day", "goal", "count"]) && day(data.day) &&
                integer(data.goal, 1, 24) && integer(data.count, 0, 999);
        case "meeting":
            return hasBackupFields(data, ["instant", "zones"]) &&
                integer(data.instant, -62135596800000, 253402300799999) &&
                Array.isArray(data.zones) && data.zones.length === 2 && data.zones.every(zone => {
                    if (!text(zone) || zone.length > 100) return false;
                    try { new Intl.DateTimeFormat("en", {timeZone:zone}); return true; }
                    catch { return false; }
                });
        case "stopwatch":
            return hasBackupFields(data, ["elapsed", "startedAt", "laps"]) && data.startedAt === null &&
                Number.isSafeInteger(data.elapsed) && data.elapsed >= 0 &&
                Array.isArray(data.laps) && data.laps.length <= 10000 &&
                data.laps.every((split, i) => integer(split, data.laps[i - 1] ?? 0, data.elapsed));
        default:
            return false;
    }
}

function validateDashboardArchive(archive, catalog) {
    const { MAX_BOARDS, MAX_TILES, preset, tile, validatePack } = catalog;
    if (!hasBackupFields(archive, ["format", "version", "boards"]) || archive.format !== "mynt-dashboard-data" ||
        archive.version !== 1 || !Array.isArray(archive.boards) || !archive.boards.length ||
        archive.boards.length > MAX_BOARDS || !archive.boards.every(board =>
            hasBackupFields(board, ["name", "widgets"]) && Array.isArray(board.widgets) &&
            board.widgets.length && board.widgets.length <= MAX_TILES && board.widgets.every(item =>
                hasBackupFields(item, ["type", "data"]) && validOfflineData(item.type, item.data)))) {
        throw new Error("Invalid dashboard archive.");
    }
    // Rebuild the layout from bundled defaults. The same catalog validator
    // checks names and types for both new installations and restored copies.
    return archive.boards.map(board => validatePack({
        ...preset("Custom"), name: board.name, tiles: board.widgets.map(item => tile(item.type))
    }));
}

async function createDashboardArchive(scope = "all") {
    const catalog = await import("../dashboard/catalog.js");
    const boards = [];
    const sources = scope === "classic" ? [] : catalog.parseState(localStorage.getItem(catalog.KEY)).boards;
    if (scope !== "boards") sources.push({
        name: getTranslation("classicWidgetsTitle"),
        tiles: ["notes", "calendar"].map(type => ({type, id: "classic-" + type}))
    });
    for (const board of sources) {
        const widgets = [];
        for (const { id, type } of board.tiles) {
            if (!["notes", "calendar", "habits", "kanban", "countdown", "snippets",
                "sketch", "palette", "water", "meeting", "stopwatch"].includes(type)) continue;
            const data = JSON.parse(localStorage.getItem(catalog.DATA + id));
            // Record a split at export time without changing the running timer.
            if (type === "stopwatch" && Number.isSafeInteger(data?.startedAt) && data.startedAt >= 0) {
                data.elapsed += Math.max(0, Date.now() - data.startedAt);
                data.startedAt = null;
            }
            if (data !== null) widgets.push({ type, data });
        }
        if (widgets.length) boards.push({ name: board.name, widgets });
    }
    if (!boards.length) return null;
    if (boards.length > catalog.MAX_BOARDS) throw new RangeError("Export Classic and dashboards separately.");
    const archive = { format: "mynt-dashboard-data", version: 1, boards };
    validateDashboardArchive(archive, catalog);
    return archive;
}

async function restoreDashboardArchive(archive) {
    const catalog = await import("../dashboard/catalog.js");
    const packs = validateDashboardArchive(archive, catalog);
    const raw = localStorage.getItem(catalog.KEY);
    const state = catalog.parseState(raw);
    if (state.boards.length + packs.length > catalog.MAX_BOARDS) throw new Error("Dashboard limit reached.");
    const changes = new Map();
    for (const [index, pack] of packs.entries()) {
        const board = catalog.install(pack);
        for (const [i, item] of board.tiles.entries()) {
            const key = catalog.DATA + item.id;
            if (localStorage.getItem(key) !== null) throw new Error("Widget already exists.");
            changes.set(key, JSON.stringify(archive.boards[index].widgets[i].data));
        }
        state.boards.push(board);
    }
    const next = JSON.stringify(state);
    catalog.parseState(next);
    if (localStorage.getItem(catalog.KEY) !== raw) throw new Error("Dashboard changed.");
    // Publish the boards last, after their contents have been written.
    changes.set(catalog.KEY, next);
    applyBackupChanges(changes);
}

// All strings in the dialog are labels and counts. Never preview a key, URL,
// filename, task title or note in an error message or the contents summary.
function backupElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
}

function makeBackupDialog(trigger, title, action, commit, failure, onSuccess) {
    if (!document.getElementById("backupStyles")) {
        const styles = document.createElement("link");
        styles.id = "backupStyles";
        styles.rel = "stylesheet";
        styles.href = "dashboard/backup.css";
        document.head.append(styles);
    }
    const dialog = document.createElement("dialog");
    dialog.id = "backupDialog";
    dialog.lang = "en";
    dialog.setAttribute("aria-labelledby", "backupTitle");
    dialog.setAttribute("aria-describedby", "backupDescription");
    const heading = backupElement("h2", "", title);
    heading.id = "backupTitle";
    const description = backupElement("p", "backup-description");
    description.id = "backupDescription";
    const body = backupElement("div", "backup-body");
    body.setAttribute("role", "region");
    body.setAttribute("aria-label", "Backup contents");
    const header = backupElement("header", "backup-header");
    const footer = backupElement("footer", "backup-footer");
    const error = backupElement("p", "backup-error");
    error.setAttribute("role", "alert");
    const cancel = backupElement("button", "backup-cancel", getTranslation("cancelText"));
    cancel.lang = document.documentElement.lang;
    const submit = backupElement("button", "backup-submit", action);
    cancel.type = submit.type = "button";
    header.append(heading, description);
    footer.append(error, cancel, submit);
    dialog.append(header, body, footer);
    document.body.append(dialog);

    dialog.addEventListener("keydown", event => event.stopPropagation());
    dialog.addEventListener("close", () => {
        dialog.remove();
        if (dialog.returnValue === "success" && onSuccess) onSuccess();
        // Native dialogs normally restore focus synchronously. The queued
        // close event can arrive after the user has already selected a field.
        else if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
    });
    cancel.onclick = () => dialog.close();
    dialog.oncancel = event => {
        if (cancel.disabled) event.preventDefault();
    };
    submit.onclick = async () => {
        error.textContent = "";
        submit.disabled = cancel.disabled = true;
        body.inert = true;
        header.inert = true;
        dialog.setAttribute("aria-busy", "true");
        try {
            await commit();
            dialog.close("success");
        } catch {
            error.textContent = failure;
            submit.disabled = cancel.disabled = false;
            body.inert = false;
            header.inert = false;
            dialog.removeAttribute("aria-busy");
            submit.focus();
        }
    };
    return { dialog, description, header, body, submit, cancel, error };
}

function dashboardSummary(archive) {
    const count = archive.boards.reduce((sum, board) => sum + board.widgets.length, 0);
    const boards = archive.boards.length;
    return count + (count === 1 ? " saved widget" : " saved widgets") + " across " +
        boards + (boards === 1 ? " dashboard" : " dashboards");
}

function showBackupDialog() {
    if (document.getElementById("backupDialog")) return;
    let keys;
    try {
        keys = Object.keys(localStorage);
    } catch {
        void alertPrompt(getTranslation("failedbackup") + "Storage is unavailable.");
        return;
    }
    let archive;
    const choices = new Map();
    const selection = () => [...choices].filter(([, input]) => input.checked).map(([group]) => group);
    const ui = makeBackupDialog(document.getElementById("backupBtn"), "Create a backup", "Download settings",
        async () => downloadBackup(dashboard.checked ? archive : await createSettingsBackup(selection())),
        "Could not create this file. Check the selected data and try again.");
    ui.description.textContent = "Anyone with this JSON file can read it. Keep private backups somewhere safe.";
    const modes = backupElement("div", "backup-modes");
    modes.setAttribute("role", "radiogroup");
    modes.setAttribute("aria-label", "Backup type");
    function mode(label, checked) {
        const option = backupElement("label", "");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "backupType";
        radio.checked = checked;
        option.append(radio, backupElement("span", "", label));
        modes.append(option);
        return radio;
    }
    const settings = mode("Settings", true);
    const dashboard = mode("Dashboard data", false);
    ui.header.append(modes);

    const summary = backupElement("p", "backup-summary");
    summary.setAttribute("role", "status");
    const options = document.createElement("fieldset");
    options.append(backupElement("legend", "", "Include private data"));
    const settingsPanel = backupElement("div", "backup-panel");
    const count = keys.filter(key => publicSettings.has(key)).length;
    settingsPanel.append(backupElement("strong", "", count + (count === 1 ? " preference" : " preferences")),
        backupElement("p", "", "Theme, language, layout, search and display settings."), options,
        backupElement("p", "backup-note", "Dashboard data, photo albums, wallpaper collections, caches and translation drafts stay on this device."));
    for (const [group, { label }] of Object.entries(privateSettings)) {
        const row = backupElement("label", "backup-choice");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = "include";
        checkbox.value = group;
        checkbox.disabled = !keys.some(key => privateGroup(key) === group && key !== "todoLastUpdateDate");
        row.append(checkbox, backupElement("span", "", label));
        if (checkbox.disabled) row.append(backupElement("small", "", "None saved"));
        choices.set(group, checkbox);
        options.append(row);
    }
    function updateSummary() {
        const count = selection().length;
        summary.textContent = count ? count + (count === 1 ? " private category included" : " private categories included") :
            "No private data selected";
    }
    options.onchange = updateSummary;
    updateSummary();
    const archivePanel = backupElement("div", "backup-panel");
    archivePanel.hidden = true;
    const scope = document.createElement("select");
    scope.setAttribute("aria-label", "Widget data to include");
    scope.add(new Option("Classic and dashboards", "all"));
    scope.add(new Option("Classic only", "classic"));
    scope.add(new Option("Dashboards only", "boards"));
    if (keys.some(key => ["mynt.widget.classic-notes", "mynt.widget.classic-calendar"].includes(key))) {
        archivePanel.append(scope);
    }
    const details = backupElement("strong", "");
    details.setAttribute("role", "status");
    archivePanel.append(details,
        backupElement("p", "", "Includes saved notes, calendar events, habits, Kanban cards, countdowns, code snippets, sketches, palettes, water logs, meeting times and paused stopwatch snapshots."),
        backupElement("p", "", "Restore adds inactive copies with default layouts. Your current dashboard stays active."),
        backupElement("p", "backup-note", "Excludes connected widgets, media, layouts, packs and settings. To include shared tasks, select Tasks in Settings."));
    ui.body.append(settingsPanel, archivePanel);
    ui.dialog.querySelector("footer").prepend(summary);
    let revision = 0;
    scope.onchange = modes.onchange = async () => {
        const current = ++revision;
        ui.error.textContent = "";
        settingsPanel.hidden = summary.hidden = dashboard.checked;
        archivePanel.hidden = settings.checked;
        ui.body.scrollTop = 0;
        ui.submit.textContent = dashboard.checked ? "Download archive" : "Download settings";
        ui.submit.disabled = dashboard.checked;
        if (!dashboard.checked) return;
        details.textContent = "Checking saved widgets…";
        try {
            const result = await createDashboardArchive(scope.value);
            if (current !== revision) return;
            archive = result;
            details.textContent = archive ? dashboardSummary(archive) : "No supported widget data saved yet";
            if (dashboard.checked) ui.submit.disabled = !archive;
        } catch (error) {
            if (current !== revision) return;
            details.textContent = error instanceof RangeError
                ? "Export Classic and dashboards separately to stay within the dashboard limit."
                : "Could not read all saved widgets. No archive was created.";
        }
    };
    ui.dialog.showModal();
}

async function validateAndRestoreData(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || document.getElementById("backupDialog")) return;
    let source, backup, archive;
    try {
        source = await file.text();
    } catch {
        await alertPrompt(getTranslation("restorefailed") + "Could not read the selected file.");
        return;
    }
    try {
        backup = JSON.parse(source);
        archive = backup?.format === "mynt-dashboard-data";
        if (archive) validateDashboardArchive(backup, await import("../dashboard/catalog.js"));
        else if (!isValidBackupFile(backup)) throw new Error();
    } catch {
        await alertPrompt(getTranslation("invalidBackup"));
        return;
    }
    if (document.getElementById("backupDialog")) return;
    const ui = makeBackupDialog(document.getElementById("restoreBtn"),
        archive ? "Restore dashboard data?" : "Restore settings?", archive ? "Add copies" : "Restore settings",
        () => archive ? restoreDashboardArchive(backup) : restoreData(backup),
        archive ? "Could not add these copies. Check your dashboard limit and available storage." :
            "Could not restore this backup. Check the file and available storage.",
        async () => {
            await alertPrompt(getTranslation("restorecompleted"));
            location.reload();
        });
    ui.description.textContent = "Only restore a file from a source you trust.";
    if (archive) {
        ui.body.append(backupElement("strong", "", dashboardSummary(backup)), backupElement("p", "",
            "Adds new inactive dashboards with default layouts. Existing boards, widgets and settings stay unchanged."));
    } else {
        const groups = backup.include || Object.keys(privateSettings).filter(group =>
            Object.keys(backup.localStorage).some(key => privateGroup(key) === group) ||
            (group === "wallpaper" && backup.indexedDB.backgroundImage));
        ui.body.append(backupElement("strong", "", backup.include ? "Settings backup" : "Legacy backup"),
            backupElement("p", "", backup.include ?
                "Replaces preferences and the selected categories. Omitted private data stays on this device." :
                "Replaces settings, the current wallpaper and any private categories listed below."));
        if (groups.length) {
            const items = backupElement("ul", "backup-list");
            for (const group of groups) items.append(backupElement("li", "", privateSettings[group].label));
            ui.body.append(items);
        }
    }
    ui.cancel.autofocus = true;
    ui.dialog.showModal();
}

// ------------------- Reset Settings ----------------------------
const resetbtn = document.getElementById("resetsettings");

// Clear settings while retaining independent dashboard and translator data.
resetbtn.addEventListener("click", async () => {
    const confirmationMessage = translations[currentLanguage]?.confirmRestore || translations["en"].confirmRestore;

    if (await confirmPrompt(confirmationMessage)) {
        try {
            replaceSettings([]);
            localStorage.removeItem("skylight.meteoConsent.v1");
            cancelWeatherRequests();
            invalidateWallpaper();
            location.reload();
        } catch {
            await alertPrompt("Could not reset settings. Check your browser storage and try again.");
        }
    }
});
