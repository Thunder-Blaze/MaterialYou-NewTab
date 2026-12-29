import {expect, test} from "vitest";
import {defaultDesign, validDesign} from "../dashboard/design.js";
import {mount, renderDesign} from "../widgets/custom.js";

const withBlock = block => ({...defaultDesign(), blocks: [block]});

test("custom modules load without a document and defaults are independent", () => {
    expect(typeof mount).toBe("function");
    expect(typeof renderDesign).toBe("function");
    const first = defaultDesign(), second = defaultDesign();
    expect(validDesign(first)).toBe(true);
    expect(second).toEqual(first);
    first.blocks[0].text = "Edited";
    first.blocks.pop();
    expect(second).toEqual(defaultDesign());
});

test("all supported blocks, tones, alignment and size boundaries validate as plain data", () => {
    const blocks = [
        ...["heading", "text", "clock", "date", "divider"].map(kind => ({kind, text: ""})),
        {kind: "link", text: "", url: "HTTPS://münchen.example:8443/notes?q=@me#today"},
        {kind: "counter", text: "x".repeat(180), value: 100},
        {kind: "progress", text: "", value: 0},
        {kind: "counter", text: ""},
        {kind: "progress", text: ""}
    ];
    for (const tone of ["theme", "sage", "ocean", "plum", "sunset"]) {
        for (const align of ["start", "center"]) {
            expect(validDesign({title: "x".repeat(48), tone, align, blocks})).toBe(true);
        }
    }
    expect(validDesign(withBlock({kind: "text", text: "مهام\n<script>literal text</script>"}))).toBe(true);
});

test("designs have a closed shape, a visible title and one to ten complete blocks", () => {
    const design = defaultDesign();
    const block = {kind: "heading", text: "One"};
    for (const input of [null, undefined, [], {}, 1, "design", Object.create(design)]) {
        expect(validDesign(input)).toBe(false);
    }
    for (const change of [
        {title: ""}, {title: " \n\t"}, {title: "x".repeat(49)}, {title: "my\u202etitle"}, {title: 123},
        {align: "left"}, {tone: "blue"}, {tone: ["theme"]}, {css: "display:none"}, {blocks: null},
        {blocks: []}, {blocks: Array(1)}, {blocks: Array(11).fill(block)},
        {blocks: Object.assign([block], {extra: true})}, {blocks: [block, undefined]}
    ]) expect(validDesign({...design, ...change})).toBe(false);
    for (const key of Object.keys(design)) {
        const incomplete = {...design};
        delete incomplete[key];
        expect(validDesign(incomplete)).toBe(false);
    }
    for (const invalid of [
        null, 0, [], {}, {kind: "text"}, {kind: "script", text: ""}, {...block, text: 1},
        {...block, text: "x".repeat(181)}, {...block, onclick: "alert(1)"}, {...block, value: 0},
        {...block, url: "https://example.org"}, Object.assign(Object.create(block), {text: "Foo"})
    ]) expect(validDesign(withBlock(invalid))).toBe(false);
});

test("counter and progress values are optional bounded integers", () => {
    for (const kind of ["counter", "progress"]) {
        for (const value of [undefined, null, -1, 101, NaN, Infinity, 1.5, "12", true, {}]) {
            expect(validDesign(withBlock({kind, value, text: ""}))).toBe(false);
        }
        expect(validDesign(withBlock({kind, text: "", value: 43, url: "https://example.org"}))).toBe(false);
    }
});

test("links require an explicit HTTPS destination without user information", () => {
    const link = {kind: "link", text: "Open"};
    expect(validDesign(withBlock(link))).toBe(false);
    for (const url of [
        "", null, 42, ["https://example.org"], "//example.org", "/path", "https:", "https:example.org",
        "https:///example.org", "http://example.org", "javascript:alert(1)", "data:text/html,example",
        "https://me@example.org", "https://me:pw@example.org", "https://@example.org",
        "https://bad\nhost.org", "https://example.org:70000", "https://example.org\\@bad.org"
    ]) expect(validDesign(withBlock({...link, url}))).toBe(false);
    const valid = {...link, url: "https://[::1]:8080/notes/@user?q=ok"};
    expect(validDesign(withBlock(valid))).toBe(true);
    expect(validDesign(withBlock({...valid, value: 1}))).toBe(false);
});
