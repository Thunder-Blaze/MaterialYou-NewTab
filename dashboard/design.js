// @ts-check
/** @import {WidgetDesign} from "./api" */

/** @returns {WidgetDesign} */
export function defaultDesign() {
    return {
        title: "My day", tone: "theme", align: "start",
        blocks: [
            {kind: "date", text: ""},
            {kind: "clock", text: ""},
            {kind: "counter", text: "Tasks done", value: 0}
        ]
    };
}

/** @param {unknown} item @returns {item is Record<string, unknown>} */
function record(item) {
    return item !== null && typeof item === "object" && !Array.isArray(item)
        && (Object.getPrototypeOf(item) === Object.prototype || Object.getPrototypeOf(item) === null);
}

/** @param {object} item @param {string[]} keys */
function exactly(item, keys) {
    return Reflect.ownKeys(item).length === keys.length && keys.every(key => Object.hasOwn(item, key));
}

/** @param {unknown} url */
function validLink(url) {
    // URL() repairs missing slashes, backslashes and whitespace, and drops empty userinfo.
    if (typeof url !== "string" || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(url)
        || /[\u0000-\u0020\u007f\\]/.test(url)) return false;
    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" && !!parsed.host && !parsed.username && !parsed.password;
    } catch {
        return false;
    }
}

/** @param {unknown} block */
function validBlock(block) {
    if (!record(block) || typeof block.text !== "string" || block.text.length > 180) return false;
    switch (block.kind) {
        case "heading": case "text": case "clock": case "date": case "divider":
            return exactly(block, ["kind", "text"]);
        case "link":
            return exactly(block, ["kind", "text", "url"]) && validLink(block.url);
        case "progress": case "counter":
            return exactly(block, ["kind", "text"]) || (exactly(block, ["kind", "text", "value"])
                && typeof block.value === "number" && Number.isInteger(block.value)
                && block.value >= 0 && block.value <= 100);
        default:
            return false;
    }
}

/** @param {unknown} design @returns {design is WidgetDesign} */
export function validDesign(design) {
    if (!record(design) || !exactly(design, ["title", "tone", "align", "blocks"])) return false;
    const {title, tone, align, blocks} = design;
    return typeof title === "string" && !!title.trim() && title.length <= 48
        && !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(title)
        && typeof tone === "string" && ["theme", "sage", "ocean", "plum", "sunset"].includes(tone)
        && (align === "start" || align === "center")
        && Array.isArray(blocks) && blocks.length >= 1 && blocks.length <= 10
        && Reflect.ownKeys(blocks).length === blocks.length + 1
        && Array.from(blocks).every(validBlock);
}
