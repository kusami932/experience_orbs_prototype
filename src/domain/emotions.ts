/** Emotion palette contract (F02 / D04 §02 / D05 §5, §10). Colors come from CSS tokens only. */
export const EMOTIONS = ['joy', 'sadness', 'anger', 'calm', 'nostalgia', 'neutral'] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const EMOTION_LABELS: Readonly<Record<Emotion, string>> = {
  joy: 'Joy',
  sadness: 'Sadness',
  anger: 'Anger',
  calm: 'Calm',
  nostalgia: 'Nostalgia',
  neutral: 'Neutral',
};

export interface OrbEmotions {
  readonly primaryEmotion: Emotion;
  readonly secondaryEmotion: Emotion | null;
}

const colorToken = (e: Emotion): string => `var(--emotion-${e})`;

/** Flat solid fill, or 135° two-color linear gradient in selection order (D05 §10). */
export function orbFill(m: OrbEmotions): string {
  const a = colorToken(m.primaryEmotion);
  return m.secondaryEmotion
    ? `linear-gradient(var(--orb-gradient-angle), ${a}, ${colorToken(m.secondaryEmotion)})`
    : a;
}

export function emotionNames(m: OrbEmotions): string {
  return m.secondaryEmotion
    ? `${EMOTION_LABELS[m.primaryEmotion]} and ${EMOTION_LABELS[m.secondaryEmotion]}`
    : EMOTION_LABELS[m.primaryEmotion];
}
