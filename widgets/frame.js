// Material You New Tab · GPL-3.0
(() => {
    "use strict";

    // Only run inside an opaque sandbox, even when this file is served by the demo.
    if (self === parent || self.origin !== "null") return;
    if (!["chrome-extension:", "https:", "http:"].includes(location.protocol)) return;
    if (navigator.userAgent.includes("Firefox/") || CSS.supports("-moz-appearance", "none")) return;

    const maxSource = 65536;
    const maxText = 4096;
    const maxId = 128;
    const maxCalls = 100;
    const life = new AbortController();
    const {signal} = life;
    let port, worker, timer;

    function dispose() {
        life.abort();
        clearTimeout(timer);
        worker?.terminate();
        port?.close();
    }

    function fail(message) {
        if (signal.aborted) return;
        port.postMessage({type: "error", message: message.slice(0, 256)});
        dispose();
    }

    // Limit the queue at its source and independently enforce the same bound in the frame.
    function updateBudget(limit) {
        const clock = performance.now.bind(performance);
        let start = clock(), calls = 0;
        return () => {
            const now = clock();
            if (now - start >= 1000) {
                start = now;
                calls = 0;
            }
            return ++calls <= limit;
        };
    }

    // Serialized into the dedicated worker. It receives neither the DOM nor the parent's port.
    function workerMain(maxId, maxText, canUpdate, start) {
        const send = self.postMessage.bind(self);
        const callbacks = new Map();
        delete self.postMessage;
        delete self.Worker;
        delete self.SharedWorker;

        self.addEventListener("message", ({data}) => {
            if (data.type === "ping") send({type: "pong"});
            if (data.type === "click") callbacks.get(data.id)?.();
        });
        self.addEventListener("unhandledrejection", event => {
            event.preventDefault();
            send({type: "rejection"});
        });

        function checkId(id) {
            if (typeof id !== "string" || !id || id.length > maxId) throw new TypeError("Invalid widget element ID");
        }

        function update(message) {
            if (!canUpdate()) throw new RangeError("Too many widget updates");
            send(message);
        }

        start(Object.freeze({
            text(id, value) {
                checkId(id);
                const text = String(value);
                if (text.length > maxText) throw new RangeError("Widget text is too long");
                update({type: "text", id, text});
            },
            on(id, callback) {
                checkId(id);
                if (typeof callback !== "function") throw new TypeError("Expected a click callback");
                if (!callbacks.has(id)) update({type: "on", id});
                callbacks.set(id, callback);
            },
        }));
    }

    function run(javascript, root) {
        // The worker and its inherited CSP are the isolation boundary. Treat every response as untrusted.
        const budget = `(${updateBudget})(${maxCalls})`;
        const bootstrap = `"use strict";\n(${workerMain})(${maxId}, ${maxText}, ${budget}, widget => {\n`;
        const blob = new Blob([bootstrap, javascript, "\n});"], {type: "text/javascript"});
        const url = URL.createObjectURL(blob);
        try {
            worker = new Worker(url);
        } finally {
            URL.revokeObjectURL(url);
        }

        let ready = false, waiting = false;
        const canUpdate = updateBudget(maxCalls);
        const subscribed = new Set();

        // Keep active cards alive, including timers. Give throttled background tabs a longer grace period.
        function schedule() {
            clearTimeout(timer);
            const delay = document.hidden ? 65000 : waiting ? 2000 : 1000;
            timer = setTimeout(waiting ? () => fail("Widget script stopped responding") : ping, delay);
        }

        function ping() {
            waiting = true;
            worker.postMessage({type: "ping"});
            schedule();
        }

        worker.addEventListener("error", event => {
            event.preventDefault();
            fail(event.message || "Widget script failed");
        }, {signal});
        worker.addEventListener("messageerror", () => fail("Invalid widget response"), {signal});
        worker.addEventListener("message", ({data, ports}) => {
            if (ports.length || !data || typeof data !== "object") return fail("Invalid widget response");
            if (data.type === "pong" && waiting) {
                waiting = false;
                if (!ready) port.postMessage({type: "ready"});
                ready = true;
                schedule();
                return;
            }
            if (data.type === "rejection") return fail("Unhandled promise rejection in widget script");

            if (!canUpdate()) return fail("Too many widget updates");
            const {type, id, text} = data;
            if (typeof id !== "string" || !id || id.length > maxId) return fail("Invalid widget element ID");
            const target = document.getElementById(id);
            if (!target || !root.contains(target)) return fail("Widget element not found: " + id);
            if (type === "text" && typeof text === "string" && text.length <= maxText) {
                target.textContent = text;
            } else if (type === "on" && !subscribed.has(id)) {
                subscribed.add(id);
                target.addEventListener("click", () => worker.postMessage({type: "click", id}), {signal});
            } else {
                fail("Invalid widget response");
            }
        }, {signal});
        document.addEventListener("visibilitychange", schedule, {signal});
        ping();
    }

    function render({html, css = "", javascript = "", theme = {}}) {
        if (![html, css, javascript].every(value => typeof value === "string" && value.length <= maxSource)) {
            return fail("Invalid or oversized widget source");
        }
        for (const key of ["ink", "surface", "accent", "font"]) {
            const value = theme?.[key];
            if (typeof value === "string" && value.length <= 512) {
                document.documentElement.style.setProperty("--" + key, value);
            }
        }

        // The parent sanitizes HTML. Keep navigation and active content out of this frame as well.
        const template = document.createElement("template");
        template.innerHTML = html;
        const active = "script,style,meta,base,link,iframe,embed,object,svg,math,template";
        for (const node of template.content.querySelectorAll(active)) node.remove();
        for (const node of template.content.querySelectorAll("*")) {
            for (const name of node.getAttributeNames()) {
                if (/^on|^(href|action|formaction|ping|autofocus|name)$/i.test(name)) node.removeAttribute(name);
            }
        }
        document.addEventListener("submit", event => event.preventDefault(), {signal});
        const style = document.createElement("style");
        style.textContent = css;
        document.head.append(style);
        const root = document.getElementById("widget");
        root.replaceChildren(template.content);
        if (javascript.trim()) run(javascript, root);
        else port.postMessage({type: "ready"});
    }

    function initialize(event) {
        if (event.source !== parent || event.data?.type !== "mynt-init" || event.ports.length !== 1) return;
        removeEventListener("message", initialize);
        port = event.ports[0];
        port.onmessage = ({data}) => {
            if (data?.type === "dispose") dispose();
        };
        document.addEventListener("keydown", event => {
            if (event.isTrusted && event.key === "Escape") port.postMessage({type: "escape"});
        }, {signal});
        try {
            render(event.data);
        } catch (error) {
            fail(error.message || "Unable to start widget");
        }
    }

    // Wait until the restrictive second CSP has been parsed before accepting any input.
    addEventListener("DOMContentLoaded", () => addEventListener("message", initialize, {signal}), {once: true, signal});
    addEventListener("pagehide", dispose, {once: true, signal});
})();
