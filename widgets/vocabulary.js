// Word, part of speech, definition and an example in context.
const defaults = [
    ["lucid", "adjective", "Clear and easy to understand.", "Her lucid sketch explained the whole machine."],
    ["glean", "verb", "To gather information a little at a time.", "What can we glean from the faded notes in the margin?"],
    ["respite", "noun", "A short break from something difficult.", "The shade offered a welcome respite from the heat."],
    ["nimble", "adjective", "Quick and light in movement or thought.", "A nimble reply turned an awkward moment into a joke."],
    ["amplify", "verb", "To make something stronger or more noticeable.", "The stone walls amplify every footstep."],
    ["mosaic", "noun", "A picture made from many small pieces.", "Glass tiles formed a mosaic of the night sky."],
    ["frugal", "adjective", "Careful to avoid wasting resources.", "A frugal cook can turn yesterday’s rice into a feast."],
    ["kindle", "verb", "To start a fire or awaken a feeling.", "One clear night was enough to kindle her interest in astronomy."],
    ["cadence", "noun", "The rise, fall and rhythm of a sound.", "I recognized the familiar cadence of his voice."],
    ["tenacious", "adjective", "Determined to keep going despite difficulties.", "The tenacious vine climbed the entire wall."],
    ["discern", "verb", "To notice or recognize something that is hard to detect.", "We could barely discern the path through the fog."],
    ["haven", "noun", "A safe or peaceful place.", "The library became a haven during the noisy renovations."],
    ["vivid", "adjective", "Strikingly clear, bright or detailed.", "The scent brought back a vivid memory of home."],
    ["retrace", "verb", "To go back along the same route.", "We had to retrace our steps to find the keys."],
    ["foresight", "noun", "The ability to anticipate and prepare for what may happen.", "She had the foresight to pack a spare battery."],
    ["subtle", "adjective", "Delicate or hard to notice.", "A subtle change in the wind signaled rain."],
    ["meander", "verb", "To follow a winding or indirect course.", "The trail begins to meander between the trees."],
    ["epiphany", "noun", "A sudden moment of insight.", "Halfway through the puzzle, I had an epiphany."],
    ["concise", "adjective", "Expressing an idea clearly in few words.", "A concise note on the door told us where to meet."],
    ["bolster", "verb", "To strengthen or support.", "A few practice runs helped bolster her confidence."],
    ["nuance", "noun", "A small distinction in meaning or feeling.", "A good translation captures the nuance of a joke."],
    ["serene", "adjective", "Quiet, calm and undisturbed.", "The lake was serene just before dawn."],
    ["improvise", "verb", "To make or do something with what is at hand.", "We used a scarf to improvise a sling."],
    ["empathy", "noun", "The ability to understand and share another person’s feelings.", "Listening closely is one way to show empathy."],
    ["fleeting", "adjective", "Lasting only a short time.", "We caught a fleeting glimpse of a fox."],
    ["decipher", "verb", "To work out the meaning of something hard to read.", "It took both of us to decipher the handwriting."],
    ["curiosity", "noun", "A strong desire to learn or know something.", "Curiosity drew us down the unfamiliar street."],
    ["meticulous", "adjective", "Very careful about small details.", "The tailor took meticulous measurements."],
    ["dwindle", "verb", "To become smaller or fewer over time.", "As winter went on, our supplies began to dwindle."],
    ["rapport", "noun", "An easy, trusting connection between people.", "Their shared love of chess built an instant rapport."],
    ["versatile", "adjective", "Useful in many different situations.", "Lemon is a versatile ingredient in sweet and savory dishes."],
    ["relish", "verb", "To enjoy something deeply.", "I relish the quiet hour before the city wakes up."],
];

export function mount({ root, signal, read, write, entries, locale }) {
    if (signal.aborted) return;

    const words = entries?.length ? entries : defaults;
    const now = new Date();
    const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
    const saved = read();
    let index = saved?.day === day && Number.isInteger(saved.index) && words[saved.index]
        ? saved.index : day % words.length;

    // The headword sets the heading direction. Translations can use another script.
    root.innerHTML = `
        <style>
            .words {
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
                container-type: inline-size;
                display: flex; flex-direction: column; gap: 10px; min-height: 100%; overflow-wrap: anywhere;
            }
            .words article { display: flex; flex-direction: column; justify-content: space-evenly; gap: 8px; flex: 1; }
            .words header { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
            .words strong {
                color: var(--tone); font-size: clamp(1.85em, 12cqi, 2.8em); line-height: 1.2; letter-spacing: -.025em;
            }
            .words header span {
                padding: 3px 9px; border: 1px solid var(--line, var(--outline)); border-radius: 16px;
                font-size: .84em; font-weight: 600;
            }
            .words p { max-width: 52ch; margin: 0; font-size: clamp(1em, 6.2cqi, 1.25em); line-height: 1.4; }
            .words em {
                display: flex; gap: 8px; padding: 10px 12px; background: var(--soft, var(--subtle));
                border-radius: 16px; border-start-start-radius: 4px; text-wrap: pretty;
                font-size: clamp(.92em, 5.4cqi, 1.08em); line-height: 1.45;
            }
            .words em svg { flex: none; width: 1.25em; height: 1.25em; color: var(--tone); }
            .words footer { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
            .words .position { margin-inline-end: auto; font-size: .88em; font-variant-numeric: tabular-nums; }
            .words button {
                display: flex; align-items: center; justify-content: center; min-height: 40px; gap: 6px;
                padding: 8px; border: 1px solid var(--line, var(--outline)); border-radius: 22px;
                background: transparent; font-size: .93em; font-weight: 600;
            }
            .words .next { padding-inline: 15px 11px; background: var(--tone); color: var(--surface); border: none; }
            .words button svg { width: 22px; height: 22px; fill: currentColor; }
            .words button:dir(rtl) svg { transform: scaleX(-1); }
            .words button:hover { box-shadow: inset 0 0 0 22px color-mix(in srgb, currentColor 9%, transparent); }
            .words button:active { border-radius: 12px; }
            .words button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
            .words [role=status]:empty { display: none; }
            @container (width < 220px) {
                .words footer { gap: 4px; }
                .words .position { font-size: .82em; }
                .words .next { padding-inline: 10px 6px; gap: 2px; }
                .words strong { font-size: 1.55em; }
                .words header { gap: 4px; }
                .words header span { padding-inline: 4px; }
                .words p { font-size: .95em; }
                .words em { padding: 7px 9px; }
                .words em svg { display: none; }
            }
            @media (prefers-reduced-motion: no-preference) {
                .words button { transition: border-radius .16s, box-shadow .16s; }
            }
        </style>
        <div class="words">
            <article aria-live="polite" aria-atomic="true" dir="auto">
                <header><strong></strong><span dir="auto"></span></header>
                <p dir="auto"></p>
                <em dir="auto"><svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                    <path d="M3 13Q3 5 11 4v3q-4 1-4 5h4v8H3Zm11 0q0-8 8-9v3q-4 1-4 5h4v8h-8Z"/>
                </svg><span></span></em>
            </article>
            <footer>
                <span class="position"><bdi dir="ltr"></bdi></span>
                <button type="button" aria-label="Previous" title="Previous word">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7 1.5-1.5L10 12l5.5-5.5Z"/></svg>
                </button>
                <button type="button" class="next">Next word
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7-1.5-1.5L14 12 8.5 6.5Z"/></svg>
                </button>
            </footer>
            <div class="muted" role="status" dir="auto"></div>
        </div>`;
    if (words === defaults) root.querySelector("article").lang = "en";
    const word = root.querySelector("strong");
    const part = root.querySelector("header span");
    const meaning = root.querySelector("p");
    const example = root.querySelector("em span");
    const position = root.querySelector("bdi");
    const number = new Intl.NumberFormat(locale);
    const status = root.querySelector("[role=status]");

    function show() {
        [word.textContent, part.textContent, meaning.textContent, example.textContent] = words[index];
        position.textContent = `${number.format(index + 1)} / ${number.format(words.length)}`;
    }
    for (const button of root.querySelectorAll("button")) {
        const step = button.classList.contains("next") ? 1 : -1;
        button.addEventListener("click", () => {
            index = (index + words.length + step) % words.length;
            show();
            status.textContent = write({ day, index }) ? "" : "Progress applies to this tab only.";
        }, { signal });
    }
    show();
}
