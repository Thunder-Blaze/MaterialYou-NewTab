/*
 * Material You New Tab
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const feeds = new Map([
    ["front_page", "Front page"], ["story", "Newest"], ["ask_hn", "Ask HN"], ["show_hn", "Show HN"],
]);

function story(hit) {
    if (typeof hit?.title !== "string" || !hit.title.trim() ||
        !(typeof hit.objectID === "string" || Number.isSafeInteger(hit.objectID)) ||
        !/^\d{1,14}$/.test(hit.objectID)) return null;
    const item = {
        objectID: String(hit.objectID), title: hit.title.trim().slice(0, 240),
        points: Number.isSafeInteger(hit.points) ? hit.points : 0,
        num_comments: Number.isSafeInteger(hit.num_comments) ? hit.num_comments : 0,
    };
    // Text posts and unsafe links open the discussion instead.
    if (typeof hit.url === "string" && hit.url.length <= 1024) {
        try {
            const url = new URL(hit.url);
            if (url.protocol === "https:" && !url.username && !url.password) item.url = url.href;
        } catch { /* Keep the story without an external link. */ }
    }
    return item;
}

function link(text, href) {
    const anchor = document.createElement("a");
    anchor.textContent = text;
    anchor.href = href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.dir = "auto";
    return anchor;
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    let cached = feeds.has(saved?.feed) && Array.isArray(saved.hits) &&
        Number.isFinite(saved.time) && Number.isFinite(new Date(saved.time).getTime())
        ? { feed: saved.feed, time: saved.time, hits: saved.hits.slice(0, 10).map(story).filter(Boolean) } : null;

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
            @container (min-width: 207px) {
                .actions { flex-wrap: wrap; }
                .actions select { flex: 100 1 8em; }
                .actions button { flex: 1 0 auto; }
            }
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
            .results { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); column-gap: 18px; }
            .results article { display: grid; grid-template-columns: 26px 1fr; gap: 8px; border-block-start: 1px solid var(--rule); padding-block: 10px; }
            .rank {
                display: grid; place-items: center; height: 26px; border-radius: 10px; font-weight: 600;
                background: var(--tint); font-variant-numeric: tabular-nums; font-size: .8125rem;
            }
            .story { display: block; font-weight: 600; line-height: 1.35; padding-block: 3px; }
            .domain { font-size: .75rem; opacity: .82; }
            .discussion { display: flex; flex-wrap: wrap; gap: 0 9px; align-items: center; font-size: .75rem; }
            .discussion span { display: inline-flex; align-items: center; gap: 4px; }
            .discussion span::before { content: ""; border: 4px solid transparent; border-top: 0; border-bottom: 6px solid var(--accent); }
            .discussion a { padding-block: 4px; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
        </style>
        <div class="reader">
            <div class="actions">
                <select aria-label="Hacker News feed"></select>
                <button type="button">
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                         fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>
                    </svg>
                    <span></span>
                </button>
            </div>
            <div class="source"><bdi>hn.algolia.com</bdi><time aria-live="polite"></time></div>
            <div class="notice" role="status"></div>
            <div class="intro">
                <svg aria-hidden="true" viewBox="0 0 88 48" stroke="currentColor" fill="none"
                     stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="11" y="5" width="50" height="33" rx="9" fill="var(--surface)"/>
                    <path d="m18 23 5-6 5 6z" fill="currentColor"/>
                    <path d="M35 16h17m-17 8h9M6 29v3M68 7v6m-3-3h6"/>
                    <path d="M50 21h20a7 7 0 0 1 7 7v4a7 7 0 0 1-7 7h-5l-6 5v-5h-9a7 7 0 0 1-7-7v-4a7 7 0 0 1 7-7Z" fill="var(--tint)"/>
                    <path d="M53 30h.2m6.7 0h.2m6.7 0h.2" stroke-width="3"/>
                </svg>
                <strong></strong><span></span>
            </div>
            <div class="results"></div>
        </div>`;
    const feed = root.querySelector("select");
    for (const [key, name] of feeds) feed.add(new Option(name, key));
    feed.value = cached?.feed ?? "front_page";
    const load = root.querySelector("button");
    const stamp = root.querySelector("time");
    const message = root.querySelector(".notice");
    const intro = root.querySelector(".intro");
    const list = root.querySelector(".results");

    function render() {
        list.replaceChildren();
        const current = cached?.feed === feed.value;
        load.querySelector("span").textContent = current ? "Refresh" : "Load";
        load.setAttribute("aria-label", current ? "Refresh" : "Load stories");
        intro.hidden = current && cached.hits.length > 0;
        if (!intro.hidden) {
            intro.querySelector("strong").textContent = current ? "No stories found." : "Stories & discussions";
            intro.querySelector("span").textContent = current ?
                "Choose another feed or refresh later." : "Pick a feed to load up to 10 stories and their comment threads.";
        }
        stamp.hidden = !current;
        if (!current) return;
        const fetched = new Date(cached.time);
        stamp.dateTime = fetched.toISOString();
        stamp.title = fetched.toLocaleString(locale);
        stamp.textContent = `${temporary ? "This tab" : "Cached"} · ${fetched.toLocaleString(locale, {
            dateStyle: "short", timeStyle: "short",
        })}`;
        for (const [index, item] of cached.hits.entries()) {
            const discussion = `https://news.ycombinator.com/item?id=${item.objectID}`;
            const article = document.createElement("article");
            const rank = document.createElement("span");
            rank.className = "rank";
            rank.textContent = (index + 1).toLocaleString(locale);
            const body = document.createElement("div");
            const headline = link(item.title, item.url || discussion);
            headline.className = "story";
            body.append(headline);
            if (item.url) {
                const domain = document.createElement("bdi");
                domain.className = "domain";
                domain.textContent = new URL(item.url).hostname;
                body.append(domain);
            }
            const meta = document.createElement("div");
            meta.className = "discussion";
            const points = document.createElement("span");
            points.textContent = `${item.points.toLocaleString(locale)} ${item.points === 1 ? "point" : "points"}`;
            const comments = `${item.num_comments.toLocaleString(locale)} ${item.num_comments === 1 ? "comment" : "comments"}`;
            meta.append(points, link(comments, discussion));
            body.append(meta);
            article.append(rank, body);
            list.append(article);
        }
    }

    feed.addEventListener("change", () => {
        message.textContent = "";
        render();
    }, { signal });
    load.addEventListener("click", async () => {
        const key = feed.value;
        if (!feeds.has(key) || feed.disabled) return;
        const path = key === "front_page" ? "search" : "search_by_date";
        feed.disabled = true;
        load.setAttribute("aria-disabled", "true");
        load.setAttribute("aria-busy", "true");
        message.textContent = "Loading stories…";
        const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
        try {
            const response = await fetch(`https://hn.algolia.com/api/v1/${path}?tags=${key}&hitsPerPage=10`, {
                credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store", signal: request,
            });
            request.throwIfAborted();
            if (!response.ok) {
                message.textContent = `Hacker News search returned HTTP ${response.status}. Try again later.`;
                return;
            }
            const data = await response.json();
            request.throwIfAborted();
            const hits = Array.isArray(data?.hits) && data.hits.slice(0, 10).map(story).filter(Boolean);
            if (!hits || (data.hits.length && !hits.length)) {
                message.textContent = "The response did not contain readable Hacker News stories.";
                return;
            }
            cached = { feed: key, time: Date.now(), hits };
            temporary = !write(cached);
            message.textContent = temporary ? "Stories available for this tab only. Saving failed." : "";
            render();
        } catch (error) {
            if (signal.aborted) return;
            if (request.aborted) message.textContent = "The story request timed out. Try again.";
            else if (error instanceof SyntaxError) message.textContent = "Hacker News search returned invalid JSON.";
            else message.textContent = "Cannot load stories. Check your connection or CORS access to hn.algolia.com.";
        } finally {
            if (!signal.aborted) {
                feed.disabled = false;
                load.removeAttribute("aria-disabled");
                load.removeAttribute("aria-busy");
            }
        }
    }, { signal });
    render();
}
