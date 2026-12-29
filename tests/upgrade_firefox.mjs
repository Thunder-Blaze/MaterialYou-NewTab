// Called by upgrade_firefox.py with a loopback-only, disposable Firefox instance.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const [modulePath, port, current, baseline] = process.argv.slice(2);
const { connectWithMaxRetries } = await import(pathToFileURL(modulePath));
const remote = await connectWithMaxRetries({ port: Number(port), maxRetries: 40, retryInterval: 125 });
const request = (to, type, options = {}) => remote.client.request({ to, type, ...options });
const tabs = async () => (await remote.client.request("listTabs")).tabs;
const dashboardLauncher = "#menuBar #overviewPage #openBoards:not([hidden])";

async function install(directory) {
    const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8"));
    const id = manifest.browser_specific_settings.gecko.id;
    const { addon } = await remote.installTemporaryAddon(directory, false);
    assert.equal(addon.id, id);
    const installed = await remote.getInstalledAddon(id);
    assert.ok(installed.temporarilyInstalled && installed.isWebExtension);
    assert.deepEqual(installed.warnings, []);
    const url = new URL(manifest.chrome_url_overrides.newtab, installed.manifestURL);
    assert.equal(url.protocol, "moz-extension:");
    assert.equal(url.pathname, "/index.html");
    const blank = (await tabs()).filter(tab => tab.url === "about:blank").at(-1);
    assert.ok(blank, "Missing disposable tab");
    await request(blank.actor, "navigateTo", { url: url.href, waitForLoad: true });
    return { url: url.href, id, version: manifest.version };
}

// Firefox isolates extension pages from Playwright's content script. Inspect
// the rendered document with the browser's own DevTools protocol instead.
async function waitFor(check, message) {
    const deadline = Date.now() + 10000;
    do {
        const result = await check();
        if (result) return result;
        await delay(100);
    } while (Date.now() < deadline);
    assert.fail(message);
}

async function inspect(tab, required, absent = []) {
    const { frame } = await request(tab.actor, "getTarget");
    const { walker } = await request(frame.inspectorActor, "getWalker");
    const { node } = await request(walker.actor, "documentElement");
    const find = async selector => (await request(walker.actor, "querySelector", {
        node: node.actor, selector,
    })).node;
    for (const selector of required) {
        await waitFor(() => find(selector), `Firefox did not render ${selector}`);
    }
    for (const selector of absent) {
        assert.ok(!await find(selector), `Unexpected control in the archived add-on: ${selector}`);
    }
    return frame;
}

async function checkPermissions(start, frame) {
    // web-ext provides the console request acknowledgement, not the evaluation
    // result. Return the runtime values through the disposable control tab's
    // title, keeping the real new tab and its DOM untouched.
    await request(frame.consoleActor, "evaluateJSAsync", {
        text: `browser.permissions.getAll().then(grants => {
            const gecko = browser.runtime.getManifest().browser_specific_settings?.gecko;
            document.title = "MYNT test " + JSON.stringify({
                declared: gecko?.data_collection_permissions,
                granted: grants.data_collection
            });
        })`,
    });
    const result = await waitFor(async () => (await tabs()).find(
        item => item.actor === start.actor && item.title?.startsWith("MYNT test ")
    ), "Firefox did not return the extension's data permissions");
    const { declared, granted } = JSON.parse(result.title.slice("MYNT test ".length));
    assert.ok(declared, "Firefox does not expose data_collection_permissions");
    assert.deepEqual(declared.required, ["none"]);
    assert.deepEqual(declared.optional.toSorted(), ["browsingActivity", "locationInfo", "searchTerms"]);
    if (!baseline) assert.deepEqual(granted, [], "Unexpected data grants in a fresh profile");
}

async function openNewTab({ url, version }, old = false) {
    const before = await tabs();
    const start = before.find(tab => tab.url === url);
    assert.ok(start, "The installed extension page failed to load");
    const frame = await inspect(start, [old ? "#darkThemed" : dashboardLauncher]);
    if (!old) await checkPermissions(start, frame);
    // Creating a tab without a URL asks Firefox to resolve the actual override.
    const chooseDark = old ? "document.getElementById('darkThemed').click();" : "";
    const expected = JSON.stringify(version);
    await request(frame.consoleActor, "evaluateJSAsync", {
        text: chooseDark + `if (browser.runtime.getManifest().version === ${expected}) browser.tabs.create({})`,
    });
    const known = new Set(before.map(tab => tab.actor));
    const tab = await waitFor(async () => (await tabs()).find(
        item => !known.has(item.actor) && item.url === url && item.title
    ), `Firefox did not use extension version ${version} for a new tab`);
    const language = baseline ? "en" : "fr";
    const required = [`html[lang="${language}"] #themeSegment[data-active="dark"]`];
    if (!old) required.push("#menuButton", dashboardLauncher, "#boardBar[hidden]", "#onlineFeatures",
        "#classicWidgets:not([hidden]) #classicTimerToggle");
    if (!baseline) required.push("#weatherConsent:not([hidden])");
    await inspect(tab, required, old ? ["#onlineFeatures", "#weatherConsent"] : []);
}

try {
    const previous = baseline && await install(baseline);
    if (previous) await openNewTab(previous, true);
    const installed = await install(current);
    if (previous) {
        assert.equal(installed.id, previous.id);
        assert.equal(installed.url, previous.url, "The Firefox extension origin changed");
        assert.notEqual(installed.version, previous.version);
    }
    await openNewTab(installed);
    console.log("Firefox temporary add-on", previous ? "upgrade" : "fresh install",
        installed.version, "with new-tab override and data permissions passed");
} finally {
    remote.disconnect();
}
