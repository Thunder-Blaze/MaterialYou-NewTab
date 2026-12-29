/*
 * Skylight
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */


// The language resolver also works when migration writes exceed the quota.
const currentLanguage = resolvedLanguage;
const isRTL = rtlLanguages.includes(currentLanguage);

// ------------Showing & Hiding Menu-bar ---------------
const menuButton = document.getElementById("menuButton");
const menuBar = document.getElementById("menuBar");
const menuCont = document.getElementById("menuCont");
const optCont = document.getElementById("optCont");
const overviewPage = document.getElementById("overviewPage");
const shortcutEditPage = document.getElementById("shortcutEditPage");
const shortcutEditButton = document.getElementById("shortcutEditButton");
const backButton = document.getElementById("backButton");
const menuCloseButton = document.getElementById("menuCloseButton");

// Keep these elements in place for the existing styling, command and translation hooks.
function settingsButton(element, label) {
    element.setAttribute("role", "button");
    element.tabIndex = 0;
    if (label) element.setAttribute("aria-label", label);
    element.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) element.click();
    });
}

settingsButton(menuButton, getTranslation("settingsSectionTitle"));
menuButton.setAttribute("aria-haspopup", "dialog");
menuButton.setAttribute("aria-controls", menuBar.id);
menuButton.setAttribute("aria-expanded", "false");
menuBar.setAttribute("role", "dialog");
menuBar.setAttribute("aria-modal", "true");
menuBar.setAttribute("aria-label", getTranslation("settingsSectionTitle"));
menuBar.inert = true;

let settingsPanel;
let closingSlide;
let overviewScroll = 0;

// Set the destination immediately. CSS handles the transition, so a quick Back
// or reopen cannot run a stale timeout or leave two pages in the tab order.
function showSettingsPage(editing) {
    if (editing) {
        overviewScroll = optCont.scrollTop;
        optCont.classList.add("switching");
    }
    overviewPage.hidden = overviewPage.inert = editing;
    shortcutEditPage.hidden = shortcutEditPage.inert = !editing;
    settingsPanel.finder.hidden = editing;
    optCont.scrollTop = editing ? 0 : overviewScroll;
}

function openMenuBar(focusSearch = true) {
    if (!menuBar.inert) return;
    settingsPanel ??= setupSettingsAccess();
    closingSlide = null;
    menuBar.inert = false;
    menuBar.style.display = "block";
    menuButton.setAttribute("aria-expanded", "true");
    optCont.classList.remove("switching");
    overviewScroll = 0;
    showSettingsPage(false);
    settingsPanel.open(focusSearch);
}

function closeMenuBar({ immediate = false } = {}) {
    if (menuBar.inert) return;
    settingsPanel.close();
    menuBar.inert = true;
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.focus({ preventScroll: true });

    // Keep the panel painted until its slide ends, including in browsers
    // without discrete display transitions. Reopening cancels the exit.
    const slide = !immediate && menuCont.getAnimations().find(a => a.transitionProperty === "transform");
    closingSlide = slide;
    const hide = () => {
        if (closingSlide !== slide) return;
        closingSlide = null;
        menuBar.style.display = "none";
    };
    if (slide) slide.finished.then(hide, hide);
    else hide();
}

menuButton.addEventListener("click", event => {
    // Keyboard activation and the extension command both dispatch a click
    // without a pointer click count. A tap must not summon a software keyboard.
    if (menuBar.inert) openMenuBar(event.detail === 0);
    else closeMenuBar();
});
menuBar.addEventListener("click", event => {
    if (event.target === menuBar) closeMenuBar();
});
menuCloseButton.addEventListener("click", closeMenuBar);

shortcutEditButton.addEventListener("click", () => {
    showSettingsPage(true);
    backButton.focus({ preventScroll: true });
});

backButton.addEventListener("click", () => {
    showSettingsPage(false);
    shortcutEditButton.focus({ preventScroll: true });
});
