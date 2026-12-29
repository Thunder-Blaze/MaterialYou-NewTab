"use strict";

// ═══════════════════════════════════════════════════════════════════════════
//  CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

const builtinLanguages = {
    ar_SA, az, bn, cs, de, el, en, es, fa, fr, hi, hu, hy, idn, it, ja, ko,
    mr, ne, pl, pt, ru, sl, sv, ta, th, tr, uk, ur, uz, vi, zh, zh_TW
};

const LANGUAGE_NAMES = {
    ar_SA: "Arabic (العربية)", hy: "Armenian (Հայերեն)", az: "Azerbaijani (Azərbaycanca)",
    bn: "Bangla (বাংলা)", zh: "Chinese Simplified (简体中文)", zh_TW: "Chinese Traditional (繁體中文)",
    cs: "Czech (Čeština)", en: "English", fr: "French (Français)", de: "German (Deutsch)",
    el: "Greek (Ελληνικά)", hi: "Hindi (हिन्दी)", hu: "Hungarian (Magyar)",
    idn: "Indonesian (Bahasa Indonesia)", it: "Italian (Italiano)", ja: "Japanese (日本語)",
    ko: "Korean (한국어)", mr: "Marathi (मराठी)", ne: "Nepali (नेपाली)",
    fa: "Persian (فارسی)", pl: "Polish (Polski)", pt: "Portuguese Brazil (Português)",
    ru: "Russian (Русский)", sl: "Slovenian (Slovenščina)", es: "Spanish (Español)",
    sv: "Swedish (Svenska)", ta: "Tamil (தமிழ்)", th: "Thai (ภาษาไทย)",
    tr: "Turkish (Türkçe)", uk: "Ukrainian (Українська)", ur: "Urdu (اردو)",
    uz: "Uzbek (O'zbek)", vi: "Vietnamese (Tiếng Việt)"
};

// Keys that are brand/proper nouns and legitimately match English
const ALLOW_SAME_AS_EN = new Set([
    "googleEngine", "bingEngine", "braveEngine", "youtubeEngine", "redditEngine",
    "wikipediaEngine", "quoraEngine", "github", "okText", "sortAlphabetical",
    "sortAlphabeticalDesc", "chatGPT", "gemini", "copilot", "claude", "grok",
    "perplexity", "deepseek", "metaAI"
]);

// Translator notes extracted from en.js comments
const KEY_HINTS = {
    duckEngine: "DuckDuckGo short label",
    gImagesEngine: "Google Images short label",
    deleteBookmark: "Do not translate {title}",
    deleteBookmarkFolder: "Do not translate {title} and {count}",
    aiToolEditLabel: "Do not translate {name}",
    aiToolDeleteLabel: "Do not translate {name}",
    todoListHover: "Keep this short",
    googleAppsHover: "Keep this shorter",
    hideWeatherBox: "Toggle for mobile devices only",
    WeatherApiText: "For 'WeatherAPI' string, only transliterate",
    rangColor: "Keep this short",
    uploadWallpaperText: "Keep this short",
    failedbackup: "Keep trailing space",
    restorefailed: "Keep trailing space"
};

const DRAFTS_KEY = "mynt-lka-drafts-v1";
const CUSTOM_KEY = "mynt-lka-custom-locales-v1";

// ═══════════════════════════════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════════════════════════════

// Pre-compute the reference before accepting any saved or imported data.
const refFlat = flattenLocale(en);
const refKeys = Object.keys(refFlat);
const refKeySet = new Set(refKeys);

function isDraft(draft) {
    return isPlainObj(draft) && Object.entries(draft).every(([path, value]) =>
        refKeySet.has(path) && isTranslation(value));
}

const state = {
    filter: "all",
    search: "",
    expanded: new Set(),
    showSameAsEn: new Set(),
    showTranslated: new Set(),
    omitTodos: new Set(),
    drafts: loadRecords(DRAFTS_KEY, isDraft),
    customLocales: loadRecords(CUSTOM_KEY, locale => isPlainObj(locale) &&
        typeof locale.name === "string" && isLocaleData(locale.data) && (locale.draft === undefined || isDraft(locale.draft)))
};

function warnStorage() {
    const banner = document.getElementById("storage-status");
    banner.textContent = "Local storage is unavailable or full. Download your edits before closing this tab.";
    banner.className = "status-banner show err";
}

function loadRecords(key, validate) {
    const records = Object.create(null);
    try {
        const stored = JSON.parse(localStorage.getItem(key));
        if (isPlainObj(stored)) {
            for (const [code, entry] of Object.entries(stored)) {
                if (isLocaleCode(code) && validate(entry)) records[code] = entry;
            }
        }
    } catch {
        warnStorage();
    }
    return records;
}

function saveRecords(key, records) {
    try {
        localStorage.setItem(key, JSON.stringify(records));
    } catch {
        warnStorage();
    }
}

function saveDrafts() { saveRecords(DRAFTS_KEY, state.drafts); }
function saveCustomLocales() { saveRecords(CUSTOM_KEY, state.customLocales); }

function getDraft(lang) {
    const custom = state.customLocales[lang];
    return custom ? custom.draft : state.drafts[lang];
}

function saveDraft(lang, draft) {
    if (state.customLocales[lang]) {
        state.customLocales[lang].draft = draft;
        saveCustomLocales();
    } else {
        if (draft) state.drafts[lang] = draft;
        else delete state.drafts[lang];
        saveDrafts();
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  ANALYSIS HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/** Flattens nested plain objects to dot-notation keys, keeping strings and arrays as leaves. */
function flattenLocale(obj, prefix = "", out = Object.create(null)) {
    if (!isPlainObj(obj)) return out;
    for (const [k, v] of Object.entries(obj)) {
        const path = prefix ? `${prefix}.${k}` : k;
        isPlainObj(v) ? flattenLocale(v, path, out) : (out[path] = v);
    }
    return out;
}

function extractPlaceholders(s) { return typeof s === "string" ? (s.match(/\{[a-zA-Z0-9_]+\}/g) || []) : []; }

// scripts/script.js inserts these strings into the new tab as HTML. Only
// allow the English link and its existing quote/rel variants in exported data.
const htmlKeys = new Set(["braveThemeInfo", "firefoxThemeInfo", "updateFirefoxHomepageInfo", "chromeThemeInfo", "edgeThemeInfo"]);
// scripts/shortcuts.js interpolates these into double-quoted placeholder attributes.
const attributeKeys = new Set(["shortcutInputName", "shortcutInputUrl", "shortcutInputIcon"]);

function hasUnsafeMarkup(path, value) {
    if (!htmlKeys.has(path)) return false;
    if (typeof value !== "string") return true;
    if (!value.includes("<")) return false;
    const link = refFlat[path].match(/<a href="[^"]+" target="_blank">/)?.[0];
    if (!link) return true;
    const tags = value.match(/<[^<]*/g);
    return tags.length !== 2 || !tags[1].startsWith("</a>") ||
        ![link, link.replaceAll('"', "'"), link.replace(">", ' rel="noopener noreferrer">')]
            .some(open => tags[0].startsWith(open));
}

function exportIssue(path, value) {
    if (attributeKeys.has(path) && (typeof value !== "string" || value.includes('"'))) {
        return "Use plain text without straight double quotes in this shortcut placeholder.";
    }
    if (hasUnsafeMarkup(path, value)) return "Use plain text or restore the exact English link.";
    return "";
}

/** Validate a translated value against its English reference. */
function validateValue(path, refVal, val) {
    const issues = [];
    if (Array.isArray(refVal)) {
        if (!Array.isArray(val)) return [`Expected array (${refVal.length} items)`];
        if (val.length !== refVal.length) issues.push(`Expected ${refVal.length} items, found ${val.length}`);
        if (val.some(x => !x.trim())) issues.push("Contains empty item");
        return issues;
    }
    if (typeof val !== "string") return ["Expected string"];
    if (!val.trim()) return ["Empty translation"];

    const extra = extractPlaceholders(val);
    for (const token of extractPlaceholders(refVal)) {
        const index = extra.indexOf(token);
        if (index === -1) issues.push(`Missing: ${token}`);
        else extra.splice(index, 1);
    }
    if (extra.length) issues.push(`Unexpected: ${extra.join(", ")}`);

    const unsafe = exportIssue(path, val);
    if (unsafe) issues.push(unsafe);
    else if (refVal.includes("<a ") && !val.includes("<a ")) issues.push("Missing <a> link");
    if (refVal.endsWith(" ") && !/\s$/.test(val)) issues.push("Missing trailing space");
    return issues;
}

/** Returns the draft value if present, otherwise the base locale value. */
function getMergedValue(lang, path, baseFlat) {
    const d = getDraft(lang);
    return d && Object.hasOwn(d, path) ? d[path] : baseFlat[path];
}

/** Full analysis of a locale against English. */
function analyseLanguage(lang, data) {
    const baseFlat = flattenLocale(data);
    const missing = [], warnings = [], sameAsEn = [], extra = [];

    for (const path of refKeys) {
        const refVal = refFlat[path];
        const val = getMergedValue(lang, path, baseFlat);
        if (val === undefined) { missing.push(path); continue; }
        const issues = validateValue(path, refVal, val);
        if (issues.length) { warnings.push(path); }
        else if (typeof refVal === "string" && typeof val === "string" && val === refVal && !ALLOW_SAME_AS_EN.has(path)) {
            sameAsEn.push(path);
        }
    }

    for (const path of Object.keys(baseFlat)) {
        if (!refKeySet.has(path)) extra.push(path);
    }

    const translatedCount = refKeys.length - missing.length;
    const draftCount = Object.keys(getDraft(lang) || {}).length;

    return {
        lang, baseFlat, missing, warnings, extra, sameAsEn,
        translatedCount, totalCount: refKeys.length,
        percent: Math.round((translatedCount / refKeys.length) * 100),
        draftCount,
        isComplete: !missing.length && !extra.length && !warnings.length
    };
}

function getAllEntries() {
    const entries = [], seen = new Set();
    for (const [code, custom] of Object.entries(state.customLocales).reverse()) {
        seen.add(code);
        entries.push({ code, name: custom.name || LANGUAGE_NAMES[code] || code, data: custom.data, isCustom: true });
    }
    for (const [code, data] of Object.entries(builtinLanguages)) {
        if (code === "en" || seen.has(code)) continue;
        entries.push({ code, name: LANGUAGE_NAMES[code] || code, data, isCustom: false });
    }
    return entries;
}


// ═══════════════════════════════════════════════════════════════════════════
//  EXPORT
// ═══════════════════════════════════════════════════════════════════════════

// Keep values inside JS string literals, including when pasted into HTML.
// U+2028 and U+2029 also end single-line comments such as TODOs.
function jsLiteral(value) {
    return JSON.stringify(value).replaceAll("<", "\\u003c")
        .replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
}

function checkExportValue(path, value) {
    const issue = exportIssue(path, value);
    if (issue) throw new Error(`Check ${path} before export. ${issue}`);
}

function buildMissingSnippets(lang) {
    const draft = getDraft(lang);
    if (!draft) return "";
    const grouped = Object.create(null);
    for (const path of refKeys) {
        if (!Object.hasOwn(draft, path)) continue;
        checkExportValue(path, draft[path]);
        const parts = path.split(".");
        const key = parts.pop();
        let group = grouped;
        for (const part of parts) group = group[part] ??= Object.create(null);
        group[key] = draft[path];
    }
    return Object.entries(grouped).map(([key, value]) => `    ${jsLiteral(key)}: ${jsLiteral(value)},`).join("\n");
}

function buildFullLocaleFile(lang, displayName, baseFlat, includeTodos) {
    if (!isLocaleCode(lang)) throw new Error("Invalid locale code");
    const name = jsLiteral(displayName).slice(1, -1);
    const lines = [`// ${name}`, `const ${lang} = {`];

    function writeEntries(reference, prefix, indent) {
        for (const [key, refVal] of Object.entries(reference)) {
            const path = prefix + key;
            if (isPlainObj(refVal)) {
                lines.push(`${indent}${jsLiteral(key)}: {`);
                writeEntries(refVal, path + ".", indent + "    ");
                lines.push(`${indent}},`);
                continue;
            }
            const value = getMergedValue(lang, path, baseFlat);
            if (value !== undefined) {
                checkExportValue(path, value);
                lines.push(`${indent}${jsLiteral(key)}: ${jsLiteral(value)},`);
            } else if (includeTodos) {
                lines.push(`${indent}// TODO: ${jsLiteral(key)}: ${jsLiteral(refVal)},`);
            }
        }
    }

    writeEntries(en, "", "    ");
    lines.push("};");
    return lines.join("\n") + "\n";
}

// ═══════════════════════════════════════════════════════════════════════════
//  DOM HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const $ = (id) => document.getElementById(id);
const statsGrid   = $("stats-grid");
const completeDiv = $("complete");
const resultsDiv  = $("results");
const searchInput = $("search-input");
const loaderStatus = $("loader-status");
const toastEl     = $("toast");

let toastTimer;
function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2000);
}

function setLoaderStatus(msg, isErr = false) {
    loaderStatus.textContent = msg;
    loaderStatus.className = `status-banner show ${isErr ? "err" : "ok"}`;
}

function mkEl(tag, opts = {}) {
    const e = document.createElement(tag);
    if (opts.className) e.className = opts.className;
    if (opts.textContent !== undefined) e.textContent = opts.textContent;
    if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) e.setAttribute(k, v);
    return e;
}

async function copyText(text, msg) {
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        // Local files and non-secure development pages may lack the async API.
        const field = mkEl("textarea", { className: "clipboard-fallback", attrs: { readonly: "" } });
        const previous = document.activeElement;
        field.value = text;
        document.body.appendChild(field);
        field.select();
        let copied = false;
        try { copied = document.execCommand("copy"); } catch { /* Clipboard disabled. */ }
        field.remove();
        previous?.focus({ preventScroll: true });
        if (!copied) {
            showToast("Clipboard unavailable. Please use Download.");
            return false;
        }
    }
    if (msg) showToast(msg);
    return true;
}

function downloadFile(filename, content) {
    const blob = new Blob([content], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Creates a document fragment that shows newlines visibly.
 * "line1\nline2" → line1 ↵<br>line2
 */
function renderMultiline(str) {
    const frag = document.createDocumentFragment();
    const parts = String(str).split("\n");
    parts.forEach((part, i) => {
        frag.appendChild(document.createTextNode(part));
        if (i < parts.length - 1) {
            const marker = mkEl("span", { className: "nl-marker", textContent: " ↵" });
            frag.appendChild(marker);
            frag.appendChild(document.createElement("br"));
        }
    });
    return frag;
}

function setDraftValue(lang, path, value) {
    const draft = getDraft(lang) || Object.create(null);
    draft[path] = value;
    saveDraft(lang, draft);
}

// Debounce helper
function debounce(fn, ms) {
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}


// ═══════════════════════════════════════════════════════════════════════════
//  RENDERING
// ═══════════════════════════════════════════════════════════════════════════

function renderStats(analyzed) {
    statsGrid.replaceChildren();
    const totLangs   = analyzed.length;
    const complete   = analyzed.filter(a => a.analysis.isComplete).length;
    const totMissing = analyzed.reduce((s, a) => s + a.analysis.missing.length, 0);
    const totWarns   = analyzed.reduce((s, a) => s + a.analysis.warnings.length, 0);
    const totDrafts  = analyzed.reduce((s, a) => s + a.analysis.draftCount, 0);

    [
        { v: String(totLangs), l: "Languages" },
        { v: `${complete} / ${totLangs}`, l: "100% Synced" },
        { v: String(refKeys.length), l: "English Leaf Keys" },
        { v: String(totMissing), l: "Total Missing" },
        { v: String(totWarns), l: "Warnings" },
        { v: String(totDrafts), l: "Local Drafts" }
    ].forEach(({ v, l }) => {
        const box = mkEl("div", { className: "stat-box" });
        box.appendChild(mkEl("span", { className: "stat-value", textContent: v }));
        box.appendChild(mkEl("span", { className: "stat-label", textContent: l }));
        statsGrid.appendChild(box);
    });
}

function renderCompleteSection(analyzed) {
    completeDiv.replaceChildren();
    const list = analyzed.filter(a => a.analysis.isComplete);
    if (!list.length) {
        completeDiv.appendChild(mkEl("div", { className: "empty-state", textContent: "No languages are fully aligned with English yet." }));
        return;
    }
    for (const { code, name, isCustom } of list) {
        const chip = mkEl("div", { className: "complete-chip" });
        const left = mkEl("div", { className: "complete-chip-left" });
        left.appendChild($("icon-check").content.cloneNode(true));
        left.appendChild(mkEl("strong", { textContent: name }));
        chip.appendChild(left);
        chip.appendChild(mkEl("span", { className: "lang-code-pill", textContent: isCustom ? `${code} (loaded)` : code }));
        completeDiv.appendChild(chip);
    }
}

function createHintBadges(path, refVal) {
    const wrap = mkEl("div", { className: "hint-badges" });
    const ph = extractPlaceholders(refVal);
    if (ph.length) wrap.appendChild(mkEl("span", { className: "hint-badge", textContent: `Keep ${ph.join(" ")}` }));
    if (typeof refVal === "string" && refVal.includes("<a ")) wrap.appendChild(mkEl("span", { className: "hint-badge", textContent: "Contains <a> link" }));
    if (typeof refVal === "string" && refVal.includes("\n")) wrap.appendChild(mkEl("span", { className: "hint-badge", textContent: "Multiline (↵)" }));
    if (Object.hasOwn(KEY_HINTS, path)) wrap.appendChild(mkEl("span", { className: "hint-badge", textContent: KEY_HINTS[path] }));
    return wrap;
}

function createEditor(lang, path, refVal, currentVal, onSync) {
    const wrap = mkEl("div", { className: "editor-wrap" });
    const issue = mkEl("div", { className: "live-issue", attrs: { "aria-live": "polite" } });

    const refreshIssue = (val) => {
        const issues = val === undefined ? [] : validateValue(path, refVal, val);
        issue.textContent = issues.length ? `⚠ ${issues.join(" · ")}` : "";
    };

    if (Array.isArray(refVal)) {
        const grid = mkEl("div", { className: "array-grid" });
        const working = refVal.map((_, i) => Array.isArray(currentVal) ? currentVal[i] || "" : "");

        refVal.forEach((enItem, i) => {
            const cell = mkEl("label", { className: "array-cell" });
            cell.appendChild(mkEl("span", { textContent: `${i + 1}. ${enItem}` }));
            const inp = mkEl("input", { className: "trans-input", attrs: { type: "text", value: working[i], placeholder: enItem, dir: "auto" } });
            inp.addEventListener("input", () => {
                working[i] = inp.value;
                setDraftValue(lang, path, [...working]);
                refreshIssue(working);
                onSync();
            });
            cell.appendChild(inp);
            grid.appendChild(cell);
        });
        wrap.appendChild(grid);
    } else {
        const isLong = typeof refVal === "string" && (refVal.length > 65 || refVal.includes("\n") || (typeof currentVal === "string" && /[\r\n]/.test(currentVal)));
        const inp = mkEl(isLong ? "textarea" : "input", {
            className: "trans-input",
            attrs: isLong
                ? { rows: refVal.includes("\n") ? "4" : "2", placeholder: `Translate: ${refVal.replace(/\n/g, "↵")}` }
                : { type: "text", placeholder: `Translate: ${refVal}` }
        });
        inp.setAttribute("dir", "auto");
        inp.setAttribute("aria-label", lang + " · " + path);
        if (typeof currentVal === "string") inp.value = currentVal;
        inp.addEventListener("input", () => {
            setDraftValue(lang, path, inp.value);
            refreshIssue(inp.value);
            onSync();
        });
        wrap.appendChild(inp);
    }

    refreshIssue(currentVal);
    wrap.appendChild(issue);
    return wrap;
}

function createKeyRow({ kind, lang, path, refVal, currentVal, showCb = false, onSync }) {
    const li = mkEl("li", { className: `key-item ${kind}` });

    // Top row: checkbox + key code + hints
    const top = mkEl("div", { className: "key-top-row" });
    const idGrp = mkEl("div", { className: "key-id-group" });

    if (showCb) {
        const cb = mkEl("input", { className: "row-check", attrs: { type: "checkbox", title: "Mark handled" } });
        cb.addEventListener("change", () => li.classList.toggle("checked", cb.checked));
        idGrp.appendChild(cb);
    }

    const code = mkEl("button", { className: "key-code", textContent: path, attrs: { type: "button", title: "Copy key" } });
    const badge = mkEl("span", { className: "copied-badge", textContent: "Copied!" });
    code.addEventListener("click", () => {
        copyText(path).then(copied => {
            if (!copied) return;
            clearTimeout(badge._t);
            badge.classList.add("show");
            badge._t = setTimeout(() => badge.classList.remove("show"), 900);
        });
    });
    idGrp.appendChild(code);
    idGrp.appendChild(badge);
    top.appendChild(idGrp);
    top.appendChild(createHintBadges(path, refVal));
    li.appendChild(top);

    // English reference
    if (refVal !== undefined) {
        const ref = mkEl("div", { className: "ref-box" });
        ref.appendChild(mkEl("span", { className: "ref-label", textContent: "EN:" }));
        if (Array.isArray(refVal)) {
            ref.appendChild(document.createTextNode(refVal.join(" | ")));
        } else {
            ref.appendChild(renderMultiline(String(refVal)));
        }
        li.appendChild(ref);
    }

    // Extra key → show current value
    if (kind === "extra") {
        const cur = mkEl("div", { className: "ref-box" });
        cur.appendChild(mkEl("span", { className: "ref-label", textContent: "CURRENT:" }));
        cur.appendChild(document.createTextNode(Array.isArray(currentVal) ? JSON.stringify(currentVal) : String(currentVal)));
        li.appendChild(cur);
        return li;
    }

    // Inline editor
    li.appendChild(createEditor(lang, path, refVal, currentVal, onSync));
    return li;
}

function renderLanguageCard(entry, analyzed) {
    const { code, name, data, isCustom, analysis } = entry;

    const group = mkEl("div", { className: `language-group${state.expanded.has(code) ? "" : " collapsed"}` });

    // ── Header ──
    const hdr = mkEl("button", { className: "language-group-header", attrs: { type: "button" } });
    const titleWrap = mkEl("div", { className: "lang-title-wrap" });
    const chevSpan = mkEl("span", { className: "chevron-wrap" });
    chevSpan.appendChild($("icon-chevron").content.cloneNode(true));
    titleWrap.appendChild(chevSpan);
    titleWrap.appendChild(mkEl("span", { className: "language-group-header-text", textContent: name }));
    titleWrap.appendChild(mkEl("span", { className: "lang-code-pill", textContent: code }));
    if (new Set(["ur", "fa", "ar_SA"]).has(code)) titleWrap.appendChild(mkEl("span", { className: "tag-pill", textContent: "RTL" }));
    if (isCustom) titleWrap.appendChild(mkEl("span", { className: "tag-pill", textContent: "Loaded" }));

    const right = mkEl("div", { className: "header-right" });
    const progWrap = mkEl("div", { className: "progress-wrap" });
    const bar = mkEl("div", { className: "progress-bar" });
    const fill = mkEl("div", { className: "progress-fill" });
    bar.appendChild(fill);
    const pctTxt = mkEl("span");
    progWrap.appendChild(bar);
    progWrap.appendChild(pctTxt);
    right.appendChild(progWrap);

    const counts = mkEl("div", { className: "key-counts" });

    const syncBadges = fresh => {
        fill.style.width = `${fresh.percent}%`;
        pctTxt.textContent = `${fresh.translatedCount}/${fresh.totalCount} (${fresh.percent}%)`;
        counts.replaceChildren();
        if (fresh.missing.length)  counts.appendChild(mkEl("span", { className: "count-pill missing-count", textContent: `−${fresh.missing.length} missing` }));
        if (fresh.warnings.length) counts.appendChild(mkEl("span", { className: "count-pill warn-count", textContent: `⚠ ${fresh.warnings.length} warn` }));
        if (fresh.extra.length)    counts.appendChild(mkEl("span", { className: "count-pill extra-count", textContent: `+${fresh.extra.length} extra` }));
        if (fresh.draftCount)      counts.appendChild(mkEl("span", { className: "count-pill ok-count", textContent: `✎ ${fresh.draftCount} edited` }));
        if (fresh.isComplete && !fresh.draftCount) counts.appendChild(mkEl("span", { className: "count-pill ok-count", textContent: "Synced" }));
    };
    syncBadges(analysis);
    right.appendChild(counts);

    hdr.appendChild(titleWrap);
    hdr.appendChild(right);
    const body = mkEl("div", { className: "language-group-body" });

    function expand(open) {
        group.classList.toggle("collapsed", !open);
        hdr.setAttribute("aria-expanded", String(open));
        if (open) {
            state.expanded.add(code);
            body.replaceChildren();
            renderEditor(body, entry, () => {
                entry.analysis = analyseLanguage(code, data);
                syncBadges(entry.analysis);
                renderStats(analyzed);
                renderCompleteSection(analyzed);
            });
        } else {
            state.expanded.delete(code);
            body.replaceChildren();
        }
    }

    hdr.addEventListener("click", () => expand(!state.expanded.has(code)));
    group.append(hdr, body);
    expand(state.expanded.has(code));
    return group;
}

function renderEditor(body, entry, onSync) {
    const { code, name, analysis, isCustom } = entry;
    const { baseFlat, missing, warnings, sameAsEn, extra } = analysis;
    const actBar = mkEl("div", { className: "lang-actions-bar" });
    const buttons = mkEl("div", { className: "lang-actions-group" });
    const toggles = mkEl("div", { className: "lang-actions-group" });
    const exportError = mkEl("div", { className: "live-issue", attrs: { role: "alert" } });
    actBar.append(buttons, toggles);
    body.append(actBar, exportError);

    function action(label, handler, style = "") {
        const button = mkEl("button", { className: `btn ${style}`, textContent: label, attrs: { type: "button" } });
        button.addEventListener("click", () => {
            exportError.textContent = "";
            try {
                handler();
            } catch (err) {
                exportError.textContent = err.message;
            }
        });
        buttons.appendChild(button);
        return button;
    }

    function toggle(label, checked, handler) {
        const wrapper = mkEl("label", { className: "checkbox-label" });
        const checkbox = mkEl("input", { attrs: { type: "checkbox" } });
        checkbox.checked = checked;
        checkbox.addEventListener("change", () => handler(checkbox.checked));
        wrapper.append(checkbox, document.createTextNode(label));
        toggles.appendChild(wrapper);
    }

    const fullFile = () => buildFullLocaleFile(code, name, baseFlat, !state.omitTodos.has(code));
    action("Copy Edited Snippets", () => {
        const snippet = buildMissingSnippets(code);
        if (snippet) copyText(snippet, `Copied edited entries for ${code}!`);
        else showToast("Type at least one translation first.");
    }, "btn-primary");
    action(`Copy Full ${code}.js`, () => copyText(fullFile(), `Copied full ${code}.js!`));
    action(`Download ${code}.js`, () => downloadFile(`${code}.js`, fullFile()));

    const clear = action("Clear Drafts", () => {
        saveDraft(code, undefined);
        renderAll();
        showToast(`Cleared drafts for ${code}`);
    }, "btn-danger");
    clear.hidden = !analysis.draftCount;

    if (isCustom) {
        action("Unload", () => {
            if (getDraft(code) && !confirm(`Unload ${code} and discard its local edits?`)) return;
            delete state.customLocales[code];
            saveCustomLocales();
            state.expanded.delete(code);
            if (!Object.keys(state.customLocales).length) selectFilter("all");
            setLoaderStatus(`Unloaded ${code}.`);
            renderAll();
        }, "btn-danger");
    }

    toggle("Include // TODO in export", !state.omitTodos.has(code), checked => {
        if (checked) state.omitTodos.delete(code);
        else state.omitTodos.add(code);
    });

    function viewOption(label, option) {
        toggle(label, option.has(code), checked => {
            if (checked) option.add(code);
            else option.delete(code);
            body.replaceChildren();
            renderEditor(body, entry, onSync);
        });
    }
    const allKeys = state.filter === "all" || state.filter === "custom";
    if (allKeys) {
        if (sameAsEn.length) viewOption(`Show same-as-EN (${sameAsEn.length})`, state.showSameAsEn);
        viewOption("Show translated keys", state.showTranslated);
    }

    const q = state.search.trim().toLowerCase();
    const byKey = q && !code.toLowerCase().includes(q) && !name.toLowerCase().includes(q);
    const matches = path => !byKey || path.toLowerCase().includes(q);
    const shown = new Set();
    function section(title, kind, paths) {
        const visible = paths.filter(path => matches(path) && !shown.has(path));
        if (!visible.length) return;
        const ul = mkEl("ul", { className: "key-list" });
        for (const path of visible) {
            shown.add(path);
            ul.appendChild(createKeyRow({
                kind, lang: code, path, refVal: refFlat[path],
                currentVal: getMergedValue(code, path, baseFlat),
                showCb: kind === "missing",
                onSync: () => {
                    clear.hidden = false;
                    exportError.textContent = "";
                    onSync();
                }
            }));
        }
        body.append(mkEl("div", { className: "section-subhead", textContent: `${title} (${visible.length})` }), ul);
    }

    if (allKeys || state.filter === "missing") section("Missing Keys", "missing", missing);
    if (allKeys || state.filter === "warnings") section("Warnings", "warning", warnings);
    if (allKeys || state.filter === "extra") section("Extra Keys · omitted from export", "extra", extra);
    if (allKeys) {
        section("Edited Keys", "edited", Object.keys(getDraft(code) || {}));
        if (state.showSameAsEn.has(code)) section("Identical to English", "same", sameAsEn);
        if (byKey || state.showTranslated.has(code)) section("Translated Keys", "translated", refKeys);
    }
    if (!shown.size) {
        const textContent = allKeys ? "All keys match. Select “Show translated keys” to edit existing translations." : "No keys match this filter.";
        body.appendChild(mkEl("div", { className: "empty-state", textContent }));
    }
}

function renderAll() {
    const entries = getAllEntries();
    const analyzed = entries.map(e => ({ ...e, analysis: analyseLanguage(e.code, e.data) }));

    renderStats(analyzed);
    renderCompleteSection(analyzed);

    const q = state.search.trim().toLowerCase();
    const visible = analyzed.filter(({ code, name, isCustom, analysis }) => {
        if (state.filter === "custom" && !isCustom) return false;
        const languageMatch = !q || code.toLowerCase().includes(q) || name.toLowerCase().includes(q);
        const matches = path => languageMatch || path.toLowerCase().includes(q);
        if (state.filter === "all" || state.filter === "custom") {
            return refKeys.some(matches) || analysis.extra.some(matches);
        }
        return analysis[state.filter].some(matches);
    });

    resultsDiv.replaceChildren();
    if (!visible.length) {
        resultsDiv.appendChild(mkEl("div", { className: "empty-state", textContent: "No languages match the current filter." }));
        return;
    }
    visible.forEach(e => resultsDiv.appendChild(renderLanguageCard(e, analyzed)));
}


// ═══════════════════════════════════════════════════════════════════════════
//  EVENT WIRING
// ═══════════════════════════════════════════════════════════════════════════

searchInput.addEventListener("input", debounce(() => { state.search = searchInput.value; renderAll(); }, 220));

const filters = document.querySelectorAll(".pill-btn[data-filter]");
function selectFilter(filter) {
    state.filter = filter;
    for (const button of filters) {
        const active = button.dataset.filter === filter;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    }
}

for (const button of filters) {
    button.addEventListener("click", () => {
        selectFilter(button.dataset.filter);
        renderAll();
    });
}
selectFilter("all");

$("expand-all-btn").addEventListener("click", () => {
    for (const header of resultsDiv.querySelectorAll(".collapsed .language-group-header")) header.click();
});

$("collapse-all-btn").addEventListener("click", () => {
    state.expanded.clear();
    renderAll();
});

// File loader
const fileInput = $("locale-file-input");
const dropzone  = $("dropzone");

function showCustomLocale(code, locale, message) {
    state.customLocales[code] = locale;
    saveCustomLocales();
    state.expanded = new Set([code]);
    searchInput.value = state.search = "";
    selectFilter("custom");
    setLoaderStatus(message);
    renderAll();
}

async function handleLocaleFile(file) {
    if (!file) return;
    try {
        if (file.size > 1024 * 1024) throw new Error("Locale files must be smaller than 1 MB.");
        const { code, data } = parseLocaleJs(await file.text(), file.name);
        const previous = state.customLocales[code];
        const name = previous?.name || LANGUAGE_NAMES[code] || code;
        let message = `Loaded "${file.name}" as "${code}". Expanded below.`;
        if (code === "en") message += " Comparing against the original English reference.";
        if (previous?.draft) message += " Your saved edits still apply. Clear Drafts to see the file alone.";
        showCustomLocale(code, { name, data, draft: previous?.draft }, message);
    } catch (err) {
        setLoaderStatus(`Failed: ${err.message}`, true);
    }
}

$("browse-file-btn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (e) => { handleLocaleFile(e.target.files[0]); fileInput.value = ""; });

dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
dropzone.addEventListener("drop", (e) => { e.preventDefault(); dropzone.classList.remove("drag-over"); handleLocaleFile(e.dataTransfer.files[0]); });

// New language
$("new-lang-form").addEventListener("submit", event => {
    event.preventDefault();
    const code = $("new-lang-code").value.trim();
    const name = $("new-lang-name").value.trim() || code;
    if (!isLocaleCode(code)) {
        setLoaderStatus("Enter a valid language code such as nl or pt_PT.", true);
        return;
    }
    if (Object.hasOwn(builtinLanguages, code) || state.customLocales[code]) {
        setLoaderStatus(`${code} already exists. Choose it in the editor or load a file to compare your changes.`, true);
        return;
    }
    showCustomLocale(code, { name, data: {} }, `Started "${name}" (${code}). Fill in the keys below.`);
    event.currentTarget.reset();
});

// ═══════════════════════════════════════════════════════════════════════════
//  THEME — Cycles: light → dark → system → light
// ═══════════════════════════════════════════════════════════════════════════

const bodyEl     = $("mynt-lka");
const cycleBtn   = $("theme-cycle");
const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
const THEME_KEY  = "mynt-theme-mode";
const MODES      = ["light", "dark", "system"];

function applyDark(isDark) {
    bodyEl.classList.toggle("dark-mode", isDark);
}

function setThemeMode(mode, save = true) {
    cycleBtn.dataset.mode = mode;
    if (mode === "system") {
        applyDark(mediaQuery.matches);
    } else {
        applyDark(mode === "dark");
    }
    if (save) {
        try { localStorage.setItem(THEME_KEY, mode); } catch { warnStorage(); }
    }
}

cycleBtn.addEventListener("click", () => {
    const cur = cycleBtn.dataset.mode;
    setThemeMode(MODES[(MODES.indexOf(cur) + 1) % MODES.length]);
});

mediaQuery.addEventListener("change", () => {
    if (cycleBtn.dataset.mode === "system") applyDark(mediaQuery.matches);
});

// Init theme
let savedMode;
try { savedMode = localStorage.getItem(THEME_KEY); } catch { warnStorage(); }
setThemeMode(MODES.includes(savedMode) ? savedMode : "system", false);


// ═══════════════════════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════════════════════

const backToTopBtn = $("back-to-top");
window.addEventListener("scroll", () => {
    backToTopBtn.classList.toggle("show", window.scrollY > 300);
}, { passive: true });
backToTopBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
});

renderAll();
