/**
 * Background choice for the pet page when it runs in a plain browser.
 *
 * The Electron pet window keeps its native menu and its transparent overlay,
 * and Nova injects its own context-menu script into the page it embeds, so this
 * model is only read when neither owns the page. A stale or malformed payload
 * degrades to "no background" instead of a broken stage, and storage failures
 * (private mode, full quota) leave the choice in memory only.
 */

import type { CSSProperties } from 'react';

export const PET_BACKGROUND_STORAGE_KEY = 'live2d-studio-pet-background';

export type PetBackgroundStyleId = 'studio' | 'dark' | 'transparent' | 'chroma';

export type PetBackgroundChoice =
  | { kind: 'style'; style: PetBackgroundStyleId }
  | { kind: 'wallpaper'; id: string }
  | { kind: 'image'; dataUrl: string };

export const PET_BACKGROUND_STYLES: readonly PetBackgroundStyleId[] = [
  'studio',
  'dark',
  'transparent',
  'chroma',
];

/** Largest stored custom-image payload, in base64 characters (~3 MiB of image). */
export const MAX_IMAGE_DATA_URL_CHARS = 4_000_000;

/** Longest side of a custom image after it is scaled down for storage. */
export const CUSTOM_IMAGE_MAX_DIM = 1920;

/** JPEG quality used when a custom image is re-encoded for storage. */
export const CUSTOM_IMAGE_QUALITY = 0.85;

export interface PetBackgroundLayer {
  className?: string;
  style?: CSSProperties;
}

function isImagePayload(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('data:image/') &&
    value.length <= MAX_IMAGE_DATA_URL_CHARS
  );
}

/** Resolves a raw stored payload against the known wallpapers; null when unusable. */
export function parseStoredPetBackground(
  raw: unknown,
  knownWallpaperIds: readonly string[],
): PetBackgroundChoice | null {
  if (typeof raw !== 'string') return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const kind = (data as { kind?: unknown }).kind;
  if (kind === 'style') {
    const style = (data as { style?: unknown }).style;
    if (typeof style !== 'string') return null;
    if (!(PET_BACKGROUND_STYLES as readonly string[]).includes(style)) return null;
    return { kind: 'style', style: style as PetBackgroundStyleId };
  }
  if (kind === 'wallpaper') {
    const id = (data as { id?: unknown }).id;
    if (typeof id !== 'string') return null;
    if (!knownWallpaperIds.includes(id)) return null;
    return { kind: 'wallpaper', id };
  }
  if (kind === 'image') {
    const dataUrl = (data as { dataUrl?: unknown }).dataUrl;
    return isImagePayload(dataUrl) ? { kind: 'image', dataUrl } : null;
  }
  return null;
}

export function serializePetBackground(choice: PetBackgroundChoice): string {
  return JSON.stringify(choice);
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Reads the persisted choice, resolved against `knownWallpaperIds`. */
export function readStoredPetBackground(
  knownWallpaperIds: readonly string[],
  storage?: Storage | null,
): PetBackgroundChoice | null {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    return parseStoredPetBackground(
      target.getItem(PET_BACKGROUND_STORAGE_KEY),
      knownWallpaperIds,
    );
  } catch {
    return null;
  }
}

/** Persists the choice (`null` clears it); quota/privacy failures are ignored. */
export function writeStoredPetBackground(
  choice: PetBackgroundChoice | null,
  storage?: Storage | null,
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    if (choice === null) target.removeItem(PET_BACKGROUND_STORAGE_KEY);
    else target.setItem(PET_BACKGROUND_STORAGE_KEY, serializePetBackground(choice));
  } catch {
    // Quota or private mode: the choice simply is not persisted.
  }
}

/**
 * Resolves a choice to the layer painted behind the canvas. No choice and the
 * `transparent` style paint nothing; an unknown wallpaper id degrades the same
 * way instead of showing a broken image.
 */
export function petBackgroundLayer(
  choice: PetBackgroundChoice | null,
  resolveWallpaperUrl: (id: string) => string | null,
): PetBackgroundLayer | null {
  if (!choice) return null;
  if (choice.kind === 'style') {
    if (choice.style === 'transparent') return null;
    if (choice.style === 'studio') return { className: 'studio-stage-grid' };
    if (choice.style === 'dark') {
      return {
        style: { background: 'radial-gradient(circle at 50% 40%, #17223a 0%, #090d16 100%)' },
      };
    }
    return { style: { background: '#00b140' } };
  }
  const url = choice.kind === 'wallpaper' ? resolveWallpaperUrl(choice.id) : choice.dataUrl;
  if (!url) return null;
  return {
    style: {
      backgroundColor: '#10141c',
      backgroundImage: `url("${url}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    },
  };
}

/** Scales `width`x`height` down to `maxDim` on its longest side, never up. */
export function targetImageSize(
  width: number,
  height: number,
  maxDim: number,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(1, maxDim / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Re-encodes an image file as a downscaled JPEG data URL so it fits the
 * storage quota. Returns null when the file cannot be decoded.
 */
export async function readImageFileAsDataUrl(
  file: File,
  maxDim: number = CUSTOM_IMAGE_MAX_DIM,
): Promise<string | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement | null>((resolve) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => resolve(null);
      element.src = objectUrl;
    });
    if (!image) return null;
    const { width, height } = targetImageSize(image.naturalWidth, image.naturalHeight, maxDim);
    if (width === 0 || height === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', CUSTOM_IMAGE_QUALITY);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
