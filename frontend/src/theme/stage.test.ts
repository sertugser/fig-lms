import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRESETS, contrast } from './color';

const tokens = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe.each(PRESETS.map((preset) => preset.id))('the login stage of the %s theme', (theme) => {
  const block = tokens.match(new RegExp(`\\[data-video='${theme}'\\] \\{([^}]*)\\}`))?.[1] ?? '';
  const value = (name: string) => block.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1];

  it('has its video and first picture', () => {
    for (const file of [`${theme}.mp4`, `${theme}.webp`])
      expect(existsSync(new URL(`../../public/showcase/${file}`, import.meta.url)), file).toBe(true);
  });

  it.each(['--stage-video-text', '--stage-video-accent'])('keeps title words in %s readable on the colours around its video', (ink) => {
    const text = value(ink);
    expect(text).toBeDefined();
    for (const name of ['--stage-video-top', '--stage-video-bottom']) {
      expect(value(name), name).toBeDefined();
      expect(contrast(text!, value(name)!), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
