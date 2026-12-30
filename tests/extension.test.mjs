import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Script, runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(resolve(root, path), "utf8");
const json = path => JSON.parse(read(path));
const home = read("index.html");
const locales = readdirSync(resolve(root, "locales")).filter(name => name.endsWith(".js"));
const parseLocale = runInNewContext(read("tools/localeParser.js") + "\nparseLocaleJs");

test("both manifests resolve local assets and preserve the same commands", () => {
    const chrome = json("manifest.json");
    const firefox = json("manifest(firefox).json");
    assert.equal(chrome.manifest_version, 3);
    assert.equal(firefox.manifest_version, 2);
    assert.equal(chrome.version, firefox.version);
    assert.deepEqual(Object.keys(chrome.commands).sort(), Object.keys(firefox.commands).sort());
    assert.ok(chrome.commands["random-wallpaper"]);
    assert.ok(Object.values(chrome.commands).filter(command => command.suggested_key).length <= 4);

    for (const manifest of [chrome, firefox]) {
        const scripts = manifest.background.scripts || [manifest.background.service_worker];
        assert.equal(manifest.chrome_url_overrides.newtab, "index.html");
        for (const path of [...scripts, ...Object.values(manifest.icons), manifest.chrome_url_overrides.newtab]) {
            assert.ok(existsSync(resolve(root, path)), path);
        }
        const messages = json(`_locales/${manifest.default_locale}/messages.json`);
        for (const value of [manifest.name, manifest.description]) {
            const key = /^__MSG_(\w+)__$/.exec(value)?.[1];
            assert.ok(messages[key]?.message, value);
        }
    }
});

test("the new tab and translation tool ship local scripts with unique IDs", () => {
    for (const page of ["index.html", "tools/translationTool.html"]) {
        const html = read(page);
        const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
        assert.equal(new Set(ids).size, ids.length, page);
        const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
        assert.ok(scripts.length > 0);
        for (const [, attrs, body] of scripts) {
            const src = /src="([^"]+)"/.exec(attrs)?.[1];
            assert.ok(src && !src.includes("://") && !body.trim(), attrs);
            assert.ok(existsSync(resolve(root, page, "..", src)), src);
        }
        for (const name of locales) assert.ok(html.includes("locales/" + name + '"'), name);
    }
    for (const dir of ["scripts", "tools", "locales"]) {
        for (const name of readdirSync(resolve(root, dir)).filter(item => item.endsWith(".js"))) {
            new Script(read(dir + "/" + name), { filename: name });
        }
    }
    assert.ok(home.indexOf("scripts/preload.js") < home.indexOf("scripts/theme.js"));
    assert.ok(home.indexOf("scripts/weather-cache.js") < home.indexOf("scripts/weather.js"));
});

test("every supported locale is selectable, importable and has new settings and extension metadata", () => {
    const metadataCodes = { ar_SA: "ar", idn: "id", pt: "pt_BR", zh: "zh_CN" };
    const keys = [
        "systemLanguage", "editPalette", "palette_primary", "palette_secondary", "palette_background",
        "palette_accent", "palette_text", "palette_highlight", "generatePalette", "loadPalette",
        "paletteContrast", "firefoxAdaptiveText", "classicBackdropText", "classicWidgetsTitle", "weatherUnavailable",
        "meteoTitle", "meteoHint", "meteoConsent", "meteoGPS",
        "copyAnswer", "copiedAnswer", "weatherSetup", "weatherRetry", "weatherCityError", "weatherKeyError", "weatherLimit",
        "enableOnlineWeather", "fallbackProxyText", "GPSDisclaimer", "enableSettingHint", "disableSettingHint",
        "eitherSettingHint", "selectWallpaperHint", "shortcutMinimumHint"
    ];
    for (const name of locales) {
        const { code, data } = parseLocale(read("locales/" + name), name);
        assert.equal(name, code + ".js");
        assert.ok(home.includes(`<option value="${code}"`), code);
        for (const key of keys) assert.ok(data[key]?.trim(), code + "." + key);
        const info = json(`_locales/${metadataCodes[code] || code}/messages.json`);
        assert.equal(info.extensionName.message, "Skylight", code);
        assert.ok(info.extensionDescription.message, code);
        const again = parseLocale(JSON.stringify(data), code + ".json");
        assert.deepEqual(again.data, data);
    }
});

test("the workbench accepts literal data only", () => {
    for (const source of [
        'const xx = { title: "tab" }; doSomething()',
        'const xx = { title: getTitle() }',
        'const xx = { title: "first", title: "second" }',
        '{"__proto__":{"title":"tab"}}',
        '{"title": null}'
    ]) assert.throws(() => parseLocale(source, "xx.js"));
});
