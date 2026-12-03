export const LIBRARY_WRITE_MAX_ITEMS = 100;
export const LIBRARY_WRITE_MAX_BYTES = 512 * 1024;

export function isLibraryAnimeId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10_000_000;
}
