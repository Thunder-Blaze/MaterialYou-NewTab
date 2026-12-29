// The compact timer and the gallery card store the same small snapshot.
// Derive completion from a deadline. Background tabs never write on a tick.
function duration(value, fallback) {
    return Number.isInteger(value) && value >= 1 && value <= 180 ? value : fallback;
}

export function restore(saved, now = Date.now()) {
    const focus = duration(saved?.focus, 25);
    const rest = duration(saved?.rest, 5);
    const phase = saved?.phase === "rest" ? "rest" : "focus";
    const total = (phase === "focus" ? focus : rest) * 60000;
    const remaining = Number.isInteger(saved?.remaining) && saved.remaining > 0 && saved.remaining <= total
        ? saved.remaining : total;
    const end = Number.isSafeInteger(saved?.end) && saved.end > 0 && saved.end <= now + total
        ? saved.end : null;
    return { focus, rest, phase, remaining, end };
}

export function nextPhase({focus, rest, phase}) {
    return restore({focus, rest, phase: phase === "focus" ? "rest" : "focus"});
}

export function toggleTimer(state, now = Date.now()) {
    if (state.end === null) return {...state, end: now + state.remaining};
    if (state.end <= now) return nextPhase(state);
    return {...state, remaining: state.end - now, end: null};
}

export function timerText(ms, digits) {
    const seconds = Math.ceil(ms / 1000);
    return digits.format(Math.floor(seconds / 60)) + ":" + digits.format(seconds % 60);
}
