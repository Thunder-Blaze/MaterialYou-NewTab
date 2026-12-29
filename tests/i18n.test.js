import {readFileSync, readdirSync} from "node:fs";
import {afterEach, expect, test, vi} from "vitest";
import {catalog} from "../dashboard/catalog.js";
import {localizeDashboard, localizeWidget} from "../dashboard/i18n.js";

const locales = readdirSync(new URL("../locales/", import.meta.url))
    .filter(name => name.endsWith(".js")).map(name => name.slice(0, -3)).sort();
const additions = ["stopwatch", "meeting", "breathing", "water", "sketch", "palette"];

afterEach(() => vi.unstubAllGlobals());

test("the English installer returns before accessing the DOM", () => {
    vi.stubGlobal("getLanguageStatus", () => "en");
    localizeDashboard(); // No document or MutationObserver in the Node test environment.
    localizeWidget(null, null);
});

test("dashboard tables cover the project locales and preserve label positions and placeholders", () => {
    const source = readFileSync(new URL("../dashboard/i18n.js", import.meta.url), "utf8");
    const keys = new Set();
    const placeholders = text => (text.match(/\{\w*\}/g) ?? []).sort();
    // Check the compact rows at their source, including duplicate locale keys
    // that would be silently discarded when JavaScript creates the object.
    for (const [, block] of source.matchAll(/section\(\{([\s\S]*?)\}\);/g)) {
        const rows = [...block.matchAll(/^\s*(\w+):\s*(".+"),?\s*$/gm)]
            .map(([, code, text]) => [code, JSON.parse(text).split("|")]);
        expect(rows.map(([code]) => code).sort()).toEqual(locales);
        const english = rows.find(([code]) => code === "en")[1];
        for (const key of english) {
            expect(keys.has(key), key).toBe(false);
            keys.add(key);
        }
        for (const [code, labels] of rows) {
            expect(labels, code).toHaveLength(english.length);
            for (const [i, label] of labels.entries()) {
                const context = code + " / " + english[i];
                expect(label.trim(), context).toBeTruthy();
                expect(placeholders(label), context).toEqual(placeholders(english[i]));
            }
        }
    }
    for (const {name, description} of catalog.values()) {
        if (!["GitHub", "Hacker News", "Kanban"].includes(name)) expect(keys.has(name), name).toBe(true);
        expect(source, name).toContain(JSON.stringify(description));
    }
    for (const key of [
        "Widgets and dashboards", "Widget gallery", "Edit layout", "Search widgets",
        "Custom widget", catalog.get("custom").description, "Widget Studio", "Create widget",
        "Quick search", catalog.get("search").description, "Shortcut collection", catalog.get("shortcuts").description,
        "Discover packs", "Remix", "Edit design", "Add to dashboard", "My dashboards", "Reset layout",
        "Search engines", "Restore defaults", "Save a copy", "Back to Classic", "New dashboard",
        "Preview", "Open Studio", "Edit in Studio", "Favorite", "Favorites",
        "Choose note", "Note text", "Write a note…", "Task title", "Add a task…", "New card…",
        "Search query", "Choose shortcuts", "Start", "Pause", "Resume", "Add event", "Save event",
        "Elapsed time", "Reset", "Lap", "Laps", "Lap time", "Split", "Couldn’t save the stopwatch.",
        "Local date", "Local time", "Now", "Meeting time", "Time zone 1", "Time zone 2", "Shared hours",
        "09:00–17:00 in each time zone", "No overlap", "Couldn’t save the meeting.", "Choose a date and time.",
        "This local time is skipped. Choose another time.", "Time remaining", "Session duration", "Inhale",
        "Exhale", "Paused", "Done", "Glasses today", "Daily goal", "Add glass", "Couldn’t save. Try again.",
        "Drawing canvas", "Draw here", "Move with arrow keys. Press Space to start or stop drawing.",
        "Pen color", "Pen size", "Undo", "Redo", "Clear", "Download PNG", "Retry save", "Not saved",
        "Sketch full. Undo or clear to draw again.", "Could not create PNG.", "Seed color", "Hex color",
        "Regenerate", "Copy", "Lock color", "Unlock color", "Copied {}", "Color selected. Use your device’s Copy command."
    ]) {
        expect(keys.has(key), key).toBe(true);
    }
});

test("the gallery displays each new name and description in every non-English locale", () => {
    const originals = additions.flatMap(type => {
        const {name, description} = catalog.get(type);
        return [name, description];
    });
    const entries = originals.map(data => ({
        childNodes: [{nodeType: 3, data}], closest: () => null, matches: () => false
    }));
    const gallery = {
        closest: () => null, getAttribute: () => null, querySelector: () => null,
        querySelectorAll: selector => entries.filter((_, i) =>
            selector.includes(i % 2 ? ".board-entry > p" : ".board-entry > .board-row > h3"))
    };
    vi.stubGlobal("document", {querySelectorAll: () => [gallery]});
    vi.stubGlobal("Node", {TEXT_NODE: 3});
    vi.stubGlobal("MutationObserver", class { observe() {} });
    vi.stubGlobal("rtlLanguages", ["ar_SA", "fa", "ur"]);
    vi.stubGlobal("getTranslation", (_, fallback) => fallback);
    for (const code of locales) {
        if (code === "en") continue;
        vi.stubGlobal("getLanguageStatus", () => code);
        entries.forEach((entry, i) => { entry.childNodes[0].data = originals[i]; });
        localizeDashboard();
        for (const [i, entry] of entries.entries()) {
            // Indonesian uses the English loanword for the timer.
            if (code === "idn" && originals[i] === "Stopwatch") continue;
            expect(entry.childNodes[0].data, code + " / " + originals[i]).not.toBe(originals[i]);
        }
    }
});

test.each([
    ["stopwatch", ".history thead th", "Lap time", "Rundenzeit"],
    ["meeting", ".name select", "Time zone 2", "Zeitzone 2", "aria-label"],
    ["meeting", ".overlap strong", "Shared hours", "Gemeinsame Arbeitszeit"],
    ["breathing", ".gauge > strong", "Inhale", "Einatmen"],
    ["water", ".amount > span", "Glasses today", "Gläser heute"],
    ["sketch", ".guide > small", "Draw here", "Hier zeichnen"],
    ["sketch", ".tools button", "Redo (Ctrl/⌘ + Shift + Z)", "Wiederholen (Ctrl/⌘ + Shift + Z)", "title"],
    ["palette", ".seed input", "Hex color", "Hex-Farbwert", "title"],
    ["palette", ".tools button", "Copy", "Kopieren", "aria-label"],
    ["palette", ".palette > .announce", "Copied #Ab12C0", "#Ab12C0 kopiert"],
    ["palette", ".palette > .announce", "Copied my text", "Copied my text"]
])("%s translates %s but leaves user content intact", (type, selector, original, expected, attribute) => {
    let notify;
    vi.stubGlobal("Node", {TEXT_NODE: 3});
    vi.stubGlobal("getLanguageStatus", () => "de");
    vi.stubGlobal("getTranslation", (_, fallback) => fallback);
    vi.stubGlobal("MutationObserver", class {
        constructor(callback) { notify = callback; }
        observe() {}
        takeRecords() {}
        disconnect() {}
    });

    function control(protectedContent) {
        const attrs = new Map(attribute ? [[attribute, original]] : []);
        return {
            value: "Reset",
            childNodes: [{nodeType: 3, data: attribute ? "" : original}],
            getAttribute: key => attrs.get(key),
            setAttribute: (key, value) => attrs.set(key, value),
            closest: selectors => protectedContent && selectors.includes("[data-user-content]"),
            matches: selectors => selectors.split(",").some(part =>
                part.trim() === selector || part.trim() === selector.split(" ").at(-1))
        };
    }
    const label = control(false);
    const user = control(true);
    const host = {dataset: {type}, closest: () => null};
    const root = {
        getRootNode: () => ({host}),
        querySelectorAll: selectors => [label, user].filter(item => item.matches(selectors))
    };
    const controller = new AbortController();
    localizeWidget(root, controller.signal);
    const read = item => attribute ? item.getAttribute(attribute) : item.childNodes[0].data;
    expect(read(label)).toBe(expected);
    expect(read(user)).toBe(original);
    expect(label.value).toBe("Reset");
    if (type === "breathing") {
        label.childNodes[0].data = "Exhale";
        notify([{target: label, addedNodes: []}]);
        expect(read(label)).toBe("Ausatmen");
    }
    controller.abort();
});
