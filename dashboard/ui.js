import {validatePack} from "./catalog.js";
import {glyph} from "./icons.js";

export function el(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

export function button(text, onClick, className = "", label = "") {
    const node = el("button", className, text);
    node.type = "button";
    node.onclick = onClick;
    if (label) {
        node.setAttribute("aria-label", label);
        node.title = label;
    }
    return node;
}

export function action(icon, text, onClick, className = "", label = "") {
    const node = button(text,onClick,className,label);
    node.prepend(glyph(icon));
    node.dataset.boardI18n = "";
    return node;
}

export function row(...nodes) {
    const box = el("div", "board-row");
    box.append(...nodes);
    return box;
}

export function field(label, control) {
    const box = el("label", "board-field");
    box.append(el("span","",label),control);
    return box;
}

export function input(type, value) {
    const node = el("input");
    node.type = type;
    node.autocomplete = "off";
    if (type === "checkbox") node.checked = value;
    else node.value = value;
    return node;
}

export function range(title, value, min, max, change) {
    const control = input("range", value);
    control.min = min;
    control.max = max;
    const output = el("output", "", String(value));
    control.oninput = () => {
        output.value = control.value;
        change(Number(control.value));
    };
    const line = field(title, control);
    line.append(output);
    return line;
}

export const dialog = document.getElementById("boardDialog");
let lifetime;
dialog.addEventListener("close", () => {
    if (dialog.open) return;
    lifetime?.abort();
    dialog.replaceChildren();
});

export function show(title, back) {
    lifetime?.abort();
    lifetime = new AbortController();
    const heading = el("h2", "", title);
    heading.id = "boardTitle";
    heading.tabIndex = -1;
    const top = row(heading, action("close","",() => dialog.close(),"board-round","Close"));
    if (back) top.prepend(action("back","",back,"board-round board-back","Back"));
    const body = el("div","board-body");
    dialog.dataset.view = ["Dashboards","Widget gallery","Discover packs","Appearance"].includes(title)
        ? title.toLowerCase().replace(" ","-") : "settings";
    dialog.replaceChildren(top, body);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    heading.focus({preventScroll:true});
    return {body, signal: lifetime.signal};
}

let timeout;
export function announce(text) {
    const message = document.getElementById("boardMessage");
    message.hidden = false;
    message.textContent = text;
    clearTimeout(timeout);
    timeout = setTimeout(() => message.hidden = true, 4500);
}

export function preview(pack) {
    const frame = el("div", "board-preview");
    frame.setAttribute("aria-hidden", "true");
    if (pack.search) {
        const bar = el("span","board-preview-search");
        bar.append(glyph("search",11));
        frame.append(bar);
    }
    const tiles = pack.tiles.filter(t => !t.hidden);
    for (const tile of tiles.slice(0,8)) {
        const item = el("span","board-preview-card");
        item.append(glyph(tile.type,16));
        item.style.gridColumn = "span " + tile.width;
        item.style.gridRow = "span " + tile.height;
        item.style.borderRadius = tile.radius / 3 + "px";
        frame.append(item);
    }
    if (!tiles.length) {
        const empty = el("small");
        if (pack.shortcuts) {
            for (let i=0;i<5;i++) empty.append(el("i"));
        } else empty.append(glyph("plus",28));
        frame.append(empty);
    }
    return frame;
}

export function download(pack) {
    const file = new Blob([JSON.stringify(validatePack(pack))], {type:"application/json"});
    const link = el("a");
    link.href = URL.createObjectURL(file);
    link.download = pack.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") + ".skylight.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function readPack(file) {
    if (file.size > 65536) throw new Error("Choose a widget pack smaller than 64 KB.");
    try { return validatePack(JSON.parse(await file.text())); }
    catch { throw new Error("This file is not a valid Skylight version 1 layout. Nothing was changed."); }
}
