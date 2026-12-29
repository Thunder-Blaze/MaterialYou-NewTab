/*
 * Material You NewTab
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// Use the clock's existing tick so an open tab can change greetings at noon.
// A hint is never persisted, and never replaces a user's text or active edit.
function setUserTextPlaceholder(text) {
    const field = document.getElementById("userText");
    if (field.dataset.placeholder === text) return;
    field.dataset.placeholder = text;
    if (document.activeElement !== field && !localStorage.getItem("userText")) {
        field.textContent = text;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const userTextDiv = document.getElementById("userText");
    const userTextCheckbox = document.getElementById("userTextCheckbox");

    // Load and apply the checkbox state
    const isUserTextVisible = localStorage.getItem("userTextVisible") !== "false";
    userTextCheckbox.checked = isUserTextVisible;
    userTextDiv.style.display = isUserTextVisible ? "block" : "none";

    // Toggle userText display based on checkbox state
    userTextCheckbox.addEventListener("change", () => {
        const isVisible = userTextCheckbox.checked;
        userTextDiv.style.display = isVisible ? "block" : "none";
        localStorage.setItem("userTextVisible", isVisible);
    });

    const storedValue = localStorage.getItem("userText");
    if (storedValue) userTextDiv.textContent = storedValue;

    // Handle input event
    userTextDiv.addEventListener("input", function () {
        if (userTextDiv.textContent.trim()) localStorage.setItem("userText", userTextDiv.textContent);
        else localStorage.removeItem("userText");
    });

    // Remove placeholder text when the user starts editing
    userTextDiv.addEventListener("focus", function () {
        if (!localStorage.getItem("userText")) {
            userTextDiv.textContent = "";  // Clear the placeholder when focused
        }
    });

    // Restore placeholder if the user leaves the div empty after editing
    userTextDiv.addEventListener("blur", function () {
        if (!userTextDiv.textContent.trim()) {
            userTextDiv.textContent = userTextDiv.dataset.placeholder || "";
        }
    });
});
