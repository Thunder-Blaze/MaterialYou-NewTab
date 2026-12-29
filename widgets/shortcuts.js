// A collection shows a subset of Skylight's manual shortcuts. Use local initials
// so previewing a card never requests a favicon or exposes the user's links.
export function mount({root, read, write, signal}) {
    const style = document.createElement("style");
    style.textContent = `
        .collection { display:grid; gap:12px; grid-template-rows:minmax(0,1fr) auto; height:100%; }
        .collection nav { display:grid; align-content:start; gap:6px;
            grid-template-columns:repeat(auto-fit,minmax(min(100%,68px),1fr)); overflow:auto; scrollbar-width:thin; }
        .collection a { display:grid; justify-items:center; gap:5px; padding:6px 3px; text-decoration:none;
            text-align:center; border-radius:18px; color:inherit; }
        .collection a:hover { background:var(--soft); }
        .collection a strong { width:40px; height:40px; display:grid; place-items:center;
            background:var(--soft); color:var(--accent); font-size:1rem; border-radius:15px; }
        .collection a:nth-child(3n + 1) strong { color:var(--surface); background:var(--accent); border-radius:50%; }
        .collection a:nth-child(3n + 2) strong { border-radius:16px 16px 5px; }
        .collection a span { display:block; max-width:100%; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; font-size:.84em; }
        .collection .pick { display:grid; align-content:start; overflow:auto; scrollbar-width:thin; }
        .collection label { display:flex; gap:9px; padding:8px; align-items:center; }
        .collection label:hover { background:var(--soft); border-radius:10px; }
        .collection .actions { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:space-between; }
        .collection .actions button { padding:7px 12px; font-size:.9em; }
    `;
    const panel = document.createElement("div");
    panel.className = "collection";
    const links = document.createElement("nav");
    links.setAttribute("aria-label","Saved shortcuts");
    const actions = document.createElement("div");
    actions.className = "actions";
    const summary = document.createElement("small");
    summary.role = "status";
    const configure = document.createElement("button");
    configure.textContent = "Choose shortcuts";
    actions.append(summary,configure);
    panel.append(links,actions);
    root.append(style,panel);
    let editing = false;
    let choices = new Set();

    function available() {
        const items = new Map();
        for (const entry of window.myntShortcutLinks?.() || []) {
            try {
                const url = new URL(entry.url);
                if (!["https:","http:"].includes(url.protocol) || url.username || url.password) continue;
                items.set(url.href, entry.name.trim() || url.hostname);
            } catch { /* Skip an entry while it is being edited. */ }
        }
        return items;
    }

    function refresh() {
        const items = available();
        if (!editing) {
            const selected = read()?.links;
            choices = new Set(Array.isArray(selected) ? selected : items.keys());
        }
        links.replaceChildren();
        links.classList.toggle("pick",editing);
        configure.textContent = editing ? "Done" : "Choose shortcuts";
        let count = 0;
        for (const [url,name] of items) {
            if (editing) {
                const label = document.createElement("label");
                const input = document.createElement("input");
                input.type = "checkbox";
                input.checked = choices.has(url);
                input.onchange = () => {
                    if (input.checked) choices.add(url);
                    else choices.delete(url);
                };
                const text = document.createElement("bdi");
                text.textContent = name;
                label.append(input,text);
                links.append(label);
            } else if (choices.has(url)) {
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.title = name + " · " + new URL(url).hostname;
                anchor.rel = "noreferrer";
                const initial = document.createElement("strong");
                initial.setAttribute("aria-hidden","true");
                initial.textContent = Array.from(name)[0].toUpperCase();
                const caption = document.createElement("span");
                caption.textContent = name;
                caption.dir = "auto";
                anchor.append(initial,caption);
                links.append(anchor);
                count++;
            }
        }
        if (!links.children.length) {
            const empty = document.createElement("p");
            empty.textContent = items.size ? "Choose shortcuts for this collection." : "Add shortcuts in Settings first.";
            links.append(empty);
        }
        summary.textContent = editing ? "Select links" : count + " / " + items.size;
        configure.disabled = !items.size;
    }
    configure.addEventListener("click",() => {
        if (editing) {
            const items = available();
            const links = [...items.keys()].filter(url => choices.has(url));
            if (!write(links.length === items.size ? {} : {links})) {
                summary.textContent = "Could not save.";
                return;
            }
        }
        editing = !editing;
        refresh();
    },{signal});
    window.addEventListener("mynt-shortcuts",refresh,{signal});
    window.addEventListener("storage",event => {
        if (!event.key || /^shortcut(?:Name|Amount|URL)/.test(event.key)) refresh();
    },{signal});
    refresh();
}
