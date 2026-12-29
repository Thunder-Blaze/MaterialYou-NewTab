import {checkMarkup} from "../dashboard/markup.js";

export function supportsCodeScript() {
    return !navigator.userAgent.includes("Firefox/") && !CSS.supports("-moz-appearance","none") &&
        ["chrome-extension:","https:","http:"].includes(location.protocol) &&
        typeof Worker === "function" && typeof MessageChannel === "function";
}

const renders = new WeakMap();
function palette(root) {
    const style = getComputedStyle(root);
    // Resolve inherited variables inside the host before crossing the
    // opaque origin boundary. No text, settings or font URLs cross it.
    function color(key, fallback) {
        const value = style.getPropertyValue(key).trim();
        if (!value || /[;{}<>]/.test(value) || !CSS.supports("color",value)) return fallback;
        return value;
    }
    const font = style.fontFamily.includes("mono") ? "monospace" :
        /Georgia|Times/.test(style.fontFamily) ? "Georgia, serif" : "system-ui, sans-serif";
    return {ink:color("--ink","#183044"),surface:color("--surface","#edf4ff"),accent:color("--accent","#3569b2"),font};
}

function staticPage({html,css},theme) {
    const policy = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'";
    return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy +
        '"><style>:root{--ink:' + theme.ink + ';--accent:' + theme.accent + ';--surface:' + theme.surface +
        ';--font:' + theme.font + '}*{box-sizing:border-box}body{margin:0;font:14px/1.45 var(--font);' +
        'color:var(--ink);overflow-wrap:anywhere}button{font:inherit} ' + css +
        '</style><div id="widget">' + html + '</div>';
}

export function renderCode(root, markup, {signal,javascript = "",preview = false,onEscape} = {}) {
    renders.get(root)?.();
    if (signal?.aborted) return () => {};
    const life = new AbortController();
    const frame = document.createElement("iframe");
    const status = document.createElement("small");
    const theme = palette(root);
    let port;
    let timer;

    function cleanup() {
        if (life.signal.aborted) return;
        life.abort();
        clearTimeout(timer);
        if (port) {
            port.postMessage({type:"dispose"});
            port.close();
        }
        frame.remove();
        status.remove();
        renders.delete(root);
    }
    function fail(message) {
        if (life.signal.aborted) return;
        clearTimeout(timer);
        status.textContent = String(message).slice(0,300);
        status.hidden = false;
        frame.style.height = "calc(100% - 3rem)";
    }
    renders.set(root,cleanup);
    signal?.addEventListener("abort",cleanup,{once:true,signal:life.signal});
    status.setAttribute("role","status");
    status.hidden = true;
    frame.title = "Code widget";
    frame.referrerPolicy = "no-referrer";
    frame.style.cssText = "display:block;width:100%;height:100%;min-height:100px;border:0;background:transparent;color-scheme:only light";
    root.replaceChildren(status);

    let checked;
    try {
        checked = checkMarkup(markup);
    } catch (error) {
        fail(error.message);
        return cleanup;
    }
    if (!javascript || !supportsCodeScript()) {
        frame.setAttribute("sandbox","");
        frame.src = "data:text/html;charset=utf-8," + encodeURIComponent(staticPage(checked,theme).toWellFormed());
        if (javascript) fail("JavaScript is unavailable in this browser. Showing the HTML and CSS only.");
    } else {
        if (typeof javascript !== "string" || javascript.length > 8000) {
            fail("Use up to 8,000 characters of JavaScript.");
            return cleanup;
        }
        frame.setAttribute("sandbox","allow-scripts");
        frame.addEventListener("load",() => {
            if (!frame.contentWindow || life.signal.aborted) return;
            port?.close();
            const channel = new MessageChannel();
            port = channel.port1;
            port.onmessage = ({data}) => {
                if (data?.type === "ready") clearTimeout(timer);
                else if (data?.type === "error") fail(data.message);
                else if (data?.type === "escape" && preview) onEscape?.();
            };
            clearTimeout(timer);
            timer = setTimeout(() => fail("The isolated widget could not start."),6000);
            frame.contentWindow.postMessage({type:"mynt-init",...checked,javascript,theme},"*",[channel.port2]);
        },{signal:life.signal});
        frame.src = new URL("./frame.html",import.meta.url).href;
    }
    root.append(frame);
    return cleanup;
}

export function mount({root,signal,markup,javascript}) {
    renderCode(root,markup,{signal,javascript});
}
