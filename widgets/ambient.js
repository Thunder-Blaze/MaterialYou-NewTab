// A short loop of random samples, with no oscillators, pitches or recorded audio.
function makeNoise(context, sound) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, rate * 8, rate);
    const samples = buffer.getChannelData(0);
    const decay = Math.exp(-1 / (rate * 0.018));
    const smooth = 1 - Math.exp(-900 / rate);
    let low = 0;
    let drop = 0;
    for (let i = 0; i < samples.length; i++) {
        const white = Math.random() * 2 - 1;
        low += smooth * (white - low);
        let sample = white * 0.36;
        if (sound === "brown") sample = low * 3;
        if (sound === "rain") {
            // Brief, irregular bursts of hiss over a softer continuous wash.
            drop = Math.random() < 24 / rate ? Math.random() * 0.45 : drop * decay;
            sample = low * 1.25 + white * (0.12 + drop);
        }
        const edge = Math.min(i, samples.length - 1 - i);
        samples[i] = sample * Math.min(1, edge / (rate * 0.005));
    }
    return buffer;
}

export function mount({ root, signal, read, write, locale }) {
    if (signal.aborted) return;

    const settings = read();
    root.innerHTML = `
        <style>
            .ambient {
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
                --wash: var(--soft, var(--subtle));
                --rail: var(--line, var(--outline));
                --end: right;
                container-type: inline-size; min-height: 100%; display: flex;
                flex-direction: column; justify-content: center; gap: 8px;
            }
            .ambient:dir(rtl) { --end: left; }
            .mixer { display: grid; align-items: center; gap: 14px; }
            .mixer .scene {
                display: block; justify-self: center; width: min(100%, 268px);
                background: var(--wash); border-radius: 30px 14px; overflow: hidden; color: var(--accent);
            }
            .scene > g { display: none; }
            [data-sound=rain] .rain, [data-sound=brown] .brown, [data-sound=white] .white { display: inline; }
            .mixer .controls, .mixer label, .mixer button { display: flex; align-items: center; gap: 8px; }
            .mixer .controls { flex-wrap: nowrap; }
            .mixer select {
                flex: 1; padding: 8px; background: var(--surface); border: 1px solid var(--rail);
                font-size: .94em; font-weight: 600; border-radius: 16px; min-height: 44px; cursor: pointer;
            }
            .mixer button {
                gap: 4px; justify-content: center; padding-inline: 12px 16px; min-height: 44px;
                font-size: .95em; font-weight: 600; color: var(--surface); background: var(--tone);
            }
            .mixer button svg { width: 22px; height: 22px; fill: currentColor; }
            .mixer button:enabled:hover { box-shadow: inset 0 0 0 24px color-mix(in srgb, currentColor 10%, transparent); }
            .playing button { border-radius: 15px; }
            .mixer button:enabled:active { border-radius: 10px; }
            .mixer :focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
            .mixer label { font-size: .94em; font-weight: 600; }
            .mixer label svg { width: 19px; height: 19px; }
            .mixer .level { margin-inline-start: auto; color: var(--tone); font-variant-numeric: tabular-nums; }
            .mixer input {
                --track: linear-gradient(to var(--end), var(--tone) var(--fill), var(--rail) var(--fill));
                appearance: none; display: block; width: 100%; height: 32px; margin: 0; padding: 0;
                background: transparent; border: none; border-radius: 9px; cursor: pointer;
            }
            .mixer input::-webkit-slider-runnable-track { height: 9px; border-radius: 6px; background: var(--track); }
            .mixer input::-moz-range-track { height: 9px; border-radius: 6px; background: var(--track); }
            .mixer input::-webkit-slider-thumb {
                appearance: none; width: 6px; height: 24px; margin-top: -7.5px; border-radius: 4px;
                box-shadow: 0 0 0 3px var(--surface); background: var(--tone);
            }
            .mixer input::-moz-range-thumb {
                width: 6px; height: 24px; border: none; border-radius: 4px;
                box-shadow: 0 0 0 3px var(--surface); background: var(--tone);
            }
            .ambient [role=status]:empty { display: none; }
            @container (width < 222px) {
                .mixer button { padding-inline: 12px; font-size: 0; gap: 0; }
            }
            @container (width > 400px) {
                .mixer { grid-template-columns: 1fr minmax(220px, 1fr); gap: 14px 20px; }
                .mixer .scene { grid-row: span 2; }
            }
            @media (prefers-reduced-motion: no-preference) {
                .mixer button { transition: border-radius .16s, box-shadow .16s; }
                .playing .drops { animation: drizzle 1.5s ease-in-out infinite alternate; }
                @keyframes drizzle { to { transform: translate(-2px, 6px); opacity: .55; } }
            }
            @media (forced-colors: active) {
                .mixer input { appearance: auto; }
                .mixer button { border: 1px solid ButtonText; }
            }
        </style>
        <div class="ambient">
            <div class="mixer">
                <svg class="scene" viewBox="0 0 232 103" aria-hidden="true">
                    <g class="rain">
                        <circle cx="165" cy="30" r="18" fill="currentColor" opacity=".32"/>
                        <path fill="var(--surface)" d="M53 52a14 14 0 0 1 4-28 21 21 0 0 1 40-3 14 14 0 0 1 21 9 11 11 0 1 1 1 22Z"/>
                        <path fill="currentColor" d="M99 54a12 12 0 1 1 4-23 21 21 0 0 1 41 2 11 11 0 1 1 5 21Z"/>
                        <g class="drops" stroke="var(--tone)" stroke-width="3.5" stroke-linecap="round">
                            <path d="m59 56-2 6m20-2-4 10m24-10-2 6m17 3-3 8m21-16-3 8m19-9-2 5"/>
                        </g>
                        <path fill="currentColor" opacity=".42" d="M0 54q31 1 59 17t55 21q32-8 57-23t61-12v46H0Z"/>
                        <path fill="currentColor" d="M0 67c52-5 62 17 104 23 45 6 89-18 128-19v32H0Z"/>
                        <path fill="var(--tone)" d="M0 89q41-8 89 6 57-9 81-15t62-1v24H0Z"/>
                        <path fill="var(--tone)" d="m190 47 10 22h-5l7 13h-24l7-13h-5Zm21 5 8 17h-4l6 11h-20l6-11h-4Z"/>
                    </g>
                    <g class="brown">
                        <circle cx="80" cy="48" r="27" fill="currentColor" opacity=".6"/>
                        <path fill="var(--surface)" d="M0 34q30-10 75 19 56 28 157-20v70H0Z"/>
                        <path fill="currentColor" opacity=".4" d="M0 60Q38 33 89 62t143-22v63H0Z"/>
                        <path fill="currentColor" d="M0 72q37 19 90-5t142 6v30H0Z"/>
                        <path fill="var(--tone)" d="M0 63c47 0 59 35 124 18 29-8 67-11 108 3v19H0Z"/>
                        <path fill="none" stroke="var(--surface)" opacity=".6" stroke-width="1.5" d="M0 71c47 0 59 35 124 18 29-8 67-11 108 3M0 78c47 0 59 35 124 18 29-8 67-11 108 3"/>
                    </g>
                    <g class="white">
                        <circle cx="116" cy="52" r="43" fill="var(--surface)"/>
                        <g fill="none" stroke="currentColor" stroke-linecap="round">
                            <path stroke-width="4" stroke-dasharray="0 8" opacity=".55" d="M20 20h192M12 36h208M12 68h208M20 84h192"/>
                            <path stroke-width="5" d="M20 48v8m12-16v24m12-19v14m12-9v4m12-17v30m12-39v48m12-32v16m12-27v38m12-49v60m12-40v20m12-33v46m12-35v24m12-16v8m12-12v16m12-23v30m12-22v14m12-10v6"/>
                        </g>
                    </g>
                </svg>
                <div class="row controls">
                    <select aria-label="Ambient sound">
                        <option value="rain">Soft rain</option>
                        <option value="brown">Brown noise</option>
                        <option value="white">White noise</option>
                    </select>
                    <button type="button" aria-label="Play" title="Play">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l12-8Z"/></svg>Play</button>
                </div>
                <div>
                    <label for="volume">
                        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                            <path d="M3 9h4l5-4v14l-5-4H3Z"/>
                            <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 9q3 3 0 6M19 6q6 6 0 12"/>
                        </svg>
                        Volume <span class="level" aria-hidden="true"></span>
                    </label>
                    <input id="volume" type="range" min="0" max="100">
                </div>
            </div>
            <div class="muted" role="status" dir="auto"></div>
        </div>`;
    const panel = root.querySelector(".ambient");
    const sound = root.querySelector("select");
    const play = root.querySelector("button");
    const volume = root.querySelector("input");
    const level = root.querySelector(".level");
    const status = root.querySelector("[role=status]");
    if (["rain", "brown", "white"].includes(settings?.sound)) sound.value = settings.sound;
    panel.dataset.sound = sound.value;
    volume.value = Number.isFinite(settings?.volume) ? settings.volume : 25;

    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) {
        play.disabled = true;
        status.textContent = "Ambient sound is unavailable in this browser.";
    }

    const percent = new Intl.NumberFormat(locale, { style: "percent" });
    let active;
    function updateVolume() {
        const value = volume.valueAsNumber / 100;
        level.textContent = percent.format(value);
        volume.setAttribute("aria-valuetext", level.textContent);
        volume.style.setProperty("--fill", `${volume.value}%`);
        if (active) active.gain.gain.setTargetAtTime(value * 0.5, active.context.currentTime, 0.025);
    }
    function save() {
        if (!write({ sound: sound.value, volume: volume.valueAsNumber })) {
            status.textContent = "Settings apply to this tab only.";
        }
    }

    function setPlaying(playing) {
        panel.classList.toggle("playing", playing);
        play.title = playing ? "Stop" : "Play";
        play.lastChild.textContent = play.title;
        play.setAttribute("aria-label", play.title);
        play.querySelector("path").setAttribute("d", playing ? "M5 5h14v14H5Z" : "M7 4v16l12-8Z");
    }

    function stop() {
        if (!active) return;
        const { context, source } = active;
        active = undefined;
        source?.stop();
        context.close().catch(() => {});
        setPlaying(false);
    }

    // Only a click can open or resume an AudioContext. Never restore playback.
    async function start() {
        let context;
        try {
            context = new Audio();
            active = { context };
            const gain = context.createGain();
            gain.gain.value = 0;
            gain.connect(context.destination);
            active.gain = gain;
            setPlaying(true);
            status.textContent = "";
            await context.resume();
            if (active?.context !== context) return;
            const source = context.createBufferSource();
            source.buffer = makeNoise(context, sound.value);
            source.loop = true;
            source.connect(gain);
            source.start();
            active.source = source;
            updateVolume();
        } catch {
            if (signal.aborted || active?.context !== context) return;
            stop();
            status.textContent = "Could not start ambient sound. Check browser audio settings and try again.";
        }
    }

    updateVolume();
    play.addEventListener("click", () => active ? stop() : start(), { signal });
    volume.addEventListener("input", updateVolume, { signal });
    volume.addEventListener("change", save, { signal });
    sound.addEventListener("change", () => {
        panel.dataset.sound = sound.value;
        if (active) {
            stop();
            start();
        }
        save();
    }, { signal });
    signal.addEventListener("abort", stop, { once: true });
}
