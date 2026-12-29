// A shared card may carry presentation only. Validate the same grammar at
// import, render and export, including in the Node-based pack validator.
const tags = new Set(("article aside blockquote br button caption code dd details div dl dt em figcaption figure footer " +
    "h1 h2 h3 h4 h5 h6 header hr i b kbd li main mark ol output p pre progress section small span strong sub " +
    "summary sup table tbody td tfoot th thead time tr u ul").split(" "));
const attrs = new Set("id class role dir title lang aria-label aria-hidden aria-live datetime".split(" "));
const byTag = {
    button: ["disabled","type"], progress: ["max","value"], details: ["open"],
    td: ["colspan","rowspan"], th: ["colspan","rowspan","scope"]
};

export function defaultMarkup() {
    return {
        html: '<section class="counter">\n  <small>Daily goal</small>\n  <output id="count">0</output>\n  <button id="increment">Add one</button>\n</section>',
        css: `.counter {
  display: grid;
  gap: 12px;
  justify-items: center;
  padding: 18px;
}
small { opacity: .8; }
output { font: 600 54px/1 var(--font); }
button {
  border: 0;
  border-radius: 24px;
  padding: 10px 24px;
  background: var(--ink);
  color: var(--surface);
  cursor: pointer;
}`
    };
}

// Parse just the allowed HTML subset. Attribute values must be quoted.
// Rebuild opening tags so no other attributes, namespaces or elements can
// become browser input. No part of this markup is inserted in the host DOM.
export function widgetHTML(source) {
    if (typeof source !== "string" || source.length > 12000) throw new Error("Use up to 12,000 characters of HTML.");
    const tag = /<\s*(\/?)\s*([a-z][a-z0-9]*)/iy;
    const attr = /\s+([a-z][\w-]*)(?:\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'))?/iy;
    const end = /\s*\/?\s*>/y;
    let html = "", offset = 0;
    while (offset < source.length) {
        const start = source.indexOf("<",offset);
        if (start === -1) return html + source.slice(offset);
        html += source.slice(offset,start);
        if (source.startsWith("<!--",start)) {
            const stop = source.indexOf("-->",start+4);
            if (stop === -1) throw new Error("Close the HTML comment.");
            offset = stop+3;
            continue;
        }
        tag.lastIndex = start;
        const match = tag.exec(source);
        if (!match) throw new Error("Check the HTML tag. Use &lt; to show a less-than sign.");
        const name = match[2].toLowerCase();
        if (!tags.has(name)) throw new Error("Unsupported HTML element: " + name);
        offset = tag.lastIndex;
        html += "<" + match[1] + name;
        const used = new Set();
        for (;;) {
            end.lastIndex = offset;
            if (end.test(source)) {
                offset = end.lastIndex;
                break;
            }
            attr.lastIndex = offset;
            const result = attr.exec(source);
            if (!result || match[1]) throw new Error("Close each tag and quote attribute values.");
            offset = attr.lastIndex;
            const key = result[1].toLowerCase();
            if (used.has(key) || !(attrs.has(key) || byTag[name]?.includes(key) || key.startsWith("data-"))) {
                throw new Error("Unsupported or repeated attribute: " + key);
            }
            used.add(key);
            const value = result[2] ?? result[3] ?? "";
            if (key === "type" && value !== "button") throw new Error("Only type=button is supported.");
            html += ' ' + key + '="' + value.replaceAll('"',"&quot;") + '"';
        }
        html += ">";
    }
    return html;
}

export function checkMarkup(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
        !Object.hasOwn(value,"html") || !Object.hasOwn(value,"css") ||
        typeof value.css !== "string" || value.css.length > 12000) throw new Error("Use HTML and up to 12,000 characters of CSS.");
    if (/<|@(?:import|font-face|namespace)|(?:url|image-set|expression)\s*\(/i.test(value.css)) {
        throw new Error("Use local CSS without HTML, imports, external images or fonts.");
    }
    return {html:widgetHTML(value.html),css:value.css};
}
