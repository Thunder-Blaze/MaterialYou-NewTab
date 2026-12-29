import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {expect, test} from "vitest";
import * as catalog from "../dashboard/catalog.js";

const source = readFileSync("scripts/backup-restore.js", "utf8");

// Run the actual classic script. Serialize test fixtures into its realm so the
// plain-object checks behave just as they do for a file read in the browser.
function run(code, values = {}) {
    return runInNewContext(source + "\n" + code, {
        document: {getElementById: () => ({addEventListener() {}})},
        timestampKey: "lastUpdateTime", imageTypeKey: "imageType",
        weatherCache: {isCacheKey: key => key === "weatherCacheV1"},
        getTranslation: key => key,
        cancelWeatherRequests() {},
        localStorage: Object.assign(Object.create({
            getItem(key) { return this[key] ?? null; },
            removeItem(key) { delete this[key]; },
            setItem(key, value) { this[key] = value; }
        }), values),
        catalog
    });
}

test("default exports allow only known preferences and skip private storage and wallpaper reads", async () => {
    const values = {
        selectedLanguage:"en", selectedTheme:"blue", digitalCheckboxState:"checked",
        weatherApiKey:"private", weatherLocation:"private", useGPS:"true", weatherCacheV1:"private",
        proxy:"private", fallbackProxy:"private", todoList:"private", todoLastUpdateDate:"private",
        bookmarkFavorites:"private", userText:"private", aiCustomTools:"private",
        shortcutName1:"private", shortcutURL1:"private", shortcutIcon1:"private",
        "mynt.dashboard.studio.v1":"private", "mynt.widget.one":"private",
        "mynt-lka-drafts-v1":"private", "mynt-theme-mode":"private",
        "skylight.meteoConsent.v1":"true",
        hasWallpaper:"true", otherToken:"private", arbitrary:"private"
    };
    const backup = await run("createSettingsBackup()", values);
    expect(backup).toEqual({
        format:"mynt-settings", version:1, include:[], indexedDB:{},
        localStorage:{selectedLanguage:"en", selectedTheme:"blue", digitalCheckboxState:"checked"}
    });
    const selected = await run('createSettingsBackup(["weatherKey","proxies"])', values);
    expect(selected.localStorage).toEqual({...backup.localStorage, weatherApiKey:"private",
        proxy:"private", fallbackProxy:"private"});
});

test("legacy backups cannot enable Open-Meteo", () => {
    expect(run('replaceSettings([["skylight.meteoConsent.v1","true"]]); ({...localStorage})')).toEqual({});
});

test("settings import rejects bad shapes, unknown versions and undeclared private groups", () => {
    const file = {format:"mynt-settings",version:1,include:[],localStorage:{selectedTheme:"red"},indexedDB:{}};
    const valid = value => run("isValidBackupFile(JSON.parse(" + JSON.stringify(JSON.stringify(value)) + "))");
    expect(valid(file)).toBe(true);
    expect(valid({localStorage:{weatherApiKey:"legacy"},indexedDB:{}})).toBe(true);
    for (const change of [
        {format:"mynt-dashboard-data"}, {version:2}, {include:["tasks","tasks"]}, {include:["constructor"]},
        {include:["wallpaper"]}, {include:"weatherKey"}, {localStorage:null}, {localStorage:[]},
        {localStorage:{selectedTheme:1}}, {localStorage:{weatherApiKey:"secret"}}, {localStorage:{other:"secret"}},
        {localStorage:{"mynt.dashboard.v1":"bad"}}, {indexedDB:{extra:"oops"}}, {script:"bad"}
    ]) expect(valid({...file,...change}), JSON.stringify(change)).toBe(false);
    expect(valid({localStorage:{["__proto__"]:"bad"},indexedDB:{}})).toBe(false);
    for (const localStorage of [
        {todoList:"{"}, {todoList:'{"task":{"title":2}}'}, {shortcutAmount:"99999999"},
        {aiToolsSettings:"broken"}, {aiCustomTools:"{}"}, {bookmarkFavorites:"not a list"}
    ]) expect(valid({localStorage,indexedDB:{}})).toBe(false);
});

test("a redacted restore preserves omitted categories without requiring IndexedDB", async () => {
    const values = {
        selectedTheme:"pink", clocktype:"digital", weatherApiKey:"keep", todoList:"keep",
        "mynt.dashboard.v1":"keep", "mynt-lka-drafts-v1":"keep", "mynt.wallpapers.v1":"keep",
        hasWallpaper:"true", weatherCacheV1:"stale"
    };
    const result = await run('(async () => { await restoreData({format:"mynt-settings",version:1,' +
        'include:[],localStorage:{selectedTheme:"blue"},indexedDB:{}}); return {...localStorage}; })()', values);
    const {clocktype, weatherCacheV1, ...unchanged} = values;
    expect(result).toEqual({...unchanged, selectedTheme:"blue"});
});

test("reset and legacy replacement leave independent tools and private dashboard records alone", () => {
    const independent = {
        "mynt.dashboard.v1":"boards", "mynt.dashboard.studio.v1":"draft",
        "mynt.dashboard.favorites.v1":"favorites", "mynt.widget.a":"note",
        "mynt-lka-custom-locales-v1":"translations", "mynt-theme-mode":"mode"
    };
    const values = {...independent, selectedTheme:"pink", weatherApiKey:"key", weatherCacheV1:"stale"};
    expect(run("replaceSettings([]); ({...localStorage})", values)).toEqual(independent);
    const entries = Object.keys(independent).map(key => [key, "replacement"]);
    expect(run("replaceSettings(" + JSON.stringify(entries) + "); ({...localStorage})", values)).toEqual(independent);
});

test("the private data archive rebuilds only closed, offline widget records", () => {
    const pack = {format:"mynt-dashboard-data",version:1,boards:[{name:"Private",widgets:[
        {type:"notes",data:{active:"a",notes:[{id:"a",text:"<b>plain text</b>",pinned:false}]}}
    ]}]};
    const validate = value => run("validateDashboardArchive(" + JSON.stringify(value) + ",catalog)");
    expect(validate(pack)[0].tiles).toEqual([catalog.tile("notes")]);
    for (const type of ["weather","rss","github","constructor","custom","../module.js"]) {
        const changed = structuredClone(pack);
        changed.boards[0].widgets[0].type = type;
        expect(() => validate(changed)).toThrow();
    }
    for (const extra of [{url:"https://example.com"}, {active:true}, {module:"file.js"}, {id:"old-id"}]) {
        const changed = structuredClone(pack);
        Object.assign(changed.boards[0].widgets[0], extra);
        expect(() => validate(changed)).toThrow();
    }
});

test("Classic selection contains only card ids and never exports personal summaries", async () => {
    const values = {classicWidgets:'["today","notes"]', "mynt.widget.classic-notes":"private"};
    expect((await run("createSettingsBackup()",values)).localStorage).toEqual({classicWidgets:values.classicWidgets});
    for (const list of ['["notes","notes"]','["today","weather"]','["<script>"]','{}']) {
        expect(run('validStoredSetting(["classicWidgets",localStorage.classicWidgets])', {classicWidgets:list})).toBe(false);
    }
});

test("new offline records reject unknown fields and invalid drawing or timer data", () => {
    const records = {
        palette:{seed:"#0a9bed",variation:2,swatches:Array(4).fill({hex:"#35db9a",locked:false})},
        sketch:{aspect:1,size:5,color:"#112233",strokes:[{color:"#aabbcc",size:28,points:[1,2,3,4]}]},
        water:{day:"2026-12-28",count:5,goal:10},
        meeting:{instant:1800000000000,zones:["Europe/Paris","Asia/Tokyo"]},
        stopwatch:{startedAt:null,elapsed:45000,laps:[1234,20000]}
    };
    const valid = (type, record) => run("validOfflineData(" + JSON.stringify(type) + "," + JSON.stringify(record) + ")");
    for (const [type,record] of Object.entries(records)) {
        expect(valid(type,record), type).toBe(true);
        expect(valid(type,{...record,script:"extra"})).toBe(false);
    }
    expect(valid("palette",{...records.palette,swatches:Array(4).fill({hex:"red",locked:true})})).toBe(false);
    expect(valid("water",{...records.water,goal:-1})).toBe(false);
    expect(valid("meeting",{...records.meeting,zones:["UTC","invalid/zone"]})).toBe(false);
    expect(valid("stopwatch",{...records.stopwatch,laps:[20000,1]})).toBe(false);
    expect(valid("stopwatch",{...records.stopwatch,startedAt:100})).toBe(false);
    for (const points of [[0,1,2],[4096,1],Array(9602).fill(0)]) {
        expect(valid("sketch",{...records.sketch,strokes:[{...records.sketch.strokes[0],points}]})).toBe(false);
    }
});
