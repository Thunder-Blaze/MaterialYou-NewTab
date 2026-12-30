import {catalog, tile, presets, preset, fonts, validatePack, MAX_TILES} from "./catalog.js";
import {glyph} from "./icons.js";
import {validDesign} from "./design.js";
import {checkMarkup} from "./markup.js";
import {renderDesign} from "../widgets/custom.js";
import {renderCode, supportsCodeScript} from "../widgets/code.js";
import {searchRequirement} from "./requirements.js";

const DRAFTS = "mynt.dashboard.studio.v1";
const MAX_BYTES = 65536;
const MARKUP_LIMIT = 12000, SCRIPT_LIMIT = 8000;
const exampleScript = `let count = 0;
widget.on("increment", () => {
  widget.text("count", ++count);
});`;
const kinds = {
    heading: "Heading", text: "Text", clock: "Clock", date: "Date",
    link: "Link", divider: "Divider", progress: "Progress", counter: "Counter"
};
const tones = {theme: "Theme", sage: "Sage", ocean: "Ocean", plum: "Plum", sunset: "Sunset"};
const reading = {
    facts: {
        fields: ["Topic", "Fact"],
        examples: [
            ["Space", "Sunlight takes about eight minutes to reach Earth."],
            ["Geometry", "The interior angles of a triangle on a plane add up to 180 degrees."]
        ]
    },
    quotes: {
        fields: ["Quote", "Author", "Source"],
        examples: [
            ["What do we live for, if it is not to make life less difficult to each other?", "George Eliot", "Middlemarch"],
            ["There is no charm equal to tenderness of heart.", "Jane Austen", "Emma"]
        ]
    },
    vocabulary: {
        fields: ["Word", "Part of speech", "Definition", "Example"],
        examples: [
            ["mosaic", "noun", "A picture made from many small pieces.", "Glass tiles formed a mosaic of the night sky."],
            ["lucid", "adjective", "Clear and easy to understand.", "Her lucid sketch explained the whole machine."]
        ]
    }
};

const paths = {
    up: "m6 14 6-6 6 6", down: "m6 10 6 6 6-6",
    save: "M5 3h11l4 4v14H4V3zM8 3v6h7V3M8 21v-8h8v8",
    drafts: "M3 18V5h7l2 2h9v12H3zM3 10h18",
    preview: "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    hide: "m3 3 18 18M9 5q8-2 13 7l-3 4M6 7l-4 5q5 8 13 7",
    desktop: "M3 4h18v13H3zM8 21h8m-4-4v4",
    tablet: "M3 5h18v14H3zM18 11v2",
    phone: "M6 2h12v20H6zM11 18h2",
    light: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    dark: "M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z",
    layout: "M3 4h18v16H3zM3 10h18M11 10v10",
    run: "M7 4v16l13-8Z",
    reset: "M4 11a8 8 0 1 1 2 7M4 5v6h6",
    expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
    collapse: "M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4",
    heading: "M5 4v16M19 4v16M5 12h14",
    text: "M4 5h16M4 10h13M4 15h16M4 20h9",
    divider: "M3 12h18", counter: "M8 4 6 20M17 4l-2 16M4 9h16M3 15h16",
    link: "m9 15 6-6m-5 0 4-4a4 4 0 0 1 6 6l-4 4m-2 0-4 4a4 4 0 0 1-6-6l4-4",
};

function icon(name) {
    const alias = {date:"calendar", properties:"settings", widgets:"gallery", remove:"trash"};
    const svg = glyph(alias[name] || name);
    if (paths[name]) svg.firstElementChild.setAttribute("d", paths[name]);
    return svg;
}

function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
}

function group(className, ...content) {
    const node = el("div", className);
    node.append(...content);
    return node;
}

function labeled(node, label) {
    node.setAttribute("aria-label", label);
    return node;
}

function button(label, glyph, action, className = "") {
    const node = el("button", className);
    node.type = "button";
    if (glyph) node.append(icon(glyph));
    if (label) node.append(el("span", "", label));
    node.onclick = action;
    return node;
}

function tool(label, glyph, action, disabled = false) {
    const node = labeled(button("", glyph, action, "st-icon"), label);
    node.title = label;
    node.disabled = disabled;
    return node;
}

function field(name, control) {
    const label = el("label", "st-field");
    label.append(el("span", "", name), control);
    if (name === "Widget title") {
        label.firstElementChild.dataset.boardI18n = "";
        control.dataset.boardI18n = "";
    }
    labeled(control, name);
    return label;
}

function tileName(item) {
    return item.design?.title.trim() || item.title?.trim() || catalog.get(item.type).name;
}

function starter() {
    const card = tile("custom");
    card.design = {title: "Morning ritual", tone: "sage", align: "start", blocks: [
        {kind: "heading", text: "Good morning"},
        {kind: "clock", text: ""},
        {kind: "progress", text: "Reading goal", value: 65}
    ]};
    return {...preset("Custom"), name: "Morning light", tiles: [card, tile("quotes")]};
}

// Illustrate bundled widgets locally. No provider, file, search history, task
// or widget storage is consulted to populate the canvas.
function sample(item, row, locale, signal, existing) {
    const root = el("div", "st-sample");
    const small = text => el("small", "", text);
    const big = text => el("strong", "st-large", text);
    const chip = text => el("span", "st-chip", text);
    const line = (...content) => group("st-row", ...content);
    const meter = value => {
        const bar = el("progress");
        bar.max = 100;
        bar.value = value;
        return bar;
    };
    const {type, design} = item;
    if (type === "code") return el("div", "st-code-output");
    if (design) {
        const content = existing || el("div", "st-design");
        renderDesign(content, design, {locale, signal, preview: true});
        if (!validDesign(design)) content.replaceChildren(small("Check the widget title and HTTPS links to continue the preview."));
        return content;
    }
    if (reading[type]) {
        const entries = item.entries || reading[type].examples;
        const [a, b, c, d] = entries[row] || entries[0];
        const auto = (tag, text) => Object.assign(el(tag, "", text), {dir: "auto"});
        root.classList.add("st-reading");
        if (type === "quotes") {
            const date = new Intl.DateTimeFormat(locale, {weekday:"long", month:"short", day:"numeric"}).format(new Date());
            root.append(group("st-quote-head", el("span", "st-quote-mark", "“"), el("time", "", date)),
                auto("blockquote", a), group("st-attribution", auto("strong", b), auto("cite", c)));
        } else {
            if (type === "facts") root.append(line(icon("facts"), auto("strong", a)), auto("p", b));
            else root.append(line(auto("h4", a), auto("small", b)), auto("p", c), auto("em", d));
            const next = chip(type === "facts" ? "Next fact" : "Next word");
            next.append(icon("chevron"));
            root.append(group("st-reading-footer", small((row + 1) + " / " + entries.length), icon("chevron"), next));
        }
        return root;
    }
    switch (type) {
        case "search":
            root.append(group("st-glyph", icon("search")), small("Search provider"),
                group("st-provider", "Google", icon("down")), group("st-query", "Search", icon("arrow")));
            break;
        case "shortcuts":
            root.append(group("st-links", ...["Mail", "Maps", "Library", "Notes", "Travel", "Photos"].map(name =>
                group("", el("strong", "", name[0]), small(name)))), line(small("6 / 10"), chip("Choose shortcuts")));
            break;
        case "clock":
            root.append(line(el("span", "st-dial"), group("", big("09:41"), small("Mon, Jun 8"))),
                line("London", chip("14:41")), line("Tokyo", chip("22:41")), small("Display and time zones"));
            break;
        case "weather":
            root.append(el("strong", "", "Lisbon"), line(icon("weather"), big("21°"), "Sunny"),
                small("Feels like 22° · Humidity 48%"), line(chip("Tue 22°"), chip("Wed 24°")));
            break;
        case "today": case "habits":
            root.append(line(chip(type === "today" ? "Add a task…" : "New habit…"), icon("plus")));
            for (const text of ["Take a walk", "Read a chapter", "Write in journal"]) {
                root.append(line(icon(text === "Take a walk" ? "today" : "clock"), text));
            }
            break;
        case "notes":
            root.append(line(chip("New note"), chip("Pin")), el("p", "st-note", "For the weekend\n\nFind a trail near the lake and pack a picnic."));
            break;
        case "currency": case "converter":
            root.append(small(type === "currency" ? "US dollar" : "Kilometers"), big("100"),
                line(chip("Swap units"), icon("converter")), big(type === "currency" ? "92.50" : "62.14"),
                small(type === "currency" ? "Euro" : "Miles"));
            break;
        case "calculator":
            root.append(big("42"), small("6 × 7"), group("st-keypad",
                ..."789÷456×123−0.=+".split("").map(chip)));
            break;
        case "progress": case "battery":
            if (type === "progress") root.append(line("June", chip("27%")), meter(27), small("Day 8 of 30"),
                line("Year", chip("44%")), meter(44), small("Day 159 of 365"));
            else root.append(line(icon("battery"), big("84%")), meter(84), small("Charging"));
            break;
        case "pomodoro":
            root.append(el("strong", "", "Focus"), big("25:00"), meter(0),
                line(chip("Start"), chip("Reset"), chip("Skip")), small("Session lengths"));
            break;
        case "countdown":
            root.append(el("strong", "", "Summer trip"), big("12 days"), small("Saturday, June 20"), line(chip("Edit"), chip("Clear")));
            break;
        case "calendar": {
            const cells = group("st-calendar", ..."SMTWTFS".split("").map(small), el("span"));
            for (let i = 1; i <= 30; i++) cells.append(el("span", i === 8 ? "st-chip" : "", String(i)));
            root.append(line(el("strong", "", "June"), chip("Today")), cells, small("Monday, June 8"), "10:00 · Team meeting");
            break;
        }
        case "kanban":
            root.append(group("st-columns", ...[["To do","Research"],["Doing","Sketches"],["Done","Brief"]]
                .map(([title, card]) => group("st-sample", el("strong","",title), chip(card), small("New card…")))));
            break;
        case "devtools": case "snippets":
            root.append(line(chip(type === "devtools" ? "JSON" : "New"), chip("Copy")),
                el("pre", "st-note", '{\n  "title": "Morning",\n  "count": 12\n}'),
                line(chip(type === "devtools" ? "Format" : "Save")));
            break;
        case "music": case "ambient":
            root.append(line(icon(type), type === "music" ? "Morning walk" : "Rain"), meter(40),
                line(chip("Play"), small(type === "music" ? "01:12 / 03:00" : "Volume")));
            break;
        case "photos":
            root.append(el("div", "st-photo"), line(chip("Previous"), chip("Play"), chip("Next")));
            break;
        case "github":
            root.append(line(icon("github"), "octo"), small("24 public repositories"),
                el("strong", "", "Recent activity"), "Updated sketches", "Created color-palette");
            break;
        case "status":
            root.append(line(icon("check"), "All systems operational"), small("Last checked at 09:41"), chip("Open status page"));
            break;
        case "hackernews": case "rss":
            root.append(line(icon(type), chip("Refresh")));
            for (const title of ["Building a tiny computer", "A field guide to type", "How cities change"]) {
                root.append(el("strong", "", title), small("example.org · 2 hours ago"));
            }
            break;
        default:
            root.append(icon(type), catalog.get(type).description);
    }
    return root;
}

function tabBar(label, choices, value, change) {
    const bar = labeled(group("st-tabs"), label);
    bar.role = "tablist";
    function select(key) {
        for (const tab of bar.children) {
            tab.setAttribute("aria-selected", String(key === tab.value));
            tab.tabIndex = key === tab.value ? 0 : -1;
        }
    }
    for (const [key, name, glyph] of choices) {
        const tab = labeled(button(name, glyph, () => {
            select(key);
            change(key);
        }), name);
        tab.role = "tab";
        tab.value = key;
        bar.append(tab);
    }
    bar.onkeydown = event => {
        const rtl = getComputedStyle(bar).direction === "rtl";
        const step = {ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1}[event.key];
        if (!step && !["Home","End"].includes(event.key)) return;
        event.preventDefault();
        const tabs = [...bar.children];
        const index = tabs.indexOf(event.target);
        const next = step ? (index + step + tabs.length) % tabs.length : event.key === "Home" ? 0 : tabs.length - 1;
        tabs[next].focus();
        tabs[next].click();
    };
    select(value);
    return {bar, select};
}

function loadDrafts() {
    const raw = localStorage.getItem(DRAFTS);
    if (raw === null) return [];
    const drafts = JSON.parse(raw);
    if (!Array.isArray(drafts)) throw new Error("Invalid drafts");
    return drafts.map(validatePack);
}

function download(pack) {
    const blob = new Blob([JSON.stringify(pack)], {type: "application/json"});
    const link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = pack.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") + ".skylight.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

// These records belong to this editing session. Never put them on a tile,
// even temporarily, since drafts and downloads serialize the pack directly.
function scriptState(javascript) {
    return {
        javascript: typeof javascript === "string" && javascript.length <= SCRIPT_LIMIT ? javascript : "",
        enabled: false, pane: "html"
    };
}

function markupIssue(markup) {
    try { checkMarkup(markup); }
    catch (error) {
        try { checkMarkup({...markup, css: ""}); }
        catch (htmlError) { return {pane: "html", message: htmlError.message.slice(0, 180)}; }
        return {pane: "css", message: error.message.slice(0, 180)};
    }
}

/**
 * @param {{pack?:import("./api").LayoutPack, scripts?:string[],
 * onInstall:(pack:import("./api").LayoutPack, scripts:string[])=>boolean, onBack:()=>void}} options
 */
export function openStudio({pack: source, scripts, onInstall, onBack}) {
    const existing = document.getElementById("widgetStudio");
    if (existing) {
        existing.querySelector("h1").focus();
        return;
    }
    const css = new URL("./studio.css", import.meta.url).href;
    let stylesheet = document.querySelector("link[data-studio]");
    if (![...document.styleSheets].some(sheet => sheet.href === css) && !stylesheet) {
        stylesheet = el("link");
        stylesheet.rel = "stylesheet";
        stylesheet.href = css;
        stylesheet.dataset.studio = "";
        document.head.append(stylesheet);
    }
    const opener = document.activeElement;
    const dialog = el("dialog", "studio");
    dialog.id = "widgetStudio";
    dialog.setAttribute("aria-labelledby", "studioTitle");
    dialog.dir = document.getElementById("boardDialog")?.dir || document.documentElement.dir || "auto";
    const heading = el("h1", "", "Widget Studio");
    heading.id = "studioTitle";
    heading.tabIndex = -1;
    const compact = matchMedia("(max-width: 950px)");
    const life = new AbortController();
    let previewLife;
    const codeSamples = new Map();
    const scripting = supportsCodeScript();
    // An existing code tile can render before the on-demand CSS arrives.
    // Its isolated document needs a fresh copy of the resolved theme.
    if (stylesheet && !stylesheet.sheet) stylesheet.addEventListener("load", () => {
        if (codeSamples.size) paint();
    }, {once: true, signal: life.signal});
    let locale = document.documentElement.lang?.replaceAll("_", "-") || "en";
    try { new Intl.DateTimeFormat(locale); } catch { locale = "en"; }

    // Even if a caller reuses a tile object, each slot needs independent
    // source and consent. Once cloned, object keys follow tiles through moves.
    let pack = source ? {...validatePack(source), tiles: source.tiles.map(item => structuredClone(item))} : starter();
    let localScripts = new Map();
    if (source && Array.isArray(scripts)) {
        pack.tiles.forEach((item, i) => {
            if (item.type === "code") localScripts.set(item, scriptState(scripts[i]));
        });
    }
    let index = pack.tiles.length ? 0 : -1;
    let part = 0;
    let inspectorTab = index < 0 ? "layout" : "widget";
    const narrow = matchMedia("(max-width: 580px)");
    let device = narrow.matches ? "phone" : "desktop", chosenWidth = false, preview = false;
    let revision = 0, editing, lastDraft, messageTimer;
    const undo = [], redo = [];
    const selected = () => pack.tiles[index];
    const message = el("div", "st-toast");
    message.role = "status";
    message.hidden = true;

    function notify(text) {
        clearTimeout(messageTimer);
        message.textContent = text;
        message.hidden = false;
        messageTimer = setTimeout(() => message.hidden = true, 4400);
    }

    function close(installed = false) {
        if (life.signal.aborted) return;
        life.abort();
        clearSamples();
        clearTimeout(messageTimer);
        sheet.close();
        dialog.close();
        dialog.remove();
        if (!installed) {
            if (opener?.isConnected) opener.focus({preventScroll: true});
            onBack();
        }
    }

    const sheet = el("dialog", "st-sheet");
    sheet.setAttribute("aria-labelledby", "studioSheetTitle");
    function showSheet(title, ...content) {
        const label = el("h2", "", title);
        label.id = "studioSheetTitle";
        sheet.replaceChildren(group("st-row", label, tool("Close window", "close", () => sheet.close())), ...content);
        if (!sheet.open) sheet.showModal();
        else sheet.querySelector("button").focus();
    }

    function snapshot() {
        // Clone together to keep the script map keyed by the restored tiles.
        return structuredClone({pack, localScripts, index, part, inspectorTab});
    }

    // A continuous slider drag or one visit to a text field is one undo step.
    function change(update, input, render = paint) {
        if (!input || editing !== input) {
            undo.push(snapshot());
            if (undo.length > 60) undo.shift();
            redo.length = 0;
        }
        editing = input;
        update();
        revision++;
        if (input) {
            if (input !== name) render();
            refreshTools();
        } else refresh();
    }

    function travel(from, to) {
        if (!from.length) return;
        editing = null;
        to.push(snapshot());
        ({pack, localScripts, index, part, inspectorTab} = from.pop());
        revision++;
        refresh();
        reveal();
    }

    function replace(next, isDraft = false) {
        sheet.close();
        lastDraft = isDraft ? JSON.stringify(next) : null;
        change(() => {
            pack = next;
            localScripts = new Map();
            index = pack.tiles.length ? 0 : -1;
            part = 0;
            inspectorTab = index < 0 ? "layout" : "widget";
        });
        switchPanel("canvas");
        stage.scrollTop = inspector.scrollTop = 0;
    }

    // Only validated packs cross the studio boundary. Invalid intermediate edits
    // remain editable and undoable, with the offending control brought into view.
    function checked() {
        try { return validatePack(pack); }
        catch {
            try { validatePack({...pack, tiles: []}); }
            catch {
                name.focus();
                notify("Enter a pack name of 1–48 characters without control characters.");
                return;
            }
            for (const [i, item] of pack.tiles.entries()) {
                if (item.type === "code") {
                    const issue = markupIssue(item.markup);
                    if (issue) {
                        localScripts.get(item).pane = issue.pane;
                        selectTile(i);
                        inspector.querySelector(".st-code-pane:not([hidden]) textarea")?.focus();
                        notify(issue.message);
                        return;
                    }
                }
                if (item.entries) {
                    const row = item.entries.findIndex(cells => cells.some(cell => !cell.trim()));
                    if (row < 0) continue;
                    selectTile(i, row);
                    const col = item.entries[row].findIndex(cell => !cell.trim());
                    inspector.querySelectorAll(".st-entry input, .st-entry textarea")[col]?.focus();
                    notify("Fill in every field in entry " + (row + 1) + ".");
                    return;
                }
                if (item.design && !validDesign(item.design)) {
                    const invalid = item.design.blocks.findIndex(block => !validDesign({...item.design, title:"Title", blocks:[block]}));
                    selectTile(i, Math.max(0, invalid));
                    inspector.querySelector(invalid < 0 ? "[aria-label='Widget title']" : "[type=url]")?.focus();
                    notify(invalid < 0 ? "Enter a widget title of 1–48 characters." : "Use a complete HTTPS address without credentials.");
                    return;
                }
            }
            notify("This pack is too large or unsupported. Try fewer widgets or shorter entries.");
        }
    }

    function saveDraft() {
        if (!checked()) return;
        try {
            const drafts = loadDrafts();
            const same = drafts.find(draft => draft.name === pack.name);
            const data = JSON.stringify(pack);
            function write() {
                try {
                    if (JSON.stringify(loadDrafts()) !== JSON.stringify(drafts)) {
                        sheet.close();
                        return notify("Drafts changed in another tab. Try saving again.");
                    }
                    localStorage.setItem(DRAFTS, JSON.stringify([pack, ...drafts.filter(d => d !== same)]));
                    lastDraft = data;
                    sheet.close();
                    refreshTools();
                    notify(hasScripts() ? "Draft saved without JavaScript. Only installed widgets can keep it on this device."
                        : "Draft saved on this device.");
                } catch { sheet.close(); notify("Couldn’t save. Check storage space or download the JSON file."); }
            }
            if (same && JSON.stringify(same) !== lastDraft && JSON.stringify(same) !== data) {
                showSheet("Replace draft?", el("p", "", "A draft named “" + pack.name + "” already exists. Rename your pack to keep both."),
                    group("st-row", button("Cancel", "", () => sheet.close()), button("Replace draft", "save", write, "st-primary")));
            } else write();
        } catch { notify("Saved drafts are unavailable. Download the JSON file to keep your work."); }
    }

    function openDrafts() {
        try {
            const drafts = loadDrafts();
            const list = group("st-draft-list");
            if (!drafts.length) list.append(el("p", "", "Save a draft to continue working on it here."));
            for (const draft of drafts) {
                const load = button(draft.name, "layout", () => {
                    sheet.close();
                    replace(draft, true);
                    notify("Draft opened. Undo to return to your previous pack.");
                }, "st-load");
                labeled(load, "Load " + draft.name);
                const remove = tool("Delete " + draft.name, "remove", () => {
                    showSheet("Delete draft?", el("p", "", "Remove “" + draft.name + "” from this device?"),
                        group("st-row", button("Cancel", "", openDrafts), button("Delete draft", "remove", () => {
                            try {
                                if (JSON.stringify(loadDrafts()) !== JSON.stringify(drafts)) {
                                    sheet.close();
                                    return notify("Drafts changed in another tab. Reopen them to try again.");
                                }
                                localStorage.setItem(DRAFTS, JSON.stringify(drafts.filter(d => d !== draft)));
                                if (lastDraft === JSON.stringify(draft)) lastDraft = null;
                                refreshTools();
                                openDrafts();
                            } catch { sheet.close(); notify("Couldn’t remove this draft."); }
                        }, "st-primary")));
                });
                list.append(group("st-row", load, remove));
            }
            showSheet("Saved drafts", list);
        } catch { notify("Saved drafts couldn’t be read. Your pack is unchanged."); }
    }

    const importer = labeled(el("input"), "Import JSON file");
    importer.type = "file";
    importer.accept = ".json,application/json";
    importer.hidden = true;
    importer.onchange = async () => {
        const file = importer.files[0];
        importer.value = "";
        if (!file) return;
        if (file.size > MAX_BYTES) return notify("Choose a widget pack no larger than 64 KB.");
        const started = revision;
        try {
            const next = validatePack(JSON.parse(await file.text()));
            if (life.signal.aborted) return;
            if (started !== revision) return notify("The pack changed during import. Try importing again.");
            replace(next);
            notify("Pack imported. Undo to return to your previous pack.");
        } catch { if (!life.signal.aborted) notify("Invalid Skylight pack. Your work is unchanged."); }
    };
    const name = labeled(el("input", "st-name"), "Pack name");
    name.type = "text";
    name.dir = "auto";
    name.maxLength = 48;
    name.placeholder = "Pack name";
    name.oninput = () => change(() => pack.name = name.value, name);
    function hasScripts() {
        return pack.tiles.some(item => localScripts.get(item)?.javascript.trim());
    }
    const install = button("Install pack", "check", () => {
        if (!checked()) return;
        try {
            const activeScripts = pack.tiles.map(item => {
                const local = localScripts.get(item);
                return scripting && local?.enabled ? local.javascript : "";
            });
            if (onInstall(structuredClone(pack), activeScripts)) return close(true);
        } catch { /* A host failure must leave the editor usable. */ }
        notify("Couldn’t install this pack. Check your library and storage space.");
    }, "st-primary st-install");
    const save = labeled(button("Save draft", "save", saveDraft, "st-soft st-save"), "Save draft");
    save.title = "Save draft";
    const nameLabel = el("label", "st-name-field");
    nameLabel.append(name, icon("edit"));
    const header = el("header", "st-header");
    const back = tool("Back", "back", () => close());
    const draftButton = tool("Open drafts", "drafts", openDrafts);
    const importButton = tool("Import JSON", "upload", () => importer.click());
    const exportButton = tool("Download JSON", "download", () => {
        if (!checked()) return;
        download(pack);
        if (hasScripts()) notify("JSON files include HTML and CSS. JavaScript stays on this device.");
    });
    header.append(group("st-brand", back, heading), nameLabel,
        group("st-files", draftButton, importButton, exportButton, importer), save, install);

    const library = el("aside", "st-library");
    const canvas = el("section", "st-canvas");
    const properties = el("aside", "st-properties");
    labeled(library, "Templates");
    labeled(canvas, "Canvas");
    labeled(properties, "Properties");
    const mobile = tabBar("Studio panels", [
        ["library","Templates","widgets"], ["canvas","Canvas","layout"], ["properties","Properties","properties"]
    ], "canvas", switchPanel);
    [library, canvas, properties].forEach((pane, i) => {
        pane.id = "studio-" + mobile.bar.children[i].value;
        mobile.bar.children[i].setAttribute("aria-controls", pane.id);
    });
    mobile.bar.classList.add("st-mobile");
    function switchPanel(key) {
        dialog.dataset.panel = key;
        mobile.select(key);
        if (dialog.open && key === "canvas") {
            reveal();
            revealBlock();
        }
        if (dialog.open && compact.matches && !preview && !document.activeElement?.getClientRects().length) {
            mobile.bar.querySelector('[aria-selected=true]').focus({preventScroll: true});
        }
    }
    switchPanel("canvas");

    const search = labeled(el("input"), "Search templates");
    search.type = "search";
    search.placeholder = "Search templates";
    const templates = group("st-templates");
    let category = "widgets";
    const browse = tabBar("Template type", [["widgets","Widgets"], ["layouts","Layouts"]], category, key => {
        category = key;
        search.value = "";
        showTemplates();
    });
    templates.id = "studio-templates";
    templates.role = "tabpanel";
    for (const tab of browse.bar.children) tab.setAttribute("aria-controls", templates.id);
    function blank() {
        replace({...preset("Custom"), name: "Untitled pack"});
    }
    function create() {
        const item = tile("custom");
        item.design = {title: "My widget", tone: "theme", align: "start", blocks: [{kind: "heading", text: "Hello there"}]};
        add(item);
        const title = inspector.querySelector("[aria-label='Widget title']");
        title?.focus();
        title?.select();
    }
    function createCode() {
        const item = tile("code");
        add(item, pack.tiles.length, scripting ? exampleScript : "");
        if (selected() === item) inspector.querySelector(".st-code-source")?.focus({preventScroll: true});
    }
    function showTemplates() {
        labeled(templates, category === "widgets" ? "Widget templates" : "Layout templates");
        templates.replaceChildren();
        const query = search.value.trim().toLocaleLowerCase(locale);
        const matches = words => words.join(" ").toLocaleLowerCase(locale).includes(query);
        if (category === "widgets") {
            let section;
            for (const def of catalog.values()) {
                if ((!query && ["custom", "code"].includes(def.type)) || !matches([def.name, def.type, def.description, def.group,
                    def.type === "code" ? "HTML CSS JavaScript JS" : "",
                    reading[def.type] ? "reading collection" : ""])) continue;
                if (section !== def.group) {
                    section = def.group;
                    templates.append(el("h3", "", section));
                }
                const addButton = button(def.name, "", def.type === "code" ? createCode : () => add(tile(def.type)), "st-template");
                addButton.prepend(group("st-glyph", icon(def.type)));
                addButton.append(icon("plus"));
                addButton.dataset.group = def.group;
                addButton.title = def.description + " · " + def.access;
                templates.append(labeled(addButton, "Add " + def.name));
            }
        } else {
            const layouts = [starter(), ...[...presets.keys()].filter(key => key !== "Custom").map(preset)];
            for (const layout of layouts) {
                const names = layout.tiles.map(tileName);
                if (!matches([layout.name, ...names])) continue;
                const choice = button(layout.name, "", () => replace(layout), "st-layout");
                const miniature = group("st-mini");
                if (layout.search) miniature.append(el("i"));
                for (const t of layout.tiles) {
                    const cell = group("", icon(t.type));
                    cell.style.gridColumn = "span " + t.width;
                    miniature.append(cell);
                }
                if (!names.length) miniature.append(group("", icon("search")));
                choice.prepend(miniature);
                choice.append(el("small", "", names.join(", ") || "Search and shortcuts"));
                templates.append(labeled(choice, "Use " + layout.name + " layout"));
            }
        }
        if (!templates.childElementCount) templates.append(el("p", "st-hint", "No matching templates. Try a different search."));
        templates.scrollTop = 0;
    }
    search.oninput = showTemplates;
    const createButton = button("New custom widget", "custom", create, "st-create");
    const codeButton = button("Code widget", "code", createCode, "st-soft st-create-code");
    codeButton.title = "Build a widget with HTML, CSS and local JavaScript";
    library.append(group("st-row", el("h2", "", "Templates"),
        labeled(button("Blank pack", "plus", blank, "st-blank"), "Start blank pack")),
        group("st-search", icon("search"), search), browse.bar, group("st-create-buttons", createButton, codeButton), templates);

    const stage = group("st-stage");
    stage.id = "studio-stage";
    stage.role = "tabpanel";
    stage.tabIndex = 0;
    const page = group("st-page");
    const board = group("st-board");
    const count = el("span");
    const zoom = el("span");
    const undoButton = tool("Undo", "undo", () => travel(undo, redo));
    const redoButton = tool("Redo", "redo", () => travel(redo, undo));
    const devices = tabBar("Preview width", [
        ["desktop","Desktop","desktop"], ["tablet","Tablet","tablet"], ["phone","Phone","phone"]
    ], device, key => {
        chosenWidth = true;
        if (key === device) return;
        device = key;
        paint();
        reveal();
    });
    for (const tab of devices.bar.children) {
        tab.id = "studio-" + tab.value;
        tab.title = tab.textContent;
        tab.setAttribute("aria-controls", stage.id);
    }
    narrow.addEventListener("change", () => {
        if (chosenWidth) return;
        device = narrow.matches ? "phone" : "desktop";
        devices.select(device);
        paint();
        reveal();
    }, {signal: life.signal});
    // Keep these choices on the preview, outside the pack and its undo history.
    const theme = labeled(el("select"), "Preview theme");
    theme.title = "Preview theme";
    for (const value of ["Current", "Light", "Dark"]) theme.add(new Option(value, value.toLowerCase()));
    const palette = group("st-theme", icon("palette"), theme, icon("down"));
    theme.onchange = () => {
        const current = theme.value === "current";
        if (current) delete canvas.dataset.previewTheme;
        else canvas.dataset.previewTheme = theme.value;
        palette.firstElementChild.replaceWith(icon(current ? "palette" : theme.value));
        // Only sandboxed documents need a new copy of the resolved colors.
        for (const [item, {root}] of codeSamples) renderStatic(item, root);
    };
    const expand = button("Preview", "preview", togglePreview, "st-preview");
    expand.title = "Preview";
    expand.dataset.boardI18n = "";
    const history = group("st-history", undoButton, redoButton);
    const toolbar = group("st-toolbar", history, devices.bar, palette, expand);
    const footer = group("st-footer", count, el("span", "", "Sample data"), zoom);
    zoom.title = "Grid width and preview scale";
    stage.append(page);
    canvas.append(toolbar, stage, footer);
    let naturalWidth = 0;
    function fit() {
        if (!stage.clientWidth || !naturalWidth) return;
        const scale = Math.max(.1, Math.min(1, (stage.clientWidth - 44) / naturalWidth));
        page.style.zoom = scale;
        zoom.textContent = board.style.width + " · " + Math.round(scale * 100) + "%";
    }
    const sizeObserver = new ResizeObserver(fit);
    sizeObserver.observe(stage);
    life.signal.addEventListener("abort", () => sizeObserver.disconnect(), {once: true});
    function togglePreview() {
        preview = !preview;
        message.hidden = true;
        dialog.classList.toggle("st-presenting", preview);
        const label = preview ? "Back to editor" : "Preview";
        expand.title = label;
        expand.replaceChildren(icon(preview ? "back" : "preview"), el("span", "", label));
        history.hidden = preview;
        switchPanel("canvas");
        paint();
        stage.scrollTop = 0;
        expand.focus({preventScroll: true});
    }
    function reveal() {
        board.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest", inline:"nearest"});
    }

    // Only the preview gets these editing affordances. If the renderer changes
    // its structure, selecting and editing a card through Properties still works.
    function markBlocks(content, design) {
        const rendered = content.firstElementChild?.firstElementChild?.shadowRoot?.querySelector(".design");
        if (!rendered) return;
        const visible = design.blocks.flatMap((block, i) =>
            !block.text && ["heading", "text"].includes(block.kind) ? [] : [i]);
        if (visible.length !== rendered.children.length) return;
        [...rendered.children].forEach((node, i) => {
            node.dataset.studioBlock = visible[i];
            node.style.cursor = "pointer";
            node.title = "Edit " + kinds[design.blocks[visible[i]].kind].toLowerCase();
        });
    }

    function revealBlock() {
        if (preview || !selected()?.design) return;
        const content = board.children[index]?.querySelector(".st-content");
        const root = content?.firstElementChild?.firstElementChild?.shadowRoot;
        const target = root?.querySelector('[data-studio-block="' + part + '"]');
        if (!target || content.scrollHeight <= content.clientHeight) return;
        const bounds = content.getBoundingClientRect();
        const rect = target.getBoundingClientRect();
        if (!bounds.width || (rect.top >= bounds.top && rect.bottom <= bounds.bottom)) return;
        const scale = bounds.width / content.offsetWidth;
        content.scrollTop += (rect.top - bounds.top) / scale - Math.max(0, (content.clientHeight - target.offsetHeight) / 2);
    }

    function clearSamples() {
        for (const {stop} of codeSamples.values()) stop();
        codeSamples.clear();
        previewLife?.abort();
    }

    // The renderer reads theme colors and font from the connected root.
    function renderStatic(item, root) {
        codeSamples.get(item)?.stop();
        const stop = renderCode(root, item.markup, {signal: previewLife.signal, javascript: "", preview: true});
        codeSamples.set(item, {root, stop});
    }

    // Reuse the renderer root on keystrokes so unrelated clocks and cards keep
    // their own scroll positions, timers and DOM nodes.
    function repaintContent() {
        const item = selected();
        const card = board.children[index];
        const title = card.querySelector("h3");
        title.title = title.textContent = tileName(item);
        labeled(card, "Edit " + tileName(item));
        const content = card.querySelector(".st-content");
        if (item.type === "code") return renderStatic(item, content.firstElementChild);
        const node = sample(item, part, locale, previewLife.signal, content.firstElementChild);
        if (item.design) {
            markBlocks(content, item.design);
            revealBlock();
        } else {
            node.inert = true;
            content.replaceChildren(node);
        }
    }
    let dragged = null;
    function arrange(card, i) {
        card.role = "button";
        card.tabIndex = 0;
        card.draggable = true;
        labeled(card, "Edit " + tileName(pack.tiles[i]));
        card.setAttribute("aria-pressed", String(i === index));
        card.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown");
        card.onclick = event => {
            const block = event.composedPath().find(node => node.dataset?.studioBlock !== undefined);
            if (!block) return selectTile(i);
            selectTile(i, Number(block.dataset.studioBlock));
            focusBlock();
        };
        card.onkeydown = event => {
            if (["Enter", " "].includes(event.key)) {
                event.preventDefault();
                selectTile(i);
                return;
            }
            if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                event.preventDefault();
                moveTile(i, event.key === "ArrowUp" ? i - 1 : i + 1);
            }
        };
        card.ondragstart = event => {
            dragged = i;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(i));
        };
        card.ondragover = event => {
            if (dragged === null || dragged === i) return;
            event.preventDefault();
            card.classList.add("st-target");
        };
        card.ondragleave = () => card.classList.remove("st-target");
        card.ondrop = event => {
            event.preventDefault();
            if (dragged !== null) moveTile(dragged, i);
            dragged = null;
        };
        card.ondragend = () => {
            dragged = null;
            board.querySelector(".st-target")?.classList.remove("st-target");
        };
    }

    function paint() {
        clearSamples();
        previewLife = new AbortController();
        const visible = pack.tiles.filter(t => !preview || !t.hidden);
        const span = visible.reduce((n, t) => n + t.width, 0);
        const [limit, width] = {desktop: [4, 1216], tablet: [2, 692], phone: [1, 352]}[device];
        const columns = Math.min(limit, Math.max(1, span));
        const gridWidth = Math.min(width, columns * 380);
        naturalWidth = device !== "phone" && pack.search ? Math.max(gridWidth, 680) : gridWidth;
        stage.setAttribute("aria-labelledby", "studio-" + device);
        page.style.width = naturalWidth + "px";
        page.style.setProperty("--st-gap", pack.gap + "px");
        board.style.width = gridWidth + "px";
        board.style.gridTemplateColumns = "repeat(" + columns + ", minmax(0, 1fr))";
        board.style.fontFamily = fonts[pack.font];
        page.replaceChildren();
        board.replaceChildren();
        if (pack.search) page.append(group("st-search-preview", icon("search"), "Search"));
        if (pack.search && pack.engines !== false) page.append(group("st-engines",
            ...["Default", "Google", "Bing"].map(text => el("span", "", text))));
        if (pack.shortcuts) page.append(group("st-shortcuts", ...["vocabulary","music","photos","date","notes"]
            .map(type => group("",icon(type)))));
        if (visible.length) page.append(board);
        for (const [i, item] of pack.tiles.entries()) {
            if (preview && item.hidden) continue;
            const title = el("h3", "", tileName(item));
            title.dir = "auto";
            title.title = title.textContent;
            const top = group("st-card-head", group("st-badge", icon(item.type)), title);
            if (item.hidden) top.append(icon("hide"), el("small", "", "Hidden"));
            else if (!preview) top.append(el("small", "", item.width + " × " + item.height));
            else top.append(icon("more"));
            const content = group("st-content", sample(item, i === index ? part : 0, locale, previewLife.signal));
            content.firstChild.inert = !preview && !item.design;
            if (!preview && item.design) markBlocks(content, item.design);
            const card = group("st-card", top, content);
            card.dataset.type = item.type;
            card.style.gridColumn = "span " + Math.min(columns, item.width);
            card.style.gridRow = "span " + item.height;
            card.style.borderRadius = item.radius + "px";
            card.style.setProperty("--st-opacity", item.opacity + "%");
            card.style.backdropFilter = "blur(" + item.blur + "px)";
            if (!preview) arrange(card, i);
            board.append(card);
            if (item.type === "code") renderStatic(item, content.firstElementChild);
        }
        if (!visible.length && !preview) page.append(group("st-empty", icon("widgets"), el("h2", "", "Start with a widget"),
            el("p", "", "Choose a template or combine blocks to build your own."),
            button("Create widget", "custom", create, "st-primary")));
        else if (!visible.length && !pack.search && !pack.shortcuts) page.append(el("p", "st-hint", "No visible widgets in this pack."));
        count.textContent = visible.length + (visible.length === 1 ? " widget" : " widgets");
        fit();
        revealBlock();
    }

    const inspector = group("st-inspector");
    const tabs = tabBar("Property type", [["widget","Widget"], ["layout","Layout"]], inspectorTab, key => {
        inspectorTab = key;
        inspect();
        inspector.scrollTop = 0;
    });
    inspector.id = "studio-inspector";
    inspector.role = "tabpanel";
    for (const tab of tabs.bar.children) tab.setAttribute("aria-controls", inspector.id);
    properties.append(group("st-row", el("h2", "", "Properties")), tabs.bar, inspector);

    function selectTile(i, row) {
        if (index !== i) part = 0;
        if (row !== undefined) part = row;
        index = i;
        inspectorTab = "widget";
        switchPanel("properties");
        refresh();
        inspector.scrollTop = 0;
        if (compact.matches) inspector.querySelector("select")?.focus();
        else board.children[i]?.focus({preventScroll: true});
        reveal();
    }

    function add(item, position = pack.tiles.length, javascript) {
        if (pack.tiles.length >= MAX_TILES) return notify("A pack can hold up to " + MAX_TILES + " widgets.");
        change(() => {
            pack.tiles.splice(position, 0, item);
            if (item.type === "code") localScripts.set(item, scriptState(javascript));
            index = position;
            part = 0;
            inspectorTab = "widget";
        });
        inspector.scrollTop = 0;
        switchPanel(item.design || item.type === "code" || reading[item.type] ? "properties" : "canvas");
        reveal();
        if (compact.matches) {
            if (dialog.dataset.panel === "properties") inspector.querySelector("select")?.focus();
            else board.children[index]?.focus();
        }
        notify(tileName(item) + " added.");
    }

    function moveTile(from, to) {
        if (to < 0 || to >= pack.tiles.length || from === to) return;
        change(() => {
            pack.tiles.splice(to, 0, ...pack.tiles.splice(from, 1));
            if (from !== index) part = 0;
            index = to;
        });
        if (!inspector.contains(document.activeElement)) board.children[to]?.focus({preventScroll: true});
        reveal();
    }

    function removeTile() {
        change(() => {
            localScripts.delete(selected());
            pack.tiles.splice(index, 1);
            index = Math.min(index, pack.tiles.length - 1);
            part = 0;
        });
        if (index < 0) switchPanel("canvas");
        reveal();
    }

    function textField(label, target, key, max, type = "text") {
        const control = el(type === "textarea" ? "textarea" : "input");
        if (type !== "textarea") control.type = type;
        else control.rows = 3;
        if (max) control.maxLength = max;
        control.dir = type === "url" ? "ltr" : "auto";
        control.value = target[key] ?? "";
        if (key === "title" && target.type) control.placeholder = catalog.get(target.type).name;
        control.oninput = () => {
            change(() => {
                if (key === "title" && target.type && !control.value.trim()) delete target.title;
                else target[key] = control.value;
            }, control, repaintContent);
            if (key === "title") inspector.querySelector(".st-selected").selectedOptions[0].textContent = tileName(selected());
            if (type === "url") control.setAttribute("aria-invalid", String(!validDesign({
                ...selected().design, title: "Title", blocks: [target]
            })));
        };
        return field(label, control);
    }

    function slider(label, target, key, min, max, unit) {
        const range = el("input");
        range.type = "range";
        range.min = min;
        range.max = max;
        range.value = target[key] ?? 0;
        const value = el("output", "", range.value + unit);
        range.oninput = () => {
            value.value = range.value + unit;
            change(() => target[key] = Number(range.value), range, key === "value" ? repaintContent : paint);
        };
        const row = field(label, range);
        row.classList.add("st-slider");
        row.append(value);
        return row;
    }

    function toggle(label, checked, update) {
        const control = el("input");
        control.type = "checkbox";
        control.checked = checked;
        control.onchange = () => change(() => update(control.checked), control);
        const row = field(label, control);
        row.classList.add("st-toggle");
        return row;
    }

    function choices(label, options, target, key, swatches = false) {
        const list = labeled(group(swatches ? "st-swatches" : "st-options"), label);
        list.role = "group";
        for (const [value, title] of options) {
            const choice = button(swatches ? "" : title, swatches ? "check" : "", () => {
                if (target[key] === value) return;
                change(() => target[key] = value, choice);
                for (const node of list.children) node.setAttribute("aria-pressed", String(node === choice));
                reveal();
            });
            if (swatches) {
                labeled(choice, title);
                choice.title = title;
                choice.dataset.tone = value;
            }
            choice.setAttribute("aria-pressed", String(value === target[key]));
            list.append(choice);
        }
        return group("st-property", el("span", "", label), list);
    }

    function section(title, ...content) {
        const details = el("details", "st-section");
        details.open = true;
        const summary = el("summary");
        summary.append(el("h3", "", title), icon("down"));
        details.append(summary, ...content);
        return details;
    }

    function layoutProperties() {
        const font = el("select");
        for (const [key, label] of Object.entries({default:"Theme font", system:"System", serif:"Serif", mono:"Monospace"})) {
            font.add(new Option(label, key));
        }
        font.value = pack.font;
        font.onchange = () => change(() => pack.font = font.value, font);
        const search = toggle("Show search", pack.search, value => pack.search = value);
        const engines = toggle("Search engines", pack.engines !== false, value => pack.engines = value);
        const requirement = searchRequirement(search.querySelector("input"), engines.querySelector("input"), "studioSearchHint");
        inspector.append(section("Pack style", field("Font", font), slider("Spacing", pack, "gap", 8, 32, "px")),
            section("New tab", search, engines, requirement,
                toggle("Show shortcuts", pack.shortcuts, value => pack.shortcuts = value),
                el("p", "st-hint", "Installed dashboards use your existing search and shortcut settings.")));
        if (pack.tiles.length) {
            const layers = section("Widget order");
            pack.tiles.forEach((item, i) => {
                const select = button(tileName(item), item.type, () => selectTile(i), "st-layer");
                const up = tool("Move widget " + (i + 1) + " earlier", "up", () => moveTile(i, i - 1), i === 0);
                const down = tool("Move widget " + (i + 1) + " later", "down", () => moveTile(i, i + 1), i === pack.tiles.length - 1);
                layers.append(group("st-row", select, up, down));
            });
            inspector.append(layers);
        }
    }

    function widgetProperties(item) {
        if (!item) {
            inspector.append(el("p", "st-hint", "Add a template or start a custom widget to edit its properties."),
                button("Create widget", "custom", create, "st-soft"));
            return;
        }
        const widgets = labeled(el("select", "st-selected"), "Selected widget");
        pack.tiles.forEach((t, i) => widgets.add(new Option(tileName(t), String(i))));
        widgets.value = String(index);
        widgets.onchange = () => selectTile(Number(widgets.value));
        const tools = group("st-widget-tools", group("st-glyph", icon(item.type)), widgets,
            tool("Move earlier", "up", () => moveTile(index, index - 1), index === 0),
            tool("Move later", "down", () => moveTile(index, index + 1), index === pack.tiles.length - 1),
            tool("Duplicate widget", "copy", () => add(structuredClone(item), index + 1, localScripts.get(item)?.javascript),
                pack.tiles.length >= MAX_TILES),
            tool("Remove widget", "remove", removeTile));
        inspector.append(tools);
        if (!item.design) inspector.append(textField("Widget title",item,"title",48));
        if (item.design) designProperties(item.design);
        else if (item.type === "code") codeProperties(item);
        else if (reading[item.type]) collectionProperties(item);
        else {
            const def = catalog.get(item.type);
            inspector.append(el("p", "st-hint", def.description + " " + def.access + "."));
        }
        const numbers = n => Array.from({length:n}, (_, i) => [i + 1, String(i + 1)]);
        inspector.append(section("Widget size",
            choices("Width", numbers(4), item, "width"), choices("Height", numbers(3), item, "height")),
            section("Card style", slider("Opacity", item, "opacity", 45, 100, "%"),
                slider("Blur", item, "blur", 0, 32, "px"), slider("Corners", item, "radius", 0, 48, "px"),
                toggle("Show on dashboard", !item.hidden, show => {
                    if (show) delete item.hidden;
                    else item.hidden = true;
                })));
    }

    // The canvas always shows static markup. Only this explicit action can
    // start the local script, in a separate preview with its own lifetime.
    function runCodePreview(item, javascript) {
        const output = group("st-code-output st-code-preview");
        if (canvas.dataset.previewTheme) output.dataset.previewTheme = canvas.dataset.previewTheme;
        const card = board.children[index].querySelector(".st-content");
        output.style.width = (card.clientWidth || 342 * item.width) + "px";
        output.style.height = (card.clientHeight || 256 * item.height) + "px";
        output.style.fontFamily = fonts[pack.font];
        const running = scripting && javascript.trim();
        const note = el("small", "", running ? "Close this preview to stop JavaScript." : "HTML and CSS only");
        showSheet("Widget preview", output, group("st-row st-code-finish", note,
            button("Close preview", "", () => sheet.close(), "st-soft")));
        const session = new AbortController();
        const cleanup = renderCode(output, item.markup, {
            signal: session.signal, javascript: running ? javascript : "", preview: true, onEscape: () => sheet.close()
        });
        function stop() {
            cleanup();
            session.abort();
            output.remove();
        }
        sheet.addEventListener("close", stop, {once: true, signal: session.signal});
        life.signal.addEventListener("abort", stop, {once: true, signal: session.signal});
    }

    function sourcePane(key, label, target, limit, update) {
        const source = labeled(el("textarea", "st-code-source"), label + " source");
        source.dir = "ltr";
        source.wrap = "off";
        source.spellcheck = false;
        source.autocapitalize = "off";
        source.autocomplete = "off";
        source.setAttribute("autocorrect", "off");
        source.maxLength = limit;
        source.value = target[key];
        source.setSelectionRange(0, 0);
        if (key === "javascript" && !scripting) {
            source.readOnly = true;
            source.placeholder = "JavaScript unavailable";
        }
        const lines = el("pre", "st-code-lines");
        lines.setAttribute("aria-hidden", "true");
        const cursor = el("span");
        const size = el("span");
        const frame = group("st-code-frame", group("st-code-text", lines, source), group("st-code-meta", cursor, size));
        frame.dir = "ltr";
        frame.translate = false;
        let lineCount = 0;
        function position() {
            const before = source.value.slice(0, source.selectionStart);
            cursor.textContent = "Ln " + before.split("\n").length + ", Col " + (before.length - before.lastIndexOf("\n"));
        }
        function measure() {
            const count = source.value.split("\n").length;
            if (count !== lineCount) {
                lineCount = count;
                lines.textContent = Array.from({length: count}, (_, i) => i + 1).join("\n");
            }
            size.textContent = source.value.length.toLocaleString(locale) + " / " + limit.toLocaleString(locale);
            position();
        }
        source.onscroll = () => lines.scrollTop = source.scrollTop;
        source.onselectionchange = position;
        source.oninput = () => {
            if (source.readOnly) return;
            change(() => {
                target[key] = source.value;
                if (key === "javascript") target.enabled = false;
            }, source, repaintContent);
            measure();
            update();
        };
        measure();
        const pane = group("st-code-pane", frame);
        pane.id = "studio-source-" + key;
        pane.role = "tabpanel";
        return pane;
    }

    function codeProperties(item) {
        if (!localScripts.has(item)) localScripts.set(item, scriptState());
        const local = localScripts.get(item);
        const languages = [["html", "HTML"], ["css", "CSS"], ["javascript", "JavaScript"]];
        const panes = [];
        const {bar} = tabBar("Code language", languages, local.pane, key => {
            local.pane = key;
            update();
        });
        const wide = dialog.classList.contains("st-code-wide");
        const expandEditor = tool(wide ? "Restore editor" : "Expand editor", wide ? "collapse" : "expand", () => {
            const expanded = dialog.classList.toggle("st-code-wide");
            expandEditor.title = expanded ? "Restore editor" : "Expand editor";
            labeled(expandEditor, expandEditor.title);
            expandEditor.replaceChildren(icon(expanded ? "collapse" : "expand"));
            reveal();
        });
        expandEditor.classList.add("st-code-expand");
        const run = labeled(button("Run preview", "run", () => runCodePreview(item, local.javascript), "st-primary"), "Run preview");
        const reset = labeled(button("Reset example", "reset", () => {
            change(() => {
                item.markup = tile("code").markup;
                local.javascript = scripting ? exampleScript : "";
                local.enabled = false;
            });
            notify("Counter example restored. Undo to return to your code.");
        }), "Reset example");
        reset.title = "Replace all source panes with the counter example";
        const optIn = el("input");
        optIn.type = "checkbox";
        optIn.onchange = () => change(() => local.enabled = optIn.checked, optIn, update);
        const consent = field("Install JavaScript on this device", optIn);
        consent.classList.add("st-code-consent");
        const help = el("p", "st-hint");
        help.id = "studio-code-help";
        help.dir = "auto";
        const error = el("p", "st-code-error");
        error.id = "studio-code-error";
        error.dir = "auto";
        error.role = "status";
        function update() {
            const script = local.pane === "javascript";
            const issue = markupIssue(item.markup);
            error.hidden = !issue;
            const problem = issue ? issue.pane.toUpperCase() + " · " + issue.message : "";
            if (error.textContent !== problem) error.textContent = problem;
            for (const [i, [key]] of languages.entries()) {
                panes[i].hidden = key !== local.pane;
                panes[i].querySelector("textarea").setAttribute("aria-invalid", String(key === issue?.pane));
            }
            optIn.checked = local.enabled;
            optIn.disabled = !scripting || !local.javascript.trim();
            consent.hidden = !script || !scripting;
            run.disabled = !!issue || (script && !scripting);
            if (script) {
                help.textContent = scripting
                    ? (local.javascript.trim() ? "" : "Enter JavaScript to enable installation. ") +
                        "Drafts and JSON omit JavaScript. Use widget.text(id, value), widget.on(id, callback) and setInterval. No DOM, browser or network access."
                    : "This browser supports HTML and CSS widgets only. JavaScript cannot run or be installed here.";
            } else if (local.pane === "css") {
                help.textContent = "Use var(--ink), var(--surface) and var(--accent) for theme colors. URLs, imports and external fonts are blocked.";
            } else {
                help.textContent = scripting && local.javascript.trim()
                    ? "HTML and CSS update live. Run preview tests your script. Use the JavaScript tab to choose whether to install it."
                    : "The canvas updates as you type. Quote attribute values and put styles in the CSS tab.";
            }
        }
        for (const [i, [key, label]] of languages.entries()) {
            const script = key === "javascript";
            const pane = sourcePane(key, label, script ? local : item.markup, script ? SCRIPT_LIMIT : MARKUP_LIMIT, update);
            const tab = bar.children[i];
            tab.id = "studio-language-" + key;
            tab.setAttribute("aria-controls", pane.id);
            pane.setAttribute("aria-labelledby", tab.id);
            pane.querySelector("textarea").setAttribute("aria-describedby", error.id + " " + help.id);
            panes.push(pane);
        }
        update();
        inspector.append(group("st-code-editor", group("st-row st-code-tabs", bar, expandEditor), ...panes,
            error, group("st-code-actions", run, reset), consent, help));
    }

    function movePart(list, from, to) {
        change(() => {
            list.splice(to, 0, ...list.splice(from, 1));
            part = to;
        });
    }

    function removePart(list, i) {
        change(() => {
            list.splice(i, 1);
            part = Math.min(i, list.length - 1);
        });
    }

    function collectionProperties(item) {
        const {fields, examples} = reading[item.type];
        const entries = item.entries;
        const content = section("Reading collection");
        inspector.append(content);
        if (!entries) {
            content.append(el("p", "st-hint", "Using the built-in collection. Create your own with 2–32 entries."),
                button("Create collection", "edit", () => change(() => {
                    item.entries = structuredClone(examples);
                    part = 0;
                }), "st-soft"));
            return;
        }
        const current = labeled(el("select"), "Current entry");
        entries.forEach((_, i) => current.add(new Option("Entry " + (i + 1) + " of " + entries.length, String(i))));
        current.value = String(part);
        current.onchange = () => {
            part = Number(current.value);
            refresh();
        };
        const tools = group("st-row", current,
            tool("Move entry earlier", "up", () => movePart(entries, part, part - 1), part === 0),
            tool("Move entry later", "down", () => movePart(entries, part, part + 1), part === entries.length - 1),
            tool("Remove entry", "remove", () => removePart(entries, part), entries.length <= 2));
        const fieldsBox = group("st-entry");
        fields.forEach((label, i) => fieldsBox.append(textField(label, entries[part], i, 200,
            ["Quote", "Example", "Definition", "Fact"].includes(label) ? "textarea" : "text")));
        const more = button("Add entry", "plus", () => {
            change(() => part = entries.push(fields.map(() => "")) - 1);
            inspector.querySelector(".st-entry input, .st-entry textarea").focus();
        }, "st-soft");
        more.disabled = entries.length >= 32;
        content.append(tools, fieldsBox, group("st-row", more, button("Use built-in", "", () => change(() => {
            delete item.entries;
            part = 0;
        }))));
    }

    function focusBlock() {
        const editor = inspector.querySelector(".st-block-editor");
        editor.scrollIntoView({block: "nearest"});
        const input = editor.querySelector("input, textarea");
        input.focus({preventScroll:true});
        input.select();
        revealBlock();
    }

    function designProperties(design) {
        const {blocks} = design;
        inspector.append(section("Design", textField("Widget title", design, "title", 48),
            choices("Tone", Object.entries(tones), design, "tone", true),
            choices("Align", [["start", "Start"], ["center", "Center"]], design, "align")));
        const collection = section("Blocks · " + blocks.length + " / 10");
        const palette = group("st-palette");
        palette.hidden = true;
        const addButton = button("Add block", "plus", () => {
            palette.hidden = !palette.hidden;
            addButton.setAttribute("aria-expanded", String(!palette.hidden));
            if (!palette.hidden) {
                palette.scrollIntoView({block: "nearest"});
                palette.querySelector("button").focus({preventScroll: true});
            }
        }, "st-soft");
        addButton.setAttribute("aria-expanded", "false");
        addButton.disabled = blocks.length >= 10;
        for (const [kind, label] of Object.entries(kinds)) {
            const option = button(label, kind, () => {
                const block = {kind, text: ["clock", "date", "divider"].includes(kind) ? "" : label};
                if (kind === "link") block.url = "https://example.com";
                if (kind === "progress") block.value = 50;
                if (kind === "counter") block.value = 0;
                change(() => part = blocks.push(block) - 1);
                focusBlock();
            });
            palette.append(option);
        }
        collection.append(addButton, palette);
        blocks.forEach((block, i) => {
            const label = kinds[block.kind];
            const edit = button(label, block.kind, () => {
                part = i;
                inspect();
                focusBlock();
            }, "st-layer");
            labeled(edit, "Edit " + label + " block " + (i + 1));
            edit.setAttribute("aria-expanded", String(i === part));
            const controls = group("st-row", edit,
                tool("Move block " + (i + 1) + " up", "up", () => movePart(blocks, i, i - 1), i === 0),
                tool("Move block " + (i + 1) + " down", "down", () => movePart(blocks, i, i + 1), i === blocks.length - 1),
                tool("Remove block " + (i + 1), "remove", () => removePart(blocks, i), blocks.length === 1));
            const layer = group("st-block", controls);
            if (part === i) {
                const long = ["heading", "text"].includes(block.kind);
                const caption = long ? (block.kind === "heading" ? "Heading text" : "Text") : label + " label";
                const editor = group("st-block-editor", textField(caption, block, "text", 180, block.kind === "text" ? "textarea" : "text"));
                if (block.kind === "link") editor.append(textField("HTTPS address", block, "url", null, "url"));
                if (block.kind === "counter") editor.append(slider("Start value", block, "value", 0, 100, ""));
                if (block.kind === "progress") editor.append(slider("Progress", block, "value", 0, 100, "%"));
                layer.append(editor);
            }
            collection.append(layer);
        });
        inspector.append(collection);
    }

    function inspect() {
        tabs.select(inspectorTab);
        labeled(inspector, inspectorTab === "widget" ? "Widget properties" : "Layout properties");
        inspector.replaceChildren();
        if (inspectorTab === "layout") layoutProperties();
        else widgetProperties(selected());
    }

    function refreshTools() {
        undoButton.disabled = !undo.length;
        redoButton.disabled = !redo.length;
        const saved = lastDraft && JSON.stringify(pack) === lastDraft;
        save.querySelector("span").textContent = saved ? "Saved" : "Save draft";
        save.classList.toggle("st-saved", !!saved);
    }

    function refresh() {
        const active = document.activeElement;
        const focus = inspector.contains(active) && active.getAttribute("aria-label");
        const cardFocused = board.contains(active);
        const scroll = inspector.scrollTop;
        name.value = pack.name;
        refreshTools();
        paint();
        inspect();
        inspector.scrollTop = scroll;
        if (focus) {
            let next = [...inspector.querySelectorAll("[aria-label]")].find(node => node.getAttribute("aria-label") === focus);
            // History may have restored a different language from the one
            // focused when Undo was pressed. Hidden panes cannot take focus.
            if (next?.closest("[hidden]")) next = inspector.querySelector(".st-code-pane:not([hidden]) textarea");
            if (next?.matches(".st-code-tabs [aria-selected=false]")) next = inspector.querySelector(".st-code-tabs [aria-selected=true]");
            (next && !next.disabled ? next : inspector.querySelector("select, button"))?.focus({preventScroll:true});
        } else if (cardFocused) board.children[index]?.focus({preventScroll:true});
    }

    dialog.onfocusout = event => {
        if (event.target === editing) editing = null;
    };
    dialog.onchange = event => {
        if (event.target === editing) editing = null;
    };
    dialog.onkeydown = event => {
        event.stopPropagation();
        if (event.isComposing || sheet.open || preview || event.altKey || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (!["s","z","y"].includes(key) || event.target === search && key !== "s") return;
        event.preventDefault();
        if (key === "s") saveDraft();
        else if (key === "y" || event.shiftKey) travel(redo, undo);
        else travel(undo, redo);
    };
    dialog.oncancel = event => {
        if (event.target !== dialog) return;
        event.preventDefault();
        if (preview) togglePreview();
        else close();
    };
    dialog.onclose = () => close();
    compact.addEventListener("change", () => {
        if (!dialog.contains(document.activeElement) || !document.activeElement.getClientRects().length) {
            (preview ? expand : heading).focus();
        }
        reveal();
    }, {signal: life.signal});
    dialog.append(header, group("st-workspace", library, canvas, properties), mobile.bar, message, sheet);
    document.body.append(dialog);
    showTemplates();
    refresh();
    dialog.showModal();
    fit();
    revealBlock();
    heading.focus({preventScroll: true});
}
