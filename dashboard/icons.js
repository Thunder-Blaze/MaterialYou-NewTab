// The same local line icons identify a control in the gallery and on the page.
const paths = {
    code: "M9 7 4 12 9 17M15 7l5 5-5 5M14 4l-4 16",
    gear: "M9 3h6l.6 2.5 2 1.2 2.4-.6 2.5 4.4-1.9 1.7V14l1.4 1.6-2.6 4.1-2.4-.7-1.8 1-.6 2H9.4l-.6-2-1.8-1-2.4.7L2 15.6 3.4 14v-1.8l-1.9-1.7L4 6.1l2.4.6 2-1.2zM15.5 12.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z",
    star: "M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.6 6.5-.9Z",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    gallery: "M4 4h6v6H4zM4 14h6v6H4zM14 14h6v6h-6zM17 3v8M13 7h8",
    home: "m3 10 9-7 9 7v10H3zM10 20v-6h4v6",
    plus: "M12 5v14M5 12h14",
    chevron: "m6 9 6 6 6-6",
    back: "m11 5-7 7 7 7M5 12h15",
    arrow: "m13 5 7 7-7 7M19 12H4",
    more: "M5 12h.1M12 12h.1M19 12h.1",
    close: "m6 6 12 12M18 6 6 18",
    check: "m4 12 5 5L20 6",
    edit: "m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4",
    settings: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
    undo: "m8 4-5 5 5 5M3 9h12a5.5 5.5 0 0 1 0 11H9",
    redo: "m16 4 5 5-5 5M21 9H9a5.5 5.5 0 0 0 0 11h6",
    move: "M8 5h.1M16 5h.1M8 12h.1M16 12h.1M8 19h.1M16 19h.1",
    resize: "m6 20 14-14m-6 14 6-6",
    download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    upload: "M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4",
    trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
    copy: "M8 8h12v12H8zM15 5V3H3v12h2",
    palette: "M21 12c0 5-6 1-8 4-1 2 3 5-2 5A9 9 0 1 1 21 12ZM7 13h.2M8 9h.2M12 7h.2M16 9h.2",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
    shortcuts: "M14 4h6v6M10 14 20 4M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4",
    discover: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-5-4-2.5 5.5L8 16l2.5-5.5z",
    custom: "M9 4 11 11 18 13 11 15 9 22 7 15 1 13 7 11ZM18 2l1 3 3 1-3 1-1 3-1-3-3-1 3-1z",
    today: "M20 12v7q0 2-2 2H5q-2 0-2-2V6q0-2 2-2h9M7 11l4 4L21 4",
    notes: "M4 4h16v10l-6 6H4zM14 20v-6h6M8 8h8m-8 3h5",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2",
    pomodoro: "M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM9 2h6m-3 0v4m6 2 2-2M12 10v4l3 2",
    stopwatch: "M10 2h6m-3 0v3.5M19 7.5l1.5-1.5M7.5 7.6a8 8 0 1 1 0 11.8M13 13.5l3-3M2 11.5h6M4 15.5h4",
    meeting: "M8.5 18.7a8.5 8.5 0 1 1 10.2-10.2M2 10.5h8M10.5 2C7 6 6 13 8.5 18.7M10.5 2q2.5 3 3 6M22 16.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0ZM16.5 13.8v2.7l2 1.2",
    breathing: "M3 9h8a3 3 0 1 0-3-3M2 13h17a2.5 2.5 0 1 0-2.5-2.5M5 17h7a2.5 2.5 0 1 1-2.5 2.5",
    water: "M12 2C10 5 5 10 5 14a7 7 0 0 0 14 0C19 10 14 5 12 2ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5",
    sketch: "M8 13l9.5-9.5a2.1 2.1 0 0 1 3 3L11 16ZM8 13c-4.5 0-2.5 5-6 7 5 1.5 9 0 9-4M14 7l3 3",
    countdown: "M5 3h14M5 21h14M7 3v3q0 3 5 6-5 3-5 6v3M17 3v3q0 3-5 6 5 3 5 6v3M7 18h10",
    habits: "M12 22C10 16 4 15 4 10q0-4 3-6 0 5 4 4 3-1 3-6 6 4 6 10c0 5-3 8-8 10Zm0 0q-4-5 1-9 4 5-1 9Z",
    kanban: "M3 4h18v16H3zM7 8v6m5-6v3m5-3v8",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2",
    weather: "M8 19H6a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7H8ZM14 6a4 4 0 0 1 6 5M18 2v1m4 3h-1",
    calculator: "M5 2h14v20H5zM8 6h8M9 11h.1M15 11h.1M9 15h.1M15 15v3M9 18h.1",
    converter: "M3 8h17l-4-4m5 12H4l4 4",
    battery: "M2 7h17v10H2zM22 10v4M6 10v4m4-4v4m4-4v4",
    progress: "M12 3a9 9 0 1 0 9 9M12 3v9h9M16 3.9l1 .5m3 3 1 1.5",
    github: "M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm0 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM5.5 9v6M21 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18.5 9q0 5-5 5t-6 2",
    hackernews: "M4 4h14v14q0 2 2 2H6q-2 0-2-2zM21 9v10M7 8h8m-8 4h5m-5 4h8",
    rss: "M4 4a16 16 0 0 1 16 16M4 10a10 10 0 0 1 10 10M7 18a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z",
    currency: "M17 7q-2-2-5-2-5 0-5 3.5t5 3.5q5 0 5 3.5T12 19q-3 0-5-2M12 2v20",
    status: "M2 12h5l3-8 4 16 3-8h5",
    devtools: "m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
    snippets: "M6 3h12v18l-6-4-6 4zM9 8h6m-6 4h4",
    photos: "M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z",
    music: "M10 17V5l10-2v12M10 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0ZM20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z",
    ambient: "M3 10v4M7 6v12m5-15v18m5-15v12m4-8v4",
    quotes: "M4 7h6v6l-4 5H4l3-5H4zM14 7h6v6l-4 5h-2l3-5h-3z",
    vocabulary: "M3 6q4-2 9 1 5-3 9-1v13q-4-2-9 1-5-3-9-1zM12 7v13",
    facts: "M9 18h6M10 21h4M9 15c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7z"
};

export function glyph(name, size = 19) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("width",size);
    svg.setAttribute("height",size);
    svg.setAttribute("aria-hidden","true");
    svg.setAttribute("class","board-symbol");
    svg.setAttribute("fill","none");
    svg.setAttribute("stroke","currentColor");
    svg.setAttribute("stroke-width",name === "more" || name === "move" ? "3.5" : "1.8");
    svg.setAttribute("stroke-linecap","round");
    svg.setAttribute("stroke-linejoin","round");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d",paths[name] || paths.grid);
    svg.append(path);
    return svg;
}
