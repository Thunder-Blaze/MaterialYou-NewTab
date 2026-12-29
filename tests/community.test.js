import {afterEach, expect, test, vi} from "vitest";
import {install, share, validatePack} from "../dashboard/catalog.js";
import {curatedPacks, fetchPack, packURL} from "../dashboard/community.js";

// The real dialog and file downloads are exercised in community.py.
vi.mock("../dashboard/ui.js", () => ({action: vi.fn(), button: vi.fn(), dialog: {}, download: vi.fn(), el: vi.fn(), show: vi.fn()}));

const file = "https://packs.example.org/one.mynt.json";
const pack = curatedPacks()[0].pack;
const json = JSON.stringify(pack);
const read = (url = file, signal = new AbortController().signal) => fetchPack(url, signal);

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

test("bundled layouts are distinct, self-contained and round-trip through the catalog", () => {
    const entries = curatedPacks();
    expect(entries.length).toBeGreaterThanOrEqual(6);
    expect(entries.length).toBeLessThanOrEqual(10);
    expect(new Set(entries.map(e => e.category))).toEqual(new Set(["Study", "Work", "Wellbeing", "Coding", "Reading"]));
    expect(new Set(entries.map(e => e.pack.name)).size).toBe(entries.length);
    expect(new Set(entries.map(e => e.pack.tiles.map(t => t.type).join(","))).size).toBe(entries.length);
    for (const {pack} of entries) {
        expect(share(install(validatePack(pack)))).toEqual(pack);
        expect(pack.tiles.every(t => !t.hidden)).toBe(true);
        expect(pack.tiles.reduce((n, t) => n + t.width * t.height, 0)).toBe(8);
    }
    entries[0].pack.tiles.at(-1).entries[0][1] = "Edited in the preview";
    expect(curatedPacks()[0].pack).toEqual(pack);
});

test("the reviewed file URL matches the canonical HTTPS destination", () => {
    expect(packURL(" HTTPS://PACKS.EXAMPLE.ORG:443/files/../one.mynt.json ")).toBe(file);
    expect(packURL("https://münich.example.org/🥑.JSON")).toBe("https://xn--mnich-kva.example.org/%F0%9F%A5%91.JSON");
});

test("invalid, ambiguous, private and credential-bearing destinations never reach fetch", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    for (const value of [
        "", null, {}, "one.json", "//packs.example.org/x.json", "https:////packs.example.org/x.json",
        "http://packs.example.org/one.json", "file:///tmp/local.json", "data:application/json,{}",
        "javascript:alert(1)", "https://packs.example.org/file.js", file + "?raw=1", file + "#section",
        "https://reader:secret@packs.example.org/file.json", "https://@packs.example.org/file.json",
        "https://packs.example.org:8443/file.json", "https://packs.example.org\\@other.example.org/file.json",
        "https://packs.example.org/a\nb.json", file + "/more", file + "a".repeat(2050) + ".json",
        ...["localhost", "printer", "a.local", "a.localhost", "a.internal", "a.home.arpa",
            "10.0.0.4", "127.0.0.1", "127.1", "0x7f000001", "2130706433", "169.254.169.254",
            "[::1]", "[::ffff:127.0.0.1]", "example..org", "-packs.example.org"].map(host => "https://" + host + "/file.json")
    ]) {
        expect(packURL(value), String(value)).toBe("");
        await expect(read(value)).rejects.toThrow(/HTTPS/);
    }
    expect(fetch).not.toHaveBeenCalled();
});

test("the only request is a credential-free, non-redirecting CORS read of the reviewed file", async () => {
    const fetch = vi.fn(async () => new Response(json));
    vi.stubGlobal("fetch", fetch);
    await expect(read()).resolves.toEqual(pack);
    expect(fetch).toHaveBeenCalledTimes(1);
    const req = new Request(...fetch.mock.calls[0]);
    expect(req).toMatchObject({
        url: file, method: "GET", mode: "cors", credentials: "omit", redirect: "error",
        cache: "no-store", referrerPolicy: "no-referrer"
    });
    expect([...req.headers]).toEqual([["accept", "application/json"]]);
});

test("checks both declared length and decoded bytes across chunk boundaries", async () => {
    const encoded = new TextEncoder().encode(json);
    const exact = new Uint8Array(65536).fill(32);
    exact.set(encoded);
    const cancel = vi.fn();
    const fetch = vi.fn()
        .mockResolvedValueOnce(new Response(exact))
        .mockResolvedValueOnce(new Response(json, {headers: {"content-length": "65537"}}))
        .mockResolvedValueOnce(new Response(new ReadableStream({
            start(controller) {
                controller.enqueue(exact);
                controller.enqueue(new Uint8Array([32]));
            },
            cancel
        }), {headers: {"content-length": "4"}}));
    vi.stubGlobal("fetch", fetch);
    await expect(read()).resolves.toEqual(pack);
    await expect(read()).rejects.toThrow(/64 KB/);
    await expect(read()).rejects.toThrow(/64 KB/);
    expect(cancel).toHaveBeenCalledOnce();
});

test("malformed data and fields outside the catalog schema fail closed", async () => {
    const encoded = new TextEncoder().encode(json);
    encoded[json.indexOf(pack.name)] = 0xff;
    for (const body of [
        "<html>login page</html>", "{}", "{", encoded, JSON.stringify({...pack, version: 2}),
        JSON.stringify({...pack, script: "alert(1)"}),
        JSON.stringify({...pack, tiles: [{...pack.tiles[0], url: file}]})
    ]) {
        vi.stubGlobal("fetch", async () => new Response(body));
        await expect(read()).rejects.toThrow(/not a valid Skylight/);
    }
});

test("network errors offer a local fallback and HTTP errors never preview a body", async () => {
    vi.stubGlobal("fetch", vi.fn()
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce(new Response(json, {status: 404}))
        .mockResolvedValueOnce(new Response(null, {status: 204})));
    await expect(read()).rejects.toThrow(/CORS.*Import pack/);
    await expect(read()).rejects.toThrow(/HTTP 404/);
    await expect(read()).rejects.toThrow(/empty/);
});

test("cancellation suppresses late replies and prevents an already cancelled request", async () => {
    const controller = new AbortController();
    const fetch = vi.fn(async () => {
        controller.abort();
        return new Response(json);
    });
    vi.stubGlobal("fetch", fetch);
    await expect(read(file, controller.signal)).rejects.toMatchObject({name: "AbortError"});
    await expect(read(file, controller.signal)).rejects.toMatchObject({name: "AbortError"});
    expect(fetch).toHaveBeenCalledOnce();
});

test("the timeout also stops a stalled response stream", async () => {
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    const cancel = vi.fn();
    const stalled = new ReadableStream({
        start(controller) { controller.enqueue(new TextEncoder().encode("{")); },
        pull() { deadline.abort(); },
        cancel
    });
    vi.stubGlobal("fetch", async () => new Response(stalled));
    await expect(read()).rejects.toThrow(/timed out/);
    expect(timeout).toHaveBeenCalledWith(12_000);
    expect(cancel).toHaveBeenCalledOnce();
});
