import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {expect, test} from "vitest";

// Load the same classic script as the new tab, without a browser or a network.
const target = {addEventListener() {}};
const context = {document: {...target, getElementById() {}}, window: target, searchInput: target};
runInNewContext(readFileSync(new URL("../scripts/search-suggestions.js", import.meta.url), "utf8"), context);
const answer = context.getSearchAnswer;

test("local arithmetic respects grouping, signs, powers and decimal precision", () => {
    for (const [query, text] of [
        ["= 12*7", "84"], ["(7 + 3) × 2 − 9 ÷ 3", "17"], ["2^3^2", "512"],
        ["-2^2", "-4"], ["2^-3", "0.125"], ["6 / -3", "-2"], ["12.5% * 48", "6"],
        ["0.1 + .2", "0.3"], ["-3 + 3", "0"], ["= 2025-2020", "5"], ["30/60", "0.5"],
        ["3-2/4", "2.5"], ["1/1000000", "1e-6"], ["12345678901234 + 1", "12345678901235"]
    ]) expect(answer(query), query).toEqual({text, approximate: false});
    expect(answer("1/3")).toEqual({text: "0.3333333333", approximate: true});
});

test("conversions match whole, compatible units and include the target symbol", () => {
    for (const [query, text] of [
        ["5 Miles to KM", "8.04672 km"], ["2.5ft in cm", "76.2 cm"], ["1 in to mm", "25.4 mm"],
        ["= 2 lbs in grams", "907.18474 g"], ["16 ounces to pounds", "1 lb"],
        ["-40 °C in °F", "-40 °F"], ["32f to celsius", "0 °C"], ["-459.67 °F to K", "0 K"],
        ["0 Kelvin to c", "-273.15 °C"], ["1.5 litres in ml", "1500 mL"],
        ["36 km/h to m/s", "10 m/s"], ["1.5 hr in minutes", "90 min"], ["2 days to hours", "48 h"]
    ]) expect(answer(query)?.text, query).toBe(text);
});

test("ordinary queries, invalid operations and incomplete drafts have no answer", () => {
    for (const query of [
        "", "42", "+12025550123", "-15", "2025-2026", "2026-12-30", "03/12/2025", "1-800-555-0199",
        "192.168.1.2", "example.com", "https://example.org/1+2", "1+2 recipes", "C++", "1080x1920",
        "5 kg in cm", "5 ft to feet", "8 oz to L", "6 km to go", "50 in TV", "1km to miles today",
        "-1 K to C", "2 usd to eur", "1 km to constructor", "2.3.4 + 1", "2 3+1", "2(3+1)",
        "=", "= alert(1)", "= 1; 2", "= 3 +", "= (3+4", "5+1)", "1 / 0", "(1/0)^0", "2+*^0",
        "(-1)^.5", "2^1024", "2^54 + 1 - 2^54", "= 9007199254740993-1", "= " + "((".repeat(10000)
    ]) expect(answer(query), query.slice(0, 65)).toBeNull();
});
