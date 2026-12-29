// @ts-check
import {defaultDesign, validDesign} from "./design.js";
import {defaultMarkup, checkMarkup} from "./markup.js";
/** @import {LayoutPack, Board, Tile, DashboardState, Definition} from "./api" */
// Only these packaged modules may be loaded. Packs have no module URL or executable fields.
/** @type {Record<string, [string, string, string, string, Tile["height"]?][]>} */
const groups = {
    Productivity: [
        ["today", "Today", "Check off tasks from your existing list.", "✓"],
        ["notes", "Quick notes", "Pin ideas and save changes as you type.", "✎"],
        ["calendar", "Calendar", "Browse the month and plan local events.", "▦", 2],
        ["pomodoro", "Focus timer", "Alternate focus sessions and breaks.", "◴"],
        ["stopwatch", "Stopwatch", "Time an activity and compare lap splits.", "◷"],
        ["meeting", "Meeting planner", "Find a time that works across time zones.", "◫", 2],
        ["countdown", "Countdown", "Keep an upcoming date in view.", "◷"],
        ["habits", "Habits", "Track daily routines and streaks.", "◉"],
        ["kanban", "Kanban", "Move work between columns.", "▥", 2]
    ],
    Essentials: [
        ["search", "Quick search", "Search with a provider you choose.", "⌕"],
        ["shortcuts", "Shortcut collection", "Group saved shortcuts on this dashboard.", "↗"],
        ["clock", "World clock", "Digital and analog time across time zones.", "◷"],
        ["weather", "Weather", "See details from your existing forecast.", "☀"],
        ["calculator", "Calculator", "Run basic and scientific calculations.", "±", 2],
        ["converter", "Unit converter", "Convert measurements offline.", "⇄", 2],
        ["battery", "Battery", "Check the charge on supported browsers.", "ϟ"],
        ["progress", "Year progress", "See how much of the month and year has passed.", "◔"]
    ],
    Connected: [
        ["github", "GitHub", "Look up public activity and projects.", "⑂", 2],
        ["hackernews", "Hacker News", "Read top technology stories.", "Y", 2],
        ["rss", "RSS reader", "Read a feed from a site you choose.", "◩", 2],
        ["currency", "Currency", "Convert using cached exchange rates.", "¤"],
        ["status", "Service status", "Check a service you choose.", "⌁"]
    ],
    Developer: [
        ["devtools", "Developer tools", "Format JSON, convert Base64 and generate UUIDs.", "{}", 2],
        ["snippets", "Code snippets", "Keep reusable code on this device.", "</>", 2]
    ],
    Personal: [
        ["breathing", "Breathing", "Follow a paced breathing exercise.", "◎"],
        ["water", "Water tracker", "Log glasses of water toward a daily goal.", "◒"],
        ["sketch", "Sketchpad", "Draw a quick sketch and save it as a PNG.", "✎", 2],
        ["palette", "Color palette", "Build a color scheme and copy hex values.", "◍"],
        ["photos", "Photo frame", "Play a slideshow of local photos.", "▧"],
        ["music", "Music", "Play audio files from your device.", "♫"],
        ["ambient", "Ambient sounds", "Choose a background sound for focus.", "≈"],
        ["quotes", "Daily quote", "Read a thought for today.", "❞"],
        ["vocabulary", "Vocabulary", "Learn a word each day.", "Aa"],
        ["facts", "Random facts", "Discover something new.", "?"],
        ["custom", "Custom widget", "Combine text, clocks, counters and links in Widget Studio.", "✦"],
        ["code", "Code widget", "Design a card with HTML and CSS.", "<>"]
    ]
};

// Literal imports make the allowlist visible to both stores and bundlers.
/** @type {Record<string, Definition["load"]>} */
const modules = {
    code: () => import("../widgets/code.js"),
    search: () => import("../widgets/search.js"),
    shortcuts: () => import("../widgets/shortcuts.js"),
    custom: () => import("../widgets/custom.js"),
    today: () => import("../widgets/today.js"),
    notes: () => import("../widgets/notes.js"),
    calendar: () => import("../widgets/calendar.js"),
    pomodoro: () => import("../widgets/pomodoro.js"),
    stopwatch: () => import("../widgets/stopwatch.js"),
    meeting: () => import("../widgets/meeting.js"),
    breathing: () => import("../widgets/breathing.js"),
    water: () => import("../widgets/water.js"),
    sketch: () => import("../widgets/sketch.js"),
    palette: () => import("../widgets/palette.js"),
    countdown: () => import("../widgets/countdown.js"),
    habits: () => import("../widgets/habits.js"),
    kanban: () => import("../widgets/kanban.js"),
    clock: () => import("../widgets/clock.js"),
    weather: () => import("../widgets/weather.js"),
    calculator: () => import("../widgets/calculator.js"),
    converter: () => import("../widgets/converter.js"),
    battery: () => import("../widgets/battery.js"),
    progress: () => import("../widgets/progress.js"),
    github: () => import("../widgets/github.js"),
    hackernews: () => import("../widgets/hackernews.js"),
    rss: () => import("../widgets/rss.js"),
    currency: () => import("../widgets/currency.js"),
    status: () => import("../widgets/status.js"),
    devtools: () => import("../widgets/devtools.js"),
    snippets: () => import("../widgets/snippets.js"),
    photos: () => import("../widgets/photos.js"),
    music: () => import("../widgets/music.js"),
    ambient: () => import("../widgets/ambient.js"),
    quotes: () => import("../widgets/quotes.js"),
    vocabulary: () => import("../widgets/vocabulary.js"),
    facts: () => import("../widgets/facts.js"),
};

/** @type {Map<string, Definition>} */
export const catalog = new Map();
for (const [group, items] of Object.entries(groups)) {
    for (const [type, name, description, icon, height = 1] of items) {
        const access = group === "Connected" ? "Internet on request" :
            type === "search" ? "Internet on request" :
            type === "weather" ? "Uses weather settings and location" :
            ["music", "photos"].includes(type) ? "Files you choose" :
            type === "battery" ? "Device battery" : "Offline";
        catalog.set(type, {type, group, name, description, icon, access, height, load: modules[type]});
    }
}

export const presets = new Map([
    ["Minimal", []],
    ["Today", ["today", "clock", "weather"]],
    ["Productivity", ["today", "calendar", "notes", "pomodoro"]],
    ["Developer", ["github", "snippets", "hackernews", "devtools"]],
    ["Student", ["calendar", "countdown", "today", "pomodoro", "notes"]],
    ["Custom", []]
]);

export const KEY = "mynt.dashboard.v1";
export const DATA = "mynt.widget.";
export const MAX_BOARDS = 12;
export const MAX_TILES = 32;
export const fonts = {default: "inherit", system: "system-ui", serif: "Georgia, serif", mono: "monospace"};

/** @param {string} type @returns {Tile} */
export function tile(type) {
    const def = catalog.get(type);
    if (!def) throw new Error("Unknown widget.");
    return {type, ...(type === "custom" ? {design:defaultDesign()} : {}),
        ...(type === "code" ? {markup:defaultMarkup()} : {}),
        width: ["kanban","devtools","calendar","meeting","sketch"].includes(type) ? 2 : 1,
        height: def.height, opacity: 94, blur: 12, radius: 28};
}

/** @param {string} name @returns {LayoutPack} */
export function preset(name) {
    const types = presets.get(name);
    if (!types) throw new Error("Unknown preset.");
    const tiles = types.map(tile);
    for (const t of tiles) {
        if (name === "Productivity" && t.type === "notes") t.height = 2;
        if (name === "Developer" && t.type === "devtools") t.width = 1;
    }
    return {format: "mynt-layout", version: 1, name, tiles,
        search: name !== "Custom", shortcuts: name !== "Custom", gap: 16, font: "default"};
}

/** @param {number} value @param {number} min @param {number} max */
const within = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
/** @param {object} obj @param {string[]} keys */
const exact = (obj, keys) => obj && typeof obj === "object" && !Array.isArray(obj)
    && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj,key));
/** @param {unknown} value */
const validName = value => typeof value === "string" && value.trim() && value.length <= 48
    && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);

// Only reading entries and validated designs can carry content. Links in a
// design are explicit navigation targets, never provider or module URLs.
const lengths = new Map([["facts",2], ["quotes",3], ["vocabulary",4]]);
/** @param {Tile} t */
function validTile(t) {
    const keys = ["type","width","height","opacity","blur","radius"];
    if (t?.type === "code") {
        keys.push("markup");
        try { checkMarkup(t.markup); } catch { return false; }
    }
    if (t?.type === "custom") {
        keys.push("design");
        if (!validDesign(t.design)) return false;
    } else if (t && Object.hasOwn(t,"title")) {
        if (!validName(t.title)) return false;
        keys.push("title");
    }
    if (t && Object.hasOwn(t,"hidden")) {
        if (typeof t.hidden !== "boolean") return false;
        keys.push("hidden");
    }
    if (t && Object.hasOwn(t,"entries")) {
        keys.push("entries");
        const count = lengths.get(t.type);
        if (!count || !Array.isArray(t.entries) || !within(t.entries.length,2,32)
            || !t.entries.every(row => Array.isArray(row) && row.length === count
                && row.every(cell => typeof cell === "string" && cell.trim() && cell.length <= 200))) return false;
    }
    return exact(t,keys) && catalog.has(t.type) && within(t.width,1,4) && within(t.height,1,3)
        && within(t.opacity,45,100) && within(t.blur,0,32) && within(t.radius,0,48);
}

/** @param {LayoutPack} pack @returns {LayoutPack} */
export function validatePack(pack) {
    const keys = ["format","version","name","tiles","search","shortcuts","gap","font"];
    if (pack && Object.hasOwn(pack,"engines") && typeof pack.engines === "boolean") keys.push("engines");
    if (!exact(pack, keys)
        || pack.format !== "mynt-layout" || pack.version !== 1 || !validName(pack.name)
        || !Array.isArray(pack.tiles) || pack.tiles.length > MAX_TILES
        || typeof pack.search !== "boolean" || typeof pack.shortcuts !== "boolean"
        || !within(pack.gap, 8, 32) || typeof pack.font !== "string" || !Object.hasOwn(fonts, pack.font)
        || !pack.tiles.every(validTile) || new TextEncoder().encode(JSON.stringify(pack)).length > 65536) {
        throw new Error("Invalid or unsupported widget pack.");
    }
    return pack;
}

/** @param {LayoutPack} pack @returns {Board} */
export function install(pack) {
    validatePack(pack);
    return {...pack, id: crypto.randomUUID(), tiles: pack.tiles.map(t => ({...t, id: crypto.randomUUID()}))};
}

// Sharing strips instance identifiers and never reads widget data.
/** @param {Board} board */
export function share({id, originals, tiles, ...board}) {
    if (originals !== undefined && typeof originals !== "boolean") throw new Error("Invalid layout preference.");
    return validatePack({...board, tiles: tiles.map(({id, localScript, ...item}) => {
        if (localScript !== undefined && (item.type !== "code" || typeof localScript !== "string" || localScript.length > 8000)) {
            throw new Error("Invalid local script.");
        }
        return item;
    })});
}

/** @param {string | null} raw @returns {DashboardState} */
export function parseState(raw) {
    if (raw == null) return {active: null, boards: [], library: []};
    /** @type {DashboardState} */
    const state = JSON.parse(raw);
    const ids = new Set();
    /** @param {string} id */
    function unique(id) {
        if (typeof id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id) || ids.has(id)) {
            throw new Error("Invalid dashboard identifier.");
        }
        ids.add(id);
    }
    const keys = ["active","boards","library"];
    if (state?.libraryScripts !== undefined) keys.push("libraryScripts");
    if (!exact(state, keys) || !Array.isArray(state.boards)
        || state.boards.length > MAX_BOARDS || !Array.isArray(state.library) || state.library.length > 48
        || (state.active !== null && !state.boards.some(board => board.id === state.active))) {
        throw new Error("Invalid dashboard settings.");
    }
    state.library.forEach(validatePack);
    if (state.libraryScripts !== undefined) {
        if (!Array.isArray(state.libraryScripts) || state.libraryScripts.length !== state.library.length ||
            !state.libraryScripts.every((scripts,i) => Array.isArray(scripts) &&
                scripts.length <= state.library[i].tiles.length &&
                scripts.every((js,j) => js === "" || (typeof js === "string" && js.length <= 8000 &&
                    state.library[i].tiles[j].type === "code")))) throw new Error("Invalid local library.");
    }
    for (const board of state.boards) {
        share(board);
        unique(board.id);
        board.tiles.forEach(t => unique(t.id));
    }
    return state;
}
