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
export function browse(addTiles, back, library, create, capacity) {
    const {body} = show("Widget gallery",back);
    const starred = favorites();
    const selected = new Map();
    const filter = input("search","");
    filter.placeholder = "Search widgets";
    filter.setAttribute("aria-label","Search widgets");
    const category = el("select");
    category.setAttribute("aria-label","Category");
    category.add(new Option("All categories",""));
    category.add(new Option("Favorites","favorites"));
    if (library.length) category.add(new Option("Installed packs","installed"));
    for (const name of new Set([...catalog.values()].map(d => d.group))) category.add(new Option(name,name));
    const search = el("div","gallery-search");
    search.append(glyph("search",18),filter);
    const make = action("custom","Create widget",create,"board-primary");
    const select = action("today","Select multiple",() => setPicking(true));
    const cancel = action("close","Cancel",() => setPicking(false));
    const add = action("plus","Add",() => addTiles([...selected.keys()]),"board-primary");
    const count = el("span","gallery-count");
    count.setAttribute("aria-live","polite");
    add.append(count);
    const tray = el("div","gallery-tray");
    const controls = row(search,category,select,make,cancel,add,tray);
    controls.classList.add("gallery-filter");
    const items = el("div","board-list gallery-items");
    const entries = [];
    const groups = new Map([...category.options].map(option => [option.value,option]));
    const reset = action("undo","Clear filters",() => {
        filter.value = category.value = "";
        refresh();
        filter.focus();
    },"gallery-reset");

    function setPicking(enabled) {
        select.hidden = make.hidden = enabled;
        cancel.hidden = add.hidden = !enabled;
        items.classList.toggle("gallery-selecting",enabled);
        selected.clear();
        updatePicks();
        (enabled ? cancel : select).focus({preventScroll:true});
    }

    function updatePicks() {
        count.textContent = selected.size + " / " + capacity;
        add.disabled = selected.size === 0;
        tray.hidden = !selected.size;
        const order = [...selected.keys()];
        for (const {entry,item,pick} of entries) {
            pick.checked = selected.has(item);
            pick.disabled = !pick.checked && selected.size >= capacity;
            const number = pick.checked ? String(order.indexOf(item) + 1) : "";
            if (pick.nextElementSibling.textContent !== number) pick.nextElementSibling.textContent = number;
            entry.classList.toggle("gallery-selected",pick.checked);
        }
        tray.replaceChildren(...selected.values());
    }

    function register(entry, item, group, terms, type) {
        const title = entry.querySelector("h3");
        const subtitle = entry.querySelector("p");
        const id = "gallery-" + entries.length;
        title.id = id;
        subtitle.id = id + "-subtitle";
        const pick = input("checkbox",false);
        pick.setAttribute("aria-labelledby",type ? id : id + " " + subtitle.id);
        const choice = el("label","gallery-choice");
        const marker = el("span","gallery-marker");
        marker.setAttribute("aria-hidden","true");
        choice.append(pick,marker);
        entry.lastElementChild.classList.add("gallery-actions");
        entry.append(choice);
        pick.onchange = () => {
            if (pick.checked) {
                const chip = button(type ? title.textContent : title.textContent + " · " + subtitle.textContent,() => {
                    const next = chip.nextElementSibling || chip.previousElementSibling || cancel;
                    selected.delete(item);
                    updatePicks();
                    next.focus();
                },"gallery-chip");
                chip.setAttribute("aria-label","Remove · " + chip.textContent);
                chip.append(glyph("close",14));
                selected.set(item,chip);
            } else selected.delete(item);
            updatePicks();
            if (pick.checked) tray.scrollLeft = tray.scrollWidth * (tray.matches(":dir(rtl)") ? -1 : 1);
        };
        entries.push({entry,item,group,terms,type,pick,title,subtitle});
    }
    for (const pack of library) for (const item of pack.tiles) {
        const {name,access} = catalog.get(item.type);
        const entry = el("article","board-entry");
        const title = el("h3","",pack.name);
        title.dataset.userContent = "";
        const subtitle = el("p","",item.design?.title ?? item.title ?? name);
        if (item.title || item.design) subtitle.dataset.userContent = "";
        entry.append(art(item.type),title,subtitle,
            el("small","",access),
            button("Add",() => addTiles([item]),"board-primary","Add " + name + " from " + pack.name));
        register(entry,item,"installed",[pack.name,name,item.type]);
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
            el("small","",def.access + " · " + item.width + " × " + item.height),
            row(action("plus","Add",() => addTiles([item]),"board-primary","Add " + def.name),
                action("download","",() => download(pack),"board-round","Download " + def.name + " pack")));
        register(entry,item,def.group,[def.name,def.description,def.type,def.group,def.access],def.type);
    }
    // Keep the original controls so search also sees localized labels after
    // the dashboard translator has updated the visible text.
    function refresh() {
        const normalize = value => value.toLocaleLowerCase(document.documentElement.lang)
            .normalize("NFD").replace(/[\u0300-\u036f]/g,"");
        const words = normalize(filter.value.trim()).split(/\s+/);
        items.replaceChildren();
        for (const {entry,group,terms,type,title,subtitle} of entries) {
            if (category.value === "favorites" ? !starred.has(type) : category.value && category.value !== group) continue;
            const labels = normalize([...terms,title.textContent,subtitle.textContent,groups.get(group)?.text].join(" "));
            if (words.every(word => labels.includes(word))) items.append(entry);
        }
        reset.hidden = !!items.children.length;
        if (!items.children.length) items.append(el("p","board-no-results","No matching widgets."));
    }
    filter.oninput = category.onchange = () => {
        refresh();
        items.scrollTop = body.parentElement.scrollTop = 0;
    };
    body.append(controls,items,reset);
    select.hidden = capacity < 2;
    cancel.hidden = add.hidden = tray.hidden = true;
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
