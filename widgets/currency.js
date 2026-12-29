/*
 * Material You New Tab
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

const codes = Intl.supportedValuesOf?.("currency") ??
    ["AUD", "BRL", "CAD", "CHF", "CNY", "EUR", "GBP", "INR", "JPY", "KRW", "MXN", "NZD", "USD"];

function validRate(data, base, quote) {
    return data?.base === base && data.quote === quote && base !== quote &&
        Number.isFinite(data.rate) && data.rate > 0 && Number.isFinite(1 / data.rate) &&
        typeof data.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.date) &&
        Number.isFinite(Date.parse(data.date)) && new Date(data.date).toISOString().startsWith(data.date);
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;
    const saved = read();
    let cached = codes.includes(saved?.base) && codes.includes(saved?.quote) &&
        validRate(saved, saved.base, saved.quote) ? saved : null;

    let temporary = false;
    root.innerHTML = `
        <style>
            .exchange {
                --tint: var(--soft, color-mix(in srgb, var(--accent) 11%, var(--surface)));
                --rule: var(--line, color-mix(in srgb, var(--ink) 20%, transparent));
                container-type: inline-size; display: grid; gap: 8px; color: var(--ink);
                min-height: min(100%, 300px); grid-template-rows: auto auto 1fr auto;
                font: inherit; font-size: .875rem; line-height: 1.35; overflow-wrap: anywhere;
                font-variant-numeric: tabular-nums;
            }
            .exchange * { box-sizing: border-box; min-width: 0; }
            .exchange [hidden], .notice:empty { display: none; }
            .guide span, .source span, .notice { unicode-bidi: plaintext; }
            .pair, .amount, .rate-actions { display: flex; align-items: center; gap: 7px; }
            .exchange :is(select, input, button) {
                font: inherit; font-weight: 600; color: inherit; min-height: 38px; padding: 6px 9px;
                background: var(--surface); border: 1px solid var(--rule); border-radius: 13px;
            }
            .exchange select { flex: 1 1 0; cursor: pointer; }
            .exchange button {
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
                border: 0; border-radius: 22px; padding-inline: 13px; cursor: pointer;
                background: color-mix(in srgb, var(--accent) 19%, var(--surface));
            }
            .exchange .swap { padding: 0; width: 38px; color: var(--accent); background: var(--tint); }
            .exchange button:enabled:hover { background: color-mix(in srgb, var(--accent) 29%, var(--surface)); }
            .exchange :is(:disabled, [aria-disabled=true]) { cursor: default; opacity: .6; }
            .exchange :focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }
            .amount { padding-inline-start: 10px; border: 1px solid var(--rule); border-radius: 13px; }
            .amount input { flex: 1; text-align: end; font-size: 1rem; border: 0; min-height: 36px; }
            .quote {
                display: grid; gap: 2px; align-content: center; padding: 9px 12px; min-height: 64px;
                background: var(--tint); border-radius: 18px; font-size: .8125rem;
            }
            .exchange output { font-size: clamp(1.2rem, 12cqi, 2rem); line-height: 1.15; font-weight: 650; }
            .exchange output.problem { font-size: .875rem; }
            .guide { display: flex; gap: 9px; align-items: center; }
            .guide svg { flex: none; color: var(--accent); }
            .source { flex: 1; font-size: .75rem; }
            .source bdi { display: block; font-weight: 600; }
            @container (min-width: 206px) {
                .rate-actions { flex-wrap: wrap; }
                .rate-actions .source { flex: 100 1 106px; }
                .rate-actions button { flex: 1 0 auto; }
            }
            .notice { border-inline-start: 3px solid var(--accent); padding-inline-start: 9px; font-size: .8125rem; }
            @container (max-width: 205px) {
                .exchange select { padding-inline: 4px; }
                .exchange button { padding-inline: 8px; }
                .rate-actions { flex-direction: column; align-items: stretch; }
                .guide svg { display: none; }
            }
            @container (min-width: 380px) {
                .exchange .quote { grid-template-columns: 1.2fr 1fr; align-items: center; gap: 10px; }
                .quote .details { text-align: end; }
                .quote .guide { grid-column: 1 / -1; }
            }
        </style>
        <div class="exchange">
            <div class="pair">
                <select aria-label="From currency"></select>
                <button type="button" class="swap" aria-label="Swap currencies" title="Swap currencies">
                    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
                         stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 8h17l-4-4M21 16H4l4 4"/>
                    </svg>
                </button>
                <select aria-label="To currency"></select>
            </div>
            <label class="amount"><span>Amount</span>
                <input type="number" inputmode="decimal" min="0" step="any" value="1" required aria-label="Amount">
            </label>
            <div class="quote">
                <div class="guide">
                    <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40"
                         stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none">
                        <circle cx="15" cy="15" r="11" fill="currentColor" fill-opacity=".16"/>
                        <path d="M26 14a11 11 0 1 1-12 12M15 9v12m3-10h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-4M26 25h5m-5 4h5"/>
                    </svg>
                    <span>Load a rate to convert. Your amount stays on this device.</span>
                </div>
                <output dir="auto" aria-label="Conversion result"></output>
                <span class="details" dir="auto"></span>
            </div>
            <div class="rate-actions">
                <div class="source"><bdi>api.frankfurter.dev</bdi><span></span></div>
                <button type="button" class="load">
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
                         fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>
                    </svg>
                    <span></span>
                </button>
            </div>
            <div class="notice" role="status"></div>
        </div>`;

    const [from, to] = root.querySelectorAll("select");
    for (const code of codes) {
        from.add(new Option(code, code));
        to.add(new Option(code, code));
    }
    from.value = cached?.base ?? "USD";
    to.value = cached?.quote ?? "EUR";
    const swap = root.querySelector(".swap");
    const amount = root.querySelector("input");
    const result = root.querySelector("output");
    const guide = root.querySelector(".guide");
    const details = root.querySelector(".details");
    const source = root.querySelector(".source span");
    const load = root.querySelector(".load");
    const label = load.querySelector("span");
    const message = root.querySelector(".notice");
    let rate, formatter;

    function convert() {
        if (!rate) {
            amount.removeAttribute("aria-invalid");
            result.textContent = "";
            return;
        }
        const total = amount.valueAsNumber * rate;
        const valid = Number.isFinite(total) && amount.validity.valid;
        result.classList.toggle("problem", !valid);
        amount.setAttribute("aria-invalid", String(!valid));
        result.textContent = valid ? formatter.format(total) : "Enter an amount of zero or more.";
    }

    function render() {
        const base = from.value, quote = to.value;
        const same = base === quote;
        rate = same ? 1 : validRate(cached, base, quote) ? cached.rate :
            validRate(cached, quote, base) ? 1 / cached.rate : null;
        label.textContent = rate && !same ? "Refresh" : "Load rate";
        load.setAttribute("aria-label", rate && !same ? "Refresh rate" : "Load rate");
        load.disabled = same;
        guide.hidden = !!rate;
        source.textContent = same ? "No request needed" : "Sends codes only";
        details.textContent = "";
        details.hidden = result.hidden = !rate;
        formatter = new Intl.NumberFormat(locale, { style: "currency", currency: quote, currencyDisplay: "code" });
        convert();
        if (!rate) return;
        if (same) {
            details.textContent = "Same currency · 1 to 1";
            return;
        }
        const day = document.createElement("time");
        day.dateTime = cached.date;
        day.title = "Rate date · " + new Date(cached.date).toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "long" });
        day.textContent = new Date(cached.date).toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "short" });
        source.replaceChildren(temporary ? "This tab · " : "Cached · ", day);
        details.textContent = `1 ${base} = ${rate.toLocaleString(locale, { maximumSignificantDigits: 7 })} ${quote}`;
    }

    function changePair() {
        message.textContent = "";
        render();
    }

    from.addEventListener("change", changePair, { signal });
    to.addEventListener("change", changePair, { signal });
    swap.addEventListener("click", () => {
        [from.value, to.value] = [to.value, from.value];
        changePair();
    }, { signal });
    amount.addEventListener("input", convert, { signal });
    load.addEventListener("click", async () => {
        const base = from.value, quote = to.value;
        if (base === quote || from.disabled) return;
        from.disabled = to.disabled = swap.disabled = true;
        load.setAttribute("aria-disabled", "true");
        load.setAttribute("aria-busy", "true");
        message.textContent = "Loading rate…";
        const request = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
        try {
            const response = await fetch(`https://api.frankfurter.dev/v2/rate/${base}/${quote}`, {
                credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", cache: "no-store", signal: request,
            });
            request.throwIfAborted();
            if (!response.ok) {
                message.textContent = `Rate unavailable (HTTP ${response.status}). Try another pair or refresh later.`;
                return;
            }
            const data = await response.json();
            request.throwIfAborted();
            if (!validRate(data, base, quote)) {
                message.textContent = "Frankfurter returned an invalid rate for this pair.";
                return;
            }
            cached = { base, quote, rate: data.rate, date: data.date };
            temporary = !write(cached);
            message.textContent = temporary ? "Rate available for this tab only. Saving failed." : "";
        } catch (error) {
            if (signal.aborted) return;
            if (request.aborted) message.textContent = "The rate request timed out. Try again.";
            else if (error instanceof SyntaxError) message.textContent = "Frankfurter returned invalid JSON.";
            else message.textContent = "Cannot reach Frankfurter. Check your connection or CORS access.";
        } finally {
            if (!signal.aborted) {
                from.disabled = to.disabled = swap.disabled = false;
                load.removeAttribute("aria-disabled");
                load.removeAttribute("aria-busy");
                render();
            }
        }
    }, { signal });
    render();
}
