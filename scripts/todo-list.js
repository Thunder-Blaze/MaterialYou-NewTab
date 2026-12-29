/*
 * Material You NewTab
 * Copyright (c) 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

// ----------------------------------- To Do List ----------------------------------------
// DOM Variables
const todoContainer = document.getElementById("todoContainer");
const todoListCont = document.getElementById("todoListCont");
const todoulList = document.getElementById("todoullist");
const todoAdd = document.getElementById("todoAdd");
const todoInput = document.getElementById("todoInput");

// Both the popover and Today use the original task IDs and localStorage record.
// Always apply one change to the latest data, including changes from another tab
// whose storage event may still be queued.
window.myntTodos = (() => {
    const changes = new EventTarget();
    let tasks = {};
    let lastJSON;
    let midnight;

    function refresh(change) {
        try {
            const raw = localStorage.getItem("todoList");
            let saved;
            try {
                saved = JSON.parse(raw);
            } catch {
                saved = null;
            }
            const next = Object.fromEntries(Object.entries(saved || {}).filter(([, task]) =>
                typeof task?.title === "string"));

            // Migrate the old locale-dependent date without resetting tasks today.
            const now = new Date();
            const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
                .map(n => String(n).padStart(2, "0")).join("-");
            const previous = localStorage.getItem("todoLastUpdateDate");
            if (previous !== today && previous !== now.toLocaleDateString()) {
                for (const [id, task] of Object.entries(next)) {
                    if (task.pinned) task.status = "pending";
                    else if (task.status === "completed") delete next[id];
                }
            }

            if (change) change(next);
            const json = JSON.stringify(next);
            if (json !== (raw ?? "{}")) localStorage.setItem("todoList", json);
            if (previous !== today) localStorage.setItem("todoLastUpdateDate", today);
            if (lastJSON !== json) {
                tasks = next;
                lastJSON = json;
                changes.dispatchEvent(new Event("change"));
            }
            return true;
        } catch (error) {
            console.warn("Unable to synchronize the to-do list.", error);
            return false;
        }
    }

    function checkDay() {
        refresh();
        clearTimeout(midnight);
        const next = new Date();
        next.setHours(24, 0, 0, 0);
        midnight = setTimeout(checkDay, next.getTime() - Date.now());
    }

    window.addEventListener("storage", event => {
        if (event.key === "todoList" || event.key === "todoLastUpdateDate" || event.key === null) refresh();
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) checkDay();
    });
    window.addEventListener("pageshow", checkDay);
    checkDay();

    return {
        subscribe(render, signal) {
            const notify = () => render(Object.entries(tasks));
            changes.addEventListener("change", notify, { signal });
            notify();
        },
        add(title) {
            title = title.trim();
            if (!title) return false;
            return refresh(next => {
                let time = Date.now();
                while (Object.hasOwn(next, "t" + time)) time++;
                next["t" + time] = { title, status: "pending", pinned: false };
            });
        },
        update(id, fields) {
            return refresh(next => {
                if (Object.hasOwn(next, id)) Object.assign(next[id], fields);
            });
        },
        remove(id) {
            return refresh(next => delete next[id]);
        }
    };
})();

todoAdd.addEventListener("click", addtodoItem);
todoInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) addtodoItem();
});

function addtodoItem() {
    if (window.myntTodos.add(todoInput.value)) todoInput.value = "";
}

// Keep the input and its selection intact when unrelated tasks change mid-edit.
function createTodoItemDOM(id) {
    const li = document.createElement("li");
    li.className = "todolistitem";
    li.dataset.todoitem = id;
    const title = document.createElement("span");
    title.setAttribute("role", "checkbox");
    title.tabIndex = 0;
    title.style.overflowWrap = "anywhere";
    li.append(title);

    function action(className, label) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.setAttribute("aria-label", label);
        button.style.cssText = "border:0;padding:0;background-color:transparent;cursor:pointer";
        li.append(button);
        return button;
    }

    const edit = action("todoeditbtn", "Edit task");
    const remove = action("todoremovebtn", "Delete task");
    const pin = action("todopinbtn", "Pin task");
    remove.textContent = "×";
    remove.addEventListener("click", () => window.myntTodos.remove(id));
    pin.addEventListener("click", () => window.myntTodos.update(id, { pinned: !li.classList.contains("pinned") }));
    li.addEventListener("click", event => {
        if (event.target !== title && event.target !== li) return;
        if (li.classList.contains("edit")) return;
        const status = li.classList.contains("checked") ? "pending" : "completed";
        window.myntTodos.update(id, { status });
    });
    title.addEventListener("keydown", event => {
        if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            title.click();
        }
    });

    // Clicking the edit button a second time should only finish the current edit.
    edit.addEventListener("mousedown", event => {
        if (li.classList.contains("edit")) event.preventDefault();
    });
    edit.addEventListener("click", () => {
        if (li.classList.contains("edit")) {
            li.querySelector("input").blur();
            return;
        }
        const input = document.createElement("input");
        input.className = "edit-input";
        input.setAttribute("aria-label", "Edit task title");
        input.defaultValue = title.textContent;
        title.hidden = true;
        li.classList.add("edit");
        li.prepend(input);
        input.focus();
        input.addEventListener("keydown", event => {
            if (event.isComposing) return;
            if (event.key === "Escape") input.value = "";
            if (event.key === "Escape" || event.key === "Enter") input.blur();
        });
        input.addEventListener("blur", () => {
            const value = input.value.trim();
            input.remove();
            li.classList.remove("edit");
            title.hidden = false;
            if (li.isConnected && value && value !== input.defaultValue) {
                window.myntTodos.update(id, { title: value });
            }
        });
    });
    return li;
}

window.myntTodos.subscribe(entries => {
    const rows = new Map(Array.from(todoulList.children, li => [li.dataset.todoitem, li]));
    for (const [id, task] of entries) {
        const li = rows.get(id) || createTodoItemDOM(id);
        rows.delete(id);
        const title = li.querySelector('[role="checkbox"]');
        title.textContent = task.title;
        title.setAttribute("aria-checked", task.status === "completed");
        li.classList.toggle("checked", task.status === "completed");
        li.classList.toggle("pinned", !!task.pinned);
        li.querySelector(".todopinbtn").setAttribute("aria-pressed", !!task.pinned);
        if (!li.parentNode) todoulList.append(li);
    }
    for (const li of rows.values()) li.remove();
});

// Toggle menu and tooltip visibility
todoListCont.addEventListener("click", function (event) {
    const isMenuVisible = todoContainer.style.display === "grid";

    // Toggle menu visibility
    todoContainer.style.display = isMenuVisible ? "none" : "grid";

    // Add or remove the class to hide the tooltip
    if (!isMenuVisible) {
        todoContainer.style.animation = "panelScaleIn 200ms cubic-bezier(0.4, 0, 0.2, 1) forwards";
        todoListCont.classList.add("menu-open"); // Hide tooltip
        todoInput.focus(); // Auto focus on input box
    } else {
        //todoContainer.style.animation = "panelScaleOut 150ms cubic-bezier(0.4, 0, 1, 1) forwards";
        todoListCont.classList.remove("menu-open"); // Restore tooltip
    }
});

// Close menu when clicking outside
document.addEventListener("click", function (event) {
    const isClickInside =
        todoContainer.contains(event.target) || todoListCont.contains(event.target) || event.target.classList.contains("todoremovebtn");

    if (!isClickInside && todoContainer.style.display === "grid") {
        todoContainer.style.display = "none"; // Hide menu
        todoListCont.classList.remove("menu-open"); // Restore tooltip
    }

    event.stopPropagation();
});

// ----------------------- To Do List Toggle -----------------------------
document.addEventListener("DOMContentLoaded", function () {
    const todoListCheckbox = document.getElementById("todoListCheckbox");

    todoListCheckbox.addEventListener("change", function () {
        saveCheckboxState("todoListCheckboxState", todoListCheckbox);
        if (todoListCheckbox.checked) {
            todoListCont.style.display = "flex";
            saveDisplayStatus("todoListDisplayStatus", "flex");
        } else {
            todoListCont.style.display = "none";
            saveDisplayStatus("todoListDisplayStatus", "none");
        }
    });

    loadCheckboxState("todoListCheckboxState", todoListCheckbox);
    loadDisplayStatus("todoListDisplayStatus", todoListCont);
});
