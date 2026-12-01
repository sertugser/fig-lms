import { PRESETS, hexToOklch } from './theme/color';

const GREY = 0.04;

export function stageVideo(theme: string, seed: string): string {
  if (PRESETS.some((preset) => preset.id === theme)) return theme;
  if (theme !== 'custom') return PRESETS[0].id;
  const { c, h } = hexToOklch(seed);
  if (c < GREY) return 'ink';
  const distance = (hex: string) => {
    const gap = Math.abs(hexToOklch(hex).h - h);
    return Math.min(gap, 360 - gap);
  };
  return PRESETS.filter((preset) => preset.id !== 'ink').sort((a, b) => distance(a.seed) - distance(b.seed))[0].id;
}
