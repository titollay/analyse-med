// ─── Search History ──────────────────────────────────────────────────────────
const HISTORY_KEY = "am_search_history";
const MAX_HISTORY = 20;

export function getSearchHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

export function addSearchHistory(term) {
  if (!term || term.trim().length === 0) return;
  const clean = term.trim();
  let history = getSearchHistory().filter((h) => h !== clean);
  history.unshift(clean);
  if (history.length > MAX_HISTORY) history = history.slice(0, MAX_HISTORY);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function clearSearchHistory() {
  localStorage.removeItem(HISTORY_KEY);
}

// ─── Favorites ───────────────────────────────────────────────────────────────
const FAVORITES_KEY = "am_favorites";

export function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
  } catch {
    return [];
  }
}

export function toggleFavorite(drug) {
  const favs = getFavorites();
  const name = drug?.brand_name || drug?.Nom || drug?.name || String(drug);
  const idx = favs.findIndex((f) => f.name === name);
  if (idx >= 0) {
    favs.splice(idx, 1);
  } else {
    favs.unshift({ name, price_mad: drug?.price_mad || drug?.PPV || null, active: drug?.active_ingredient || drug?.["Substance Active"] || null, saved_at: new Date().toISOString() });
    if (favs.length > 50) favs.pop();
  }
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs));
  return idx < 0; // true = added, false = removed
}

export function isFavorite(drugName) {
  return getFavorites().some((f) => f.name === drugName);
}

// ─── Offline SWR Cache ───────────────────────────────────────────────────────
const CACHE_KEY = "am_drug_cache";

export function getCachedDrug(name) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    return cache[name?.toLowerCase()] || null;
  } catch {
    return null;
  }
}

export function setCachedDrug(name, data) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
    cache[name?.toLowerCase()] = { data, saved_at: Date.now() };
    // Keep at most 30 drugs
    const keys = Object.keys(cache);
    if (keys.length > 30) delete cache[keys[0]];
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {}
}
