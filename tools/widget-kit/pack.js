import { catalog, MAX_TILES, validatePack } from "../../dashboard/catalog.js";

export function checkSize(size) {
    if (size > 65536) throw new Error("File exceeds the 64 KiB import limit.");
}

// Reuse the importer to narrow down a bad tile without maintaining a second schema.
function diagnose(pack) {
    if (Array.isArray(pack?.tiles)) {
        if (pack.tiles.length > MAX_TILES) return `Expected at most ${MAX_TILES} tiles.`;
        try { validatePack({...pack, tiles: []}); }
        catch { return "Check the top-level layout fields."; }
        for (const [index, tile] of pack.tiles.entries()) {
            try { validatePack({...pack, tiles: [tile]}); }
            catch {
                return `Check tiles[${index}]. ` + (catalog.has(tile?.type)
                    ? "Check the fields and values for this widget."
                    : "Unknown or missing widget type.");
            }
        }
    }
    return "Check the layout format, version and fields.";
}

export function parsePack(bytes) {
    checkSize(bytes.byteLength);
    let pack;
    try { pack = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(bytes)); }
    catch (error) {
        const location = error.message.match(/line \d+ column \d+/)?.[0];
        throw new Error("Expected UTF-8 JSON" + (location ? " at " + location : "") + ".");
    }
    try { return validatePack(pack); }
    catch (error) { throw new Error(error.message + " " + diagnose(pack)); }
}
