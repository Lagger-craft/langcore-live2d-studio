/** What the pet page shows on load after reading `?character=`. */
export interface InitialCharacterChoice {
  /** The pack id the pet page will actually show. */
  id: string;
  /** The trimmed `?character=` value when one was requested, else `null`. */
  requested: string | null;
  /** True when a character was requested but no pack knows it. */
  missing: boolean;
}

/**
 * Resolves the `?character=` URL parameter against the known packs. An unknown
 * or misspelled id falls back to `defaultId` and is reported through `missing`
 * so the caller can tell the user instead of switching silently.
 */
export function resolveInitialCharacter<T extends { id: string }>(
  param: string | null,
  findPack: (id: string) => T | undefined,
  defaultId: string
): InitialCharacterChoice {
  const requested = param?.trim() ?? '';
  if (requested === '') {
    return { id: defaultId, requested: null, missing: false };
  }
  const matched = findPack(requested);
  if (matched) {
    return { id: matched.id, requested, missing: false };
  }
  return { id: defaultId, requested, missing: true };
}
