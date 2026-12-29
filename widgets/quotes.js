const defaults = [
    ["The truth is rarely pure and never simple.", "Oscar Wilde", "The Importance of Being Earnest"],
    ["To strive, to seek, to find, and not to yield.", "Alfred, Lord Tennyson", "Ulysses"],
    ["There is no charm equal to tenderness of heart.", "Jane Austen", "Emma"],
    ["Work is love made visible.", "Kahlil Gibran", "The Prophet"],
    ["I am large, I contain multitudes.", "Walt Whitman", "Song of Myself"],
    ["If Winter comes, can Spring be far behind?", "Percy Bysshe Shelley", "Ode to the West Wind"],
    ["The only way to have a friend is to be one.", "Ralph Waldo Emerson", "Friendship"],
    ["We are such stuff as dreams are made on", "William Shakespeare", "The Tempest"],
    ["I dwell in Possibility", "Emily Dickinson", "The Poems of Emily Dickinson"],
    ["It is a capital mistake to theorize before one has data.", "Arthur Conan Doyle", "A Scandal in Bohemia"],
    ["Where the mind is without fear and the head is held high", "Rabindranath Tagore", "Gitanjali"],
    ["The woods are lovely, dark and deep", "Robert Frost", "Stopping by Woods on a Snowy Evening"],
    ["It’s a poor sort of memory that only works backwards", "Lewis Carroll", "Through the Looking-Glass"],
    ["What do we live for, if it is not to make life less difficult to each other?", "George Eliot", "Middlemarch"],
    ["A thing of beauty is a joy for ever", "John Keats", "Endymion"],
    ["I went to the woods because I wished to live deliberately", "Henry David Thoreau", "Walden"],
    ["If there is no struggle, there is no progress.", "Frederick Douglass", "West India Emancipation"],
    ["I’m not afraid of storms, for I’m learning how to sail my ship.", "Louisa May Alcott", "Little Women"],
    ["All that we see or seem is but a dream within a dream.", "Edgar Allan Poe", "A Dream Within a Dream"],
    ["Well done is better than well said.", "Benjamin Franklin", "Poor Richard’s Almanack"],
    ["The readiness is all.", "William Shakespeare", "Hamlet"],
    ["I declare after all there is no enjoyment like reading!", "Jane Austen", "Pride and Prejudice"],
    ["The Child is father of the Man", "William Wordsworth", "My Heart Leaps Up"],
    ["The world is so full of a number of things, I’m sure we should all be as happy as kings.", "Robert Louis Stevenson", "Happy Thought"],
    ["In the sweetness of friendship let there be laughter, and sharing of pleasures.", "Kahlil Gibran", "The Prophet"],
    ["The butterfly counts not months but moments, and has time enough.", "Rabindranath Tagore", "Stray Birds"],
    ["I have been bent and broken, but—I hope—into a better shape.", "Charles Dickens", "Great Expectations"],
    ["A little learning is a dangerous thing", "Alexander Pope", "An Essay on Criticism"],
    ["You see, but you do not observe.", "Arthur Conan Doyle", "A Scandal in Bohemia"],
    ["All the world’s a stage", "William Shakespeare", "As You Like It"],
    ["I am the master of my fate, I am the captain of my soul.", "William Ernest Henley", "Invictus"],
    ["Curiouser and curiouser!", "Lewis Carroll", "Alice’s Adventures in Wonderland"],
];

export function mount({ root, signal, locale, entries }) {
    if (signal.aborted) return;

    const quotes = entries?.length ? entries : defaults;
    root.innerHTML = `
        <style>
            .quotation {
                container-type: inline-size; display: flex; flex-direction: column; gap: 10px;
                min-height: 100%; margin: 0; overflow-wrap: anywhere;
                --tone: color-mix(in srgb, var(--accent) 48%, var(--ink));
            }
            .quotation header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
            .quotation svg { flex: none; width: 54px; height: 38px; color: var(--tone); }
            .quotation time { font-size: .88em; font-weight: 600; color: var(--tone); text-align: end; }
            .quotation blockquote {
                max-width: 36ch; margin-block: auto; margin-inline: 0;
                font: clamp(1.36em, 9cqi, 1.96em)/1.28 Georgia, "Times New Roman", serif;
                text-wrap: pretty;
            }
            .quotation figcaption {
                display: grid; grid-template-columns: 24px 1fr; column-gap: 10px;
                line-height: 1.4; font-size: clamp(.94em, 5cqi, 1.1em);
            }
            .quotation figcaption::before {
                content: ""; margin-top: .6em; height: 3px; border-radius: 3px; background: var(--accent);
            }
            .quotation cite { grid-column: 2; font-size: .94em; color: var(--tone); }
        </style>
        <figure class="quotation">
            <header>
                <svg viewBox="0 0 54 38" aria-hidden="true">
                    <rect width="54" height="38" rx="19" fill="var(--soft, var(--subtle))"/>
                    <path fill="currentColor" d="M13 22q0-11 12-14v4q-6 2-6 6a5.5 5.5 0 1 1-6 4Zm16 0q0-11 12-14v4q-6 2-6 6a5.5 5.5 0 1 1-6 4Z"/>
                </svg>
                <time></time>
            </header>
            <blockquote dir="auto"></blockquote>
            <figcaption dir="auto"><strong></strong><cite dir="auto"></cite></figcaption>
        </figure>`;
    const date = root.querySelector("time");
    const quote = root.querySelector("blockquote");
    if (quotes === defaults) quote.lang = "en";
    const credit = root.querySelector("strong");
    const source = root.querySelector("cite");

    const format = new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric" });
    let timer;
    function today() {
        const now = new Date();
        // Index the local calendar date independently of daylight-saving transitions.
        const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
        const [text, author, title] = quotes[day % quotes.length];
        date.dateTime = new Date(day * 86400000).toISOString().slice(0, 10);
        date.textContent = format.format(now);
        quote.textContent = text;
        credit.textContent = author;
        source.textContent = title;

        clearTimeout(timer);
        const midnight = new Date(now).setHours(24, 0, 0, 0);
        timer = setTimeout(today, midnight - now.getTime());
    }
    today();
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) today();
    }, { signal });
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
}
