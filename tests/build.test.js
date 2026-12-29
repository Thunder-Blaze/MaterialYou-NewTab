import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import {runInNewContext} from "node:vm";
import { unzipSync } from "fflate";
import { build } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";

const output = mkdtempSync(join(tmpdir(), "mynt-build-"));
const targets = [
    ["chromium", "manifest.json"],
    ["firefox", "manifest(firefox).json"],
];

function packageExtension(mode, outDir) {
    return build({ mode, logLevel: "silent", build: { outDir, emptyOutDir: true } });
}

function listFiles(directory) {
    return readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter(file => file.isFile())
        .map(file => relative(directory, join(file.parentPath, file.name)).replaceAll("\\", "/"));
}

beforeAll(() => packageExtension("production", output));
afterAll(() => rmSync(output, { recursive: true, force: true }));

test("the hosted demo keeps the workbench, SDK and runtime but excludes privileged files", async () => {
    const archive = readFileSync(join(output,"demo.zip"));
    const files = unzipSync(archive);
    for (const path of ["tools/translationTool.html", "tools/widget-kit/index.html",
        "dashboard/main.js", "dashboard/studio.js", "widgets/custom.js", "widgets/frame.html", "privacy-policy.html",
        "docs/packs/garden.skylight.json", "docs/packs/everyday-tools.skylight.json", "docs/everyday-tools.png"]) {
        expect(readFileSync(path).equals(files[path]),path).toBe(true);
    }
    for (const pack of ["garden", "reading-hour", "everyday-tools"]) {
        const base = "docs/packs/" + pack;
        expect(readFileSync(base + ".skylight.json").equals(files[base + ".mynt.json"])).toBe(true);
    }
    expect(Object.keys(files).filter(name =>
        /^(manifest|_locales|tests\/|scripts\/background|node_modules\/)|\.mjs$/.test(name))).toEqual([]);
    const outDir = join(output,"demo-only");
    await packageExtension("demo",outDir);
    expect(archive.equals(readFileSync(join(outDir,"demo.zip")))).toBe(true);
});

test.each(targets)("%s ships the selected manifest and the approved runtime files", (browser, manifest) => {
    const directory = join(output, browser);
    const zip = unzipSync(readFileSync(`${directory}.zip`));
    const expected = [
        "manifest.json", "LICENSE", "index.html", "style.css", "images/classic-waterfall.webp",
        "docs/feedback.html", "docs/whats-new.html", "scripts/packed-locales.js",
    ];
    for (const dir of ["_locales", "scripts", "dashboard", "widgets", "fonts", "favicon", "images", "svgs"]) {
        for (const file of listFiles(dir)) {
            if (dir === "widgets" && file.startsWith("frame.") && browser === "firefox") continue;
            if (dir === "widgets" && file === "frame.html") expected.push("widgets/frame.html");
            if (/\.(js|css|json|ttf|png|svg)$/.test(file)) expected.push(`${dir}/${file}`);
        }
    }

    expect(Object.keys(zip).sort()).toEqual(expected.sort());
    expect(listFiles(directory).sort()).toEqual(expected);
    for (const name of expected) {
        if (["index.html","scripts/packed-locales.js"].includes(name)) {
            expect(readFileSync(join(directory,name)).equals(zip[name])).toBe(true);
            continue;
        }
        const source = readFileSync(name === "manifest.json" ? manifest : name);
        expect(source.equals(zip[name]), `ZIP entry ${name}`).toBe(true);
        expect(source.equals(readFileSync(join(directory, name))), `unpacked ${name}`).toBe(true);
    }
});

test.each([...targets,["demo"]])("%s uses one local catalog and preserves every locale exactly", target => {
    const html = readFileSync(join(output,target,"index.html"),"utf8");
    expect(html).not.toMatch(/src="locales\//);
    expect(html.match(/scripts\/packed-locales\.js/g)).toHaveLength(1);
    expect(html.indexOf("scripts/packed-locales.js")).toBeLessThan(html.indexOf("scripts/languages.js"));
    const source = readFileSync(join(output,target,"scripts/packed-locales.js"),"utf8");
    const parser = runInNewContext(readFileSync("tools/localeParser.js","utf8")+"\nparseLocaleJs");
    let decoded = 0;
    const locales = runInNewContext(source+"\npackedLocales",{JSON:{parse(value){decoded++;return JSON.parse(value);}}});
    const files = readdirSync("locales").filter(f=>f.endsWith(".js"));
    expect(Object.keys(locales)).toHaveLength(files.length);
    expect(decoded).toBe(0);
    for (const file of files) {
        const {code,data} = parser(readFileSync(join("locales",file),"utf8"),file);
        expect(locales[code]).toEqual(data);
        expect(locales[code]).toBe(locales[code]);
    }
    expect(decoded).toBe(files.length);
});

test.each(targets)("%s can import every widget from the packaged catalog", async browser => {
    const url = pathToFileURL(join(output, browser, "dashboard/catalog.js"));
    const { catalog } = await import(/* @vite-ignore */ url.href);
    expect(catalog.size).toBeGreaterThan(0);
    for (const [name, widget] of catalog) {
        expect((await widget.load()).mount, name).toBeTypeOf("function");
    }
});

test.each(targets)("%s alone produces the same ZIP and only refreshes its own folder", async browser => {
    const outDir = join(output, `only-${browser}`);
    for (const [name] of targets) {
        mkdirSync(join(outDir, name), { recursive: true });
        writeFileSync(join(outDir, name, "stale.js"), "");
    }
    await packageExtension(browser, outDir);
    for (const [name] of targets) {
        expect(existsSync(join(outDir, name, "stale.js"))).toBe(name !== browser);
        expect(existsSync(join(outDir, `${name}.zip`))).toBe(name === browser);
    }
    const original = readFileSync(join(output, `${browser}.zip`));
    expect(original.equals(readFileSync(join(outDir, `${browser}.zip`)))).toBe(true);
});
