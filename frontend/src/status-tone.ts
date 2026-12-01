export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONES: Record<string, Tone> = { SUBMITTED: 'success', DRAFT: 'warning', REOPENED: 'primary' };

export const statusTone = (status: string): Tone => TONES[status] ?? 'neutral';
