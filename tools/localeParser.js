// Data format used by locales/*.js and the translation tool's local drafts.
// A classic script also works when the tool is opened directly via file://.
"use strict";

const reservedCodes = new Set((
    "arguments await break case catch class const continue debugger default delete do else enum eval " +
    "export extends false finally for function if implements import in instanceof interface let new " +
    "null package private protected public return static super switch this throw true try typeof " +
    "var void while with yield undefined NaN Infinity"
).split(" "));

function isLocaleKey(key) {
    // Dots delimit nested keys in editor paths.
    return key.length > 0 && !key.includes(".") && !["__proto__", "constructor", "prototype"].includes(key);
}

function isLocaleCode(code) {
    return typeof code === "string" && /^[A-Za-z][A-Za-z0-9_]*$/.test(code)
        && isLocaleKey(code) && !reservedCodes.has(code) && !Object.hasOwn(Object.prototype, code);
}

function isPlainObj(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isTranslation(value) {
    return typeof value === "string" || (Array.isArray(value) && value.every(item => typeof item === "string"));
}

function isLocaleData(value, depth = 0) {
    return depth < 16 && isPlainObj(value) && Object.entries(value).every(([key, item]) =>
        isLocaleKey(key) && (isTranslation(item) || isLocaleData(item, depth + 1)));
}

/** Read one optional variable declaration and a literal object. Never execute file contents. */
function parseLocaleJs(source, filename = "") {
    let pos = 0;

    function fail(message) {
        const line = source.slice(0, pos).split(/\r\n|[\n\r\u2028\u2029]/).length;
        throw new Error(message + " (line " + line + ")");
    }

    function skipSpace() {
        while (pos < source.length) {
            if (/\s/.test(source[pos])) {
                pos++;
            } else if (source.startsWith("//", pos)) {
                pos += 2;
                while (pos < source.length && !/[\n\r\u2028\u2029]/.test(source[pos])) pos++;
            } else if (source.startsWith("/*", pos)) {
                const end = source.indexOf("*/", pos + 2);
                if (end < 0) fail("Unclosed comment");
                pos = end + 2;
            } else {
                break;
            }
        }
    }

    function take(token) {
        skipSpace();
        if (source[pos] !== token) return false;
        pos++;
        return true;
    }

    function expect(token) {
        if (!take(token)) fail("Expected " + token);
    }

    function identifier() {
        skipSpace();
        const word = /[a-zA-Z_$][\w$]*/y;
        word.lastIndex = pos;
        const match = word.exec(source);
        if (!match) fail("Expected an identifier");
        pos = word.lastIndex;
        return match[0];
    }

    const escapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "\\": "\\", "/": "/", "'": "'", '"': '"' };

    function string() {
        skipSpace();
        const quote = source[pos++];
        if (quote !== '"' && quote !== "'") fail("Expected a quoted string");
        let value = "";
        while (pos < source.length) {
            const ch = source[pos++];
            if (ch === quote) return value;
            if (ch === "\n" || ch === "\r") fail("Unclosed string");
            if (ch !== "\\") {
                value += ch;
                continue;
            }
            const esc = source[pos++];
            if (esc === "u" || esc === "x") {
                const length = esc === "u" ? 4 : 2;
                const hex = source.slice(pos, pos + length);
                if (hex.length !== length || /[^a-f0-9]/i.test(hex)) fail("Invalid hexadecimal escape");
                value += String.fromCharCode(parseInt(hex, 16));
                pos += length;
            } else if (Object.hasOwn(escapes, esc)) {
                value += escapes[esc];
            } else {
                fail("Unsupported escape sequence");
            }
        }
        fail("Unclosed string");
    }

    function array() {
        const items = [];
        while (!take("]")) {
            items.push(string());
            if (!take(",")) {
                expect("]");
                break;
            }
        }
        return items;
    }

    function object(depth) {
        if (depth >= 16) fail("Locale is nested too deeply");
        expect("{");
        const data = Object.create(null);
        while (!take("}")) {
            const key = source[pos] === '"' || source[pos] === "'" ? string() : identifier();
            if (!isLocaleKey(key)) fail("Invalid translation key");
            if (Object.hasOwn(data, key)) fail("Duplicate translation key");
            expect(":");
            skipSpace();
            if (source[pos] === "{") data[key] = object(depth + 1);
            else if (take("[")) data[key] = array();
            else data[key] = string();
            if (!take(",")) {
                expect("}");
                break;
            }
        }
        return data;
    }

    skipSpace();
    let code;
    if (source[pos] === "{") {
        code = filename.replace(/\.(?:js|json)$/i, "").replace(/-/g, "_");
    } else {
        if (!["const", "let", "var"].includes(identifier())) fail("Expected a locale declaration or object");
        code = identifier();
        expect("=");
    }
    if (!isLocaleCode(code)) fail("Use a language code such as nl or pt_BR in the declaration or file name");

    const data = object(0);
    take(";");
    skipSpace();
    if (pos !== source.length) fail("Unexpected content after the locale");
    return { code, data };
}
