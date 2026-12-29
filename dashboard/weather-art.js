// Material You New Tab · GPL-3.0
// Shared by the native temperature pill and forecast cards.
// Current conditions can be translated. Use the provider's language-independent
// icon number when available. Its URL is never loaded or embedded in the card.
const symbols = new Map([
    ["sunny", [113]],
    ["partly cloudy", [116]],
    ["cloudy", [119, 122]],
    ["mist", [143, 248, 260]],
    ["thunder", [200, 386, 389, 392, 395]],
    ["snow", [179, 182, 227, 230, 317, 320, 323, 326, 329, 332, 335, 338, 350, 362, 365, 368, 371, 374, 377]],
    ["rain", [176, 185, 263, 266, 281, 284, 293, 296, 299, 302, 305, 308, 311, 314, 353, 356, 359]]
].flatMap(([kind, ids]) => ids.map(id => [id, kind])));

export function illustration(condition) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "art");
    svg.setAttribute("aria-hidden", "true");
    function path(d, fill, stroke = "none", width = 0) {
        const node = document.createElementNS(svg.namespaceURI, "path");
        node.setAttribute("d", d);
        node.setAttribute("fill", fill);
        node.setAttribute("stroke", stroke);
        node.setAttribute("stroke-width", width);
        node.setAttribute("stroke-linecap", "round");
        svg.append(node);
        return node;
    }
    const id = /\/(?:day|night)\/(\d{3})\.png(?:[?#]|$)/.exec(condition?.icon)?.[1];
    const label = symbols.get(Number(id)) || (typeof condition === "string" ? condition : condition?.text || "");
    const night = /\/night\//.test(condition?.icon) || (!/\/day\//.test(condition?.icon) && /clear/i.test(label));
    const sky = /sunny|clear|partly|mostly sunny/i.test(label);
    const cloud = !sky || /cloud|partly|mostly/i.test(label);
    const storm = /thunder|lightning|storm/i.test(label);
    const snow = /snow|sleet|ice|blizzard/i.test(label);
    const rain = /rain|drizzle|shower/i.test(label);
    const mist = /mist|fog|haze|wind/i.test(label);
    if (!sky && !storm && !snow && !rain && !mist && !/cloud|overcast/i.test(label)) {
        // Hourly snapshots may only have a localized label. Keep the label
        // visible and use a thermometer instead of guessing the sky condition.
        path("M34 55 V22 A13 13 0 0 1 60 22 V55 A22 22 0 1 1 34 55 Z", "var(--tint)", "var(--sky)", 6);
        path("M47 35 V71 M71 24 H82 M71 39 H78", "none", "var(--sky)", 6);
        path("M47 61 A10 10 0 1 1 46.99 61", "var(--sky)");
        return svg;
    }
    if (sky) {
        const position = cloud ? "translate(29 1) scale(.65)" : "";
        if (night) {
            path("M61 12 A38 38 0 1 0 89 65 A33 33 0 0 1 61 12", "var(--sky)").setAttribute("transform", position);
            path("M78 10 Q78 26 92 26 Q78 26 78 42 Q78 26 64 26 Q78 26 78 10 M55 39 L59 47 L67 51 L59 55 L55 63 L51 55 L43 51 L51 47Z",
                "var(--sun)").setAttribute("transform", position);
        } else {
            path("M50 5 V13 M50 87 V95 M5 50 H13 M87 50 H95 M18 18 L24 24 M76 76 L82 82 M18 82 L24 76 M76 24 L82 18",
                "none", "var(--sun)", 6).setAttribute("transform", position);
            path("M50 20 A30 30 0 1 1 49.99 20", "var(--sun)").setAttribute("transform", position);
            path("M29 50 A21 21 0 0 1 50 29", "none", "#ffe79c", 5).setAttribute("transform", position);
        }
    }
    if (cloud) {
        const shift = storm || rain || snow || mist ? "translate(0 -10)" : "translate(0 3)";
        path("M22 76 A18 18 0 0 1 21 40 A27 27 0 0 1 73 42 A17 17 0 1 1 78 76Z", "var(--cloud)")
            .setAttribute("transform", shift);
        path("M6 57 A18 18 0 0 1 21 40 A27 27 0 0 1 73 42 A26 26 0 0 0 42 54 Q21 45 6 57",
            "color-mix(in srgb, var(--cloud) 62%, white)").setAttribute("transform", shift);
        if (storm) path("M49 45 H69 L54 67 H67 L36 96 L43 73 H30 Z", "var(--sun)");
        else if (snow) path("M50 71 V95 M40 77 L60 89 M40 89 L60 77 M24 78 V80 M76 78 V80", "none", "var(--sky)", 5);
        else if (rain) path("M30 76 L24 87 M52 76 L43 94 M72 76 L66 87", "none", "var(--water)", 6);
        else if (mist) path("M11 77 H66 M35 89 H87", "none", "var(--sky)", 5);
    }
    return svg;
}
