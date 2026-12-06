/* localStorage access that never throws (private mode, blocked storage, bad JSON). */
const store = (s) => s || (typeof localStorage !== "undefined" ? localStorage : null);

export function readJSON(key, fallback, storage) {
  try {
    const raw = store(storage)?.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value, storage) {
  try {
    store(storage)?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
