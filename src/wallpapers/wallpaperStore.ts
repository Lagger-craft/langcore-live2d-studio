/**
 * Persisted gallery-wallpaper selection (localStorage).
 *
 * Only the wallpaper `id` is stored; it is always resolved against the known
 * wallpaper list on load, so a stale id (a removed file) degrades to "no
 * selection" instead of a broken background. Storage access is best-effort:
 * private browsing or a full quota silently leaves the selection unpersisted.
 */

export const WALLPAPER_STORAGE_KEY = 'live2d-studio-wallpaper';

export interface WallpaperEntry {
  id: string;
  url: string;
}

/** Resolves a raw stored payload against the known wallpapers; null when unusable. */
export function parseStoredWallpaper(
  raw: unknown,
  known: readonly WallpaperEntry[],
): WallpaperEntry | null {
  if (typeof raw !== 'string') return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const id = (data as { id?: unknown }).id;
  if (typeof id !== 'string') return null;
  return known.find((entry) => entry.id === id) ?? null;
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Reads the persisted wallpaper selection, resolved against `known`. */
export function readStoredWallpaper(
  known: readonly WallpaperEntry[],
  storage?: Storage | null,
): WallpaperEntry | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    return parseStoredWallpaper(target.getItem(WALLPAPER_STORAGE_KEY), known);
  } catch {
    return null;
  }
}

/** Persists the selection (`null` clears it); storage failures are ignored. */
export function writeStoredWallpaperId(id: string | null, storage?: Storage | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    if (id === null) target.removeItem(WALLPAPER_STORAGE_KEY);
    else target.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify({ id }));
  } catch {
    // Quota or privacy mode: the selection simply is not persisted.
  }
}

/** Turns a wallpaper file id like `estudio-mago` or `night_city` into a label. */
export function wallpaperLabel(id: string): string {
  const spaced = id.replace(/[-_]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
