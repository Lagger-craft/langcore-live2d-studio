/**
 * Built-in wallpaper gallery for the stage background selector.
 *
 * Wallpapers are plain image files in this folder: drop a `webp`/`jpg`/`png`
 * file here and it appears in the background menu on the next build. Vite
 * turns the glob into hashed asset URLs, so the URLs stay valid in `dist/`
 * and are same-origin (snapshot compositing works without CORS setup).
 */

import { wallpaperLabel, type WallpaperEntry } from './wallpaperStore';

export type { WallpaperEntry } from './wallpaperStore';

export interface StudioWallpaper extends WallpaperEntry {
  label: string;
}

const modules = import.meta.glob('./*.{webp,png,jpg,jpeg,avif}', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const WALLPAPERS: StudioWallpaper[] = Object.entries(modules)
  .map(([path, url]) => {
    const file = path.split('/').pop() ?? path;
    const id = file.replace(/\.[^.]+$/, '');
    return { id, url, label: wallpaperLabel(id) };
  })
  .sort((a, b) => a.label.localeCompare(b.label));

export function findWallpaperById(id: string | null | undefined): StudioWallpaper | null {
  if (!id) return null;
  return WALLPAPERS.find((entry) => entry.id === id) ?? null;
}
