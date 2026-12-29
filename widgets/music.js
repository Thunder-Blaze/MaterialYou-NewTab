function isAudio(file) {
    // Skip playlist files, which can refer to remote streams.
    if (!file.size || /mpegurl|scpls/i.test(file.type) || /\.(m3u8?|pls)$/i.test(file.name)) return false;
    return file.type.startsWith("audio/") || (!file.type && /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i.test(file.name));
}

function time(seconds) {
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function mount({ root, signal, locale }) {
    if (signal.aborted) return;

    root.innerHTML = `
        <style>
            .music {
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
                --wash: var(--soft, var(--subtle));
                --rail: var(--line, var(--outline));
                --end: right;
                container-type: inline-size; min-height: 100%; display: flex;
                flex-direction: column; gap: 8px; justify-content: center;
            }
            .music:dir(rtl) { --end: left; }
            .music.loaded { gap: 5px; justify-content: space-evenly; }
            .music .cover, .music .buttons { display: flex; align-items: center; justify-content: center; gap: 8px; }
            .music .art { width: min(100%, 260px); color: var(--accent); }
            .music.loaded .art { flex: none; width: clamp(44px, 19cqi, 64px); }
            .music.loaded .sleeve, .music:not(.loaded) .player, .music:not(.loaded) .queue { display: none; }
            .music .queue { flex: 1; }
            .music .position, .music .times { font-variant-numeric: tabular-nums; font-size: .84em; }
            .music .position { color: var(--tone); text-align: match-parent; }
            .music select { color: var(--ink); font-size: .95em; font-weight: 600; cursor: pointer; }
            .music .tracks { width: 100%; padding: 1px 0; text-overflow: ellipsis; background: transparent; border: none; border-radius: 4px; }
            .music option { color: var(--ink); background: var(--surface); }
            .music .player { display: grid; gap: 4px; }
            .music audio { width: 100%; display: none; }
            .music .times { display: flex; justify-content: space-between; line-height: 1.2; }
            .music button {
                display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 38px;
                padding: 6px 10px; border-radius: 24px; font-size: .92em; font-weight: 600; background: var(--wash);
            }
            .music button svg { width: 21px; height: 21px; fill: currentColor; flex: none; }
            .music .step { width: 40px; height: 40px; }
            .music .step:dir(rtl) svg { transform: scaleX(-1); }
            .music .play, .music:not(.loaded) .choose {
                min-height: 44px; padding-inline: 20px; background: var(--tone); color: var(--surface);
            }
            .music .play { min-height: 48px; padding-inline: 22px; }
            .music .play svg { width: 26px; height: 26px; }
            .music .playing { border-radius: 14px; }
            .music .clear, .music .mute { background: transparent; padding-inline: 6px; }
            .music .clear svg { width: 17px; }
            .music .speed { padding: 3px 5px; border: 1px solid var(--rail); font-size: .85em; min-height: 34px; }
            .music .mute, .music .speed { flex: none; }
            .music button:enabled:hover { box-shadow: inset 0 0 0 24px color-mix(in srgb, currentColor 10%, transparent); }
            .music button:enabled:active { border-radius: 10px; }
            .music :focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
            .music .tracks:focus-visible { outline-offset: 1px; }
            .music input[type=range] {
                --track: linear-gradient(to var(--end), var(--tone) var(--fill, 0%), var(--rail) var(--fill, 0%));
                appearance: none; display: block; margin: 0; padding: 0; width: 100%; height: 28px;
                background: transparent; border: none; border-radius: 8px; cursor: pointer;
            }
            .music input:disabled { opacity: .5; cursor: default; }
            .music input::-webkit-slider-runnable-track { height: 6px; border-radius: 6px; background: var(--track); }
            .music input::-moz-range-track { height: 6px; border-radius: 6px; background: var(--track); }
            .music input::-webkit-slider-thumb {
                appearance: none; width: 6px; height: 20px; margin-top: -7px; border-radius: 4px;
                box-shadow: 0 0 0 2px var(--surface); background: var(--tone);
            }
            .music input::-moz-range-thumb {
                width: 6px; height: 20px; border: none; border-radius: 4px;
                box-shadow: 0 0 0 2px var(--surface); background: var(--tone);
            }
            .music [role=status] {
                text-align: center; max-width: 34ch; margin-inline: auto; overflow-wrap: anywhere;
                font-size: .89em; line-height: 1.45; text-wrap: balance;
            }
            .music [role=status]:empty { display: none; }
            @container (width < 250px) { .music.loaded .choose svg { display: none; } }
            @container (width < 220px) {
                .music .clear svg { display: none; }
                .music .buttons { gap: 4px; flex-wrap: wrap; }
                .music .volume { flex: 1; }
            }
            @media (prefers-reduced-motion: no-preference) {
                .music button { transition: border-radius .16s, box-shadow .16s; }
            }
            @media (forced-colors: active) {
                .music audio { display: block; }
                .music .timeline, .music .levels, .music .play { display: none; }
            }
        </style>
        <div class="music">
            <div class="cover">
                <svg class="art" viewBox="0 0 232 120" aria-hidden="true">
                    <path class="sleeve" fill="var(--wash)" d="M24 57C21 30 55 12 90 24s67-27 98 0 23 73-11 79S32 131 24 57Z"/>
                    <circle cx="144" cy="60" r="48" fill="var(--ink)"/>
                    <g fill="none" stroke="var(--surface)">
                        <g opacity=".28">
                            <circle cx="144" cy="60" r="41"/><circle cx="144" cy="60" r="36"/>
                            <circle cx="144" cy="60" r="31"/><circle cx="144" cy="60" r="26"/>
                        </g>
                        <path opacity=".6" stroke-width="3" stroke-linecap="round" d="M164 27q10 6 14 17m-68 32q5 10 14 16"/>
                    </g>
                    <circle cx="144" cy="60" r="19" fill="var(--surface)"/>
                    <circle cx="144" cy="60" r="15" fill="currentColor"/>
                    <circle cx="144" cy="60" r="4" fill="var(--ink)"/>
                    <g class="sleeve">
                        <g transform="rotate(-9 80 62)">
                            <rect x="35" y="17" width="90" height="90" rx="10" fill="var(--tone)"/>
                            <path fill="currentColor" d="M35 62q21-45 45 0t45 0v35q0 10-10 10H45q-10 0-10-10Z"/>
                            <g stroke="var(--surface)" stroke-width="6" stroke-linecap="round">
                                <path d="M50 59v6m10-15v24m10-36v48m10-36v24m10-30v36m10-25v14m10-10v6"/>
                            </g>
                        </g>
                        <path fill="currentColor" d="M193 8q0 13 13 13-13 0-13 13 0-13-13-13 13 0 13-13ZM19 72q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9Z"/>
                        <circle cx="209" cy="37" r="3" fill="var(--tone)"/>
                    </g>
                </svg>
                <div class="queue">
                    <div class="position" dir="auto"></div>
                    <select class="tracks" aria-label="Local track"></select>
                </div>
            </div>
            <div class="player">
                <audio controls preload="metadata" disableremoteplayback controlslist="nodownload noremoteplayback"></audio>
                <div class="timeline">
                    <input class="seek" type="range" aria-label="Seek" min="0" step="any" value="0" disabled>
                    <div class="times" aria-hidden="true"><bdi dir="ltr"></bdi><bdi dir="ltr"></bdi></div>
                </div>
                <div class="buttons">
                    <button type="button" class="step previous" aria-label="Previous track" title="Previous track">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5H5v14h2Zm12 0L9 12l10 7Z"/></svg>
                    </button>
                    <button type="button" class="play" aria-label="Play" title="Play">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l12-8Z"/></svg>
                    </button>
                    <button type="button" class="step next" aria-label="Next track" title="Next track">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2ZM5 5l10 7-10 7Z"/></svg>
                    </button>
                </div>
                <div class="buttons levels">
                    <button type="button" class="mute" aria-label="Mute" title="Mute">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M3 9h4l5-4v14l-5-4H3Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                        </svg>
                    </button>
                    <input type="range" class="volume" aria-label="Volume" min="0" max="100" value="100">
                    <select class="speed" aria-label="Playback speed" title="Playback speed">
                        <option value=".5">0.5×</option><option value=".75">0.75×</option><option value="1" selected>1×</option>
                        <option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
                    </select>
                </div>
            </div>
            <div class="buttons">
                <button type="button" class="choose">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M11 3h9v5h-7v9a4.5 4.5 0 1 1-2-3.75Z"/>
                    </svg><span>Choose audio</span>
                </button>
                <button type="button" class="clear" title="Clear this queue" hidden>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h5v2H3V5h5Zm-4 6h14l-1 12H6Zm4 2v8h2v-8Zm4 0v8h2v-8Z" fill-rule="evenodd"/></svg>Clear
                </button>
            </div>
            <input type="file" accept="audio/*" multiple hidden>
            <div role="status" dir="auto"></div>
        </div>`;
    const panel = root.querySelector(".music");
    const art = root.querySelector(".art");
    const tracks = root.querySelector(".tracks");
    const position = root.querySelector(".position");
    const audio = root.querySelector("audio");
    const picker = root.querySelector("input[type=file]");
    const choose = root.querySelector(".choose");
    const clear = root.querySelector(".clear");
    const status = root.querySelector("[role=status]");
    const play = root.querySelector(".play");
    const previous = root.querySelector(".previous");
    const next = root.querySelector(".next");
    const seek = root.querySelector(".seek");
    const [elapsed, duration] = root.querySelectorAll(".times bdi");
    const volume = root.querySelector(".volume");
    const mute = root.querySelector(".mute");
    const speed = root.querySelector(".speed");
    const number = new Intl.NumberFormat(locale);
    const hint = "Play local audio files. Your queue stays in this tab.";
    status.textContent = hint;

    let files = [];
    let url;

    function setQueue(list) {
        files = list;
        const loaded = files.length > 0;
        panel.classList.toggle("loaded", loaded);
        art.setAttribute("viewBox", loaded ? "94 10 100 100" : "0 0 232 120");
        choose.querySelector("span").textContent = loaded ? "Replace audio" : "Choose audio";
        clear.hidden = !loaded;
        tracks.replaceChildren(...files.map((file, index) => new Option(file.name, index)));
        previous.disabled = next.disabled = files.length < 2;
    }

    function updatePlay() {
        const playing = !audio.paused && !audio.ended;
        play.classList.toggle("playing", playing);
        play.title = playing ? "Pause" : "Play";
        play.setAttribute("aria-label", play.title);
        play.querySelector("path").setAttribute("d", playing ? "M6 4h4v16H6Zm8 0h4v16h-4Z" : "M7 4v16l12-8Z");
    }

    function updateProgress() {
        const length = Number.isFinite(audio.duration) ? audio.duration : 0;
        seek.disabled = !length;
        seek.max = length || 1;
        seek.value = length ? audio.currentTime : 0;
        seek.style.setProperty("--fill", `${seek.valueAsNumber / Number(seek.max) * 100}%`);
        elapsed.textContent = time(seek.valueAsNumber);
        duration.textContent = length ? time(Math.ceil(length)) : "–:––";
        seek.setAttribute("aria-valuetext", `${elapsed.textContent} / ${duration.textContent}`);
    }

    function updateVolume() {
        volume.value = Math.round(audio.volume * 100);
        volume.style.setProperty("--fill", `${volume.value}%`);
        volume.setAttribute("aria-valuetext", `${volume.value}%`);
        mute.title = audio.muted ? "Unmute" : "Mute";
        mute.setAttribute("aria-label", mute.title);
        mute.querySelector("path:last-child").setAttribute("d", audio.muted ?
            "M16 10l5 5m0-5-5 5" : "M16 9q3 3 0 6M19 6q6 6 0 12");
    }

    function release() {
        if (!url) return;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        URL.revokeObjectURL(url);
        url = undefined;
    }

    function start() {
        const current = url;
        status.textContent = "";
        audio.play().catch(() => {
            if (current === url && !audio.error) status.textContent = "Press Play to continue.";
        });
    }

    function loadTrack(index, continuePlaying) {
        release();
        tracks.selectedIndex = index;
        tracks.title = files[index].name;
        audio.setAttribute("aria-label", files[index].name);
        position.textContent = `Track ${number.format(index + 1)} / ${number.format(files.length)}`;
        url = URL.createObjectURL(files[index]);
        audio.src = url;
        play.disabled = false;
        status.textContent = "";
        updateProgress();
        updatePlay();
        if (continuePlaying) start();
    }

    choose.addEventListener("click", () => picker.click(), { signal });
    picker.addEventListener("change", () => {
        const selected = Array.from(picker.files).filter(isAudio);
        picker.value = "";
        if (!selected.length) {
            status.textContent = "Choose a local audio file such as MP3, WAV or Ogg.";
            return;
        }
        setQueue(selected);
        loadTrack(0, false);
    }, { signal });
    tracks.addEventListener("change", () => loadTrack(tracks.selectedIndex, !audio.paused), { signal });
    previous.addEventListener("click", () => loadTrack((tracks.selectedIndex + files.length - 1) % files.length, !audio.paused), { signal });
    next.addEventListener("click", () => loadTrack((tracks.selectedIndex + 1) % files.length, !audio.paused), { signal });
    play.addEventListener("click", () => audio.paused ? start() : audio.pause(), { signal });
    seek.addEventListener("input", () => {
        audio.currentTime = seek.valueAsNumber;
        updateProgress();
    }, { signal });
    speed.addEventListener("change", () => {
        audio.defaultPlaybackRate = audio.playbackRate = Number(speed.value);
    }, { signal });
    volume.addEventListener("input", () => {
        audio.volume = volume.valueAsNumber / 100;
        audio.muted = false;
    }, { signal });
    mute.addEventListener("click", () => { audio.muted = !audio.muted; }, { signal });
    updateVolume();
    audio.addEventListener("volumechange", updateVolume, { signal });
    audio.addEventListener("durationchange", updateProgress, { signal });
    audio.addEventListener("timeupdate", updateProgress, { signal });
    audio.addEventListener("play", updatePlay, { signal });
    audio.addEventListener("pause", updatePlay, { signal });
    audio.addEventListener("ended", () => {
        const index = tracks.selectedIndex + 1;
        if (index < files.length) loadTrack(index, true);
        else updatePlay();
    }, { signal });
    audio.addEventListener("error", () => {
        if (!url || !audio.error) return;
        play.disabled = true;
        status.textContent = "This track could not be played. Try another audio file.";
    }, { signal });
    function reset() {
        release();
        setQueue([]);
        tracks.removeAttribute("title");
        audio.removeAttribute("aria-label");
        status.textContent = hint;
    }
    clear.addEventListener("click", () => {
        reset();
        choose.focus();
    }, { signal });
    signal.addEventListener("abort", reset, { once: true });
}
