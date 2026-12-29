/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */


// -------------------------- Wallpaper -----------------------------
const dbName = "ImageDB";
const storeName = "backgroundImages";
const timestampKey = "lastUpdateTime"; // Key to store last update time
const imageTypeKey = "imageType"; // Key to store the type of image ("random" or "upload")

// Use the saved hint for widget styling while IndexedDB loads the actual image.
if (localStorage.getItem("hasWallpaper") === "true") {
    document.body.dataset.bg = "wallpaper";
}

// A newer upload or clear must supersede any pending fetch or decode.
let wallpaperRevision = 0;

function invalidateWallpaper() {
    wallpaperRevision++;
}

async function setBackground(blob, { saveAs, revision } = {}) {
    const image = new Image();
    image.id = "bg-img";
    image.alt = "";
    image.src = URL.createObjectURL(blob);
    try {
        // Validate off-screen so a broken image never replaces a usable wallpaper.
        await image.decode();
        if (revision !== wallpaperRevision) return;
        if (saveAs) {
            await saveImageToIndexedDB(blob, saveAs === "random", revision);
            if (revision !== wallpaperRevision) return;
        }

        const previous = document.getElementById("bg-img");
        previous.replaceWith(image);
        if (previous.src) URL.revokeObjectURL(previous.src);
        toggleBackgroundType(true);
    } finally {
        if (!image.isConnected) URL.revokeObjectURL(image.src);
    }
}

// Open IndexedDB database
function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, 1);
        request.onupgradeneeded = function (event) {
            const db = event.target.result;
            db.createObjectStore(storeName);
        };
        request.onsuccess = (event) => resolve(event.target.result);
        request.onerror = (event) => reject("Database error: " + event.target.errorCode);
    });
}

// Save image Blob, timestamp, and type to IndexedDB
async function saveImageToIndexedDB(imageBlob, isRandom, revision) {
    const db = await openDatabase();
    if (revision !== wallpaperRevision) {
        db.close();
        return;
    }
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);

        store.put(imageBlob, "backgroundImage");
        store.put(new Date().toISOString(), timestampKey);
        store.put(isRandom ? "random" : "upload", imageTypeKey);

        transaction.oncomplete = () => resolve();
        transaction.onerror = (event) => reject("Transaction error: " + event.target.errorCode);
    });
}

// Load image Blob, timestamp, and type from IndexedDB
async function loadImageAndDetails() {
    const db = await openDatabase();
    return Promise.all([
        getFromStore(db, "backgroundImage"),
        getFromStore(db, timestampKey),
        getFromStore(db, imageTypeKey)
    ]);
}

function getFromStore(db, key) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readonly");
        const store = transaction.objectStore(storeName);
        const request = store.get(key);

        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => reject("Request error: " + event.target.errorCode);
    });
}

// Clear image data from IndexedDB
async function clearImageFromIndexedDB() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        store.delete("backgroundImage");
        store.delete(timestampKey);
        store.delete(imageTypeKey);

        transaction.oncomplete = () => resolve();
        transaction.onerror = (event) => reject("Delete error: " + event.target.errorCode);
    });
}

// Handle file input and save image as upload
document.getElementById("imageUpload").addEventListener("change", async function (event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    await wallpaperReady;
    try {
        await setBackground(file, { saveAs: "upload", revision: ++wallpaperRevision });
    } catch (error) {
        console.error("Unable to set uploaded wallpaper:", error);
    }
});

// Fetch and apply random image as background
const RANDOM_IMAGE_URL = "https://picsum.photos/1920/1080";
let randomImageRunning = false;
let nextWallpaperCommand = 0;

async function applyRandomImage(showConfirmation = true) {
    if (randomImageRunning || (!showConfirmation && performance.now() < nextWallpaperCommand)) return;
    randomImageRunning = true;
    try {
        if (showConfirmation && !(await confirmPrompt(
            translations[currentLanguage]?.confirmWallpaper || translations["en"].confirmWallpaper
        ))) return;

        const revision = ++wallpaperRevision;
        const response = await fetch(RANDOM_IMAGE_URL, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        await wallpaperReady;
        if (revision !== wallpaperRevision) return;
        await setBackground(blob, { saveAs: "random", revision });
    } catch (error) {
        console.error("Error fetching random image:", error);
    } finally {
        randomImageRunning = false;
        if (!showConfirmation) nextWallpaperCommand = performance.now() + 1000;
    }
}

// Function to update the background type attribute
function toggleBackgroundType(hasWallpaper) {
    document.body.dataset.bg = hasWallpaper ? "wallpaper" : "color";
    try {
        if (hasWallpaper) localStorage.setItem("hasWallpaper", "true");
        else localStorage.removeItem("hasWallpaper");
    } catch (error) {
        // The hint is optional. A full localStorage must not hide a valid IndexedDB image.
        console.warn("Unable to cache wallpaper state:", error);
    }
}

// Restore first so an unsuccessful daily refresh leaves yesterday's image visible.
async function restoreWallpaper() {
    const revision = wallpaperRevision;
    let needsRefresh = false;
    try {
        const [blob, savedTimestamp, imageType] = await loadImageAndDetails();
        if (revision !== wallpaperRevision) return false;
        const lastUpdate = new Date(savedTimestamp);
        if (!blob || !savedTimestamp || isNaN(lastUpdate)) {
            toggleBackgroundType(false);
            return;
        }

        needsRefresh = imageType !== "upload" && lastUpdate.toDateString() !== new Date().toDateString();
        await setBackground(blob, { revision });
    } catch (error) {
        if (revision !== wallpaperRevision) return false;
        console.warn("Unable to load image details:", error);
        toggleBackgroundType(false);
    }
    return revision === wallpaperRevision && needsRefresh;
}

// Event listeners for buttons
document.getElementById("uploadTrigger").addEventListener("click", () =>
    document.getElementById("imageUpload").click()
);

document.getElementById("clearImage").addEventListener("click", async function () {
    try {
        await wallpaperReady;
        const [blob] = await loadImageAndDetails();
        if (!blob) {
            await alertPrompt(translations[currentLanguage]?.Nobackgroundset || translations["en"].Nobackgroundset);
            return;
        }

        const confirmationMessage = translations[currentLanguage]?.clearbackgroundimage || translations["en"].clearbackgroundimage;
        if (await confirmPrompt(confirmationMessage)) {
            const revision = ++wallpaperRevision;
            await clearImageFromIndexedDB();
            if (revision !== wallpaperRevision) return;
            const image = document.getElementById("bg-img");
            if (image.src) URL.revokeObjectURL(image.src);
            image.removeAttribute("src");
            toggleBackgroundType(false);
        }
    } catch (error) {
        console.error(error);
    }
});

document.getElementById("randomImageTrigger").addEventListener("click", () => applyRandomImage());

const wallpaperReady = restoreWallpaper();
wallpaperReady.then(needsRefresh => {
    if (needsRefresh) applyRandomImage(false);
});
