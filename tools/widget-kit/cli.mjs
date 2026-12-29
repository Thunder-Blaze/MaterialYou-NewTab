#!/usr/bin/env node
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { catalog } from "../../dashboard/catalog.js";
import { checkSize, parsePack } from "./pack.js";

const usage = `Skylight widget kit
  node tools/widget-kit/cli.mjs validate <file.json|directory> [...]
  node tools/widget-kit/cli.mjs create <widget-id> [parent-directory]

Validate checks every .json file directly inside each directory.
Create makes a new <widget-id> folder in the current or specified directory.`;

function validateFile(file) {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error("Expected a regular file.");
    checkSize(stats.size);
    const pack = parsePack(readFileSync(file));
    const count = pack.tiles.length;
    console.log(`OK  ${file} — ${pack.name} (${count} ${count === 1 ? "tile" : "tiles"})`);
}

function validate(paths) {
    function report(file, error) {
        console.error(`ERROR  ${file} — ${error.message}`);
        process.exitCode = 1;
    }
    for (const path of paths) {
        try {
            if (!statSync(path).isDirectory()) {
                validateFile(path);
                continue;
            }
            const files = readdirSync(path, {withFileTypes: true})
                .filter(entry => entry.isFile() && /\.json$/i.test(entry.name))
                .map(entry => join(path, entry.name)).sort();
            if (!files.length) throw new Error("No JSON packs found.");
            for (const file of files) {
                try { validateFile(file); }
                catch (error) { report(file, error); }
            }
        } catch (error) { report(path, error); }
    }
}

function create(id, parent = ".") {
    if (id.length > 40 || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id)
        || /^(con|prn|aux|nul|com\d|lpt\d)$/.test(id)) {
        throw new Error("Use a portable widget ID of up to 40 lowercase letters, digits and hyphens, starting with a letter.");
    }
    if (catalog.has(id)) throw new Error(`Widget "${id}" is already registered.`);
    if (existsSync(new URL(`../../widgets/${id}.js`, import.meta.url))) {
        throw new Error(`A module named "${id}.js" already exists in widgets/.`);
    }
    const directory = join(parent, id);
    // An exclusive mkdir also rejects empty directories, files and symlinks.
    try { mkdirSync(directory); }
    catch (error) {
        if (error.code === "EEXIST") throw new Error(`${directory} already exists. Nothing was overwritten.`);
        throw error;
    }
    const name = id.split("-").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
    copyFileSync(new URL("./starter.js.txt", import.meta.url), join(directory, id + ".js"), constants.COPYFILE_EXCL);
    writeFileSync(join(directory, "README.md"), `# ${name}

Edit \`${id}.js\` to build your widget. It uses the Skylight WidgetContext API.
The example counter keeps state per instance and reports failed writes.

## Try it in Skylight

1. Review the source and copy it to \`widgets/${id}.js\` in the Skylight checkout.
2. In \`dashboard/catalog.js\`, add this row to an appropriate group. Edit the name, description and icon as needed.

   \`\`\`js
   ["${id}", "${name}", "Count at the press of a button.", "+"],
   \`\`\`

3. Add this literal loader to the modules table in the same file.

   \`\`\`js
   "${id}": () => import("../widgets/${id}.js"),
   \`\`\`

4. Run \`npm run typecheck\` and \`npm run dev\` in the checkout. Open
   \`/tools/widget-kit/\` on the printed local URL and select **${name}**.
   Try two instances, blocked writes, remounting and clearing data.

See \`docs/widget-development.md\` for the review and distribution steps.
`, {flag: "wx"});
    console.log(`Created ${directory}. See ${join(directory, "README.md")} for registration steps.`);
}

const [command, ...args] = process.argv.slice(2);
try {
    if (command === "validate" && args.length) validate(args);
    else if (command === "create" && (args.length === 1 || args.length === 2)) create(...args);
    else if (command === "--help" || command === "-h") console.log(usage);
    else {
        console.error(usage);
        process.exitCode = 2;
    }
} catch (error) {
    console.error("ERROR  " + error.message);
    process.exitCode = 1;
}
