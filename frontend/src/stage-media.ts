export type StageMedia = 'none' | 'still' | 'video';

export function stageMedia(wide: boolean, calm: boolean): StageMedia {
  if (!wide) return 'none';
  return calm ? 'still' : 'video';
}
