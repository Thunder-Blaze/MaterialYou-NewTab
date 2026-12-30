import {catalog, DATA} from "./catalog.js";

const base = new CSSStyleSheet();
base.replaceSync(`
    :host { display: block; min-height: 0; overflow: auto; overscroll-behavior: contain;
        scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ink) 30%, transparent) transparent; }
    * { box-sizing: border-box; min-width: 0; }
    .content { height: 100%; font: inherit; color: var(--ink); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    h1, h2, h3, p { margin: 0; }
    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .stack { display: grid; gap: 10px; align-content: start; }
    .muted, small { opacity: .8; font-size: .875em; }
    a { color: var(--accent); text-underline-offset: 3px; }
    button, input, textarea, select { font: inherit; max-width: 100%; color: inherit;
        border: 1px solid var(--line); color-scheme: inherit;
        background: color-mix(in srgb, var(--surface) 92%, transparent);
        border-radius: 13px; padding: 8px 11px; accent-color: var(--accent); }
    input::placeholder, textarea::placeholder { color: currentColor; opacity: .62; }
    select, summary { cursor: pointer; }
    summary { padding-block: 4px; font-weight: 500; }
    textarea { resize: vertical; }
    :host([data-type="photos"]) img { filter: var(--photo-correction, none); }
    button { cursor: pointer; border: 0; border-radius: 24px;
        background: var(--soft); }
    button:hover { background: color-mix(in srgb, var(--accent) 25%, var(--surface)); }
    button:disabled { cursor: default; opacity: .5; }
    @media (prefers-reduced-motion: no-preference) {
        button { transition: background-color .16s, transform .16s; }
        button:active:not(:disabled) { transform: scale(.97); }
    }
    :focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
    [hidden] { display: none !important; }
`);

class DashboardWidget extends HTMLElement {
    #life;
    #root;
    constructor() {
        super();
        const shadow = this.attachShadow({mode: "open"});
        shadow.adoptedStyleSheets = [base];
        this.#root = document.createElement("div");
        this.#root.className = "content";
        shadow.append(this.#root);
        // Retargeted events from shadow inputs must not trigger the page's
        // slash-to-search or Alt-number shortcuts.
        this.addEventListener("keydown", event => event.stopPropagation());
    }

    disconnectedCallback() {
        // Reordering nodes within the grid can disconnect them momentarily.
        queueMicrotask(() => {
            if (!this.isConnected) {
                this.#life?.abort();
                this.#life = null;
                this.#root.replaceChildren();
            }
        });
    }

    async connectedCallback() {
        if (this.#life) return;
        this.#life = new AbortController();
        const {signal} = this.#life;
        const {type, id} = this.dataset;
        const key = DATA + id;
        const root = this.#root;
        const read = () => {
            try { return JSON.parse(localStorage.getItem(key)); }
            catch { return null; }
        };
        const write = value => {
            if (signal.aborted) return false;
            try {
                const data = JSON.stringify(value);
                if (data === undefined) return false;
                localStorage.setItem(key, data);
                return true;
            } catch {
                this.dispatchEvent(new CustomEvent("widget-storage-error", {bubbles:true}));
                return false;
            }
        };
        try {
            this.setAttribute("aria-busy","true");
            const module = await catalog.get(type).load();
            if (signal.aborted) return;
            await module.mount({id, root, read, write, signal, initialDate: this.initialDate, entries: structuredClone(this.entries),
                design: structuredClone(this.design),
                markup: structuredClone(this.markup), javascript: this.javascript,
                locale: document.documentElement.lang || "en"});
            if (document.documentElement.lang !== "en" && !signal.aborted && type !== "custom") {
                const {localizeWidget} = await import("./i18n.js");
                if (!signal.aborted) localizeWidget?.(root,signal);
            }
            if (!signal.aborted) this.dispatchEvent(new Event("widget-ready"));
        } catch (error) {
            if (signal.aborted) return;
            console.error("Unable to mount widget", type, error);
            this.#life.abort();
            this.#life = null;
            const retry = document.createElement("button");
            retry.textContent = "Try again";
            retry.onclick = () => {
                root.replaceChildren();
                this.connectedCallback();
            };
            root.replaceChildren("Widget unavailable. ", retry);
        } finally {
            if (this.#life?.signal === signal || !this.#life) this.removeAttribute("aria-busy");
        }
    }
}
customElements.define("mynt-widget", DashboardWidget);
