// Keep the saved engine preference when the search bar itself is hidden.
// Studio can also run standalone, without the new tab's language script.
export function searchRequirement(search, engines, id) {
    const hint = document.createElement("small");
    hint.className = "st-hint";
    hint.id = id;
    const label = search.closest("label").querySelector("span");
    function update() {
        engines.disabled = !search.checked;
        hint.hidden = search.checked;
        if (search.checked) {
            engines.removeAttribute("aria-describedby");
        } else {
            const message = globalThis.getTranslation?.("enableSettingHint") || "Turn on {setting} first.";
            const name = label.textContent === "Search" ? globalThis.getTranslation?.("searchSectionTitle") : null;
            hint.textContent = message.replace("{setting}", name || label.textContent);
            engines.setAttribute("aria-describedby", id);
        }
    }
    search.addEventListener("change", update);
    update();
    return hint;
}
