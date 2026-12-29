// In Firefox, extension data permissions and access to WebExtension APIs
// are separate. Check the former before any automatic provider request.
(() => {
    const api = globalThis.browser;
    const declared = api?.runtime?.getManifest?.()?.browser_specific_settings?.gecko?.data_collection_permissions;
    // Older Firefox builds can omit unrecognized manifest properties.
    // Keep the transfer gates closed there, including before getAll resolves.
    if (location.protocol !== "moz-extension:" && !declared?.optional?.length) return;
    const permissions = api?.permissions;
    const grants = new Set();
    const rows = new Map();
    let supported = false;
    let checked = false;
    let generation = 0;
    let pane;
    const choices = [
        ["locationInfo","Local weather","WeatherAPI uses your key for forecasts and city suggestions. Open-Meteo requires separate permission. Your provider receives a city or location from GPS or IPinfo."],
        ["searchTerms","Search suggestions","Send text as you type to your selected suggestion service and any enabled proxy. Turning this off keeps ordinary search available."],
        ["browsingActivity","Online icons","Send domains from shortcuts, bookmarks and top sites to Google for icons, or load custom icons from their hosts. Local icons and initials remain available."]
    ];
    const allowed = name => grants.has(name);
    function node(tag, text) {
        const el = document.createElement(tag);
        if (text) el.textContent = text;
        return el;
    }
    function refreshUI() {
        for (const [name,button] of rows) {
            button.disabled = !supported;
            button.setAttribute("aria-pressed", String(allowed(name)));
            button.textContent = allowed(name) ? "On" : "Off";
        }
        const tip = document.getElementById("firefoxDataTip");
        if (tip) tip.textContent = !checked ? "Checking permissions…" : supported ?
            "These choices allow data transfers. Enable or hide individual features in Settings." :
            "Online features that need these permissions are off. Check Firefox permissions or update your browser.";
        const message = document.getElementById("weatherConsent");
        if (message) message.hidden = !checked || allowed("locationInfo");
    }
    function setGranted(list) {
        const before = new Set(grants);
        grants.clear();
        for (const key of list) if (declared?.optional?.includes(key)) grants.add(key);
        refreshUI();
        for (const [key] of choices) {
            if (before.has(key) !== grants.has(key)) {
                window.dispatchEvent(new CustomEvent("mynt-data-choice", {detail:key}));
            }
        }
    }
    async function sync() {
        const token = ++generation;
        try {
            const result = await permissions.getAll();
            if (generation !== token) return;
            checked = true;
            supported = !!declared?.optional?.length && Array.isArray(result?.data_collection);
            setGranted(supported ? result.data_collection : []);
        } catch {
            if (generation === token) {
                checked = true;
                supported = false;
                setGranted([]);
            }
        }
    }
    function show() {
        if (!pane) {
            pane = node("dialog");
            pane.id = "firefoxDataChoices";
            pane.className = "board-ui";
            pane.setAttribute("aria-labelledby","firefoxDataTitle");
            const title = node("h2","Online features");
            title.id = "firefoxDataTitle";
            const tip = node("p");
            tip.id = "firefoxDataTip";
            const status = node("p");
            status.role = "status";
            pane.append(title,tip);
            for (const [key,name,info] of choices) {
                const row = node("section");
                const label = node("strong",name);
                const description = node("p",info);
                description.id = "consent-" + key;
                const toggle = node("button");
                toggle.setAttribute("aria-label",name);
                toggle.setAttribute("aria-describedby",description.id);
                toggle.onclick = async () => {
                    const wasGranted = allowed(key);
                    toggle.disabled = true;
                    status.textContent = "";
                    try {
                        const query = {data_collection:[key]};
                        if (wasGranted) await permissions.remove(query);
                        else await permissions.request(query);
                        await sync();
                        if (wasGranted === allowed(key)) status.textContent = "Firefox left this permission unchanged.";
                    } catch {
                        status.textContent = "Could not update this permission in Firefox.";
                        await sync();
                    } finally {
                        toggle.disabled = !supported;
                    }
                };
                rows.set(key,toggle);
                row.append(label,toggle,description);
                pane.append(row);
            }
            const done = node("button",getTranslation("menuCloseText","Close"));
            done.className = "board-primary";
            done.onclick = () => pane.close();
            pane.append(status,done);
            document.body.append(pane);
        }
        refreshUI();
        if (!pane.open) pane.showModal();
    }
    window.myntDataChoices = Object.freeze({allowed,show});
    permissions?.onAdded?.addListener(sync);
    permissions?.onRemoved?.addListener(event => {
        if (Array.isArray(event?.data_collection)) {
            ++generation;
            setGranted([...grants].filter(value => !event.data_collection.includes(value)));
        } else sync();
    });
    document.addEventListener("visibilitychange",() => {
        if (!document.hidden) sync();
    });
    document.addEventListener("DOMContentLoaded",() => {
        const open = node("button","Online features");
        open.id = "onlineFeatures";
        open.setAttribute("aria-haspopup","dialog");
        open.onclick = show;
        document.getElementById("overviewPage").prepend(open);
        const weather = node("button",getTranslation("enableOnlineWeather"));
        weather.id = "weatherConsent";
        weather.setAttribute("aria-haspopup", "dialog");
        weather.onclick = show;
        document.querySelector("#hideWeather .lrectangle").append(weather);
        refreshUI();
    });
    sync();
})();
