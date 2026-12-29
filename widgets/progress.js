// Material You New Tab · GPL-3.0
const styles = `
    .calendar-progress {
        --mark: color-mix(in srgb, var(--accent) 76%, var(--ink));
        --tint: var(--soft, color-mix(in srgb, var(--accent) 12%, var(--surface)));
        container: calendar-progress / size;
        height: 100%;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
        grid-auto-rows: 1fr;
        font-variant-numeric: tabular-nums;
    }
    .calendar-progress .period {
        display: grid;
        grid-template-columns: 1fr 46%;
        align-items: center;
        gap: 5%;
        padding-block: .45rem;
    }
    .calendar-progress .period + .period {
        border-block-start: 1px solid var(--line, color-mix(in srgb, var(--ink) 14%, transparent));
    }
    .calendar-progress .amount {
        display: block;
        font-size: clamp(1.35rem, min(14cqi, 17cqb), 3.8rem);
        line-height: 1.25;
        letter-spacing: -.05em;
        color: var(--mark);
    }
    .calendar-progress .period small { font-size: .88em; }
    .calendar-progress progress { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
    .calendar-progress .matrix {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: min(1.32cqi, 1.32cqb, .38rem);
        width: min(100%, 43cqb, 13rem);
        margin-inline: auto;
        text-align: center;
        line-height: 1.15;
        font-size: clamp(.62rem, min(4.5cqi, 4.5cqb), .95rem);
    }
    .calendar-progress .matrix span { opacity: .78; }
    .calendar-progress .matrix b {
        display: grid;
        place-items: center;
        aspect-ratio: 1;
        border-radius: 50%;
        background: var(--tint);
    }
    .calendar-progress .matrix .past { background: var(--mark); color: var(--surface); }
    .calendar-progress .matrix .current {
        background: var(--surface);
        outline: 2px solid var(--mark);
        outline-offset: -2px;
        color: var(--ink);
    }
    .calendar-progress .year { grid-template-columns: repeat(4, 1fr); font-size: clamp(.7rem, min(5cqi, 5cqb), 1rem); }
    .calendar-progress .year b { border-radius: 34%; }
    @container calendar-progress (min-width: 28rem) {
        .calendar-progress .period {
            grid-template-columns: 1fr;
            grid-template-rows: auto min(100cqb - 8rem, 13rem);
            text-align: center;
            align-content: center;
            gap: .7rem;
            padding-inline: .5rem;
        }
        .calendar-progress .period + .period {
            border-block-start: none;
            border-inline-start: 1px solid var(--line, color-mix(in srgb, var(--ink) 14%, transparent));
        }
        .calendar-progress .matrix { width: min(88%, 100cqb - 8rem, 13rem); }
        .calendar-progress .amount { font-size: clamp(2.2rem, min(7cqi, 18cqb), 3.4rem); }
    }
    @media (forced-colors: active) {
        .calendar-progress .matrix b { border: 1px solid GrayText; }
        .calendar-progress .matrix .past { forced-color-adjust: none; background: Highlight; color: HighlightText; }
        .calendar-progress .matrix .current { outline-color: CanvasText; }
    }
`;

// A row of seven weekday labels above the dates and a four-by-three year.
// These are visual summaries. Native progress and day counts supply the values.
function calendar(locale, unit, grid) {
    const month = unit === "month";
    const format = new Intl.DateTimeFormat(locale, {
        calendar: "gregory", [month ? "weekday" : "month"]: "narrow"
    });
    const language = new Intl.Locale(locale);
    const firstDay = language.getWeekInfo?.().firstDay ?? language.weekInfo?.firstDay ?? 1;
    let previous;
    return (now, total) => {
        if (previous === now.toDateString()) return;
        previous = now.toDateString();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        const offset = (first.getDay() - firstDay + 7) % 7;
        grid.replaceChildren();
        if (month) {
            for (let i = 0; i < 7; i++) {
                const label = document.createElement("span");
                label.textContent = format.format(new Date(now.getFullYear(), now.getMonth(), 1 - offset + i));
                grid.append(label);
            }
        }
        const current = month ? now.getDate() - 1 : now.getMonth();
        for (let i = 0; i < (month ? total : 12); i++) {
            const cell = document.createElement("b");
            cell.className = i < current ? "past" : i === current ? "current" : "";
            if (month && i === 0) cell.style.gridColumnStart = String(offset + 1);
            if (!month) cell.textContent = format.format(new Date(now.getFullYear(), i, 1));
            grid.append(cell);
        }
    };
}

export function mount({ root, signal, locale }) {
    if (signal.aborted) return;
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    const count = new Intl.NumberFormat(locale);
    const style = document.createElement("style");
    style.textContent = styles;
    const panel = document.createElement("div");
    panel.className = "calendar-progress";
    let timer;

    function period(unit) {
        const format = new Intl.DateTimeFormat(locale, { [unit]: unit === "year" ? "numeric" : "long", calendar: "gregory" });
        const section = document.createElement("div");
        section.className = "period";
        const header = document.createElement("div");
        const title = document.createElement("strong");
        const amount = document.createElement("strong");
        amount.className = "amount";
        header.append(title, amount);
        const bar = document.createElement("progress");
        const day = document.createElement("small");
        day.dir = "auto";
        const grid = document.createElement("div");
        grid.className = "matrix " + unit;
        grid.setAttribute("aria-hidden", "true");
        const draw = calendar(locale, unit, grid);
        header.append(bar, day);
        section.append(header, grid);
        panel.append(section);

        return (now, start, end) => {
            // Count local calendar dates independently of 23- and 25-hour days.
            const dateNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
            const elapsed = (now - start) / (end - start);
            title.textContent = format.format(now);
            amount.textContent = percent.format(Math.floor(elapsed * 1000) / 1000);
            bar.setAttribute("aria-label", title.textContent);
            bar.value = elapsed;
            const total = dateNumber(end) - dateNumber(start);
            day.textContent = `Day ${count.format(dateNumber(now) - dateNumber(start) + 1)} of ${count.format(total)}`;
            draw(now, total);
        };
    }
    const month = period("month");
    const year = period("year");
    root.replaceChildren(panel, style);

    function update() {
        clearTimeout(timer);
        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        month(now, new Date(y, m, 1), new Date(y, m + 1, 1));
        year(now, new Date(y, 0, 1), new Date(y + 1, 0, 1));
        if (!document.hidden && !signal.aborted) timer = setTimeout(update, 60000 - Date.now() % 60000);
    }

    document.addEventListener("visibilitychange", update, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    update();
}
