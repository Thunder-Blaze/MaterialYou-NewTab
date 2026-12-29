import "./host.js";
import {browse, packView} from "./gallery.js";
import {catalog, presets, preset, tile, fonts, install, share, validatePack, parseState, KEY, DATA, MAX_BOARDS, MAX_TILES} from "./catalog.js";
import {el, button, action, field, input, range, row, show, dialog, announce, preview, download, readPack} from "./ui.js";
import {glyph} from "./icons.js";
import {studioArt} from "./art.js";
import {searchRequirement} from "./requirements.js";

const grid = document.getElementById("widgetGrid");
const toolbar = document.getElementById("boardBar");
const settings = document.getElementById("menuButton");
const cards = new Map();
const undo = [], redo = [];
let raw, state, draft;
let studioActive = false;
let stale = false;
let broken = false;
try {
    raw = localStorage.getItem(KEY);
    state = parseState(raw);
} catch {
    broken = true;
    state = parseState(null);
}
const current = () => draft || state.boards.find(b => b.id === state.active);
const hasCard = (board,type) => board?.tiles.some(t => t.type === type);
const originals = board => !board || (board.originals ?? (board.search && board.tiles.length > 0));
const usesWeather = board => originals(board) && !hasCard(board,"weather") ||
    board?.tiles.some(t => !t.hidden && t.type === "weather");
const allIds = boards => new Set(boards.flatMap(board => board.tiles.map(t => t.id)));
const close = () => dialog.close();

function failure(message) {
    if (!dialog.open) return announce(message);
    const alert = el("p","board-error", message);
    alert.role = "alert";
    dialog.querySelector(".board-error")?.remove();
    dialog.prepend(alert);
}

// Layout edits are staged. Delete retired instance data only after a successful
// save, never during a preview or a failed write.
function persist(next) {
    try {
        if (broken || localStorage.getItem(KEY) !== raw) {
            failure("Dashboard settings changed or could not be read. Reload before saving.");
            return false;
        }
        const serialized = JSON.stringify(next);
        parseState(serialized);
        localStorage.setItem(KEY,serialized);
        raw = serialized;
        return true;
    } catch {
        failure("Could not save this dashboard. Check your storage space and settings.");
        return false;
    }
}

function commit(next) {
    if (!persist(next)) return false;
    const kept = allIds(next.boards);
    const retired = state.boards.flatMap(b => b.tiles).filter(t => !kept.has(t.id));
    state = next;
    draft = null;
    clearHistory(kept);
    close();
    render();
    for (const item of retired) discard(item);
    return true;
}

function discard({id}) {
    localStorage.removeItem(DATA + id);
}

const staged = new Map();
function clearHistory(kept) {
    for (const [id,item] of staged) if (!kept.has(id)) discard(item);
    staged.clear();
    undo.length = redo.length = 0;
}

function start(board) {
    if (!board && state.boards.length >= MAX_BOARDS) return failure("Remove a dashboard before creating another.");
    draft = board ? structuredClone(board) : {...install({...preset("Minimal"), name:"My dashboard"}),originals:true};
    close();
    render();
    toolbar.querySelector(".board-name").focus();
}

function save() {
    const boards = state.boards.filter(board => board.id !== draft.id);
    const index = state.boards.findIndex(board => board.id === draft.id);
    boards.splice(index < 0 ? boards.length : index, 0, draft);
    if (commit({...state, boards, active:draft.id})) settings.focus({preventScroll:true});
}

function cancel() {
    clearHistory(allIds(state.boards));
    draft = null;
    close();
    if (stale) refreshState();
    else render();
    settings.focus({preventScroll:true});
}

function edit(change, focus) {
    undo.push(structuredClone(draft));
    if (undo.length > 60) undo.shift();
    redo.length = 0;
    change(draft);
    render();
    if (focus) cards.get(focus)?.querySelector("button")?.focus({preventScroll:true});
}

function travel(from,to) {
    if (!from.length) return;
    to.push(draft);
    draft = from.pop();
    render();
}

function confirmAction(title, message, label, action, back) {
    const {body} = show(title,back);
    body.append(el("p","",message), row(button("Cancel", back || close),button(label, action,"board-primary")));
}

function toolbarView(board) {
    toolbar.replaceChildren();
    if (!draft) return;
    const previous = action("undo","", () => travel(undo,redo),"board-round","Undo");
    const next = action("redo","", () => travel(redo,undo),"board-round","Redo");
    previous.disabled = !undo.length;
    next.disabled = !redo.length;
    const title = button(board.name,layoutSettings,"board-name","Layout settings");
    title.prepend(glyph("settings"));
    toolbar.append(title,previous,next,button("＋ Widget", gallery),
        button("Cancel",cancel),action("check","Save",save,"board-primary"));
}

function styleCard(card,t) {
    card.style.setProperty("--span", t.width);
    card.style.setProperty("--rows", t.height);
    card.style.setProperty("--radius", t.radius + "px");
    card.style.setProperty("--opacity", t.opacity + "%");
    card.style.setProperty("--blur", t.blur + "px");
}

function move(id,target) {
    const from = draft.tiles.findIndex(t => t.id === id);
    if (from < 0 || target < 0 || target >= draft.tiles.length || target === from) return;
    edit(board => board.tiles.splice(target,0,...board.tiles.splice(from,1)),id);
    cards.get(id).scrollIntoView({block:"nearest"});
}

function gesture(event,id,resize) {
    if (event.button !== 0 || !event.isPrimary || !draft) return;
    const handle = event.currentTarget;
    const card = cards.get(id);
    const item = draft.tiles.find(t => t.id === id);
    const rtl = getComputedStyle(grid).direction === "rtl" ? -1 : 1;
    const track = parseFloat(getComputedStyle(grid).gridTemplateColumns) + draft.gap;
    const step = parseFloat(getComputedStyle(grid).gridAutoRows) + draft.gap;
    let target = null, width = item.width, height = item.height;
    const life = new AbortController();
    const options = {signal:life.signal};
    const label = el("div","board-ui board-drag-label");
    label.setAttribute("aria-hidden","true");
    const name = item.design?.title || card.querySelector("h3").textContent;
    let frame, x = event.clientX, y = event.clientY;
    const startY = event.clientY + window.scrollY;
    const top = toolbar.getBoundingClientRect().height + 18;
    function update() {
        frame = null;
        if (life.signal.aborted || !handle.isConnected) return;
        const distance = y > innerHeight-52 ? y-innerHeight+52 : Math.min(0,y-top-40);
        const previousY = window.scrollY;
        if (distance) window.scrollBy({top:Math.max(-16,Math.min(16,distance/3)),behavior:"instant"});
        if (window.scrollY !== previousY) frame = requestAnimationFrame(update);
        if (resize) {
            width = Math.min(4, Math.max(1, item.width + Math.round((x-event.clientX)*rtl/track)));
            height = Math.min(3, Math.max(1, item.height + Math.round((y+window.scrollY-startY)/step)));
            styleCard(card,{...item,width,height});
            label.textContent = width + " × " + height;
        } else {
            target?.classList.remove("board-target");
            target = document.elementFromPoint(x,Math.max(top,y))?.closest(".widget-card");
            if (target !== card) target?.classList.add("board-target");
            label.textContent = name;
        }
        label.style.left = Math.max(8,Math.min(innerWidth-label.offsetWidth-8,x+14)) + "px";
        label.style.top = Math.max(8,Math.min(innerHeight-label.offsetHeight-8,y-46)) + "px";
    }
    function cleanup() {
        life.abort();
        cancelAnimationFrame(frame);
        label.remove();
        card.classList.remove("board-moving");
        target?.classList.remove("board-target");
        styleCard(card,item);
    }
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", e => {
        if (e.pointerId !== event.pointerId) return;
        x = e.clientX;
        y = e.clientY;
        if (!label.isConnected) {
            if (Math.hypot(x-event.clientX,y-event.clientY)<4) return;
            document.body.append(label);
            if (!resize) card.classList.add("board-moving");
        }
        cancelAnimationFrame(frame);
        update();
    },options);
    function finish(e) {
        if (e.pointerId !== event.pointerId) return;
        cleanup();
        if (e.type !== "pointerup" || !draft) return;
        if (resize && (width !== item.width || height !== item.height)) {
            edit(() => Object.assign(item,{width,height}),id);
        } else if (target) move(id,draft.tiles.findIndex(t => t.id === target.dataset.id));
    }
    for (const name of ["pointerup","pointercancel","lostpointercapture"]) handle.addEventListener(name,finish,options);
    window.addEventListener("blur",cleanup,options);
    window.addEventListener("keydown",e => {
        if (e.key === "Escape") {
            e.preventDefault();
            cleanup();
        }
    },{...options,capture:true});
}

function cardView(t, index) {
    const def = catalog.get(t.type);
    let card = cards.get(t.id);
    // A design can change without the instance losing its place or its data.
    const content = JSON.stringify([t.design,t.entries,t.markup,t.localScript]);
    if (card && card.contentKey !== content) {
        card.remove();
        card = null;
    }
    if (!card) {
        card = el("section","widget-card");
        card.dataset.id = t.id;
        card.dataset.type = t.type;
        card.contentKey = content;
        if (t.design) card.dataset.userContent = "";
        const header = row();
        card.append(header);
        function customize() {
            if (draft) tileSettings(t.id);
        }
        let hold;
        header.onpointerdown = e => {
            if (e.pointerType === "touch" && e.target.tagName === "H3") hold = setTimeout(customize,600);
        };
        header.onpointerup = header.onpointercancel = header.onpointerleave = () => clearTimeout(hold);
        card.oncontextmenu = e => {
            if (!draft || e.target.tagName === "MYNT-WIDGET") return;
            e.preventDefault();
            clearTimeout(hold);
            if (!dialog.open) customize();
        };
        cards.set(t.id,card);
    }
    const header = card.firstChild;
    const badge = el("span","widget-badge");
    badge.append(glyph(t.type,18));
    const heading = el("h3","",t.design?.title ?? t.title ?? def.name);
    if (t.title || t.design) {
        heading.id = "widget-title-" + t.id;
        heading.dataset.userContent = "";
        card.setAttribute("aria-labelledby",heading.id);
        card.removeAttribute("aria-label");
    } else {
        card.removeAttribute("aria-labelledby");
        card.setAttribute("aria-label",def.name);
    }
    heading.dir = "auto";
    heading.title = heading.textContent;
    header.replaceChildren(badge,heading);
    card.classList.toggle("board-muted",!!t.hidden);
    card.querySelector(".board-resize")?.remove();
    if (t.hidden) {
        card.querySelector("mynt-widget")?.remove();
        card.querySelector(".board-reveal")?.remove();
        card.append(button("Show widget", () => edit(() => delete t.hidden,t.id), "board-reveal"));
    } else if (!card.querySelector("mynt-widget")) {
        card.querySelector(".board-reveal")?.remove();
        const host = el("mynt-widget");
        host.entries = t.entries;
        host.design = t.design;
        host.markup = t.markup;
        host.javascript = t.localScript;
        Object.assign(host.dataset,{type:t.type, id:t.id});
        card.append(host);
    }
    if (draft) {
        const grip = action("move","",null,"board-grip","Move " + def.name + " with arrow keys");
        grip.onpointerdown = e => gesture(e,t.id,false);
        grip.onkeydown = e => {
            const rtl = getComputedStyle(grid).direction === "rtl" ? -1 : 1;
            const step = {ArrowLeft:-rtl,ArrowRight:rtl,ArrowUp:-1,ArrowDown:1}[e.key];
            if (step) {
                e.preventDefault();
                move(t.id,index+step);
            }
        };
        const resize = action("resize","",null,"board-resize","Resize " + def.name + " with arrow keys");
        resize.onpointerdown = e => gesture(e,t.id,true);
        resize.onkeydown = e => {
            if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
            e.preventDefault();
            const key = ["ArrowLeft","ArrowRight"].includes(e.key) ? "width" : "height";
            const rtl = key === "width" && getComputedStyle(grid).direction === "rtl" ? -1 : 1;
            const step = (["ArrowRight","ArrowDown"].includes(e.key) ? 1 : -1) * rtl;
            edit(() => t[key] = Math.max(1,Math.min(key === "width" ? 4 : 3,t[key]+step)));
            card.querySelector(".board-resize").focus();
        };
        badge.replaceWith(grip);
        header.append(action("more","",() => tileSettings(t.id),"board-options","Customize " + def.name));
        card.append(resize);
    }
    styleCard(card,t);
    return card;
}

function render() {
    const board = current();
    document.body.classList.toggle("mynt-dashboard",!!board);
    document.body.classList.toggle("board-editing",!!draft);
    document.body.classList.toggle("board-no-search",board?.search === false);
    document.body.classList.toggle("board-no-shortcuts",board?.shortcuts === false);
    document.body.classList.toggle("board-no-engines",board?.engines === false);
    document.body.classList.toggle("board-no-clock",!originals(board) || !!hasCard(board,"clock"));
    document.body.classList.toggle("board-no-weather",!originals(board) || !!hasCard(board,"weather"));
    document.body.classList.toggle("board-native",!!board && originals(board) &&
        !(hasCard(board,"clock") && hasCard(board,"weather")));
    const weather = usesWeather(board);
    if (window.myntWeatherActive !== weather) {
        window.myntWeatherActive = weather;
        window.dispatchEvent(new Event("mynt-weather-visibility"));
    }
    window.dispatchEvent(new Event("mynt-layout"));
    document.getElementById("activeBoard").textContent = current()?.name ?? "Classic";
    toolbar.hidden = !draft;
    toolbarView(board);
    const visible = board?.tiles.filter(t => draft || !t.hidden) ?? [];
    grid.hidden = !draft && !visible.length;
    const keep = new Set(visible.map(t => t.id));
    for (const [id,card] of cards) {
        if (keep.has(id)) continue;
        card.remove();
        cards.delete(id);
    }
    grid.querySelector(".board-empty")?.remove();
    if (!board) return;
    const tracks = visible.reduce((sum,t) => sum + t.width,0);
    grid.style.setProperty("--tracks",draft ? 4 : Math.min(4,tracks || 4));
    grid.style.setProperty("--board-gap",board.gap+"px");
    grid.style.fontFamily = fonts[board.font];
    const saved = allIds(state.boards);
    visible.forEach((t,i) => {
        if (draft && !saved.has(t.id)) staged.set(t.id,t);
        const card = cardView(t,i);
        if (grid.children[i] !== card) grid.insertBefore(card,grid.children[i] || null);
    });
    if (!visible.length && draft) {
        const empty = el("section","board-empty");
        const title = el("h2","",board.name);
        title.dir = "auto";
        const add = button("＋ Add a widget",gallery,"board-primary");
        add.dataset.boardI18n = "";
        empty.append(studioArt(),title,row(add,action("custom","Create widget",() => studio())));
        grid.append(empty);
    }
}

function tileSettings(id) {
    const item = draft.tiles.find(t => t.id === id);
    const def = catalog.get(item.type);
    const next = {...item};
    const {body,signal} = show(def.name);
    if (!item.design) {
        const name = input("text",item.title ?? "");
        name.maxLength = 48;
        name.dir = "auto";
        name.placeholder = def.name;
        name.dataset.boardI18n = "";
        name.oninput = () => {
            if (name.value.trim()) next.title = name.value.trim();
            else delete next.title;
        };
        const titleField = field("Widget title",name);
        body.append(titleField);
    }
    if (item.design || item.entries || item.markup) {
        body.append(action("edit","Edit design",() => {
            const clean = share({...draft,tiles:[item]});
            clean.name = item.design?.title || item.title || def.name;
            studio(clean,() => tileSettings(id),id);
        }));
    }
    if (item.localScript) {
        body.append(button("Disable local JavaScript",() => {
            close();
            edit(() => delete item.localScript,id);
        }));
    }
    const update = (key,value) => {
        next[key] = value;
        styleCard(cards.get(id),next);
    };
    signal.addEventListener("abort", () => {
        const original = current()?.tiles.find(t => t.id === id);
        if (original && cards.has(id)) styleCard(cards.get(id),original);
    });
    for (const [key,title,min,max] of [["width","Columns",1,4],["height","Rows",1,3],["radius","Corner radius",0,48],
        ["opacity","Opacity",45,100],["blur","Background blur",0,32]]) {
        body.append(range(title,item[key],min,max,value => update(key,value)));
    }
    const index = draft.tiles.indexOf(item);
    const earlier = button("Move earlier",() => { close(); move(id,index-1); });
    const later = button("Move later",() => { close(); move(id,index+1); });
    earlier.disabled = !index;
    later.disabled = index === draft.tiles.length-1;
    body.append(row(earlier,later,button("Duplicate",() => addTile(next)),button(item.hidden ? "Show" : "Hide",() => {
        close();
        edit(() => item.hidden = !item.hidden,id);
    }),button("Remove",() => {
        close();
        edit(b => b.tiles.splice(index,1));
    })), el("small","",item.type === "photos" ? "Removing the frame keeps your album. Use Clear in the frame to erase photos." :
        item.type === "today" ? "Removing Today leaves your shared task list intact." :
        "Removing a widget clears its local data when you save. Duplicates start with fresh data."),
    button("Apply",() => { close(); edit(board => board.tiles[index] = next,id); },"board-primary"));
}

function layoutSettings() {
    const {body} = show("Layout settings");
    const name = input("text",draft.name);
    name.maxLength = 48;
    const search = input("checkbox",draft.search);
    const shortcuts = input("checkbox",draft.shortcuts);
    const engines = input("checkbox",draft.engines !== false);
    const classic = input("checkbox",originals(draft));
    const font = el("select");
    for (const value of Object.keys(fonts)) font.add(new Option(value,value));
    font.value = draft.font;
    let gap = draft.gap;
    const reset = action("undo","Restore defaults",() => {
        close();
        edit(board => {
            Object.assign(board,{search:true, shortcuts:true, engines:true, originals:true, gap:16, font:"default"});
            for (const item of board.tiles) {
                const {width,height,opacity,blur,radius} = tile(item.type);
                Object.assign(item,{width,height,opacity,blur,radius,hidden:false});
            }
        });
    });
    body.append(field("Dashboard name",name),field("Search",search),field("Search engines",engines),
        searchRequirement(search, engines, "layoutSearchHint"),field("Shortcuts",shortcuts),
        field("Original clock and weather",classic),
        field("Typeface",font),range("Spacing",gap,8,32,v => gap=v),
        reset,
        button("Apply",() => {
            if (!name.value.trim()) return failure("Enter a dashboard name.");
            close();
            edit(b => Object.assign(b,{name:name.value.trim(),search:search.checked,engines:engines.checked,originals:classic.checked,
                shortcuts:shortcuts.checked,font:font.value,gap}));
        },"board-primary"));
}

function addTile(item) {
    if (!draft) start(current());
    if (!draft) return;
    if (draft.tiles.length >= MAX_TILES) return failure("This dashboard already has 32 widgets.");
    const id = crypto.randomUUID();
    close();
    const card = {...item,id};
    if (item.type === "code") {
        for (const pack of state.library) {
            const slot = pack.tiles.indexOf(item);
            if (slot < 0) continue;
            const script = localScripts(pack)[slot];
            if (script) card.localScript = script;
            break;
        }
    }
    edit(board => board.tiles.push(card),id);
    cards.get(id).scrollIntoView({block:"nearest"});
}

function gallery() {
    browse(addTile,draft ? null : dashboards,state.library,() => studio(undefined,gallery));
}

// Albums outlive a frame. Only list them on request, and only reattach a
// local key that is no longer used by a dashboard. Never import an album ID.
async function albums() {
    const {body,signal} = show("Saved albums",dashboards);
    body.append(el("p","","Recover a removed photo frame. To erase its images, open the frame and choose Clear."));
    try {
        const {listAlbums} = await import("../widgets/photos.js");
        const ids = await listAlbums();
        if (signal.aborted) return;
        const assigned = allIds(state.boards);
        const unused = ids.filter(id => !assigned.has(id));
        if (!unused.length) body.append(el("small","","No removed frames to recover."));
        unused.forEach((id,i) => body.append(button("Recover album " + (i+1),() => {
            if (state.boards.length >= MAX_BOARDS) return failure("Remove a dashboard before recovering another.");
            const board = install({...preset("Minimal"),name:"Recovered photos",tiles:[tile("photos")]});
            board.tiles[0].id = id;
            commit({...state,boards:[...state.boards,board],active:board.id});
        })));
    } catch {
        if (!signal.aborted) failure("Could not access saved albums.");
    }
}

// Only an installed object from this exact in-memory library can refer to
// local scripts. Files and imported URLs never select scripts by name or text.
function localScripts(pack) {
    const index = state.library.indexOf(pack);
    return index < 0 ? [] : state.libraryScripts?.[index] ?? [];
}

function installLocal(pack) {
    const board = install(pack);
    localScripts(pack).forEach((script,index) => {
        if (script) board.tiles[index].localScript = script;
    });
    return board;
}

function usePack(pack, originals) {
    if (state.boards.length >= MAX_BOARDS) return failure("Remove a dashboard before creating another.");
    const board = installLocal(pack);
    board.originals = originals;
    commit({...state,boards:[...state.boards,board],active:board.id});
}

function savePack(pack, scripts = []) {
    if (state.library.length >= 48) return failure("Uninstall a pack to make room.");
    const next = {...state,library:[...state.library,validatePack(pack)]};
    if (state.libraryScripts || scripts.some(Boolean)) {
        next.libraryScripts = [...(state.libraryScripts ?? state.library.map(() => [])),scripts];
    }
    // Library management must not commit an unfinished layout edit.
    if (!persist(next)) return false;
    state = next;
    return true;
}

async function studio(pack,back,editId) {
    if (studioActive) return;
    studioActive = true;
    const origin = document.activeElement;
    try {
        const {openStudio} = await import("./studio.js");
        close();
        openStudio({
            pack,
            scripts:editId ? [draft.tiles.find(t => t.id === editId)?.localScript ?? ""] : localScripts(pack),
            onBack() {
                studioActive = false;
                if (stale && !draft) refreshState();
                if (back) back();
                else if (origin?.isConnected) origin.focus({preventScroll:true});
            },
            onInstall(result,scripts = []) {
                if (!savePack(result,scripts)) return false;
                studioActive = false;
                queueMicrotask(() => {
                    const item = draft?.tiles.find(t => t.id === editId);
                    if (item && result.tiles.length === 1 && result.tiles[0].type === item.type) {
                        const replacement = {...result.tiles[0],id:editId};
                        if (scripts[0]) replacement.localScript = scripts[0];
                        edit(board => board.tiles.splice(board.tiles.indexOf(item),1,replacement),editId);
                        announce("Design installed. Save the layout to keep the change.");
                    } else inspect(result,state.library.length-1,draft ? gallery : dashboards);
                });
                return true;
            }
        });
    } catch (error) {
        studioActive = false;
        console.error("Widget Studio unavailable",error);
        failure("Could not open Widget Studio.");
    }
}

async function discover() {
    try {
        const {showCommunity} = await import("./community.js");
        showCommunity({onPreview:pack => inspect(pack,undefined,discover),onBack:dashboards});
    } catch (error) {
        console.error("Pack browser unavailable",error);
        failure("Could not open the pack browser.");
    }
}

function appendPack(pack) {
    if (!draft) start(current());
    if (!draft) return;
    if (draft.tiles.length + pack.tiles.length > MAX_TILES) return failure("A dashboard can hold up to 32 widgets.");
    const {tiles} = installLocal(pack);
    close();
    edit(board => board.tiles.push(...tiles),tiles[0].id);
    cards.get(tiles[0].id)?.scrollIntoView({block:"nearest"});
}

function inspect(pack,index,back = dashboards) {
    const actions = [];
    const classic = input("checkbox",pack.search && pack.tiles.length > 0);
    if (!draft) actions.push(action("grid","Create dashboard",() => usePack(pack,classic.checked),"board-primary"));
    if (current() && pack.tiles.length) actions.push(action("plus","Add to dashboard",() => appendPack(pack),draft ? "board-primary":""));
    actions.push(action("custom","Remix",() => studio(pack,() => inspect(pack,index,back))));
    if (index !== undefined) {
        if (!draft) actions.push(button("Uninstall pack",() => {
            confirmAction("Uninstall pack?","Your existing dashboard cards will be kept.","Uninstall pack",() => {
                const next = {...state,library:state.library.filter((_,i) => i !== index)};
                if (next.libraryScripts) next.libraryScripts = next.libraryScripts.filter((_,i) => i !== index);
                if (commit(next)) dashboards();
            },() => inspect(pack,index,back));
        }));
    } else {
        actions.push(button("Install in library",() => {
            if (savePack(pack)) dashboards();
        }));
    }
    packView(pack,back,actions);
    if (localScripts(pack).some(Boolean)) {
        dialog.querySelector(".board-details").after(el("small","","Includes local JavaScript. Downloading this pack exports only its HTML and CSS."));
    }
    if (!draft && !(hasCard(pack,"clock") && hasCard(pack,"weather"))) {
        const body = dialog.querySelector(".board-body");
        body.lastElementChild.before(field("Original clock and weather",classic));
    }
}

export function openSettings(action) {
    if (broken || action === "boards") return dashboards();
    if (action === "studio") return studio();
    if (action === "gallery") return gallery();
    if (action === "edit" && !draft) start(current());
}

export function dashboards() {
    const {body,signal} = show("Dashboards");
    if (broken) {
        body.append(el("p","","Your dashboard settings couldn’t be read. Classic is still available. Download the saved data before resetting the layout."));
        if (raw) body.append(button("Download saved data",() => {
            const link = el("a");
            link.href = URL.createObjectURL(new Blob([raw],{type:"application/json"}));
            link.download = "dashboard-recovery.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href),30000);
        }));
        body.append(button("Reset layout",() => {
            try { localStorage.removeItem(KEY); location.reload(); }
            catch { failure("Storage unavailable."); }
        }));
        return;
    }
    const importer = input("file","");
    importer.accept = ".json,application/json";
    importer.hidden = true;
    importer.onchange = async () => {
        if (!importer.files[0]) return;
        try {
            const pack = await readPack(importer.files[0]);
            if (!signal.aborted) inspect(pack);
        } catch (error) {
            if (!signal.aborted) failure(error.message);
        }
        importer.value = "";
    };
    const hero = el("section","board-studio-hero");
    const copy = el("div");
    const heading = el("h3","","Widget Studio");
    heading.dataset.boardI18n = "";
    copy.append(heading,el("p","","Build a card from scratch or remix a layout."),
        action("custom","Create widget",() => studio(undefined,dashboards),"board-primary"));
    hero.append(copy,studioArt());
    const top = row(action("gallery","Widget gallery",gallery),action("discover","Discover packs",discover),
        action("upload","Import pack",() => importer.click()),importer,
        action("palette","Appearance",appearance),action("photos","Saved albums",albums));
    top.classList.add("board-tools");
    body.append(hero,top);
    const section = el("h3","board-section","My dashboards");
    section.dataset.boardI18n = "";
    body.append(section);
    function boardLine(id,name) {
        const selected = state.active === id;
        const choice = button(name,() => commit({...state,active:id}),"board-name");
        choice.setAttribute("aria-pressed",String(selected));
        choice.prepend(glyph(id ? "grid" : "home"));
        const line = row(choice);
        line.classList.add("board-line");
        if (selected) line.append(el("small","","Current"));
        return line;
    }
    body.append(boardLine(null,"Classic"));
    for (const board of state.boards) {
        const line = boardLine(board.id,board.name);
        line.append(action("edit","Edit",() => start(board)),
            action("download","Export",() => download(share(board))),
            action("trash","",() => confirmAction("Delete dashboard?",
                "This removes “" + board.name + "” and its widget data from this device. Shared tasks and saved photo albums will stay.",
                "Delete",() => commit({...state,active:board.id === state.active ? null : state.active,
                    boards:state.boards.filter(b => b !== board)}),dashboards),"board-round","Delete"));
        body.append(line);
    }
    if (state.library.length) {
        body.append(el("h3","board-section","Installed packs"));
        const library = el("div","board-library");
        state.library.forEach((pack,i) => {
            const item = button(pack.name,() => inspect(pack,i));
            item.prepend(glyph(pack.tiles[0]?.type || "grid"));
            item.dataset.userContent = "";
            library.append(item);
        });
        body.append(library);
    }
    body.append(el("h3","board-section","Start from a layout"));
    const list = el("div","board-list board-layouts");
    for (const name of presets.keys()) {
        const pack = preset(name);
        const choice = button("",() => inspect(pack),"board-template");
        const caption = row(el("strong","",name),glyph("arrow",17));
        choice.append(preview(pack),caption);
        list.append(choice);
    }
    body.append(list,el("small","","A layout uses the search, shortcuts and weather preferences in Settings. Editing a dashboard unlocks its cards until you save or cancel."));
}

async function appearance() {
    const {body,signal} = show("Appearance",dashboards);
    try {
        const module = await import("./appearance.js");
        if (!signal.aborted) await module.mountAppearance(body,signal);
    } catch (error) {
        if (!signal.aborted) failure("Could not open appearance settings.");
        console.error(error);
    }
}

grid.addEventListener("widget-storage-error",() => announce("Storage full or unavailable. Widget changes were not saved."));
function refreshState() {
    if (draft || dialog.open || studioActive) {
        stale = true;
        announce("Dashboard changed in another tab. Close the editor to see the latest version.");
        return;
    }
    try {
        raw = localStorage.getItem(KEY);
        state = parseState(raw);
        stale = false;
        broken = false;
        render();
    } catch { broken = true; }
}
dialog.addEventListener("close", () => {
    if (stale && !draft && !dialog.open && !studioActive) refreshState();
    if (!dialog.open && !studioActive && document.activeElement === document.body) {
        (draft ? toolbar.querySelector(".board-name") : settings)?.focus({preventScroll:true});
    }
});
document.addEventListener("keydown", event => {
    if (!draft || event.defaultPrevented || document.querySelector("dialog[open]") ||
        document.getElementById("menuBar").style.display !== "none" ||
        event.target.closest("input,textarea,select,[contenteditable=true],mynt-widget")) return;
    if (event.key === "Escape") {
        event.preventDefault();
        cancel();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) travel(redo,undo);
        else travel(undo,redo);
    }
});
window.addEventListener("storage",event => {
    if (event.key === KEY || event.key === null) refreshState();
});
render();
const appearanceStyle = el("link");
appearanceStyle.rel = "stylesheet";
appearanceStyle.href = new URL("./appearance.css",import.meta.url).href;
document.head.append(appearanceStyle);
if (localStorage.getItem("mynt.wallpapers.v1")) {
    import("./appearance.js").then(m => m.initAppearance()).catch(error => console.error("Appearance unavailable",error));
}
