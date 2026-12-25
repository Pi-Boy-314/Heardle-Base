// localStorage that cannot take the page down with it. Reads can throw when a
// browser blocks storage, and damaged data used to leave players on a blank page.

export function readSaved(key, fallback) {
    let raw = null;
    try {
        raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        try { if (raw) localStorage.setItem(key + '-damaged', raw); } catch { /* storage blocked */ }
        return fallback;
    }
}

export function writeSaved(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked or full */ }
}
