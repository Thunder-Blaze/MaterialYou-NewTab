// Skylight · GPL-3.0
// The classic weather controller owns location, consent, requests and caching.
import {illustration} from "../dashboard/weather-art.js";

const styles = `
    .forecast {
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        --sky: color-mix(in srgb, var(--accent) 78%, var(--ink));
        --sun: #ffb629;
        --water: color-mix(in srgb, #3284ed 70%, var(--ink));
        --cloud: color-mix(in srgb, var(--accent) 62%, #afdcff);
        container: forecast / size;
        display: flex;
        flex-direction: column;
        gap: .32rem;
        height: 100%;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
    }
    .forecast > * { flex: none; }
    .forecast .current {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        column-gap: .45rem;
        flex: 1 0 auto;
    }
    .forecast .current svg { width: min(40cqi, 36cqb, 10rem); }
    .forecast .location {
        font-size: .9em;
        opacity: .85;
        line-height: 1.25;
    }
    .forecast .temp {
        display: block;
        font-size: clamp(1.9rem, min(22cqi, 20cqb), 5rem);
        font-weight: 600;
        line-height: 1.06;
        letter-spacing: -.055em;
    }
    .forecast .temp span { font-size: .53em; vertical-align: super; letter-spacing: -.025em; }
    .forecast .temp.long { font-size: clamp(1.6rem, min(16cqi, 19cqb), 4rem); }
    .forecast .conditions { font-size: .92em; line-height: 1.25; margin-block-start: .14rem; }
    .forecast .details, .forecast .hourly-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: .18rem .34rem;
        line-height: 1.3;
    }
    .forecast .details small {
        display: inline-flex;
        gap: .21rem;
        align-items: center;
        opacity: 1;
        font-size: clamp(.69rem, 4.9cqi, .84rem);
    }
    .forecast .details svg { width: 1.6em; color: var(--sky); }
    .forecast .hourly-head {
        padding-block-start: .48rem;
        border-block-start: 1px solid var(--line, color-mix(in srgb, var(--ink) 16%, transparent));
    }
    .forecast .hourly-head strong { font-size: .91em; }
    .forecast .hourly-head small { font-size: .8em; }
    .forecast .hours {
        display: flex;
        gap: .35rem;
        overflow-x: auto;
        overscroll-behavior-inline: contain;
        scroll-snap-type: x proximity;
        scrollbar-width: thin;
        scrollbar-color: color-mix(in srgb, var(--ink) 36%, transparent) transparent;
        border-radius: 1rem;
    }
    .forecast .hour {
        flex: 1 0 auto;
        min-width: min(100%, 4.6rem);
        max-width: min(100%, 12rem);
        display: flex;
        align-items: center;
        flex-direction: column;
        text-align: center;
        line-height: 1.25;
        background: var(--tint);
        border-radius: 1rem;
        padding: .35rem .34rem;
        gap: .13rem;
        scroll-snap-align: start;
    }
    .forecast .hour time, .forecast .hour small { font-size: .79em; }
    .forecast .hour strong { display: flex; align-items: center; gap: .13rem; font-size: .95em; }
    .forecast .hour svg { width: 1.85rem; }
    .forecast .hour .rain { margin-block-start: auto; }
    .forecast .empty {
        text-align: center;
        text-wrap: balance;
        margin: auto;
        display: grid;
        justify-items: center;
        gap: .38rem;
    }
    .forecast .empty svg { width: min(50cqi, 38cqb, 9rem); }
    .forecast .empty strong { font-size: 1.15em; }
    .forecast .empty small { max-width: 30ch; font-size: .93em; }
    .forecast .no-hours {
        border-radius: 1rem;
        padding: .85rem .6rem;
        text-align: center;
        background: var(--tint);
        opacity: 1;
    }
    .forecast .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    @container forecast (min-height: 19rem) {
        .forecast .hour { gap: .28rem; padding-block: .7rem; }
        .forecast .hour strong { flex-direction: column; font-size: 1.05em; }
        .forecast .hour svg { width: 2.46rem; }
    }
    @container forecast (min-width: 23rem) {
        .forecast .current { display: flex; justify-content: space-evenly; }
        .forecast .details { justify-content: space-evenly; }
        .forecast .hour { min-width: 5rem; }
    }
    @media (forced-colors: active) {
        .forecast .hour { border: 1px solid CanvasText; }
        .forecast .art { forced-color-adjust: none; }
    }
`;

function horizon(rising) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", "M2 18 H22 M6 18 A6 6 0 0 1 18 18 M3 10 L5 12 M21 10 L19 12 M12 2 V9 " +
        (rising ? "M8 6 L12 2 L16 6" : "M8 5 L12 9 L16 5"));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    svg.append(path);
    return svg;
}

export function mount({ root, signal, locale }) {
    if (signal.aborted) return;
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    const percent = new Intl.NumberFormat(locale, { style: "percent" });
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "forecast";
    root.replaceChildren(panel, style);
    let timer;

    function text(parent, value, className = "", tag = "div") {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = value;
        parent.append(node);
        return node;
    }

    function render() {
        clearTimeout(timer);
        const previous = panel.querySelector(".hours");
        const focused = previous?.matches(":focus");
        const scroll = previous?.scrollLeft;
        panel.replaceChildren();
        const snapshot = window.getMyntWeather?.();
        const data = snapshot?.data;
        if (!data?.current) {
            const status = {
                disabled: ["Weather is off.", "Enable it in Weather settings."],
                permission: ["Weather is private.", "Allow location sharing to see the forecast."],
                loading: ["Loading weather…"],
                setup: [snapshot?.message],
                unavailable: ["Weather is unavailable.", snapshot?.reason ? snapshot.message : "Check your connection or weather settings."]
            };
            const [title, help] = status[snapshot?.status] ?? status.unavailable;
            const empty = text(panel, "", "empty");
            empty.setAttribute("role", "status");
            empty.append(illustration(snapshot?.status === "loading" ? "Partly cloudy" : "Mist"));
            text(empty, title, "", "strong");
            if (help) text(empty, help, "", "small");
            if (snapshot?.action) {
                const button = document.createElement("button");
                button.textContent = snapshot.action;
                button.onclick = () => window.dispatchEvent(new Event("mynt-weather-recover"));
                empty.append(button);
            }
            if (snapshot?.status === "permission") {
                const button = document.createElement("button");
                button.textContent = "Online features";
                button.onclick = () => window.myntDataChoices?.show();
                empty.append(button);
            }
            return;
        }

        const { current, location } = data;
        const today = data.forecast?.forecastday?.[0];
        const unit = snapshot.fahrenheit ? "°F" : "°C";
        const temperature = item => snapshot.fahrenheit ? item.temp_f : item.temp_c;
        let clock;
        if (location?.tz_id) {
            try {
                clock = new Intl.DateTimeFormat(locale, { timeZone: location.tz_id, hour: "numeric", minute: "2-digit" });
            } catch {
                // If this browser lacks the zone, use the provider's local time string.
            }
        }
        function localTime(epoch, local) {
            if (clock && Number.isFinite(epoch) && Math.abs(epoch) < 8640000000000) return clock.format(epoch * 1000);
            return local?.match?.(/\b\d{1,2}:\d{2}\b/)?.[0];
        }

        const main = text(panel, "", "current");
        const info = text(main, "");
        if (!snapshot.hideLocation && location?.name) text(info, location.name, "location").dir = "auto";
        const value = temperature(current);
        const temp = text(info, Number.isFinite(value) ? number.format(value) : "—", "temp", "strong");
        temp.dir = "ltr";
        if (Number.isFinite(value)) {
            temp.classList.toggle("long", Math.round(value) >= 100 || Math.round(value) <= -10);
            text(temp, unit, "", "span");
        }
        text(info, current.condition?.text || "Current weather", "conditions").dir = "auto";
        main.append(illustration(current.condition));

        const details = text(panel, "", "details");
        const air = current.air_quality;
        const epa = air?.["us-epa-index"];
        if (Number.isFinite(air?.aqi) && air.aqi >= 0) {
            text(details, "AQI " + number.format(air.aqi), "", "small");
        } else if (Number.isInteger(epa) && epa >= 1 && epa <= 6) {
            const label = text(details, "", "", "small");
            const value = text(label, "", "", "span");
            text(value, "US ", "visually-hidden", "span");
            value.append("EPA ");
            text(value, "air quality index ", "visually-hidden", "span");
            value.append(number.format(epa) + "/" + number.format(6));
            label.title = value.textContent;
        }
        for (const [key, label] of [["sunrise", "Sunrise"], ["sunset", "Sunset"]]) {
            const time = today?.astro?.[key];
            if (!time) continue;
            const item = text(details, "", "", "small");
            item.title = label + " " + time;
            item.append(horizon(key === "sunrise"));
            text(item, label + " ", "visually-hidden", "span");
            text(item, time, "", "span").dir = "auto";
        }
        if (snapshot.meteo) {
            const credit = text(details, "Open-Meteo ↗", "", "a");
            credit.href = "https://open-meteo.com/";
            credit.target = "_blank";
            credit.rel = "noopener noreferrer";
        }
        if (!details.childElementCount) details.remove();

        // Compare instants, never the device's hour or the position in the
        // provider array. Do not invent tomorrow's hours at the end of the day.
        const now = Date.now();
        const hours = Array.isArray(today?.hour) ? today.hour.filter(hour =>
            Number.isSafeInteger(hour?.time_epoch) && hour.time_epoch < 8640000000000 &&
            (hour.time_epoch + 3600) * 1000 > now &&
            localTime(hour.time_epoch, hour.time)
        ).slice(0, 6) : [];
        const updated = localTime(current.last_updated_epoch, current.last_updated);
        const note = [navigator.onLine === false && "Offline", updated && "Updated " + updated].filter(Boolean);
        if (hours.length || note.length) {
            const header = text(panel, "", "hourly-head");
            if (hours.length) text(header, "Hourly forecast", "", "strong");
            if (note.length) text(header, note.join(" · "), "muted", "small").dir = "auto";
        }
        if (hours.length) {
            const grid = text(panel, "", "hours");
            grid.setAttribute("role", "region");
            grid.setAttribute("aria-label", "Hourly forecast");
            grid.tabIndex = 0;
            for (const hour of hours) {
                const block = text(grid, "", "hour");
                const label = text(block, localTime(hour.time_epoch, hour.time), "", "time");
                label.dateTime = new Date(hour.time_epoch * 1000).toISOString();
                const value = temperature(hour);
                const temp = text(block, "", "", "strong");
                temp.dir = "ltr";
                if (hour.condition) temp.append(illustration(hour.condition));
                temp.append(Number.isFinite(value) ? number.format(value) + unit : "—");
                const labelText = typeof hour.condition === "string" ? hour.condition : hour.condition?.text;
                if (labelText) text(block, labelText, "", "small").dir = "auto";
                const rain = hour.chance_of_rain;
                if (Number.isFinite(rain) && rain >= 0 && rain <= 100) {
                    text(block, "Rain " + percent.format(rain / 100), "rain", "small").dir = "auto";
                }
            }
            if (scroll) grid.scrollLeft = scroll;
            if (focused) grid.focus({ preventScroll: true });
            if (!document.hidden && !signal.aborted) {
                timer = setTimeout(render, Math.min((hours[0].time_epoch + 3600) * 1000 - now, 3600000));
            }
        } else {
            text(panel, "No more hourly data available.", "no-hours", "small");
        }
    }

    panel.addEventListener("keydown", event => {
        if (!event.target.matches(".hours") || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const strip = event.target;
        const direction = getComputedStyle(strip).direction === "rtl" ? -1 : 1;
        strip.scrollLeft = event.key === "Home" ? 0 : direction * strip.scrollWidth;
    }, { signal });
    window.addEventListener("mynt-weather-update", render, { signal });
    window.addEventListener("online", render, { signal });
    window.addEventListener("offline", render, { signal });
    document.addEventListener("visibilitychange", render, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    render();
}
