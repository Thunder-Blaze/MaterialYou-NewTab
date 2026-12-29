/*
 * Material You New Tab
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

function publicURL(value, base) {
    if (typeof value !== "string" || !value.trim() || value.length > 2048) return "";
    if (!base && !/^https:\/\//i.test(value.trim())) return "";
    try {
        const url = new URL(value, base);
        if (url.protocol !== "https:" || url.username || url.password ||
            !/^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) || /\.(localhost|local)$/i.test(url.hostname)) return "";
        if (!base) url.hash = "";
        return url.href.length <= 2048 ? url.href : "";
    } catch {
        return "";
    }
}

function title(value) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 240) : "";
}

function publicationDate(value) {
    const date = Date.parse(title(value));
    return Number.isFinite(date) ? new Date(date).toISOString() : "";
}

function child(node, name) {
    return Array.from(node.children).find(element => element.localName === name);
}

async function readFeed(response) {
    // Bound the decoded response even when a server omits Content-Length or compresses the feed.
    if (!response.body) return "";
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0, xml = "";
    while (true) {
        const { value, done } = await reader.read();
        if (done) return xml + decoder.decode();
        bytes += value.byteLength;
        if (bytes > 2 * 1024 * 1024) {
            await reader.cancel();
            return null;
        }
        xml += decoder.decode(value, { stream: true });
    }
}

function parseFeed(xml, source) {
    // Never turn feed markup into page HTML or resolve document type declarations.
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return null;
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const root = doc.documentElement;
    const atom = root.localName === "feed";
    if (doc.querySelector("parsererror") || !["rss", "RDF", "feed"].includes(root.localName)) return null;
    const channel = atom ? root : child(root, "channel");
    if (!channel) return null;
    const parent = root.localName === "RDF" ? root : channel;
    const entries = [];
    for (const item of parent.children) {
        if (item.localName !== (atom ? "entry" : "item")) continue;
        const link = Array.from(item.children).find(node => node.localName === "link" &&
            (!atom || !node.getAttribute("rel") || node.getAttribute("rel") === "alternate"));
        let base = source;
        for (const node of new Set([root, parent, item, link])) {
            const relative = node?.getAttribute("xml:base");
            if (relative) base = publicURL(relative, base) || base;
        }
        const url = publicURL(atom ? link?.getAttribute("href") : link?.textContent, base);
        const name = title(child(item, "title")?.textContent);
        const date = child(item, atom ? "published" : "pubDate") ?? child(item, atom ? "updated" : "date");
        if (name || url) entries.push({ title: name || url, url, published: publicationDate(date?.textContent) });
        if (entries.length === 10) break;
    }
    return { title: title(child(channel, "title")?.textContent), entries };
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    const source = publicURL(saved?.source);
    let cached = source && Array.isArray(saved.entries) && Number.isFinite(saved.time) &&
        Number.isFinite(new Date(saved.time).getTime()) ? {
            source, time: saved.time, title: title(saved.title),
            entries: saved.entries.slice(0, 10).map(item => ({
                title: title(item?.title), url: publicURL(item?.url, source), published: publicationDate(item?.published),
            })).filter(item => item.title),
        } : null;

    let temporary = false;
    root.innerHTML = `
        <style>
            .reader {
                --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
                --rule: var(--line, color-mix(in srgb, var(--ink) 20%, transparent));
                container-type: inline-size; display: flex; flex-direction: column; gap: 8px;
                min-height: 100%; color: var(--ink); font-size: .875rem; line-height: 1.4; overflow-wrap: anywhere;
            }
            .reader * { box-sizing: border-box; min-width: 0; }
            .reader [hidden], .notice:empty, .results:empty { display: none; }
            .notice, .intro span, .source, .source time { unicode-bidi: plaintext; }
            .actions, .source { display: flex; gap: 7px; align-items: center; }
            .reader :is(input, select, button) {
                font: inherit; min-height: 38px; color: inherit; padding: 7px 9px; border-radius: 13px;
                background: var(--surface); border: 1px solid var(--rule);
            }
            .reader :is(input, select) { width: 100%; }
            .reader button {
                display: inline-flex; justify-content: center; align-items: center; gap: 5px; flex: none;
                cursor: pointer; font-weight: 600; padding-inline: 13px; border: 0; border-radius: 24px;
                background: color-mix(in srgb, var(--accent) 19%, var(--surface));
            }
            .reader button:enabled:hover { background: color-mix(in srgb, var(--accent) 29%, var(--surface)); }
            .reader :is(:disabled, [aria-disabled=true]) { opacity: .6; cursor: default; }
            .reader :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
            .reader a { color: inherit; text-decoration: none; border-radius: 5px; }
            .reader a:hover, .reader a:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
            .source { flex-wrap: wrap; gap: 2px 8px; justify-content: space-between; font-size: .75rem; }
            .source bdi { font-weight: 600; }
            .source time { font-variant-numeric: tabular-nums; }
            .notice { border-inline-start: 3px solid var(--accent); padding-inline-start: 9px; font-size: .8125rem; }
            .intro {
                display: grid; justify-items: center; align-content: center; text-align: center; gap: 5px;
                padding: 14px 12px; border-radius: 20px; background: var(--tint); flex: 1;
            }
            .intro svg { color: var(--accent); width: 88px; max-width: 100%; }
            .intro strong { font-size: 1rem; line-height: 1.25; }
            .intro span { font-size: .8125rem; max-width: 36ch; text-wrap: pretty; }
            @container (max-width: 206px) {
                .actions { flex-direction: column; align-items: stretch; }
                .reader button { width: 100%; }
            }
            .subscription { display: grid; gap: 8px; margin: 0; }
            .reader .intro { padding-block: 10px; }
            .reader .intro svg { width: 76px; }
            .subscription input[aria-invalid=true] { border-style: dashed; border-color: currentColor; }
            .subscription .source { display: block; flex: 1; }
            .subscription bdi { display: block; }
            @container (min-width: 207px) {
                .actions { flex-wrap: wrap; }
                .subscription .source { flex: 100 1 96px; }
                .actions button { flex: 1 0 auto; }
            }
            .results > strong { display: block; padding-block: 5px 10px; font-size: 1.05rem; line-height: 1.3; }
            .results article { border-block-start: 1px solid var(--rule); padding-block: 10px; }
            .results .headline { display: block; font-weight: 600; line-height: 1.35; padding-block: 3px; }
            .results a { position: relative; padding-inline-end: 20px; }
            .results a::after {
                content: ""; position: absolute; top: 9px; inset-inline-end: 5px; width: 7px; height: 7px;
                border-block-start: 2px solid var(--accent); border-inline-end: 2px solid var(--accent); transform: rotate(45deg);
            }
            .results a:dir(rtl)::after { transform: rotate(-45deg); }
            .results .meta { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 7px; font-size: .75rem; }
            .results time { background: var(--tint); padding: 2px 7px; border-radius: 7px; }
            @container (min-width: 420px) {
                .subscription { grid-template-columns: 1fr auto; align-items: center; }
                .subscription .source { max-width: 24ch; }
                .results article { display: flex; flex-direction: row-reverse; gap: 14px; align-items: baseline; }
                .results .headline { flex: 1; }
                .results .meta { flex: 0 0 27%; }
            }
        </style>
        <div class="reader">
            <form class="subscription" novalidate>
                <input type="url" dir="ltr" maxlength="2048" autocomplete="off" autocapitalize="none" spellcheck="false"
                       aria-label="Public RSS or Atom feed URL" aria-describedby="destination" placeholder="https://example.com/feed.xml">
                <div class="actions">
                    <div class="source"><bdi id="destination"></bdi><time aria-live="polite"></time></div>
                    <button type="submit">
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                             fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>
                        </svg>
                        <span></span>
                    </button>
                </div>
            </form>
            <div class="notice" role="status"></div>
            <div class="intro">
                <svg aria-hidden="true" viewBox="0 0 88 48" stroke="currentColor" fill="none"
                     stroke-linecap="round" stroke-linejoin="round" stroke-width="2">
                    <rect x="31" y="6" width="41" height="32" rx="8" fill="var(--surface)"/>
                    <path d="M43 15h19m-19 7h19m-19 7h11M7 12h6m-3-3v6m66 15h5"/>
                    <circle cx="28" cy="28" r="17" fill="var(--tint)"/>
                    <circle cx="22" cy="34" r="1.5" fill="currentColor"/>
                    <path d="M21 26a9 9 0 0 1 9 9M21 20a15 15 0 0 1 15 15" stroke-width="2.5"/>
                </svg>
                <strong>Read a public feed</strong>
                <span></span>
            </div>
            <div class="results"></div>
        </div>`;

    const input = root.querySelector("input");
    input.value = cached?.source ?? "";
    const destination = root.querySelector("#destination");
    const load = root.querySelector("button");
    const stamp = root.querySelector("time");
    const message = root.querySelector(".notice");
    const intro = root.querySelector(".intro");
    const output = root.querySelector(".results");

    function render() {
        const url = publicURL(input.value);
        const current = cached?.source === url;
        const invalid = !!input.value && !url;
        input.setAttribute("aria-invalid", String(invalid));
        const host = url && new URL(url).host;
        destination.textContent = host || (invalid ?
            "Use a public HTTPS URL without credentials." : "HTTPS only");
        load.disabled = !url;
        load.querySelector("span").textContent = current ? "Refresh" : "Load feed";
        load.setAttribute("aria-label", current ? "Refresh feed" : "Load feed");
        intro.hidden = current;
        intro.querySelector("span").textContent = url ?
            "Load directly from this site. The URL and up to 10 posts are saved locally." :
            "Paste an RSS or Atom URL. The URL and latest posts are saved locally.";
        output.replaceChildren();
        stamp.hidden = !current;
        if (!current) return;
        const fetched = new Date(cached.time);
        stamp.dateTime = fetched.toISOString();
        stamp.title = fetched.toLocaleString(locale);
        stamp.textContent = `${temporary ? "This tab" : "Cached"} · ${fetched.toLocaleString(locale, {
            dateStyle: "short", timeStyle: "short",
        })}`;
        const name = document.createElement("strong");
        name.dir = "auto";
        name.textContent = cached.title || host;
        output.append(name);
        if (!cached.entries.length) output.append("No entries in this feed. Refresh later to check for new posts.");
        for (const item of cached.entries) {
            const article = document.createElement("article");
            const line = document.createElement(item.url ? "a" : "span");
            line.className = "headline";
            const label = document.createElement("bdi");
            label.textContent = item.title;
            line.append(label);
            if (item.url) {
                line.href = item.url;
                line.target = "_blank";
                line.rel = "noopener noreferrer";
            }
            article.append(line);
            const meta = document.createElement("div");
            meta.className = "meta";
            if (item.published) {
                const date = document.createElement("time");
                date.dateTime = item.published;
                date.textContent = new Date(item.published).toLocaleDateString(locale, { dateStyle: "medium" });
                meta.append(date);
            }
            const target = item.url && new URL(item.url).host;
            if (target && target !== host) {
                const domain = document.createElement("bdi");
                domain.textContent = target;
                meta.append(domain);
            }
            if (meta.childElementCount) article.append(meta);
            output.append(article);
        }
    }

    input.addEventListener("input", () => {
        message.textContent = "";
        render();
    }, { signal });
    root.querySelector("form").addEventListener("submit", async event => {
        event.preventDefault();
        const url = publicURL(input.value);
        if (!url || input.disabled) return;
        load.focus({ preventScroll: true });
        input.disabled = true;
        load.setAttribute("aria-disabled", "true");
        load.setAttribute("aria-busy", "true");
        message.textContent = "Loading feed…";
        const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
        try {
            const response = await fetch(url, {
                credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store", signal: request,
            });
            request.throwIfAborted();
            if (!response.ok) {
                message.textContent = `The feed returned HTTP ${response.status}. Check the URL or try later.`;
                return;
            }
            const xml = await readFeed(response);
            request.throwIfAborted();
            if (xml === null) {
                message.textContent = "This feed exceeds the 2 MB limit.";
                return;
            }
            const result = parseFeed(xml, url);
            if (!result) {
                message.textContent = "This URL did not return supported RSS or Atom XML.";
                return;
            }
            cached = { source: url, time: Date.now(), ...result };
            temporary = !write(cached);
            message.textContent = temporary ? "Feed available for this tab only. Saving failed." : "";
        } catch {
            if (signal.aborted) return;
            message.textContent = request.aborted ? "The feed request timed out. Try again." :
                "Cannot load the feed. Use its final URL and check that it allows cross-origin requests (CORS).";
        } finally {
            if (!signal.aborted) {
                input.disabled = false;
                load.removeAttribute("aria-disabled");
                load.removeAttribute("aria-busy");
                render();
            }
        }
    }, { signal });
    render();
}
