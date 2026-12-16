import type { PrivateListing } from './api';

/** Share of the quota in use, 0..100, rounded down; 100 when the quota is full or exceeded. */
export function quotaPercent(used: number, quota: number): number {
  if (quota <= 0) return 100;
  return Math.min(100, Math.floor((used * 100) / quota));
}

/** Files that would not fit: too large for one upload, or more than the space left all together. */
export function uploadProblem(files: Pick<File, 'name' | 'size'>[], listing: Pick<PrivateListing, 'usedBytes' | 'quotaBytes' | 'maxUploadBytes'>):
  | { kind: 'tooLarge'; name: string }
  | { kind: 'quota' }
  | null {
  const big = files.find((f) => f.size > listing.maxUploadBytes);
  if (big) return { kind: 'tooLarge', name: big.name };
  const total = files.reduce((sum, f) => sum + f.size, 0);
  return listing.usedBytes + total > listing.quotaBytes ? { kind: 'quota' } : null;
}

/** Names of the chosen files that are already in the folder (the upload would ask to replace them). */
export function clashes(files: Pick<File, 'name'>[], listing: Pick<PrivateListing, 'files'>): string[] {
  const existing = new Set(listing.files.map((f) => f.filename.toLowerCase()));
  return files.map((f) => f.name).filter((n) => existing.has(n.toLowerCase()));
}

/** The path as text, "/" for the top folder: "/Notes/Week 1". */
export function pathText(listing: Pick<PrivateListing, 'path'>): string {
  const names = listing.path.slice(1).map((p) => p.name);
  return '/' + names.join('/');
}
