import {expect, test} from "vitest";
import {checkMarkup,defaultMarkup} from "../dashboard/markup.js";
import {install,share,preset,tile,parseState,validatePack} from "../dashboard/catalog.js";

test("reading a static code card only accepts presentational HTML and CSS",() => {
    const markup = defaultMarkup();
    expect(checkMarkup(markup)).toEqual(markup);
    const varied = checkMarkup({html:"<SECTION><br/><b title='A &amp; B'>Voilá</b></SECTION>",css:"b{color:var(--ink)}"});
    expect(varied.html).toBe('<section><br><b title="A &amp; B">Voilá</b></section>');
    for (const html of [
        '<script>demo()</script>', '<img src="https://example.org">', '<b onclick="demo()">A</b>',
        '<iframe></iframe>', '<base href="https://example.org">','<a href="https://example.org">A</a>',
        '<form></form>', '<span style="color:red"></span>', '<button type="submit">send</button>',
        '<svg></svg>', '<div class="a" CLASS="b">', '<div id=unquoted>', '<!--', 'a'.repeat(12001)
    ]) expect(() => checkMarkup({...markup,html})).toThrow();
    for (const css of ["@import 'https://example.org';","div { background:url(data:,test) }", "</style>", " ".repeat(12001)]) {
        expect(() => checkMarkup({...markup,css})).toThrow();
    }
});

test("personal JavaScript is never accepted as pack data or copied into a shared export",() => {
    const code = tile("code");
    const pack = {...preset("Custom"),tiles:[code]};
    const board = install(pack);
    const script = "widget.text('count', 21)";
    board.tiles[0].localScript = script;
    const saved = {boards:[board],active:board.id,library:[pack],libraryScripts:[[script]]};
    expect(parseState(JSON.stringify(saved)).boards[0].tiles[0].localScript).toBe(script);
    expect(share(board)).toEqual(pack);
    for (const invalid of [
        {...pack,libraryScripts:[[script]]},
        {...pack,tiles:[{...code,localScript:script}]},
        {...pack,tiles:[{...code,markup:{...code.markup,js:script}}]},
        {...pack,tiles:[{...tile("clock"),markup:code.markup}]}
    ]) expect(() => validatePack(invalid)).toThrow();
    for (const libraryScripts of [[],[[script,script]],[["A".repeat(8001)]],[[true]]]) {
        expect(() => parseState(JSON.stringify({...saved,libraryScripts}))).toThrow();
    }
});
