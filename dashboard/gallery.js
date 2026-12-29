import {catalog, tile, preset} from "./catalog.js";
import {el, button, action, input, row, show, preview, download, announce} from "./ui.js";
import {glyph} from "./icons.js";
import {thumbnail} from "./art.js";

const FAVORITES = "mynt.dashboard.favorites.v1";
function favorites() {
    try {
        const list = JSON.parse(localStorage.getItem(FAVORITES));
        if (Array.isArray(list)) return new Set(list.filter(type => catalog.has(type)));
    } catch { /* storage unavailable */ }
    return new Set();
}

function art(type) {
    const frame = el("div","board-thumbnail");
    frame.dataset.type = type;
    frame.append(thumbnail(type));
    return frame;
}

// A preview never mounts a widget or resolves external assets.
export function browse(addTile, back, library, create) {
    const {body} = show("Widget gallery",back);
    const starred = favorites();
    const filter = input("search","");
    filter.placeholder = "Search widgets";
    filter.setAttribute("aria-label","Search widgets");
    const category = el("select");
    category.setAttribute("aria-label","Category");
    category.add(new Option("All categories",""));
    category.add(new Option("Favorites","favorites"));
    if (library.length) category.add(new Option("Installed packs","installed"));
    for (const name of new Set([...catalog.values()].map(d => d.group))) category.add(new Option(name,name));
    const controls = row(filter,category,action("custom","Create widget",create,"board-primary"));
    controls.classList.add("gallery-filter");
    const items = el("div","board-list gallery-items");
    const entries = [];
    for (const pack of library) for (const item of pack.tiles) {
        const {name,access} = catalog.get(item.type);
        const entry = el("article","board-entry");
        const title = el("h3","",pack.name);
        title.dataset.userContent = "";
        const subtitle = el("p","",item.design?.title ?? item.title ?? name);
        if (item.title || item.design) subtitle.dataset.userContent = "";
        entry.append(art(item.type),title,subtitle,
            el("small","",access),
            button("Add",() => addTile(item),"board-primary","Add " + name + " from " + pack.name));
        entries.push({entry, group:"installed", terms:[pack.name,name,item.type]});
    }
    for (const def of catalog.values()) {
        const entry = el("article","board-entry");
        const icon = glyph(def.type,18);
        const item = tile(def.type);
        const pack = {...preset("Minimal"),name:def.name,tiles:[item]};
        const star = action("star","",() => {
            const on = starred.has(def.type);
            if (on) starred.delete(def.type);
            else starred.add(def.type);
            star.setAttribute("aria-pressed",String(!on));
            try { localStorage.setItem(FAVORITES,JSON.stringify([...starred])); }
            catch { announce("Favorites are available in this tab only."); }
            if (category.value === "favorites") refresh();
        },"board-star","Favorite");
        star.setAttribute("aria-pressed",String(starred.has(def.type)));
        const picture = art(def.type);
        picture.append(star);
        entry.append(picture,row(icon,el("h3","",def.name)), el("p","",def.description),
            el("small","",def.access + " · Skylight · " + item.width + " × " + item.height),
            row(action("plus","Add",() => addTile(item),"board-primary","Add " + def.name),
                action("download","",() => download(pack),"board-round","Download " + def.name + " pack")));
        entries.push({entry,group:def.group,type:def.type,terms:[def.name,def.description,def.type,def.group]});
    }
    // Keep the original controls so search also sees localized labels after
    // the dashboard translator has updated the visible text.
    function refresh() {
        const query = filter.value.trim().toLocaleLowerCase(document.documentElement.lang);
        items.replaceChildren();
        for (const {entry,group,terms,type} of entries) {
            if (category.value === "favorites" ? !starred.has(type) : category.value && category.value !== group) continue;
            const labels = [...terms,entry.querySelector("h3").textContent,entry.querySelector("p").textContent];
            if (labels.join(" ").toLocaleLowerCase(document.documentElement.lang).includes(query)) items.append(entry);
        }
        if (!items.children.length) items.append(el("p","board-no-results","No matching widgets."));
    }
    filter.oninput = category.onchange = refresh;
    body.append(controls,items);
    refresh();
    filter.focus();
}

export function packView(pack,back,actions) {
    const {body} = show(pack.name,back);
    body.classList.add("pack-preview");
    document.getElementById("boardTitle").dataset.userContent = "";
    const list = el("ul","board-details");
    if (pack.search) list.append(el("li","","Search · existing settings"));
    if (pack.shortcuts) list.append(el("li","","Shortcuts · existing settings"));
    for (const t of pack.tiles) {
        const def = catalog.get(t.type);
        list.append(el("li","",def.name + " · " + t.width + " × " + t.height + " · " + def.access));
        if (t.title) list.append(el("small","",t.title));
        if (t.entries) list.append(el("small","",t.entries.length + " entries · " + t.entries[0].join(" · ")));
        if (t.design) {
            list.append(el("small","",t.design.title + " · " + t.design.blocks.length + " blocks"));
            for (const block of t.design.blocks) {
                if (block.kind === "link") list.append(el("small","","Link · " + new URL(block.url).hostname));
            }
        }
    }
    body.append(preview(pack),list,el("small","","Shared files include design text, links, HTML and CSS. Private widget data and local scripts stay on this device."),
        row(...actions, action("download","Download pack",() => download(pack))));
}
