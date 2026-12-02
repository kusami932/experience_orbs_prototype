/** Synthetic, deterministic test data for the M0 lab only. Never persisted, never real memories. */
import { EMOTION_LABELS, emotionNames, type Emotion } from '../../src/domain/emotions';

export interface SynthMemory {
  readonly id: string;
  readonly primaryEmotion: Emotion;
  readonly secondaryEmotion: Emotion | null;
}

/** Required fixture sizes (D07 §18.3). */
export const FIXTURE_SIZES = [0, 1, 5, 11, 12, 16, 19, 20, 21, 40] as const;

/** Deterministic emotion cycle covering every solid color and several mixed pairs. */
const CYCLE: ReadonlyArray<readonly [Emotion, Emotion | null]> = [
  ['joy', null],
  ['sadness', null],
  ['anger', null],
  ['calm', null],
  ['nostalgia', null],
  ['joy', 'nostalgia'],
  ['neutral', null],
  ['sadness', 'calm'],
  ['anger', 'joy'],
];

export const synthId = (seq: number): string => `syn-${String(seq).padStart(4, '0')}`;

export function makeFixture(count: number): SynthMemory[] {
  return Array.from({ length: count }, (_, i) => {
    const [primaryEmotion, secondaryEmotion] = CYCLE[i % CYCLE.length]!;
    return { id: synthId(i + 1), primaryEmotion, secondaryEmotion };
  });
}

export function synthLabel(m: SynthMemory): string {
  return `Test orb ${m.id.slice(4)}, ${emotionNames(m)}`;
}

export { EMOTION_LABELS };
