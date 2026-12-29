import {catalog, fonts, preset, tile, validatePack} from "./catalog.js";
import {action, button, dialog, download, el, show} from "./ui.js";
import {glyph} from "./icons.js";
import {thumbnail} from "./art.js";

/** @import {LayoutPack} from "./api" */

// Keep collection metadata out of the file. Every visit gets fresh tiles and
// reading entries, just like creating a dashboard from a built-in preset.
export function curatedPacks() {
    const card = (type, width, options) => ({...tile(type), width, ...options});
    function layout(name, tiles, settings, radius) {
        return validatePack({...preset("Custom"), name, ...settings,
            tiles: tiles.map(item => ({...item, radius}))});
    }
    return [
        {
            category: "Study", tone: "iris",
            description: "Count down to an exam and practice recall between focus sessions.",
            pack: layout("Exam sprint", [
                card("countdown", 2), card("pomodoro", 1), card("today", 1),
                card("notes", 2), card("facts", 2, {entries: [
                    ["Recall", "Close your notes. Write down three things you remember from the last session."],
                    ["Explain", "Explain one idea to a beginner without using the words in its definition."],
                    ["Compare", "Pick two similar concepts. What question would tell them apart?"],
                    ["Apply", "Invent a problem that uses today’s idea. What would a good first step look like?"],
                    ["Review", "Redo a question you missed. Write down the clue you overlooked the first time."],
                    ["Connect", "Which idea from last week would help you solve today’s hardest question?"]
                ]})
            ], {gap: 14}, 24)
        },
        {
            category: "Work", tone: "lagoon",
            description: "Plan today’s tasks beside a Kanban board and meeting notes.",
            pack: layout("Project desk", [
                card("kanban", 2), card("today", 2), card("notes", 2)
            ], {shortcuts: true, font: "system", gap: 12}, 16)
        },
        {
            category: "Wellbeing", tone: "peach",
            description: "Start a soundscape, check in on habits and take a moment to reflect.",
            pack: layout("Slow mornings", [
                card("quotes", 2, {height: 2, entries: [
                    ["What would make this morning feel a little less rushed?", "Skylight", "Slow mornings"],
                    ["What did you notice on your last walk that you usually pass by?", "Skylight", "Slow mornings"],
                    ["Which small routine made yesterday easier?", "Skylight", "Slow mornings"],
                    ["Who would you like to make time for today?", "Skylight", "Slow mornings"],
                    ["What can wait until tomorrow?", "Skylight", "Slow mornings"],
                    ["Which sound in the room feels farthest away?", "Skylight", "Slow mornings"],
                    ["What is one thing you are looking forward to?", "Skylight", "Slow mornings"]
                ]}), card("habits", 2), card("ambient", 2)
            ], {gap: 24, font: "serif"}, 44)
        },
        {
            category: "Coding", tone: "denim",
            description: "Format JSON, convert Base64 and keep reusable snippets side by side.",
            pack: layout("Code bench", [
                card("devtools", 2), card("snippets", 2)
            ], {search: true, shortcuts: true, font: "mono", gap: 8}, 8)
        },
        {
            category: "Reading", tone: "rose",
            description: "Follow a feed, collect notes and learn a literary term each day.",
            pack: layout("Margin notes", [
                card("vocabulary", 2, {entries: [
                    ["Motif", "noun", "A detail that recurs throughout a work.", "Closed doors are a motif in the story."],
                    ["Aside", "noun", "A remark meant for the audience to hear.", "In an aside, the actor revealed the plan."],
                    ["Foil", "noun", "A character whose differences bring out another’s traits.", "The timid guide was a foil for the bold traveler."],
                    ["Stanza", "noun", "A group of lines in a poem.", "Each stanza opens with the same question."],
                    ["Simile", "noun", "A comparison using a word such as like or as.", "The simile made the city sound like an orchestra."],
                    ["Epilogue", "noun", "A closing section after the main story.", "The epilogue catches up with the sisters a decade later."],
                    ["Allusion", "noun", "An indirect reference to something familiar.", "The glass slipper was an allusion to a fairy tale."]
                ]}), card("rss", 2), card("notes", 2)
            ], {search: true, font: "serif", gap: 18}, 18)
        },
        {
            category: "Study", tone: "honey",
            description: "Calculate, convert units and record results in a wide notebook.",
            pack: layout("Lab partner", [
                card("calculator", 1), card("converter", 1), card("notes", 2, {height: 2})
            ], {search: true, gap: 12, font: "mono"}, 12)
        },
        {
            category: "Work", tone: "sky",
            description: "Plan meetings around a shared deadline and the time zones you choose.",
            pack: layout("Team calendar", [
                card("clock", 2), card("calendar", 2), card("countdown", 2)
            ], {search: true, shortcuts: true, gap: 20}, 32)
        },
        {
            category: "Coding", tone: "leaf",
            description: "Check GitHub activity, service health and Hacker News before a release.",
            pack: layout("Release watch", [
                card("github", 2), card("hackernews", 1), card("status", 1), card("today", 1)
            ], {shortcuts: true, gap: 10, font: "system"}, 14)
        },
        {
            category: "Work", tone: "rose",
            description: "Draw an idea, collect colors and keep project notes beside your sketch.",
            pack: layout("Sketchbook", [
                card("sketch", 2), card("palette", 2), card("notes", 2)
            ], {gap: 16}, 30)
        },
        {
            category: "Wellbeing", tone: "lagoon",
            description: "Pace a breathing break, time a stretch and check your daily routines.",
            pack: layout("Desk break", [
                card("breathing", 2), card("water", 2), card("stopwatch", 2), card("habits", 2)
            ], {gap: 18}, 34)
        }
    ];
}

// Mirror the desktop layout with the gallery's inert illustrations. No
// widget instances, storage access or external resources are needed.
function miniature(pack) {
    const frame = el("div", "community-art");
    const names = [];
    if (pack.search) {
        const search = el("span", "community-search");
        search.append(glyph("search", 10));
        frame.append(search);
        names.push("Search");
    }
    if (pack.shortcuts) {
        const shortcuts = el("span", "community-shortcuts");
        for (let i = 0; i < 5; i++) shortcuts.append(el("i"));
        frame.append(shortcuts);
        names.push("Shortcuts");
    }
    const grid = el("div", "community-layout");
    grid.style.gap = pack.gap / 4 + "px";
    grid.style.fontFamily = fonts[pack.font];
    for (const item of pack.tiles) {
        if (item.hidden) continue;
        const def = catalog.get(item.type);
        names.push(def.name);
        const cell = el("span", "community-tile");
        cell.append(item.width > 1 ? thumbnail(item.type) : glyph(item.type));
        cell.style.gridColumn = "span " + item.width;
        cell.style.gridRow = "span " + item.height;
        cell.style.borderRadius = item.radius / 3 + "px";
        cell.style.opacity = item.opacity / 100;
        grid.append(cell);
    }
    frame.append(grid);
    frame.setAttribute("role", "img");
    frame.setAttribute("aria-label", names.join(", "));
    frame.title = names.join(" · ");
    return frame;
}

function packCard({pack, category, description, tone}, onPreview) {
    const article = el("article", "community-card");
    article.dataset.tone = tone;
    const heading = el("div", "community-line");
    heading.append(el("h3", "", pack.name), el("small", "community-category", category));
    const actions = el("div", "community-actions");
    const save = action("download", "Download", () => download(pack), "", "Download " + pack.name);
    actions.append(button("Preview", () => onPreview(validatePack(pack)), "board-primary", "Preview " + pack.name), save);
    article.append(miniature(pack), heading, el("p", "", description), actions);
    return article;
}

const URL_HELP = "Use a direct public HTTPS link ending in .json, without credentials, a custom port, query or fragment.";
const MAX_BYTES = 65_536;

// Parse once for display and again at the request boundary. Exclude IP
// literals (including numeric forms normalized by URL) and local hostnames.
export function packURL(value) {
    if (typeof value !== "string") return "";
    const raw = value.trim();
    if (raw.length > 2048 || !/^https:\/\/[^/@]+\/./i.test(raw) || /[\s\\?#\u0000-\u001f\u007f]/.test(raw)) return "";
    try {
        const url = new URL(raw);
        const host = url.hostname;
        if (url.href.length > 2048 || url.protocol !== "https:" || url.username || url.password || url.port || !/\.json$/i.test(url.pathname)
            || host.length > 253 || !/\.(?:[a-z]{2,}|xn--[a-z\d-]+)$/i.test(host)
            || host.split(".").some(label => !/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label))
            || /\.(?:localhost|local|localdomain|internal|lan|home|corp|intranet|arpa|onion)$/i.test(host)) return "";
        return url.href;
    } catch {
        return "";
    }
}

export async function fetchPack(value, signal) {
    const url = packURL(value);
    if (!url) throw new Error(URL_HELP);
    const request = AbortSignal.any([signal, AbortSignal.timeout(12_000)]);
    const bytes = new Uint8Array(MAX_BYTES);
    let length = 0;
    let reader;
    const cancelRead = () => reader?.cancel().catch(() => {});
    try {
        request.throwIfAborted();
        const response = await fetch(url, {
            mode: "cors", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
            cache: "no-store", signal: request, headers: {Accept: "application/json"}
        });
        reader = response.body?.getReader();
        request.throwIfAborted();
        request.addEventListener("abort", cancelRead, {once: true});
        if (response.redirected) throw new Error("Use the final file URL. Redirects are blocked.");
        if (!response.ok) throw new Error("The pack host returned HTTP " + response.status + ". Check the file URL.");
        if (!reader) throw new Error("The pack file is empty.");
        const tooLarge = "The pack exceeds the 64 KB limit.";
        if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new Error(tooLarge);
        // Content-Length can be missing or describe compressed bytes.
        while (true) {
            const {done, value} = await reader.read();
            request.throwIfAborted();
            if (done) break;
            if (length + value.byteLength > MAX_BYTES) throw new Error(tooLarge);
            bytes.set(value, length);
            length += value.byteLength;
        }
    } catch (error) {
        signal.throwIfAborted();
        if (request.aborted) throw new Error("The request timed out after 12 seconds. Try again.");
        if (error instanceof TypeError) {
            throw new Error("Couldn’t fetch the pack. Check the final URL and that the host allows cross-origin requests (CORS). You can also download the file and use Import pack.");
        }
        throw error;
    } finally {
        request.removeEventListener("abort", cancelRead);
        cancelRead();
    }
    try {
        const text = new TextDecoder("utf-8", {fatal: true}).decode(bytes.subarray(0, length));
        return validatePack(JSON.parse(text));
    } catch {
        throw new Error("This file is not a valid Skylight version 1 layout. Nothing was changed.");
    }
}

function toolbar(filters, count, signal, onPreview) {
    const panel = el("div", "community-import");
    const top = el("div", "community-line");
    const form = el("div", "community-form");
    form.id = "community-link";
    form.hidden = true;
    const toggle = action("discover", "Import from URL", () => {
        if (!form.hidden) return close();
        toggle.setAttribute("aria-expanded", "true");
        form.hidden = false;
        address.focus();
    });
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", form.id);
    top.append(filters, count, toggle);

    const label = el("label", "", "Pack URL");
    const address = el("input");
    address.type = "url";
    address.dir = "ltr";
    address.autocomplete = "off";
    address.autocapitalize = "off";
    address.spellcheck = false;
    address.placeholder = "https://example.org/layout.skylight.json";
    const hint = el("small", "", URL_HELP);
    hint.id = "community-url-hint";
    address.setAttribute("aria-describedby", hint.id);
    label.append(address);
    const destination = el("div", "community-destination");
    destination.id = "community-destination";
    const target = el("bdi");
    target.dir = "ltr";
    destination.append(el("small", "", "Destination"), target,
        el("small", "", "Fetching contacts this host and shares your IP address. You can review the pack before installing."));
    const message = el("p", "community-message");
    message.setAttribute("role", "status");
    const actions = el("div", "community-actions");
    const load = button("Fetch preview", loadPreview, "board-primary");
    load.setAttribute("aria-describedby", destination.id);
    const cancel = button("Cancel", close);
    actions.append(load, cancel);
    form.append(label, hint, destination, message, actions);
    panel.append(top, form);

    let reviewed = "";
    let pending;
    signal.addEventListener("abort", () => pending?.abort(), {once: true});
    function review() {
        reviewed = packURL(address.value);
        address.setAttribute("aria-invalid", String(!!address.value && !reviewed));
        message.textContent = "";
        destination.hidden = !reviewed;
        load.disabled = !reviewed;
        target.replaceChildren();
        if (reviewed) {
            const {origin, pathname} = new URL(reviewed);
            target.append(el("strong", "", origin), pathname);
        }
    }
    function close() {
        pending?.abort();
        pending = undefined;
        address.disabled = false;
        address.value = "";
        review();
        form.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
    }
    async function loadPreview() {
        if (pending || signal.aborted) return;
        if (!reviewed || reviewed !== packURL(address.value)) return review();
        const controller = new AbortController();
        pending = controller;
        address.disabled = load.disabled = true;
        message.textContent = "Fetching pack…";
        cancel.focus();
        let pack;
        try {
            pack = await fetchPack(reviewed, controller.signal);
        } catch (error) {
            if (!controller.signal.aborted) message.textContent = error.message;
        }
        if (controller.signal.aborted || !dialog.open) return;
        pending = undefined;
        address.disabled = load.disabled = false;
        if (pack) {
            message.textContent = "";
            onPreview(pack);
        }
    }
    address.oninput = review;
    review();
    return panel;
}

// Back from a bundled preview should return to the same card, especially on
// small screens. Never retain a pasted address or a downloaded pack here.
let previousCard;

/** @param {{onPreview: (pack: LayoutPack) => void, onBack: () => void}} options */
export function showCommunity({onPreview, onBack}) {
    if (!document.getElementById("community-style")) {
        const style = el("link");
        style.id = "community-style";
        style.rel = "stylesheet";
        style.href = new URL("./community.css", import.meta.url).href;
        document.head.append(style);
    }
    const restore = dialog.open && dialog.querySelector(".pack-preview") && previousCard;
    previousCard = undefined;
    const {body, signal} = show("Discover packs", onBack);
    body.classList.add("community");
    const packs = curatedPacks();
    const count = el("p", "community-count");
    count.setAttribute("role", "status");
    const filters = el("div", "community-filters");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "Filter packs by category");
    const list = el("div", "community-list");
    let selected;
    const cards = packs.map((entry, index) => packCard(entry, pack => {
        previousCard = {index, category: selected, scroll: dialog.scrollTop};
        onPreview(pack);
    }));
    function filter(category) {
        selected = category;
        let visible = 0;
        for (const control of filters.children) {
            control.setAttribute("aria-pressed", String(control.value === category));
        }
        cards.forEach((card, i) => {
            card.hidden = category !== "All" && packs[i].category !== category;
            if (!card.hidden) visible++;
        });
        count.textContent = visible + (visible === 1 ? " curated pack" : " curated packs");
        list.classList.toggle("community-single", visible === 1);
    }
    for (const category of new Set(["All", ...packs.map(entry => entry.category)])) {
        const control = button(category, () => filter(category));
        control.value = category;
        control.dataset.boardI18n = "";
        filters.append(control);
    }
    list.append(...cards);
    filter(restore?.category ?? "All");
    body.append(toolbar(filters, count, signal, onPreview), list);
    for (const text of body.querySelectorAll("p, small")) {
        text.dir = "auto";
        text.dataset.boardI18n = "";
    }
    if (restore) {
        dialog.scrollTop = restore.scroll;
        cards[restore.index].querySelector(".board-primary").focus({preventScroll: true});
    }
}
