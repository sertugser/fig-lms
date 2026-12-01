import { describe, expect, it } from 'vitest';
import { stageVideo } from './stage-video';

describe('stageVideo', () => {
  it('has a video of its own for every preset theme', () => {
    for (const theme of ['coral', 'violet', 'blue', 'green', 'rose', 'ink']) expect(stageVideo(theme, '#c2410c')).toBe(theme);
  });

  it('shows the nearest preset for a custom colour', () => {
    expect(stageVideo('custom', '#e8501a')).toBe('coral');
    expect(stageVideo('custom', '#8a2be2')).toBe('violet');
    expect(stageVideo('custom', '#0066ff')).toBe('blue');
    expect(stageVideo('custom', '#00a86b')).toBe('green');
    expect(stageVideo('custom', '#e0177a')).toBe('rose');
  });

  it('shows the neutral video for a colour that is nearly grey', () => {
    expect(stageVideo('custom', '#808080')).toBe('ink');
    expect(stageVideo('custom', '#ffffff')).toBe('ink');
  });

  it('falls back to the default theme for a theme it does not know', () => {
    expect(stageVideo('neon', '#00ff00')).toBe('coral');
  });
});
