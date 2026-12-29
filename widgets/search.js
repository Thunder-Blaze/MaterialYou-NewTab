import {glyph} from "../dashboard/icons.js";

// Each card has its own provider. The existing page handles URL detection,
// browser-default search and provider-specific encoding on submission.
export function mount({root, read, write, signal}) {
    const form = document.createElement("form");
    form.className = "quick";
    const style = document.createElement("style");
    style.textContent = `
        .quick { display:grid; align-content:center; gap:16px; height:100%; }
        .quick .mark { width:46px; height:46px; display:grid; place-items:center;
            border-radius:18px 18px 5px; background:var(--soft); color:var(--accent); }
        .quick label { display:grid; gap:5px; font-size:.85em; }
        .quick select { font-size:1.1em; padding:10px 12px; }
        .quick .query { display:flex; align-items:center; padding:5px; background:var(--soft); border-radius:28px; }
        .quick input { flex:1; background:transparent; border:none; border-radius:24px; }
        .quick button { display:grid; place-items:center; width:38px; height:38px; padding:0;
            background:var(--ink); color:var(--surface); flex-shrink:0; }
        .quick button:dir(rtl) { transform:scaleX(-1); }
        .quick small:empty { display:none; }
    `;
    const mark = document.createElement("div");
    mark.className = "mark";
    mark.append(glyph("search",26));
    const label = document.createElement("label");
    label.append("Search provider");
    const provider = document.createElement("select");
    const saved = read()?.provider;
    const browserSearch = window.browser?.search?.query || window.chrome?.search?.query;
    for (const option of document.querySelectorAll("input[name=search-engine]")) {
        if (option.value === "engine0" && !browserSearch) continue;
        const name = option.parentElement.querySelector(".engine-name")?.textContent.trim();
        if (name) provider.add(new Option(name,option.value,false,option.value === saved));
    }
    label.append(provider);
    const bar = document.createElement("div");
    bar.className = "query";
    const query = document.createElement("input");
    query.type = "search";
    query.placeholder = document.getElementById("searchQ")?.placeholder || "Search";
    query.setAttribute("aria-label","Search query");
    query.autocomplete = "off";
    query.required = true;
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.setAttribute("aria-label",document.getElementById("enterBtn")?.textContent.trim() || "Search");
    submit.append(glyph("arrow"));
    bar.append(query,submit);
    const status = document.createElement("small");
    status.role = "status";
    if (!provider.options.length || typeof window.performSearch !== "function") {
        status.textContent = "Search is available on the new tab page.";
        provider.disabled = query.disabled = submit.disabled = true;
    }
    provider.addEventListener("change",() => {
        status.textContent = write({provider:provider.value}) ? "" : "Provider saved for this tab only.";
    },{signal});
    form.addEventListener("submit",event => {
        event.preventDefault();
        if (query.value.trim() && !submit.disabled) window.performSearch(query.value.trim(),provider.value);
    },{signal});
    form.append(mark,label,bar,status);
    root.append(style,form);
}
