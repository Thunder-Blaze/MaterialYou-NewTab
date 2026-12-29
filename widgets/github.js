/*
 * Material You New Tab
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const views = new Map([
    ["activity", "Public activity"], ["repos", "Repositories"], ["issues", "Authored issues & PRs"],
]);

function username(value) {
    if (typeof value !== "string") return "";
    const name = value.trim();
    return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(name) ? name.toLowerCase() : "";
}

function endpoint(user, view) {
    const api = "https://api.github.com";
    if (view === "activity") return `${api}/users/${user}/events/public?per_page=10`;
    if (view === "repos") return `${api}/users/${user}/repos?sort=updated&per_page=10`;
    const query = new URLSearchParams({ q: `author:${user} is:public`, sort: "updated", per_page: "10" });
    return `${api}/search/issues?${query}`;
}

function text(value) {
    return typeof value === "string" ? value.trim().slice(0, 180) : "";
}

// Build every link from a validated repository path, including on cache restore.
function row(item) {
    const repo = text(item?.repo);
    if (!/^[\w-]{1,100}\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(repo) || !text(item.title)) return null;
    const number = Number.isSafeInteger(item.number) && item.number > 0 ? item.number : null;
    const date = Date.parse(text(item.date));
    return {
        repo, title: text(item.title), description: text(item.description), number, pull: item.pull === true,
        date: Number.isFinite(date) ? new Date(date).toISOString() : "",
    };
}

function entry(item, view, locale) {
    if (!item || item.private === true || item.public === false) return null;
    if (view === "repos") {
        const stars = Number.isSafeInteger(item.stargazers_count) ? item.stargazers_count : 0;
        return row({
            repo: item.full_name, title: item.full_name, date: item.updated_at,
            description: [`★ ${stars.toLocaleString(locale)}`, text(item.language), text(item.description)].filter(Boolean).join(" · "),
        });
    }
    if (view === "issues") {
        const repo = text(item.repository_url).match(/^https:\/\/api\.github\.com\/repos\/(.+)$/)?.[1] ??
            text(item.html_url).match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:pull|issues)\//)?.[1];
        const pull = !!item.pull_request;
        return row({
            repo, title: item.title, number: item.number, pull, date: item.updated_at,
            description: `${pull ? "PR" : "Issue"} · ${text(item.state)} · ${repo} #${item.number}`,
        });
    }
    const event = text(item.type).replace(/Event$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
    const target = item.payload?.pull_request ?? item.payload?.issue;
    return row({
        repo: item.repo?.name, title: item.repo?.name, date: item.created_at,
        number: target?.number ?? item.payload?.number, pull: !!(item.payload?.pull_request || target?.pull_request),
        description: [event, text(item.payload?.action), text(target?.title)].filter(Boolean).join(" · "),
    });
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    let user = username(saved?.user);
    let cache = {};
    for (const key of views.keys()) {
        const data = saved?.cache?.[key];
        if (user && Array.isArray(data?.rows) && Number.isFinite(data.time) && Number.isFinite(new Date(data.time).getTime())) {
            cache[key] = { time: data.time, rows: data.rows.slice(0, 10).map(row).filter(Boolean) };
        }
    }

    const temporary = new Set();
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
            .profile { display: grid; gap: 8px; margin: 0; }
            @container (max-width: 265px) {
                .reader button svg { display: none; }
                .reader select { padding-inline: 6px; }
            }
            .username { position: relative; }
            .username span { position: absolute; top: 50%; transform: translateY(-50%); inset-inline-start: 11px; color: var(--accent); font-weight: 600; }
            .username input { padding-inline-start: 31px; }
            .username input[aria-invalid=true] { border-color: currentColor; border-style: dashed; }
            .reader .intro { padding-block: 10px; }
            .reader .intro svg { width: 74px; }
            .results article { position: relative; padding-block: 9px 11px; padding-inline-start: 24px; }
            .results article::before {
                content: ""; position: absolute; inset-inline-start: 5px; top: 16px; width: 7px; height: 7px;
                background: var(--surface); border: 2px solid var(--accent); border-radius: 50%;
            }
            .results article:not(:last-child)::after {
                content: ""; position: absolute; inset-inline-start: 10px; top: 27px; bottom: -16px;
                width: 1px; background: var(--rule);
            }
            .results a { display: block; font-weight: 600; line-height: 1.35; padding-block: 3px; }
            .results .meta { font-size: .8125rem; }
            .results time { display: inline-block; font-size: .75rem; margin-block-start: 4px; padding: 2px 7px; border-radius: 7px; background: var(--tint); }
            @container (min-width: 404px) {
                .profile { grid-template-columns: 1fr 1.4fr; }
                .results article { display: grid; grid-template-columns: 1fr auto; column-gap: 12px; align-items: start; }
                .results .meta { grid-column: 1; }
                .results time { grid-column: 2; grid-row: 1; }
            }
        </style>
        <div class="reader">
            <form class="profile" novalidate>
                <label class="username" dir="ltr">
                    <span aria-hidden="true">@</span>
                    <input type="text" placeholder="GitHub username" aria-label="GitHub username"
                           aria-describedby="destination" autocomplete="off" autocapitalize="none" spellcheck="false">
                </label>
                <div class="actions">
                    <select aria-label="GitHub view"></select>
                    <button type="submit">
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                             fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>
                        </svg>
                        <span></span>
                    </button>
                </div>
            </form>
            <div class="source"><span id="destination" dir="auto"></span><time aria-live="polite"></time></div>
            <div class="notice" role="status"></div>
            <div class="intro">
                <svg aria-hidden="true" viewBox="0 0 88 48" fill="none" stroke="currentColor"
                     stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">
                    <rect x="22" y="3" width="44" height="42" rx="16" fill="currentColor" opacity=".08" stroke="none"/>
                    <path d="M34 17v14m20-14v2c0 10-20 2-20 12M10 22h8m-4-4v8m57 4h5m-2.5-2.5v5"/>
                    <g fill="var(--surface)">
                        <circle cx="34" cy="12" r="5"/><circle cx="54" cy="12" r="5"/><circle cx="34" cy="36" r="5"/>
                    </g>
                </svg>
                <strong></strong><span></span>
            </div>
            <div class="results"></div>
        </div>`;

    const login = root.querySelector("input");
    login.value = user;
    const view = root.querySelector("select");
    for (const [key, name] of views) view.add(new Option(key === "issues" ? "Issues & PRs" : name, key));
    view.value = views.has(saved?.view) ? saved.view : "activity";
    const load = root.querySelector("button");
    const destination = root.querySelector("#destination");
    const stamp = root.querySelector("time");
    const message = root.querySelector(".notice");
    const intro = root.querySelector(".intro");
    const output = root.querySelector(".results");

    function render() {
        const account = username(login.value);
        const current = account && account === user && cache[view.value];
        view.title = views.get(view.value);
        const invalid = !!login.value && !account;
        login.setAttribute("aria-invalid", String(invalid));
        load.disabled = !account;
        load.querySelector("span").textContent = current ? "Refresh" : "Load";
        destination.textContent = invalid ? "Use up to 39 letters, numbers or single hyphens between them." :
            current ? "api.github.com" : "Sends the username to api.github.com.";
        output.replaceChildren();
        intro.hidden = !!current?.rows?.length;
        if (!intro.hidden) {
            intro.querySelector("strong").textContent = current ? "No public results" :
                account ? views.get(view.value) : "Explore public work";
            intro.querySelector("span").textContent = current ? "Try another view or username." :
                account ? "Load up to 10 public results and save them on this device." :
                    "Enter a username and choose a view. No sign-in needed.";
        }
        stamp.hidden = !current;
        if (!current) return;
        const fetched = new Date(current.time);
        stamp.dateTime = fetched.toISOString();
        stamp.title = fetched.toLocaleString(locale);
        stamp.textContent = `${temporary.has(view.value) ? "This tab" : "Cached"} · ${fetched.toLocaleString(locale, {
            dateStyle: "short", timeStyle: "short",
        })}`;
        for (const item of current.rows) {
            const entry = document.createElement("article");
            const link = document.createElement("a");
            const path = item.number ? `/${item.pull ? "pull" : "issues"}/${item.number}` : "";
            link.href = `https://github.com/${item.repo}${path}`;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = item.title;
            link.dir = "auto";
            entry.append(link);
            if (item.description) {
                const details = document.createElement("div");
                details.className = "meta";
                details.dir = "auto";
                details.textContent = item.description;
                entry.append(details);
            }
            if (item.date) {
                const date = document.createElement("time");
                date.dateTime = item.date;
                date.title = new Date(item.date).toLocaleString(locale);
                date.textContent = new Date(item.date).toLocaleDateString(locale, { dateStyle: "medium" });
                entry.append(date);
            }
            output.append(entry);
        }
    }

    function changeSelection() {
        message.textContent = "";
        render();
    }

    login.addEventListener("input", changeSelection, { signal });
    view.addEventListener("change", changeSelection, { signal });
    root.querySelector("form").addEventListener("submit", async event => {
        event.preventDefault();
        const account = username(login.value), key = view.value;
        if (!account || !views.has(key) || login.disabled) return;
        load.focus({ preventScroll: true });
        login.disabled = view.disabled = true;
        load.setAttribute("aria-disabled", "true");
        load.setAttribute("aria-busy", "true");
        message.textContent = "Loading from GitHub…";
        const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
        try {
            const response = await fetch(endpoint(account, key), {
                credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store", signal: request,
            });
            request.throwIfAborted();
            if (!response.ok) {
                if ([403, 429].includes(response.status)) message.textContent = "GitHub denied or rate-limited this request. Try again later.";
                else if ([404, 422].includes(response.status)) message.textContent = "Check the GitHub username and try again.";
                else message.textContent = `GitHub returned HTTP ${response.status}. Try again later.`;
                return;
            }
            const data = await response.json();
            request.throwIfAborted();
            const items = key === "issues" ? data?.items : data;
            const rows = Array.isArray(items) && items.slice(0, 10).map(item => entry(item, key, locale)).filter(Boolean);
            if (!rows || (items.length && !rows.length)) {
                message.textContent = "GitHub returned an unrecognized response.";
                return;
            }
            if (account !== user) {
                cache = {};
                temporary.clear();
            }
            user = account;
            cache[key] = { time: Date.now(), rows };
            if (write({ user, view: key, cache })) temporary.clear();
            else temporary.add(key);
            message.textContent = temporary.has(key) ? "Results available for this tab only. Saving failed." : "";
        } catch (error) {
            if (signal.aborted) return;
            if (request.aborted) message.textContent = "GitHub timed out. Try again.";
            else if (error instanceof SyntaxError) message.textContent = "GitHub returned invalid JSON.";
            else message.textContent = "Cannot reach api.github.com. Check your connection or CORS access.";
        } finally {
            if (!signal.aborted) {
                login.disabled = view.disabled = false;
                load.removeAttribute("aria-disabled");
                load.removeAttribute("aria-busy");
                render();
            }
        }
    }, { signal });
    render();
}
