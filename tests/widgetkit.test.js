import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";
import { catalog, MAX_TILES, preset, tile, validatePack } from "../dashboard/catalog.js";

const cli = fileURLToPath(new URL("../tools/widget-kit/cli.mjs", import.meta.url));
const examples = fileURLToPath(new URL("../docs/packs/", import.meta.url));
let cwd;

beforeEach(() => { cwd = mkdtempSync(join(tmpdir(), "mynt widget kit ")); });
afterEach(() => { rmSync(cwd, {recursive: true, force: true}); });

function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], {cwd, encoding: "utf8"});
    if (result.error) throw result.error;
    return result;
}

test("the CLI validates a single file and the example directory from any working directory", () => {
    const result = run("validate", join(examples, "garden.skylight.json"), examples);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.match(/Kitchen garden/g)).toHaveLength(2);
});

test("directory checks use the current catalog and report every failure alongside valid files", () => {
    const valid = validatePack({...preset("Custom"), tiles: [...catalog.keys()].slice(0, MAX_TILES).map(tile)});
    const bad = {...valid, tiles: [tile("clock"), {...tile("notes"), module: "other.js"}]};
    writeFileSync(join(cwd, "a.json"), JSON.stringify(bad));
    writeFileSync(join(cwd, "b.mynt.json"), JSON.stringify(valid));
    writeFileSync(join(cwd, "c.JSON"), '{"name":');
    writeFileSync(join(cwd, "d.json"), JSON.stringify({...valid, tiles: [{...tile("notes"), type: "../outside"}]}));
    writeFileSync(join(cwd, "README.md"), "Ignored");
    const result = run("validate", ".");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("b.mynt.json");
    expect(result.stderr).toMatch(/a\.json.*tiles\[1\]/);
    expect(result.stderr).toMatch(/c\.JSON.*UTF-8 JSON/);
    expect(result.stderr).toMatch(/d\.json.*Unknown/);
    expect(result.stderr).not.toContain("README");
});

test("enforces the import byte limit before parsing, including whitespace and multibyte text", () => {
    const json = JSON.stringify({...preset("Custom"), name: "Jardín 🍀"});
    const full = json + " ".repeat(65536 - Buffer.byteLength(json));
    writeFileSync(join(cwd, "max.json"), full);
    writeFileSync(join(cwd, "large.json"), full + " ");
    writeFileSync(join(cwd, "invalid.json"), Buffer.from(json.replace("Jardín 🍀", "\xff"), "latin1"));
    const result = run("validate", ".");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("max.json");
    expect(result.stderr).toMatch(/large\.json.*64 KiB/);
    expect(result.stderr).toMatch(/invalid\.json.*UTF-8/);
});

test("missing paths, empty directories and incomplete commands fail", () => {
    const result = run("validate", "missing", ".");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("missing");
    expect(result.stderr).toContain("No JSON");
    expect(run("validate").status).toBe(2);
    expect(run("create").status).toBe(2);
    expect(run("--help").status).toBe(0);
});

test("create writes a standalone module and literal catalog instructions without replacing work", () => {
    const target = join(cwd, "reading-log");
    const result = run("create", "reading-log");
    expect(result.status, result.stderr).toBe(0);
    expect(readdirSync(target).sort()).toEqual(["README.md", "reading-log.js"]);
    const module = join(target, "reading-log.js");
    const source = readFileSync(module, "utf8");
    expect(source).toContain('import("../dashboard/api").WidgetContext<number>');
    expect(source).toContain("export function mount(");
    expect(spawnSync(process.execPath, ["--check", module]).status).toBe(0);
    const readme = readFileSync(join(target, "README.md"), "utf8");
    expect(readme).toContain('["reading-log", "Reading Log",');
    expect(readme).toContain('"reading-log": () => import("../widgets/reading-log.js")');
    writeFileSync(module, "local changes");
    expect(run("create", "reading-log", cwd).status).toBe(1);
    expect(readFileSync(module, "utf8")).toBe("local changes");
    expect(readFileSync(join(target, "README.md"), "utf8")).toBe(readme);
});

test("create refuses collisions, traversal and unportable names before writing", () => {
    mkdirSync(join(cwd, "empty"));
    writeFileSync(join(cwd, "existing"), "keep");
    for (const id of ["empty", "existing", "notes", "ical", "nul", "two/parts", "x\\y", "a..b", "A", "a".repeat(41)]) {
        expect(run("create", id, cwd).status, id).toBe(1);
    }
    expect(readdirSync(cwd).sort()).toEqual(["empty", "existing"]);
    expect(readdirSync(join(cwd, "empty"))).toEqual([]);
    expect(readFileSync(join(cwd, "existing"), "utf8")).toBe("keep");
});
