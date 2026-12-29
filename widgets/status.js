/*
 * Material You New Tab
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const services = new Map([
    ["https://www.githubstatus.com", "GitHub"],
    ["https://www.cloudflarestatus.com", "Cloudflare"],
    ["https://discordstatus.com", "Discord"],
]);
const summaryPath = "/api/v2/summary.json";

// Only public HTTPS Statuspage origins. Never send a query string, credentials or an arbitrary path.
function originFor(value) {
    if (typeof value !== "string" || value.length > 512 || !/^https:\/\//i.test(value.trim())) return "";
    try {
        const url = new URL(value);
        if (url.username || url.password || url.port || url.search || url.hash ||
            !["/", summaryPath].includes(url.pathname) ||
            !/^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) || /\.(localhost|local)$/i.test(url.hostname)) return "";
        return url.origin;
    } catch {
        return "";
    }
}

function text(value) {
    return typeof value === "string" ? value.trim().slice(0, 180) : "";
}

function summary(data) {
    const description = text(data?.status?.description);
    if (!description) return null;
    const incidents = Array.isArray(data.incidents) ? data.incidents
        .filter(item => item?.status !== "resolved" && text(item?.name)).slice(0, 5)
        .map(item => ({ name: text(item.name), status: text(item.status) })) : [];
    const components = Array.isArray(data.components) ? data.components
        .filter(item => text(item?.name) && text(item.status) && item.status !== "operational").slice(0, 8)
        .map(item => ({ name: text(item.name), status: text(item.status) })) : [];
    return { status: { description, indicator: text(data.status.indicator) }, incidents, components };
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    const origin = originFor(saved?.origin);
    const data = origin && summary(saved.data);
    let cached = data && Number.isFinite(saved.time) && Number.isFinite(new Date(saved.time).getTime())
        ? { origin, data, time: saved.time } : null;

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
            .check { display: grid; gap: 8px; margin: 0; }
            .check input[aria-invalid=true] { border-style: dashed; border-color: currentColor; }
            .reader .intro { padding-block: 10px; }
            .overview {
                display: flex; align-items: center; gap: 10px; padding: 12px;
                background: var(--tint); border-radius: 18px; font-size: 1rem; line-height: 1.25;
            }
            .overview svg { flex: none; color: var(--accent); }
            .overview[data-state=attention] svg { color: color-mix(in srgb, #df6b20 65%, var(--ink)); }
            .overview[data-state=healthy] svg { color: color-mix(in srgb, #169a72 65%, var(--ink)); }
            .report h4 { margin: 12px 0 4px; font-size: .8125rem; }
            .report ul { margin: 0; padding: 0; list-style: none; }
            .report li { border-block-start: 1px solid var(--rule); padding-block: 7px; }
            .report li span { font-size: .8125rem; }
            .reader .visit {
                display: inline-flex; align-items: center; gap: 6px; font-weight: 600;
                font-size: .8125rem; padding-block: 9px; text-decoration: underline; text-underline-offset: 3px;
            }
            @container (max-width: 248px) {
                .reader button svg { display: none; }
                .reader select { padding-inline: 5px; }
            }
            @container (min-width: 440px) {
                .report { display: grid; grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); column-gap: 16px; }
            }
        </style>
        <div class="reader">
            <form class="check" novalidate>
                <div class="actions">
                    <select aria-label="Service" aria-describedby="destination"></select>
                    <button type="submit">
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                             fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>
                        </svg>
                        <span></span>
                    </button>
                </div>
                <input type="url" dir="ltr" maxlength="512" autocomplete="off" autocapitalize="none" spellcheck="false"
                       aria-label="Public Statuspage URL" aria-describedby="destination" placeholder="https://status.example.com">
            </form>
            <div class="source"><bdi id="destination"></bdi><time aria-live="polite"></time></div>
            <div class="notice" role="status"></div>
            <div class="intro">
                <svg aria-hidden="true" viewBox="0 0 88 48" stroke="currentColor" fill="none"
                     stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">
                    <circle cx="44" cy="24" r="21" stroke="none" fill="currentColor" opacity=".1"/>
                    <circle cx="44" cy="24" r="16" fill="var(--surface)"/>
                    <path d="M9 25h22l5-5 6 13 6-20 5 12h26"/>
                    <circle cx="9" cy="25" r="3" fill="var(--surface)"/>
                    <circle cx="79" cy="25" r="3" fill="var(--surface)"/>
                </svg>
                <strong>Check on demand</strong>
                <span></span>
            </div>
            <div class="results" hidden>
                <div class="overview">
                    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 32 32" stroke="currentColor" fill="none"
                         stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">
                        <circle cx="16" cy="16" r="14" fill="currentColor" fill-opacity=".08"/>
                        <path/>
                    </svg>
                    <strong dir="auto"></strong>
                </div>
                <div class="report"></div>
                <a class="visit" target="_blank" rel="noopener noreferrer">
                    Open status page
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none"
                         stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 13 13 3M5 3h8v8"/>
                    </svg>
                </a>
            </div>
        </div>`;

    const service = root.querySelector("select");
    service.add(new Option("Choose a service", ""));
    for (const [url, name] of services) service.add(new Option(name, url));
    service.add(new Option("Other Statuspage", "custom"));
    service.value = services.has(origin) ? origin : origin ? "custom" : "";
    const custom = root.querySelector("input");
    custom.value = service.value === "custom" ? origin : "";
    const destination = root.querySelector("#destination");
    const load = root.querySelector("button");
    const message = root.querySelector(".notice");
    const stamp = root.querySelector("time");
    const intro = root.querySelector(".intro");
    const output = root.querySelector(".results");
    const overview = root.querySelector(".overview");
    const report = root.querySelector(".report");
    const page = root.querySelector(".visit");

    function selectedOrigin() {
        return service.value === "custom" ? originFor(custom.value) : services.has(service.value) ? service.value : "";
    }

    function renderGroup(name, items) {
        if (!items.length) return;
        const group = document.createElement("div");
        const heading = document.createElement("h4");
        heading.textContent = name;
        const list = document.createElement("ul");
        for (const item of items) {
            const line = document.createElement("li");
            const title = document.createElement("bdi");
            title.textContent = item.name;
            line.append(title);
            if (item.status) {
                const state = document.createElement("span");
                state.dir = "auto";
                state.textContent = item.status.replaceAll("_", " ");
                line.append(" · ", state);
            }
            list.append(line);
        }
        group.append(heading, list);
        report.append(group);
    }

    function render() {
        custom.hidden = service.value !== "custom";
        const url = selectedOrigin();
        const current = url === cached?.origin;
        custom.setAttribute("aria-invalid", String(!custom.hidden && !!custom.value && !url));
        destination.textContent = current ? new URL(url).host : url ? url + summaryPath : custom.hidden ?
            "Public Statuspage API" : "Enter a public HTTPS Statuspage URL without credentials or parameters.";
        destination.title = url ? url + summaryPath : "";
        load.disabled = !url;
        load.querySelector("span").textContent = current ? "Refresh" : "Load";
        load.setAttribute("aria-label", current ? "Refresh status" : "Load status");
        stamp.hidden = output.hidden = !current;
        intro.hidden = current;
        intro.querySelector("span").textContent = url ?
            "Load active incidents and affected components. Refresh whenever you need an update." :
            "Choose a service or enter a public Statuspage URL. No background checks.";
        report.replaceChildren();
        overview.querySelector("strong").textContent = "";
        page.removeAttribute("href");
        if (!current) return;
        const fetched = new Date(cached.time);
        stamp.dateTime = fetched.toISOString();
        stamp.title = fetched.toLocaleString(locale);
        stamp.textContent = `${temporary ? "This tab" : "Cached"} · ${fetched.toLocaleString(locale, {
            dateStyle: "short", timeStyle: "short",
        })}`;
        const { status, incidents, components } = cached.data;
        const affected = incidents.length || components.length || ["minor", "major", "critical"].includes(status.indicator);
        const state = affected ? "attention" : status.indicator === "none" ? "healthy" : "unknown";
        overview.dataset.state = state;
        overview.querySelector("path").setAttribute("d", {
            attention: "M16 9v9m0 5v.1", healthy: "m9 16 5 5 9-10", unknown: "M6 16h6l3-7 4 14 2-7h5",
        }[state]);
        overview.querySelector("strong").textContent = status.description;
        renderGroup("Active incidents", incidents);
        renderGroup("Affected components", components);
        page.href = url;
    }

    function changeService() {
        message.textContent = "";
        render();
    }

    service.addEventListener("change", changeService, { signal });
    custom.addEventListener("input", changeService, { signal });
    root.querySelector("form").addEventListener("submit", async event => {
        event.preventDefault();
        const url = selectedOrigin();
        if (!url || service.disabled) return;
        load.focus({ preventScroll: true });
        service.disabled = custom.disabled = true;
        load.setAttribute("aria-disabled", "true");
        load.setAttribute("aria-busy", "true");
        message.textContent = "Checking status…";
        const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
        try {
            const response = await fetch(url + summaryPath, {
                credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store", signal: request,
            });
            request.throwIfAborted();
            if (!response.ok) {
                message.textContent = `Status endpoint returned HTTP ${response.status}. Check the service address or retry later.`;
                return;
            }
            const result = summary(await response.json());
            request.throwIfAborted();
            if (!result) {
                message.textContent = "This service did not return a Statuspage summary.";
                return;
            }
            cached = { origin: url, data: result, time: Date.now() };
            temporary = !write(cached);
            message.textContent = temporary ? "Status available for this tab only. Saving failed." : "";
        } catch (error) {
            if (signal.aborted) return;
            if (request.aborted) message.textContent = "The status request timed out. Try again.";
            else if (error instanceof SyntaxError) message.textContent = "This address did not return Statuspage JSON.";
            else message.textContent = "Unable to check this service. It may be offline, redirecting or blocking cross-origin requests (CORS).";
        } finally {
            if (!signal.aborted) {
                service.disabled = custom.disabled = false;
                load.removeAttribute("aria-disabled");
                load.removeAttribute("aria-busy");
                render();
            }
        }
    }, { signal });
    render();
}
