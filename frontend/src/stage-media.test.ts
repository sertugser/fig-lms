import { describe, expect, it } from 'vitest';
import { stageMedia } from './stage-media';

describe('stageMedia', () => {
  it('plays the video where the stage is shown', () => {
    expect(stageMedia(true, false)).toBe('video');
  });

  it('shows a still picture to someone who asked for less motion', () => {
    expect(stageMedia(true, true)).toBe('still');
  });

  it('loads nothing on a narrow screen, where the stage is hidden', () => {
    expect(stageMedia(false, false)).toBe('none');
    expect(stageMedia(false, true)).toBe('none');
  });
});
