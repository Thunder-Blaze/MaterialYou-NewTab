// Skylight · GPL-3.0
// Only summaries run on a new tab. The full card and its private shadow
// root exist from the moment the user opens it until the dialog closes.
import {restore, nextPhase, toggleTimer, timerText} from "./focus-timer.js";

const row = document.getElementById("classicWidgets");
const settings = document.getElementById("classicWidgetSettings");
const options = document.getElementById("classicWidgetOptions");
const count = document.getElementById("classicWidgetCount");
const dialog = document.getElementById("classicWidgetDialog");
const content = document.getElementById("classicWidgetContent");
const toggle = document.getElementById("classicTimerToggle");
const arc = document.getElementById("classicTimerArc");
const cards = new Map([...row.children].map(card => [card.dataset.type, card]));
const defaults = [...cards.keys()].filter(type => !cards.get(type).hidden);
const names = new Map([...cards].map(([type, card]) => [type, card.querySelector("strong").textContent]));
const controls = new Map();
const locale = document.documentElement.lang || "en";
const number = new Intl.NumberFormat(locale);
const digits = new Intl.NumberFormat(locale, {minimumIntegerDigits: 2, useGrouping: false});
const percent = new Intl.NumberFormat(locale, {style: "percent"});
const calendar = new Intl.DateTimeFormat(locale, {calendar: "gregory", month: "short", weekday: "short", day: "numeric"});
const weatherPanel = document.getElementById("hideWeather");
const weekTitle = document.getElementById("weekTitle");
const weekDates = document.getElementById("weekDates");
let translate = text => text;
let session;
let timer;
let dateTimer;
let clock;
let selected;

const dataKey = type => "mynt.widget.classic-" + type;
const value = type => cards.get(type).querySelector(".classic-value");
const active = type => !row.hidden && !cards.get(type).hidden;
function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch { return null; }
}

function selection() {
    const list = read("classicWidgets");
    return Array.isArray(list) && list.every(type => cards.has(type)) ? new Set(list) : new Set(defaults);
}

function tick() {
    clearTimeout(timer);
    if (!active("pomodoro") || document.hidden) return;
    const now = Date.now();
    if (clock.end !== null && clock.end <= now) clock = nextPhase(clock);
    const ms = clock.end === null ? clock.remaining : clock.end - now;
    const total = clock[clock.phase] * 60000;
    const running = clock.end !== null;
    const name = translate(clock.phase === "rest" ? "Break" : "Focus timer");
    const action = translate(running ? "Pause" : ms < total ? "Resume" : "Start");
    cards.get("pomodoro").querySelector("strong").textContent = name;
    value("pomodoro").textContent = timerText(ms, digits);
    arc.setAttribute("stroke-dasharray", (100 * ms / total) + " 100");
    toggle.classList.toggle("running", running);
    toggle.title = action;
    toggle.setAttribute("aria-label", action + " · " + name);
    if (running) timer = setTimeout(tick, ms % 1000 || 1000);
}

// A useful, local-only header before a forecast is configured. Opening a day
// mounts the same calendar used by the optional Classic calendar shortcut.
function week(now) {
    const today = now.toDateString();
    if (weekDates.dataset.today === today) return;
    weekDates.dataset.today = today;
    const language = new Intl.Locale(locale);
    const first = (language.getWeekInfo?.() ?? language.weekInfo)?.firstDay ?? 1;
    const offset = (now.getDay() + 7 - first) % 7;
    const weekday = new Intl.DateTimeFormat(locale,{weekday:"narrow"});
    const label = new Intl.DateTimeFormat(locale,{dateStyle:"full",calendar:"gregory"});
    weekTitle.textContent = now.toLocaleDateString(locale,{month:"long",year:"numeric",calendar:"gregory"});
    weekDates.replaceChildren();
    for (let i = 0; i < 7; i++) {
        const date = new Date(now.getFullYear(),now.getMonth(),now.getDate() + i - offset,12);
        const button = document.createElement("button");
        button.type = "button";
        button.title = label.format(date);
        button.setAttribute("aria-label",button.title);
        button.setAttribute("aria-haspopup","dialog");
        button.tabIndex = i === offset ? 0 : -1;
        if (i === offset) button.setAttribute("aria-current","date");
        if (date.getMonth() !== now.getMonth()) button.className = "outside-month";
        const day = document.createElement("span");
        day.textContent = weekday.format(date);
        button.append(day,number.format(date.getDate()));
        button.onclick = () => open("calendar",date);
        weekDates.append(button);
    }
}

function dates() {
    clearTimeout(dateTimer);
    const showWeek = !document.body.classList.contains("mynt-dashboard") &&
        ["setup","permission"].includes(weatherPanel.dataset.state) &&
        !weatherPanel.classList.contains("weather-hidden");
    weekDates.hidden = weekTitle.hidden = !showWeek;
    if (document.hidden || (!showWeek && !active("progress") && !active("calendar"))) return;
    const now = new Date();
    if (showWeek) week(now);
    const year = now.getFullYear();
    if (active("calendar")) {
        cards.get("calendar").querySelector(".classic-day").textContent = number.format(now.getDate());
        value("calendar").textContent = calendar.format(now);
    }
    const next = new Date(year, now.getMonth(), now.getDate() + 1);
    if (active("progress")) {
        const start = new Date(year, 0, 1);
        const ratio = (now - start) / (new Date(year + 1, 0, 1) - start);
        value("progress").textContent = percent.format(ratio);
        cards.get("progress").style.setProperty("--elapsed", ratio * 100 + "%");
        next.setTime(Math.min(next.getTime(), now.getTime() + 60000));
    }
    dateTimer = setTimeout(dates, next - now);
}

function notes() {
    const saved = read(dataKey("notes"));
    const list = Array.isArray(saved?.notes) ? saved.notes.filter(note => typeof note?.text === "string" && note.text.trim()) : [];
    const current = list.find(note => note.id === saved.active) || list.find(note => note.pinned) || list[0];
    value("notes").textContent = current ? current.text.trim().split("\n", 1)[0].slice(0, 100) : translate("Write a note…");
}

function tasks(entries) {
    const done = entries.filter(([, task]) => task.status === "completed").length;
    const label = value("today");
    const button = cards.get("today").querySelector("button");
    const tally = number.format(done) + " / " + number.format(entries.length);
    label.textContent = entries.length ? tally : translate("Add a task…");
    label.classList.toggle("classic-tally", entries.length > 0);
    label.style.setProperty("--complete", (100 * done / (entries.length || 1)) + "%");
    button.title = entries.length ? translate("Tasks completed") + " · " + tally : label.textContent;
    button.setAttribute("aria-label", translate("Today") + " · " + button.title);
}

function refresh() {
    if (active("notes")) notes();
    if (active("pomodoro")) {
        clock = restore(read(dataKey("pomodoro")));
        tick();
    }
    dates();
}

function render() {
    session?.abort();
    clearTimeout(timer);
    clearTimeout(dateTimer);
    const classic = !document.body.classList.contains("mynt-dashboard");
    settings.hidden = !classic;
    row.hidden = !classic || !selected.size;
    count.textContent = number.format(selected.size) + " / " + number.format(cards.size);
    for (const [type, card] of cards) {
        card.hidden = !selected.has(type);
        controls.get(type).checked = !card.hidden;
    }
    if (dialog.open && !active(dialog.dataset.type)) dialog.close();
    if (row.hidden) return dates();
    session = new AbortController();
    if (active("today")) window.myntTodos.subscribe(tasks, session.signal);
    refresh();
}

function write(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch {
        const status = document.getElementById("boardMessage");
        status.textContent = translate("Couldn’t save. Try again.");
        status.hidden = false;
        setTimeout(() => { if (status.textContent === translate("Couldn’t save. Try again.")) status.hidden = true; }, 4500);
        return false;
    }
}

async function open(type, initialDate) {
    if ((!active(type) && !initialDate) || dialog.open) return;
    dialog.dataset.type = type;
    document.getElementById("classicWidgetHeading").textContent = translate(names.get(type));
    dialog.showModal();
    try {
        await import("./host.js");
        if (!dialog.open || dialog.dataset.type !== type) return;
        const widget = document.createElement("mynt-widget");
        widget.dataset.type = type;
        widget.dataset.id = "classic-" + type;
        widget.initialDate = initialDate;
        widget.addEventListener("widget-ready", () => {
            if (!dialog.open || !widget.isConnected) return;
            const selector = {notes:"textarea", today:"form input", pomodoro:".toggle"}[type];
            if (selector) widget.shadowRoot.querySelector(selector)?.focus({preventScroll:true});
        }, {once: true});
        content.replaceChildren(widget);
    } catch {
        content.textContent = translate("Widget unavailable.");
    }
}

function initialize() {
    selected = selection();
    weekDates.addEventListener("keydown", event => {
        const rtl = weekDates.matches(":dir(rtl)") ? -1 : 1;
        const index = [...weekDates.children].indexOf(event.target);
        const next = {ArrowLeft:index-rtl, ArrowRight:index+rtl, Home:0, End:6}[event.key];
        if (index < 0 || next === undefined) return;
        event.preventDefault();
        const target = weekDates.children[(next + 7) % 7];
        event.target.tabIndex = -1;
        target.tabIndex = 0;
        target.focus();
    });
    window.addEventListener("mynt-weather-update",dates);
    row.setAttribute("aria-label", getTranslation("classicWidgetsTitle"));
    dialog.querySelector("button").setAttribute("aria-label", getTranslation("menuCloseText"));
    for (const [type, card] of cards) {
        const name = translate(names.get(type));
        card.querySelector("strong").textContent = name;
        card.querySelector("button").addEventListener("click", () => open(type));
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = type;
        input.addEventListener("change", () => {
            const next = selection();
            if (input.checked) next.add(type);
            else next.delete(type);
            if (write("classicWidgets", [...next])) selected = next;
            render();
        });
        label.append(input, name);
        controls.set(type, input);
        options.append(label);
    }
    toggle.addEventListener("click", () => {
        const current = restore(read(dataKey("pomodoro")));
        const now = Date.now();
        const phase = current.end !== null && current.end <= now ? nextPhase(current) : current;
        const next = toggleTimer(phase, now);
        if (write(dataKey("pomodoro"), next)) {
            clock = next;
            tick();
        }
    });
    dialog.addEventListener("close", () => {
        content.replaceChildren();
        refresh();
    });
    window.addEventListener("mynt-layout", render);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", ({key}) => {
        if (key === null || key === "classicWidgets") {
            selected = selection();
            render();
        } else if (key === dataKey("notes") || key === dataKey("pomodoro")) refresh();
    });
    render();
}

if (getLanguageStatus("selectedLanguage") === "en") initialize();
else import("./i18n.js").then(module => { translate = module.widgetLabel; })
    .catch(error => console.error("Classic widget translations unavailable", error))
    .then(initialize);
