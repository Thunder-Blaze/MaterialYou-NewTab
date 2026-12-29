import { catalog, DATA, fonts, preset, tile } from "../../dashboard/catalog.js";
import "../../dashboard/host.js";
import { checkSize, parsePack } from "./pack.js";

const byId = id => document.getElementById(id);
const picker = byId("widget");
const packChoices = byId("packChoices");
const fileInput = byId("pack");
const width = byId("width");
const height = byId("height");
const tray = byId("tray");
const message = byId("message");
const count = byId("count");
const block = byId("block");
const options = byId("options");
const instances = [];
const packTiles = new Map();
const defaults = preset("Custom");
const notices = new Map([
    ["photos", "Saved albums are disabled. Chosen photos last until the widget unmounts."],
    ["search", "Search providers are available on the new tab page only."],
    ["shortcuts", "Saved shortcuts are available on the new tab page only."],
    ["today", "The shared task list is available on the new tab page only."],
    ["weather", "The weather controller is available on the new tab page only."]
]);
let current;
let layout;

// Only this standalone document gets the in-memory store. Install it before
// connecting any production hosts. Never fall back to the origin's storage.
const memory = {
    getItem(key) {
        return instances.find(item => item.key === key)?.data ?? null;
    },
    setItem(key, value) {
        const item = instances.find(entry => entry.key === key);
        if (!item || block.checked) throw new DOMException("Writes blocked", "QuotaExceededError");
        item.data = value;
        item.bytes.textContent = new TextEncoder().encode(value).byteLength.toLocaleString() + " B";
    }
};
Object.defineProperties(window, {
    localStorage: {value: memory},
    // Photo frame has its own album database. Exercise its tab-only fallback.
    indexedDB: {value: undefined}
});

function mount({card, id}) {
    // The real host clones the data, calls catalog.get(type).load() and
    // aborts the previous mount when its element is disconnected.
    const host = document.createElement("mynt-widget");
    Object.assign(host.dataset, {type: current.type, id});
    host.entries = current.entries;
    host.design = current.design;
    host.markup = current.markup;
    card.querySelector("mynt-widget")?.remove();
    card.append(host);
}

function addInstance() {
    const id = crypto.randomUUID();
    const frame = byId("instance").content.firstElementChild.cloneNode(true);
    const card = frame.querySelector(".widget-card");
    const title = current.design?.title ?? current.title ?? catalog.get(current.type).name;
    const label = "Instance " + (instances.length + 1);
    frame.querySelector(".caption span").textContent = label;
    card.querySelector("h3").textContent = title;
    card.setAttribute("aria-label", title + " · " + label);
    if (layout.font !== "default") card.style.fontFamily = fonts[layout.font];
    card.style.setProperty("--opacity", current.opacity + "%");
    card.style.setProperty("--radius", current.radius + "px");
    card.style.setProperty("--blur", current.blur + "px");
    const instance = {frame, card, id, key: DATA + id, bytes: frame.querySelector(".bytes")};
    instances.push(instance);
    mount(instance);
    tray.append(frame);
}

function setCount(total) {
    while (instances.length > total) instances.pop().frame.remove();
    while (instances.length < total) addInstance();
}

function reset() {
    setCount(0);
    setCount(Number(count.value));
}

function resize() {
    for (const input of [width, height]) {
        const label = input.value + " px";
        byId(input.id + "Label").value = label;
        input.setAttribute("aria-valuetext", label);
        tray.style.setProperty("--" + input.id, input.value + "px");
    }
    for (const button of document.querySelectorAll(".sizes button")) {
        const [w, h] = size(button.id);
        button.setAttribute("aria-pressed", width.valueAsNumber === w && height.valueAsNumber === h);
    }
}

function size(preset) {
    // Match a full-width dashboard with four columns and 338 px grid rows.
    const {gap} = layout;
    const column = (1180 - 3 * gap) / 4;
    const normal = Math.round(current.width * column + (current.width - 1) * gap);
    const w = preset === "narrow" ? 230 : preset === "wide" ? 1180 : normal;
    return [w, current.height * 338 + (current.height - 1) * gap];
}

function setPreset(id) {
    [width.value, height.value] = size(id);
    resize();
}

function selectWidget() {
    const selected = packTiles.get(picker.value);
    current = selected?.item ?? tile(picker.value);
    layout = selected?.pack ?? defaults;
    const definition = catalog.get(current.type);
    byId("description").textContent = definition.description;
    byId("access").textContent = definition.access;
    byId("problem").hidden = true;
    setPreset("initial");
    reset();
    message.textContent = notices.get(current.type) ?? "Storage lives in memory. Switching widgets or reloading clears it.";
}

async function openPack() {
    const file = fileInput.files[0];
    if (!file) return;
    const problem = byId("problem");
    byId("open").disabled = true;
    try {
        checkSize(file.size);
        const pack = parsePack(await file.arrayBuffer());
        const visible = pack.tiles.filter(item => !item.hidden);
        if (!visible.length) throw new Error("The pack has no visible widgets to preview.");
        packTiles.clear();
        packChoices.replaceChildren();
        packChoices.label = pack.name;
        packChoices.hidden = false;
        visible.forEach((item, index) => {
            const key = "pack:" + index;
            const name = item.design?.title ?? item.title ?? catalog.get(item.type).name;
            packTiles.set(key, {item, pack});
            packChoices.append(new Option(`${index + 1}. ${name}`, key));
        });
        picker.value = "pack:0";
        selectWidget();
        picker.focus();
    } catch (error) {
        problem.textContent = error.message;
        problem.hidden = false;
    } finally {
        byId("open").disabled = false;
        fileInput.value = "";
    }
}

const groups = new Map();
for (const {group, name, type} of catalog.values()) {
    if (!groups.has(group)) {
        const section = document.createElement("optgroup");
        section.label = group;
        groups.set(group, section);
        picker.append(section);
    }
    groups.get(group).append(new Option(name, type));
}
picker.value = "progress";
picker.addEventListener("change", selectWidget);
byId("open").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", openPack);
width.addEventListener("input", resize);
height.addEventListener("input", resize);
for (const button of document.querySelectorAll(".sizes button")) {
    button.addEventListener("click", () => setPreset(button.id));
}
count.addEventListener("change", () => setCount(Number(count.value)));
options.addEventListener("click", () => {
    options.setAttribute("aria-expanded", options.getAttribute("aria-expanded") === "false");
});
function appearance() {
    document.documentElement.classList.toggle("dark", byId("dark").checked);
    tray.dir = byId("rtl").checked ? "rtl" : "ltr";
}
byId("dark").addEventListener("change", appearance);
byId("rtl").addEventListener("change", appearance);
block.addEventListener("change", () => {
    message.textContent = block.checked ? "Writes are blocked. Existing data is still readable." : "In-memory writes enabled.";
});
byId("remount").addEventListener("click", () => {
    instances.forEach(mount);
    message.textContent = "Remounted widgets with their in-memory data.";
});
byId("clear").addEventListener("click", () => {
    reset();
    message.textContent = "Cleared all instance data and restarted the widgets.";
});
window.addEventListener("pagehide", () => setCount(0));
window.addEventListener("pageshow", event => {
    if (event.persisted) reset();
});
appearance();
selectWidget();
