import {button, el, field, input, row} from "./ui.js";

// The classic scripts still own the theme, mode buttons and active wallpaper.
// Only the library and the link between two local images belong to this panel.
const KEY = "mynt.wallpapers.v1";
const LIMIT = 32;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MODES = ["light", "dark", "system"];
const isColor = value => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const isId = value => typeof value === "string" && /^[\da-f-]{36}$/i.test(value);
const byId = id => document.getElementById(id);
const mode = () => byId("themeSegment").dataset.active;
const variant = () => mode() === "system" ?
    (document.body.getAttribute("sysTheme") === "systemDark" ? "dark" : "light") : mode();

class AppearanceError extends Error {}

function colors(value) {
    const {properties, normalizeHex} = window.ThemeHelpers;
    if (value && typeof value === "object" && Object.keys(value).length === 1) {
        if (isColor(value.color)) return {color: value.color};
        const presets = document.querySelectorAll("#colorsContainer input.colorPlate");
        if ([...presets].some(radio => radio.value === value.preset)) return {preset: value.preset};
        const palette = value.palette;
        if (palette && typeof palette === "object" && Object.keys(palette).length === properties.length &&
            properties.every(key => normalizeHex(palette[key]))) {
            return {palette: Object.fromEntries(properties.map(key => [key, normalizeHex(palette[key])]))};
        }
    }
    throw new AppearanceError("Choose a valid Skylight theme file.");
}

function currentColors() {
    const theme = window.ThemeHelpers.readTheme();
    // readTheme also returns the generated palette for a single seed color.
    return theme.color ? {color: theme.color} : colors(theme);
}

async function readThemeFile(file) {
    if (!file.size || file.size > 16384) throw new AppearanceError("Choose a Skylight theme file up to 16 KB.");
    let data;
    try { data = JSON.parse(await file.text()); } catch { /* Invalid JSON. */ }
    if (data?.format !== "mynt-theme" || data.version !== 1 || !MODES.includes(data.mode) ||
        Object.keys(data).length !== 4) throw new AppearanceError("Choose a valid Skylight theme file.");
    return {mode: data.mode, theme: colors(data.theme)};
}

function exportTheme() {
    const data = {format: "mynt-theme", version: 1, mode: mode(), theme: currentColors()};
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: "application/json"}));
    link.download = "Skylight-theme.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

// Keep the library outside ImageDB. The classic backup and restore code assumes
// its entire store describes a single image, and may clear it on restore.
function library(action, write = false) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open("MYNTWallpaperLibrary", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("images", {keyPath: "id"});
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result;
            let transaction;
            try {
                transaction = db.transaction("images", write ? "readwrite" : "readonly");
                const request = action(transaction.objectStore("images"));
                transaction.oncomplete = () => resolve(request?.result);
                transaction.onabort = () => reject(transaction.error);
            } catch (error) {
                transaction?.abort();
                reject(error);
            } finally {
                db.close();
            }
        };
    });
}

// Score coarse RGB buckets by coverage and saturation. Transparent padding
// should not turn a colorful image grey, and a few bright pixels should not win.
function imageColor(pixels) {
    const buckets = new Map();
    let best;
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], a = pixels[i + 3];
        if (a < 128) continue;
        const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
        const bucket = buckets.get(key) || {r: 0, g: 0, b: 0, count: 0, score: 0};
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.count++;
        bucket.score += 32 + Math.max(r, g, b) - Math.min(r, g, b);
        buckets.set(key, bucket);
        if (!best || bucket.score > best.score) best = bucket;
    }
    if (!best) return "#696969";
    return "#" + [best.r, best.g, best.b].map(n =>
        Math.round(n / best.count).toString(16).padStart(2, "0")).join("");
}

async function prepareImage(file, collection) {
    if (!TYPES.includes(file.type) || !file.size || file.size > 12 * 1024 * 1024) {
        throw new AppearanceError("Choose JPEG, PNG, WebP or AVIF images up to 12 MB each.");
    }
    const image = new Image();
    image.src = URL.createObjectURL(file);
    try {
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 32000000) {
            throw new AppearanceError("Choose images up to 32 megapixels each.");
        }
        const canvas = document.createElement("canvas");
        canvas.width = 192;
        canvas.height = 108;
        const context = canvas.getContext("2d", {willReadFrequently: true});
        const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
        const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
        context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        const color = imageColor(context.getImageData(0, 0, canvas.width, canvas.height).data);
        const thumbnail = canvas.toDataURL("image/jpeg", 0.8);
        const name = file.name.slice(0, 100) || "Wallpaper";
        return {id: crypto.randomUUID(), collection, name, color, thumbnail, blob: file};
    } catch (error) {
        if (error instanceof AppearanceError) throw error;
        throw new AppearanceError("An image could not be decoded. No images were added.");
    } finally {
        URL.revokeObjectURL(image.src);
    }
}

async function addImages(files, collection, signal) {
    const count = await library(store => store.count());
    if (count + files.length > LIMIT) throw new AppearanceError("Your library can hold up to 32 images.");
    // Decode sequentially to limit peak memory. Commit the batch only when every image is valid.
    const images = [];
    for (const file of files) {
        if (signal.aborted) return;
        images.push(await prepareImage(file, collection));
    }
    if (signal.aborted) return;
    // Another tab may have added images while this batch was decoding. Check
    // the limit inside the write transaction as well.
    const total = await library(store => {
        const count = store.count();
        count.onsuccess = () => {
            if (count.result + images.length <= LIMIT) {
                for (const image of images) store.add(image);
            }
        };
        return count;
    }, true);
    if (total + images.length > LIMIT) throw new AppearanceError("Your library can hold up to 32 images.");
}

let selection = null;
let ownedRevision;
let observer;
let startup;
let queue = Promise.resolve();
const changes = new EventTarget();

function serialize(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
}

function savedSelection() {
    try {
        const state = JSON.parse(localStorage.getItem(KEY));
        if (!isId(state?.light) || !isId(state.dark) || ![state.light, state.dark].includes(state.active)) return null;
        const {light, dark, active, match} = state;
        if (!match) return {light, dark, active};
        if (isColor(match.color)) return {light, dark, active, match: {
            color: match.color, previous: colors(match.previous), adaptive: match.adaptive === true
        }};
    } catch { /* A malformed or inaccessible setting must not affect Classic. */ }
    return null;
}

function activeMatch() {
    const match = selection?.match;
    if (match && !byId("firefoxAdaptiveToggle").checked && window.ThemeHelpers.readTheme().color === match.color) {
        return match;
    }
}

function restoreColors() {
    const match = activeMatch();
    if (!match) return;
    themeSettings.select(match.previous);
    if (match.adaptive && !byId("firefoxAdaptiveField").hidden) byId("firefoxAdaptiveToggle").click();
}

function notify(error) {
    changes.dispatchEvent(new CustomEvent("update", {detail: error}));
}

function changedElsewhere(event) {
    if (event.key !== KEY && event.key !== null) return;
    if (localStorage.getItem(KEY) === JSON.stringify(selection)) return;
    // Do not let a stale tab bring back a pair that was cleared in another tab.
    follow(null);
    notify(new AppearanceError("The wallpaper changed in another tab. Reload to see it here."));
}

function follow(next) {
    selection = next;
    if (selection && !observer) {
        observer = new MutationObserver(syncWallpaper);
        observer.observe(byId("themeSegment"), {attributes: true, attributeFilter: ["data-active"]});
        observer.observe(document.body, {attributes: true, attributeFilter: ["systheme", "data-bg"]});
        window.addEventListener("storage", changedElsewhere);
    } else if (!selection) {
        observer?.disconnect();
        observer = null;
        window.removeEventListener("storage", changedElsewhere);
    }
    notify();
}

function remember(next) {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    follow(next);
}

async function choose(pair, matchColors = !!activeMatch()) {
    const active = pair[variant()];
    const before = wallpaperRevision;
    const original = selection;
    const image = await library(store => store.get(active));
    if (before !== wallpaperRevision || selection !== original) return;
    if (!image || !(image.blob instanceof Blob) || !TYPES.includes(image.blob.type) || !isColor(image.color)) {
        throw new AppearanceError("This image is no longer in your library.");
    }
    if (selection?.active !== active || !byId("bg-img").src) {
        ownedRevision = ++wallpaperRevision;
        await setBackground(image.blob, {saveAs: "upload", revision: ownedRevision});
        if (ownedRevision !== wallpaperRevision || selection !== original) return;
    }
    const next = {light: pair.light, dark: pair.dark, active};
    if (matchColors) {
        // Keep the user's last manual choice until matching is turned off.
        const match = activeMatch() || {previous: currentColors(), adaptive: byId("firefoxAdaptiveToggle").checked};
        next.match = {...match, color: image.color};
        // Save the original colors before applying the derived theme. A full
        // localStorage must not discard the user's last manual choice.
        remember(next);
        if (match.color !== image.color) themeSettings.select({color: image.color});
    } else {
        restoreColors();
        remember(next);
    }
}

function syncWallpaper(records) {
    if (!selection) return;
    // Classic increments its revision before an upload, random image or clear.
    // Relinquish the pair only after that operation actually changed the background.
    if (records.some(record => record.attributeName === "data-bg") && ownedRevision !== wallpaperRevision) {
        restoreColors();
        remember(null);
        return;
    }
    if (records.some(record => record.attributeName !== "data-bg")) {
        serialize(async () => {
            if (selection && selection[variant()] !== selection.active) await choose(selection);
            notify();
        }).catch(notify);
    }
}

export function initAppearance() {
    if (startup) return startup;
    const saved = savedSelection();
    // No IndexedDB work, observers or setting writes until a wallpaper has been chosen.
    if (!saved) return startup = Promise.resolve();
    startup = wallpaperReady.then(async () => {
        ownedRevision = wallpaperRevision;
        selection = saved;
        if (!byId("bg-img").src) {
            restoreColors();
            remember(null);
            return;
        }
        // A classic backup carries the visible wallpaper, but another device
        // may not have the rest of this browser's private collection.
        const ids = await library(store => store.getAllKeys());
        if (!ids.includes(saved.light) || !ids.includes(saved.dark)) {
            remember(null);
            return;
        }
        if (!activeMatch()) delete saved.match;
        follow(saved);
        if (saved[variant()] !== saved.active) await serialize(() => choose(saved));
    }).catch(notify);
    return startup;
}

async function clearWallpaper() {
    ownedRevision = ++wallpaperRevision;
    await clearImageFromIndexedDB();
    if (ownedRevision !== wallpaperRevision) return;
    const background = byId("bg-img");
    if (background.src) URL.revokeObjectURL(background.src);
    background.removeAttribute("src");
    toggleBackgroundType(false);
    restoreColors();
    remember(null);
}

async function removeImage(id) {
    if (selection && [selection.light, selection.dark].includes(id)) {
        const other = selection.light === id ? selection.dark : selection.light;
        if (other === id) await clearWallpaper();
        else await choose({light: other, dark: other});
    }
    await library(store => store.delete(id), true);
}

function setMode(value) {
    if (MODES.includes(value)) byId(value + "Themed").click();
}

function setTheme({theme, mode}) {
    // A deliberate manual theme choice takes precedence over image colors.
    themeSettings.select(theme);
    if (selection?.match) {
        const {light, dark, active} = selection;
        remember({light, dark, active});
    }
    setMode(mode);
}

export async function mountAppearance(root, signal) {
    if (signal.aborted) return;
    const panel = el("section", "appearance-panel");
    const status = el("p", "appearance-status");
    status.setAttribute("role", "status");
    const themeMode = el("select");
    themeMode.setAttribute("aria-label", "Mode");
    for (const value of MODES) themeMode.add(new Option(byId(value + "Themed").textContent, value));
    const collection = input("text", "My wallpapers");
    collection.maxLength = 40;
    collection.autocomplete = "off";
    const names = el("datalist");
    names.id = "appearance-collections";
    collection.setAttribute("list", names.id);
    const gallery = el("div", "appearance-gallery");
    const light = el("select"), dark = el("select");
    const pair = row(field("Light wallpaper", light), field("Dark wallpaper", dark));
    pair.classList.add("appearance-pair");
    const match = input("checkbox", false);
    const matchField = field("Match colors to wallpaper", match);
    const clear = button("Clear wallpaper", () => run(clearWallpaper, "Wallpaper cleared."));
    const imageHint = el("small", "", getTranslation("selectWallpaperHint"));
    imageHint.id = "wallpaperRequirement";
    let busy = false;

    function showError(error) {
        status.textContent = error instanceof AppearanceError ? error.message :
            "Could not save these changes. Check your browser’s storage and try again.";
        status.setAttribute("role", "alert");
    }

    function sync() {
        themeMode.value = mode();
        light.value = selection?.light || "";
        dark.value = selection?.dark || "";
        match.checked = !!activeMatch();
        match.disabled = !selection;
        clear.disabled = !byId("bg-img").src;
        imageHint.hidden = !clear.disabled && (!match.disabled || matchField.hidden);
        for (const control of [match, clear]) {
            if (control.disabled) control.setAttribute("aria-describedby", imageHint.id);
            else control.removeAttribute("aria-describedby");
        }
        for (const item of gallery.querySelectorAll("[data-wallpaper]")) {
            item.setAttribute("aria-current", String(item.dataset.wallpaper === selection?.active));
        }
    }

    async function run(action, message) {
        if (busy || signal.aborted) return;
        busy = true;
        panel.setAttribute("aria-busy", "true");
        status.setAttribute("role", "status");
        status.textContent = "Working…";
        try {
            await serialize(async () => {
                if (!signal.aborted) await action();
            });
            status.textContent = message;
        } catch (error) {
            showError(error);
        } finally {
            busy = false;
            panel.removeAttribute("aria-busy");
            if (!signal.aborted) sync();
        }
    }

    function picker(label, accept, multiple, action, message) {
        const files = input("file", "");
        files.hidden = true;
        files.accept = accept;
        files.multiple = multiple;
        files.setAttribute("aria-label", label);
        files.onchange = () => {
            const chosen = [...files.files];
            files.value = "";
            if (chosen.length) run(() => action(chosen), message);
        };
        return [button(label, () => files.click()), files];
    }

    async function refreshLibrary() {
        const images = await library(store => store.getAll());
        if (signal.aborted) return;
        gallery.replaceChildren();
        names.replaceChildren();
        for (const select of [light, dark]) {
            const placeholder = new Option("Choose an image", "");
            placeholder.disabled = true;
            select.replaceChildren(placeholder);
        }
        const groups = new Map();
        for (const image of images) {
            if (!isId(image.id) || !isColor(image.color) || typeof image.collection !== "string" ||
                typeof image.name !== "string" || !/^data:image\/jpeg;base64,/.test(image.thumbnail)) continue;
            if (!groups.has(image.collection)) groups.set(image.collection, []);
            groups.get(image.collection).push(image);
        }
        pair.hidden = matchField.hidden = !groups.size;
        if (!groups.size) gallery.append(el("small", "", "Add images to start a collection on this device."));
        for (const [name, group] of groups) {
            names.append(new Option(name, name));
            const grid = el("div", "appearance-grid");
            gallery.append(el("h4", "", name), grid);
            for (const select of [light, dark]) {
                const options = el("optgroup");
                options.label = name;
                for (const image of group) options.append(new Option(image.name, image.id));
                select.append(options);
            }
            for (const {id, name, thumbnail, color} of group) {
                const tile = el("div", "appearance-tile");
                const use = button("", () => run(() => choose({light: id, dark: id}), "Wallpaper applied."),
                    "appearance-image", "Use " + name + " for both modes");
                use.dataset.wallpaper = id;
                const preview = el("img");
                preview.src = thumbnail;
                preview.alt = "";
                preview.loading = "lazy";
                const swatch = el("span", "appearance-swatch");
                swatch.style.backgroundColor = color;
                use.append(preview, swatch, el("span", "appearance-name", name));
                const remove = button("×", () => run(async () => {
                    await removeImage(id);
                    await refreshLibrary();
                }, "Image removed."), "appearance-remove", "Remove " + name);
                tile.append(use, remove);
                grid.append(tile);
            }
        }
        sync();
    }

    const importFiles = picker("Import theme", ".json,application/json", false, async ([file]) => {
        const data = await readThemeFile(file);
        if (!signal.aborted) setTheme(data);
    }, "Theme imported.");
    const addFiles = picker("Add images", TYPES.join(","), true, async files => {
        const name = collection.value.trim();
        if (!name || name.length > 40) throw new AppearanceError("Enter a collection name up to 40 characters.");
        await addImages(files, name, signal);
        await refreshLibrary();
    }, "Images added. Choose a thumbnail to use it in both modes.");

    themeMode.onchange = () => setMode(themeMode.value);
    for (const [slot, select] of [["light", light], ["dark", dark]]) {
        select.onchange = () => {
            const id = select.value;
            run(() => choose({light: id, dark: id, ...selection, [slot]: id}), "Wallpaper pair updated.");
        };
    }
    match.onchange = () => run(() => choose(selection, match.checked), "Wallpaper colors updated.");
    const edit = button("Edit palette", () => byId("themeButton").click());
    const reset = button("Reset theme", () => run(
        () => setTheme({theme: {preset: "blue"}, mode: "light"}), "Restored the default blue theme."
    ));
    panel.append(el("h3", "", "Theme"), row(field("Mode", themeMode), edit, reset),
        row(...importFiles, button("Export theme", () => run(exportTheme, "Theme exported."))),
        el("small", "", "Theme files include colors and mode. Images stay on this device."),
        el("h3", "", "Wallpaper collections"), row(field("Collection", collection), ...addFiles), names,
        el("small", "", "Choose JPEG, PNG, WebP or AVIF images up to 12 MB each. Select a thumbnail for both modes."),
        gallery, pair, row(matchField, clear), imageHint, status);
    root.append(panel);
    signal.addEventListener("abort", () => panel.remove(), {once: true});
    changes.addEventListener("update", event => {
        sync();
        if (event.detail) showError(event.detail);
    }, {signal});
    byId("customThemeModal").addEventListener("close", sync, {signal});
    sync();
    await Promise.all([initAppearance(), wallpaperReady]);
    if (!signal.aborted) await run(refreshLibrary, "");
}
