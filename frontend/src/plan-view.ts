export function termName(term: string): string {
  return term.replace('-', ' ').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export function loadShare(credits: number, limit: number): number {
  return limit > 0 ? Math.min(1, credits / limit) : 0;
}
