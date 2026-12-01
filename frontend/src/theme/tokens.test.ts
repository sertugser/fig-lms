import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const src = fileURLToPath(new URL('..', import.meta.url));
const files = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
const definitions = ['theme/palettes.css', 'theme/tokens.css'];
const read = (path: string) => [relative(src, path).replace(/\\/g, '/'), readFileSync(path, 'utf8')] as const;
const styles = files(src)
  .filter((path) => path.endsWith('.css'))
  .map(read)
  .filter(([name]) => !definitions.includes(name));
const components = files(src)
  .filter((path) => path.endsWith('.tsx'))
  .map(read);

const offences = (sources: (readonly [string, string])[], pattern: RegExp) =>
  sources.flatMap(([name, text]) => text.split('\n').flatMap((line, i) => (pattern.test(line) ? [`${name}:${i + 1} ${line.trim()}`] : [])));

describe('component styles use tokens only', () => {
  it('has stylesheets to check', () => {
    expect(styles.length).toBeGreaterThan(0);
  });

  it('writes no colour of its own', () => {
    expect(offences(styles, /#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab)\(/)).toEqual([]);
    expect(offences(components, /#[0-9a-fA-F]{6}\b(?!')|\b(rgb|rgba|hsl|oklch)\(/)).toEqual([]);
  });

  it('reads semantic tokens, never the palette', () => {
    expect(offences(styles, /var\(--(p|n|success|warning|danger)-\d/)).toEqual([]);
    expect(offences(components, /var\(--(p|n|success|warning|danger)-\d/)).toEqual([]);
  });

  it('writes no radius of its own, illustration geometry aside', () => {
    expect(offences(styles, /radius:(?!\s*(var\(|calc\(var\(|0\s*;|inherit))/)).toEqual([]);
    expect(offences(components.filter(([name]) => name !== 'art.tsx'), /\brx="\d|borderRadius/)).toEqual([]);
  });

  it('writes no shadow of its own', () => {
    expect(offences(styles, /box-shadow:(?!\s*(var\(|none|inset 0 0 0 var\())/)).toEqual([]);
  });

  it('writes no duration or easing of its own', () => {
    expect(offences(styles, /(transition|animation)[^;{]*[\s:](\d*\.)?\d+m?s\b/)).toEqual([]);
    expect(offences(styles, /cubic-bezier\(/)).toEqual([]);
  });

  it('writes no font size of its own', () => {
    expect(offences(styles, /font-size:(?!\s*(var\(|inherit))|font:(?!\s*(inherit|var\(|[1-9]00 var\())/)).toEqual([]);
  });

  it('has no comments', () => {
    expect(offences(styles, /\/\*/)).toEqual([]);
  });
});
