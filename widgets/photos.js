// Keep the actual files out of the host's JSON settings and backups.
export function listAlbums() {
    return album(null);
}

async function album(id, files) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("mynt-widget-photos", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("albums");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction("albums", files ? "readwrite" : "readonly");
            const store = transaction.objectStore("albums");
            const request = id === null ? store.getAllKeys() :
                !files ? store.get(id) : files.length ? store.put(files, id) : store.delete(id);
            transaction.oncomplete = () => resolve(request.result);
            transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}

function isImage(file) {
    return file instanceof Blob && file.size > 0 && file.type.startsWith("image/");
}

export function mount({ root, signal, read, write, locale, id }) {
    if (signal.aborted) return;

    root.innerHTML = `
        <style>
            .photos {
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
                --wash: var(--soft, var(--subtle));
                container-type: inline-size; min-height: 100%; display: flex; flex-direction: column;
                justify-content: center; gap: 8px;
            }
            .photos .art { width: min(100%, 260px); align-self: center; color: var(--accent); }
            .photos.loaded .art { display: none; }
            .photos figure { flex: 1; display: flex; flex-direction: column; gap: 6px; margin: 0; }
            .photos .frame {
                flex: 1; position: relative; min-height: 90px; background: var(--wash);
                border-radius: 20px; overflow: hidden; display: grid; place-items: center;
            }
            .photos img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
            .photos figcaption { display: flex; justify-content: space-between; gap: 8px; font-size: .87em; }
            .photos .name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
            .photos .count { flex: none; font-variant-numeric: tabular-nums; color: var(--tone); }
            .photos .toolbar, .photos .buttons { display: flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; }
            .photos .toolbar { gap: 8px 16px; }
            .photos button, .photos select {
                min-height: 38px; padding: 6px; display: inline-flex; align-items: center; justify-content: center;
                gap: 6px; border-radius: 24px; background: var(--wash); font-size: .92em; font-weight: 600;
            }
            .photos select { border: 1px solid var(--line, var(--outline)); background: var(--surface); cursor: pointer; }
            .photos button svg { flex: none; width: 21px; height: 21px; fill: currentColor; }
            .photos .step { width: 38px; }
            .photos .step:dir(rtl) svg { transform: scaleX(-1); }
            .photos .play, .photos:not(.loaded) .choose {
                min-height: 44px; padding-inline: 20px; color: var(--surface); background: var(--tone);
            }
            .photos .play { padding-inline: 15px; }
            .photos .playing { border-radius: 14px; }
            .photos .choose { padding-inline: 10px; }
            .photos .clear { background: transparent; padding-inline: 6px; }
            .photos .clear svg { width: 17px; }
            .photos button:hover { box-shadow: inset 0 0 0 24px color-mix(in srgb, currentColor 10%, transparent); }
            .photos button:active { border-radius: 10px; }
            .photos :focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
            .photos [role=status] {
                text-align: center; max-width: 34ch; margin-inline: auto; overflow-wrap: anywhere;
                font-size: .89em; line-height: 1.45; text-wrap: balance;
            }
            .photos [role=status]:empty { display: none; }
            @container (width < 250px) {
                .photos.loaded .choose svg { display: none; }
            }
            @container (width < 220px) {
                .photos .buttons { gap: 3px; }
                .photos .play { padding-inline: 10px; }
                .photos .choose { padding-inline: 8px; }
                .photos .clear svg { display: none; }
            }
            @media (prefers-reduced-motion: no-preference) {
                .photos button { transition: border-radius .16s, box-shadow .16s; }
            }
        </style>
        <div class="photos">
            <svg class="art" viewBox="0 0 232 120" aria-hidden="true">
                <path fill="var(--wash)" d="M25 74C17 39 57 24 89 28S151-6 191 22s20 89-31 87S37 125 25 74Z"/>
                <g transform="rotate(11 134 59)">
                    <rect x="78" y="14" width="112" height="90" rx="12" fill="currentColor" opacity=".32"/>
                    <rect x="84" y="20" width="100" height="78" rx="8" fill="var(--surface)"/>
                    <path d="M122 84q24-70 51-39v39Z" fill="currentColor" opacity=".55"/>
                </g>
                <g transform="rotate(-9 102 64)">
                    <rect x="45" y="18" width="114" height="91" rx="12" fill="var(--tone)"/>
                    <rect x="47" y="20" width="110" height="87" rx="10" fill="var(--surface)"/>
                    <rect x="53" y="26" width="98" height="68" rx="6" fill="var(--wash)"/>
                    <circle cx="78" cy="46" r="10" fill="currentColor"/>
                    <path fill="currentColor" opacity=".5" d="m53 82 26-21q6-5 13 0l36 33H59q-6 0-6-6Z"/>
                    <path fill="var(--tone)" d="m71 94 45-48q6-7 12 0l23 26v16q0 6-6 6Z"/>
                    <path fill="var(--surface)" d="m108 55 8-9q6-7 12 0l8 9-10-3-5 5-6-5Z"/>
                </g>
                <path fill="currentColor" d="M39 5q0 13 13 13-13 0-13 13 0-13-13-13 13 0 13-13Zm154 66q0 16 16 16-16 0-16 16 0-16-16-16 16 0 16-16Z"/>
                <circle cx="199" cy="59" r="3" fill="var(--tone)"/>
            </svg>
            <figure hidden>
                <div class="frame"><img alt=""><span hidden>Unable to display photo</span></div>
                <figcaption aria-live="polite" aria-atomic="true">
                    <bdi class="name"></bdi><bdi class="count" dir="ltr"></bdi>
                </figcaption>
            </figure>
            <div class="toolbar">
                <div class="buttons controls" hidden>
                    <button class="step previous" type="button" aria-label="Previous" title="Previous photo">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5H5v14h2Zm12 0L9 12l10 7Z"/></svg>
                    </button>
                    <button class="play" type="button" aria-label="Play" title="Play slideshow">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>
                    </button>
                    <button class="step next" type="button" aria-label="Next" title="Next photo">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2ZM5 5l10 7-10 7Z"/></svg>
                    </button>
                    <select aria-label="Time per photo" title="Time per photo"></select>
                </div>
                <div class="buttons">
                    <button type="button" class="choose">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M18 2v3h-3v2h3v3h2V7h3V5h-3V2ZM5 4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7h-2v7H5V6h8V4Zm1 13h12l-4-6-3 4-2-3Z"/>
                        </svg><span>Choose photos</span>
                    </button>
                    <button type="button" class="clear" title="Delete saved photos from this browser"
                            aria-description="Removing the widget keeps your photos. Clear deletes the saved album." hidden>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h5v2H3V5h5Zm-4 6h14l-1 12H6Zm4 2v8h2v-8Zm4 0v8h2v-8Z" fill-rule="evenodd"/></svg>Clear
                    </button>
                </div>
            </div>
            <input type="file" accept="image/*" multiple hidden>
            <div role="status" dir="auto">Loading photos…</div>
        </div>`;
    const panel = root.querySelector(".photos");
    const slide = root.querySelector("figure");
    const image = root.querySelector("img");
    const error = root.querySelector(".frame span");
    const caption = root.querySelector("figcaption");
    const name = root.querySelector(".name");
    const count = root.querySelector(".count");
    const controls = root.querySelector(".controls");
    const picker = root.querySelector("input");
    const status = root.querySelector("[role=status]");
    const choose = root.querySelector(".choose");
    const clear = root.querySelector(".clear");
    const play = root.querySelector(".play");
    const delay = root.querySelector("select");

    let files = [];
    let position = 0;
    let url;
    let timer;
    const number = new Intl.NumberFormat(locale);
    choose.addEventListener("click", () => picker.click(), { signal });
    clear.addEventListener("click", () => {
        replace([]);
        choose.focus();
    }, { signal });
    root.querySelector(".previous").addEventListener("click", () => show(position - 1), { signal });
    root.querySelector(".next").addEventListener("click", () => show(position + 1), { signal });
    play.addEventListener("click", () => timer ? pause() : start(), { signal });
    const seconds = read()?.seconds;
    const interval = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "narrow" });
    for (const duration of [5, 10, 30, 60]) {
        delay.add(new Option(interval.format(duration), duration, false, duration === seconds));
    }
    delay.addEventListener("change", () => {
        if (timer) start();
        if (!write({ seconds: Number(delay.value) })) status.textContent = "Interval applies to this tab only.";
    }, { signal });

    function setPlaying(playing) {
        play.classList.toggle("playing", playing);
        play.setAttribute("aria-label", playing ? "Pause" : "Play");
        play.title = playing ? "Pause slideshow" : "Play slideshow";
        play.querySelector("path").setAttribute("d", playing ? "M6 4h4v16H6Zm8 0h4v16h-4Z" : "M7 4v16l12-8Z");
        caption.setAttribute("aria-live", playing ? "off" : "polite");
    }

    function start() {
        clearInterval(timer);
        setPlaying(true);
        timer = setInterval(() => {
            if (!document.hidden) show(position + 1);
        }, Number(delay.value) * 1000);
    }

    function pause() {
        clearInterval(timer);
        timer = undefined;
        setPlaying(false);
    }

    function release() {
        image.removeAttribute("src");
        if (url) URL.revokeObjectURL(url);
        url = undefined;
    }

    function show(index) {
        release();
        position = (index + files.length) % files.length;
        const file = files[position];
        image.alt = file.name || "Local photo";
        name.textContent = name.title = image.alt;
        count.textContent = `${number.format(position + 1)} / ${number.format(files.length)}`;
        image.hidden = false;
        error.hidden = true;
        url = URL.createObjectURL(file);
        image.src = url;
    }
    image.addEventListener("error", () => {
        if (!url) return;
        image.hidden = true;
        error.hidden = false;
    }, { signal });

    function render(list) {
        pause();
        files = list;
        panel.classList.toggle("loaded", files.length > 0);
        slide.hidden = clear.hidden = !files.length;
        choose.querySelector("span").textContent = files.length ? "Replace photos" : "Choose photos";
        controls.hidden = files.length < 2;
        if (files.length) show(0);
        else {
            release();
            image.alt = name.textContent = name.title = count.textContent = "";
        }
        status.textContent = files.length ? "" : "Choose local photos. Your slideshow stays in this browser.";
    }

    // A slow restore or save must never overwrite a newer selection.
    function replace(list) {
        render(list);
        album(id, list).catch(() => {
            if (signal.aborted || files !== list) return;
            status.textContent = list.length
                ? "Photos are available in this tab only. The saved album could not be updated."
                : "Could not clear saved photos. They may return on reload.";
        });
    }
    picker.addEventListener("change", () => {
        const selected = Array.from(picker.files).filter(isImage);
        picker.value = "";
        if (selected.length) replace(selected);
        else status.textContent = "Choose a nonempty image file.";
    }, { signal });

    const initial = files;
    album(id).then(saved => {
        if (!signal.aborted && files === initial) render(Array.isArray(saved) ? saved.filter(isImage) : []);
    }).catch(() => {
        if (!signal.aborted && files === initial) status.textContent = "Saved photos unavailable. Choose images for this tab.";
    });
    signal.addEventListener("abort", () => {
        pause();
        release();
        files = [];
    }, { once: true });
}
