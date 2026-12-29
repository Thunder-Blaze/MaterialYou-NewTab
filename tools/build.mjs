import { globSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { zipSync } from "fflate";

const manifests = {
    chromium: "manifest.json",
    firefox: "manifest(firefox).json",
};

const runtimeGlobs = [
    "_locales/*/messages.json", "locales/*.js", "scripts/*.js",
    "dashboard/*.js", "dashboard/*.css", "widgets/*.js", "widgets/*.css", "widgets/frame.html",
    "favicon/*.png", "favicon/skylight.svg", "images/*.png", "images/classic-waterfall.webp", "fonts/*.ttf", "svgs/*.svg",
];

// The demo shares the same relative module graph as the extension. Contributor
// tools are web-only and the demo does not need privileged extension metadata.
const demoFiles = [
    "privacy-policy.html", "docs/Get_WeatherAPI_Key.html", "docs/packs/*.json",
    "tools/languagesAnalysis.html", "tools/localeParser.js", "tools/translationTool.*",
    "tools/widget-kit/*.html", "tools/widget-kit/*.js", "tools/widget-kit/*.css",
    "docs/dashboard.md", "docs/widget-development.md", "docs/studio.md", "docs/community.md", "docs/backup.md",
    "docs/everyday-tools.png",
];

// The new tab needs translations before legacy deferred scripts initialize.
// Pack the catalog as inert JSON strings in one local script. The workbench
// parser rejects executable input and we only evaluate that trusted parser.
function packageMessages(sources) {
    const parse = runInNewContext(readFileSync("tools/localeParser.js","utf8") + "\nparseLocaleJs");
    const records = new Map();
    const html = sources["index.html"].toString("utf8").replace(
        /^([ \t]*)<script defer src="locales\/(\w+)\.js"><\/script>(\r?\n)/gm,
        (_, indent, code, newline) => {
            const path = "locales/" + code + ".js";
            const parsed = parse(sources[path].toString("utf8"), code + ".js");
            if (parsed.code !== code || records.has(code)) throw new Error("Invalid locale " + path);
            records.set(code,JSON.stringify(parsed.data));
            return records.size === 1 ? indent + '<script defer src="scripts/packed-locales.js"></script>' + newline : "";
        }
    );
    if (!records.has("en") || Object.keys(sources).filter(f => f.startsWith("locales/")).length !== records.size) {
        throw new Error("The locale directory and script list differ.");
    }
    const packed = `// Generated from the bundled Skylight locales. GPL-3.0.
const packedLocales = Object.create(null);
for (const [code, json] of Object.entries(${JSON.stringify(Object.fromEntries(records))})) {
    let messages;
    Object.defineProperty(packedLocales, code, {
        enumerable: true,
        get() { return messages ??= JSON.parse(json); }
    });
}
`;
    return {...sources, "index.html": Buffer.from(html), "scripts/packed-locales.js": Buffer.from(packed)};
}

function outputFiles(browser, sources) {
    if (browser === "demo") {
        const files = Object.entries(sources).filter(([path]) =>
            !path.startsWith("_locales/") && path !== "scripts/background.js");
        for (const path of globSync(demoFiles)) {
            const name = path.replaceAll("\\","/");
            const bytes = readFileSync(path);
            files.push([name, bytes]);
            // Older shared links fetch the JSON directly and cannot follow redirects.
            if (name.endsWith(".skylight.json")) files.push([name.replace(".skylight.json", ".mynt.json"), bytes]);
        }
        return Object.fromEntries(files.sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));
    }
    if (!Object.hasOwn(manifests, browser)) throw new Error(`Unknown browser: ${browser}`);
    const files = Object.entries(sources).filter(([path]) => !path.startsWith("locales/") &&
        !(browser === "firefox" && path.startsWith("widgets/frame.")));
    return { ...Object.fromEntries(files), "manifest.json": readFileSync(manifests[browser]) };
}

function browserOutput(browser, outDir, sources) {
    const files = outputFiles(browser,sources);
    return {
        dir: join(outDir, browser),
        plugins: [{
            name: `skylight-${browser}`,
            generateBundle(_, bundle) {
                // Let Vite validate module imports, then preserve the native scripts,
                // load order and asset URLs used by the unpacked checkout.
                for (const file of Object.keys(bundle)) delete bundle[file];
                for (const [fileName, source] of Object.entries(files)) {
                    this.emitFile({ type: "asset", fileName, source });
                }
            },
            writeBundle({ dir }) {
                // ZIP timestamps use local time. Keep them independent of the build host.
                writeFileSync(`${dir}.zip`, zipSync(files, { mtime: new Date(2000, 0, 1) }));
            },
        }],
    };
}

export const extensionPackages = {
    name: "skylight-extension-packages",
    apply: "build",
    config({ build }, { mode }) {
        const browsers = mode === "production" ? [...Object.keys(manifests),"demo"] : [mode];
        const paths = [
            "LICENSE", "index.html", "style.css", "docs/feedback.html", "docs/whats-new.html",
            ...globSync(runtimeGlobs).map(path => path.replaceAll("\\", "/")),
        ].sort();
        const sources = packageMessages(Object.fromEntries(paths.map(path => [path, readFileSync(path)])));
        return {
            build: {
                minify: false,
                reportCompressedSize: false,
                rolldownOptions: {
                    input: paths.filter(path => /^(dashboard|widgets)\/.+\.js$/.test(path)),
                    output: browsers.map(browser => browserOutput(browser, build?.outDir ?? "dist", sources)),
                },
            },
        };
    },
};
