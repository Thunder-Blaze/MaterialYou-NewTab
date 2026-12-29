const defaults = [
    ["Space", "Sunlight takes about eight minutes to reach Earth. We always see the Sun as it was a little earlier."],
    ["Numbers", "The digits of any whole multiple of nine add up to another multiple of nine. For example, 729 gives 7 + 2 + 9 = 18."],
    ["Sound", "Sound needs matter to travel through. Even the loudest speaker would be silent across a perfect vacuum."],
    ["Plants", "A tomato is a fruit in botany. It develops from a flower’s ovary and usually contains seeds."],
    ["Time", "The year 2000 was a leap year, but 1900 was not. In the Gregorian calendar, a century year must be divisible by 400 to qualify."],
    ["Light", "A rainbow is part of a circle. From high enough above the ground, you can sometimes see the whole ring."],
    ["Geography", "The equator passes through South America, Africa and Asia. In Asia, it crosses several Indonesian islands."],
    ["Water", "Ice floats because water expands as it freezes. The same mass takes up more space, making ice less dense than liquid water."],
    ["Geometry", "Cut a Möbius strip along its center line and you get one longer loop. Make one by giving a paper strip a half twist and joining its ends."],
    ["Weather", "Lightning heats the air so quickly that it expands in a pressure wave. We hear the wave as thunder."],
    ["Space", "The Moon turns once on its axis in the time it takes to orbit Earth. That keeps roughly the same side facing us."],
    ["Language", "The dot above a lowercase i or j has a name. It’s called a tittle."],
    ["Numbers", "Two is the only even prime. Every larger even number has at least three divisors, including one, two and itself."],
    ["Animals", "Whales breathe air through blowholes on top of their heads. Like other mammals, they use lungs."],
    ["Computing", "Eight bits can represent 256 different patterns. Each extra bit doubles the number of possibilities."],
    ["Light", "A straw in water can look bent at the surface because light changes direction as it passes from water into air."],
    ["Earth", "Earth bulges slightly at the equator. Its diameter across the equator is greater than its diameter from pole to pole."],
    ["Geometry", "Every interior angle of a regular hexagon measures 120°. Three of them fit around a point with no gaps."],
    ["Plants", "Most of a tree’s dry mass comes from carbon dioxide and water. Its roots also absorb minerals from the soil."],
    ["Weather", "A cloud you can see is made of tiny water droplets or ice crystals. Water vapor itself is invisible."],
    ["Space", "A single rotation of Venus relative to the stars takes longer than a full orbit around the Sun."],
    ["Sound", "Sound travels faster through water than through air. Underwater, a sound can cover roughly 1.5 kilometers in a second."],
    ["Numbers", "The sum of consecutive odd numbers starting at one is always a square. For example, 1 + 3 + 5 + 7 = 16."],
    ["Geography", "Antarctica is a desert. Deserts are defined by how little precipitation they receive, even when the ground is covered in ice."],
    ["Chemistry", "Diamond and graphite are both forms of carbon. Arranging the atoms differently gives them strikingly different properties."],
    ["Language", "A pangram uses every letter of an alphabet at least once. “The quick brown fox jumps over the lazy dog” is an English example."],
    ["Time", "An ordinary year has 52 weeks plus one day. That extra day shifts the weekday of the next New Year’s Day forward by one."],
    ["Physics", "In a vacuum, a feather and a hammer dropped side by side fall at the same rate. Air resistance makes the difference on Earth."],
    ["Animals", "A butterfly tastes with its feet. Chemical sensors there help it identify plants when it lands."],
    ["Geometry", "The diagonal of a square is about 1.414 times its side length. The exact multiplier is the square root of two."],
    ["Space", "Earth’s tilted axis gives us seasons. When the Northern Hemisphere tilts toward the Sun, the Southern Hemisphere tilts away."],
    ["Water", "Water boils at a lower temperature on a mountain than at sea level because the air pressure is lower."],
];

// Draw the topic in the same 24-unit outline style, with a bulb for custom topics.
const symbols = new Map([
    ["Space", "M5 13a7 7 0 1 1 3 5M5 12C-5 23 12 17 19 11Q25 5 18 6"],
    ["Numbers", "M10 3 6 21M18 3l-4 18M4 9h17M3 15h17"],
    ["Sound", "M3 10v4M7.5 6v12M12 3v18M16.5 8v8M21 10v4"],
    ["Plants", "M12 21v-7Q2 14 3 5q9 0 9 9Zm0 2q0-12 9-12 1 10-9 10M6 21h12"],
    ["Geometry", "M3 20 11 4l8 16H3ZM21 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z"],
    ["Geography", "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15"],
    ["Language", "M4 4h16q1 0 1 2v10q0 2-2 2H9l-5 3V6Q4 4 6 4ZM8 9h9M8 13h6"],
    ["Physics", "M20 4C26 10 10 26 4 20S14-2 20 4ZM4 4C10-2 26 14 20 20S-2 10 4 4ZM12 12h.1"],
    ["Time", "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2"],
    ["Chemistry", "M8 3h8M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8M12 17h.1"],
    ["Water", "M12 2C9 7 5 10 5 14a7 7 0 1 0 14 0c0-4-4-7-7-12ZM9 14q0 3 3 3"],
    ["Earth", "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18Z"],
    ["Computing", "M3 4h18v13H3ZM8 21h8M12 17v4M7 9l2 2-2 2M12 13h4"],
    ["Weather", "M7 19a5 5 0 1 1 1-10 6 6 0 0 1 11 3 3.5 3.5 0 0 1-1 7ZM4 4l1 1M9 2v1"],
    ["Animals", "M5 17q0-2 4-5 3-3 6 0 4 3 4 5 0 4-4 3-3-1-6 0-4 1-4-3ZM4 8v1M9 4v2M15 4v2M20 8v1"],
]);

export function mount({ root, signal, read, write, entries, locale }) {
    if (signal.aborted) return;

    const facts = entries?.length ? entries : defaults;
    const now = new Date();
    const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
    const saved = read();
    let index = saved?.day === day && Number.isInteger(saved.index) && facts[saved.index]
        ? saved.index : day % facts.length;

    root.innerHTML = `
        <style>
            .facts {
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
                container-type: inline-size;
                display: flex; flex-direction: column; gap: 10px; min-height: 100%; overflow-wrap: anywhere;
            }
            .fact { flex: 1; display: flex; flex-direction: column; gap: 8px; }
            .fact strong { display: flex; align-items: center; gap: 10px; color: var(--tone); font-size: 1.06em; }
            .fact svg {
                flex: none; width: 42px; height: 42px; padding: 9px; border-radius: 48% 34% 48% 34%;
                background: var(--soft, var(--subtle)); stroke: currentColor; fill: none;
                stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
            }
            .fact p {
                max-width: 52ch; margin-block: auto; text-wrap: pretty;
                font-size: clamp(1em, 6.5cqi, 1.38em); line-height: 1.45;
            }
            .facts footer { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
            .facts .position { margin-inline-end: auto; font-size: .88em; font-variant-numeric: tabular-nums; }
            .facts button {
                display: flex; align-items: center; justify-content: center; min-height: 40px; gap: 6px;
                padding: 8px; border: 1px solid var(--line, var(--outline)); border-radius: 22px;
                background: transparent; font-size: .93em; font-weight: 600;
            }
            .facts .next { padding-inline: 15px 11px; background: var(--tone); color: var(--surface); border: none; }
            .facts button svg { width: 22px; height: 22px; fill: currentColor; }
            .facts button:dir(rtl) svg { transform: scaleX(-1); }
            .facts button:hover { box-shadow: inset 0 0 0 22px color-mix(in srgb, currentColor 9%, transparent); }
            .facts button:active { border-radius: 12px; }
            .facts button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
            .facts [role=status]:empty { display: none; }
            @container (width < 220px) {
                .facts footer { gap: 4px; }
                .facts .position { font-size: .82em; }
                .fact p { font-size: .95em; }
                .facts .next { padding-inline: 10px 6px; gap: 2px; }
            }
            @media (prefers-reduced-motion: no-preference) {
                .facts button { transition: border-radius .16s, box-shadow .16s; }
            }
        </style>
        <div class="facts">
            <article class="fact" aria-live="polite" aria-atomic="true" dir="auto">
                <strong><svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span></strong>
                <p dir="auto"></p>
            </article>
            <footer>
                <span class="position"><bdi dir="ltr"></bdi></span>
                <button type="button" aria-label="Previous" title="Previous fact">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7 1.5-1.5L10 12l5.5-5.5Z"/></svg>
                </button>
                <button type="button" class="next">Next fact
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7-1.5-1.5L14 12 8.5 6.5Z"/></svg>
                </button>
            </footer>
            <div class="muted" role="status" dir="auto"></div>
        </div>`;
    if (facts === defaults) root.querySelector("article").lang = "en";
    const symbol = root.querySelector("strong path");
    const topic = root.querySelector("strong span");
    const text = root.querySelector("p");
    const position = root.querySelector("bdi");
    const number = new Intl.NumberFormat(locale);
    const status = root.querySelector("[role=status]");

    function show() {
        [topic.textContent, text.textContent] = facts[index];
        symbol.setAttribute("d", symbols.get(topic.textContent) ??
            "M9 17h6c0-4 4-4 4-9A7 7 0 0 0 5 8c0 5 4 5 4 9ZM10 21h4M12 17v-6M9 9l3 2 3-2");
        position.textContent = `${number.format(index + 1)} / ${number.format(facts.length)}`;
    }
    for (const button of root.querySelectorAll("button")) {
        const step = button.classList.contains("next") ? 1 : -1;
        button.addEventListener("click", () => {
            index = (index + facts.length + step) % facts.length;
            show();
            status.textContent = write({ day, index }) ? "" : "Progress applies to this tab only.";
        }, { signal });
    }
    show();
}
