/*
 * Material You New Tab
 * Copyright (c) 2024-2026 Prem, 2023-2025 XengShi
 * Licensed under the GNU General Public License v3.0 (GPL-3.0)
 */

// Location is authenticated input, never part of the stored record. Only the
// same location and language can open a cached forecast. Keep the non-exportable
// key separate from settings and the wallpaper database used for backups.
const weatherCache = (() => {
    const cacheKey = "weatherCacheV1";
    let revision = 0;
    const legacyKeys = ["weatherParsedLocation", "weatherParsedData", "weatherParsedTime", "weatherParsedLang", "cryptoKey"];
    legacyKeys.forEach(key => localStorage.removeItem(key));

    async function getKey(create) {
        // Generate outside the transaction. Concurrent tabs then check and
        // insert in one read/write transaction, so neither overwrites a key.
        const candidate = create && await crypto.subtle.generateKey(
            { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
        );
        return new Promise((resolve, reject) => {
            const request = indexedDB.open("mynt-weather", 1);
            request.onupgradeneeded = () => request.result.createObjectStore("keys");
            request.onblocked = () => reject(new Error("Weather storage blocked"));
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains("keys")) {
                    db.close();
                    reject(new Error("Weather key store unavailable"));
                    return;
                }
                const tx = db.transaction("keys", create ? "readwrite" : "readonly");
                const store = tx.objectStore("keys");
                const existing = store.get("forecast");
                existing.onsuccess = () => {
                    if (!existing.result && candidate) store.add(candidate, "forecast");
                };
                tx.oncomplete = () => resolve(existing.result || candidate);
                tx.onabort = () => reject(tx.error);
                db.close();
            };
        });
    }

    function algorithm(iv, location, language, time) {
        const additionalData = new TextEncoder().encode(JSON.stringify([location, language, time]));
        return { name: "AES-GCM", iv, additionalData };
    }

    async function read(location, language, maxAge) {
        try {
            const entry = JSON.parse(localStorage.getItem(cacheKey));
            if (!entry || !Number.isFinite(entry.time)) return null;
            const age = Date.now() - entry.time;
            if (age < 0 || age > maxAge) {
                localStorage.removeItem(cacheKey);
                return null;
            }
            const key = await getKey(false);
            if (!key) return null;
            const bytes = await crypto.subtle.decrypt(
                algorithm(new Uint8Array(entry.iv), location, language, entry.time),
                key, Uint8Array.from(atob(entry.data), c => c.charCodeAt(0))
            );
            return JSON.parse(new TextDecoder().decode(bytes));
        } catch {
            // A changed query, unavailable key, or damaged entry is a cache miss.
            return null;
        }
    }

    async function write(location, language, forecast) {
        const current = ++revision;
        try {
            const key = await getKey(true);
            const time = Date.now();
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const bytes = await crypto.subtle.encrypt(
                algorithm(iv, location, language, time), key,
                new TextEncoder().encode(JSON.stringify(forecast))
            );
            if (revision !== current || localStorage.getItem("hideWeatherVisible") === "true") return;
            const data = btoa(String.fromCharCode(...new Uint8Array(bytes)));
            localStorage.setItem(cacheKey, JSON.stringify({ time, iv: Array.from(iv), data }));
        } catch {
            // Without protected storage, display the forecast without caching it.
        }
    }

    return {
        read, write,
        clear() {
            revision++;
            localStorage.removeItem(cacheKey);
        },
        isCacheKey: key => key === cacheKey || legacyKeys.includes(key)
    };
})();
