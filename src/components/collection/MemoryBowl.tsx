/**
 * MemoryBowl — SVG open U-shaped bowl + HTML/CSS flat orbs (D05 §10, W04, W08, W14).
 * Presentation only: receives a precomputed layout, renders it at the measured width,
 * and exposes a ref to the transient animated orb. No storage, no motion logic.
 */
import type { ReactNode, RefCallback } from 'react';
import { BOWL_PATH, STAGE, stageScale, toStageFraction } from '../../orb-engine/bowlGeometry';
import type { CollectionLayout, OrbLayoutItem } from '../../orb-engine/layout';
import { orbFill, type OrbEmotions } from '../../domain/emotions';
import styles from './MemoryBowl.module.css';

export interface OrbVisual extends OrbEmotions {
  /** Accessible name, e.g. "<title>, Joy and Nostalgia". */
  readonly label: string;
}

export interface MemoryBowlProps {
  readonly layout: CollectionLayout;
  readonly orbs: ReadonlyMap<string, OrbVisual>;
  readonly widthPx: number;
  /** ID currently animating; excluded from static rendering (no duplicate DOM orb). */
  readonly animatingId: string | null;
  readonly animatedRef?: RefCallback<HTMLDivElement>;
  readonly selectedId: string | null;
  /** While false (animation lock), orbs are announced as unavailable and ignore activation. */
  readonly interactive: boolean;
  readonly onSelect?: (id: string) => void;
  readonly orbRef?: (id: string, node: HTMLButtonElement | null) => void;
  /** Optional overlay rendered inside the stage (dev geometry diagnostics). */
  readonly overlay?: ReactNode;
}

function positionStyle(item: OrbLayoutItem, diameterPx: number) {
  const { fx, fy } = toStageFraction(item);
  return {
    left: `${fx * 100}%`,
    top: `${fy * 100}%`,
    width: `${diameterPx}px`,
    height: `${diameterPx}px`,
  };
}

export function MemoryBowl(props: MemoryBowlProps) {
  const { layout, orbs, widthPx, animatingId } = props;
  const scale = stageScale(widthPx);
  const diameter = 2 * layout.radius * scale;
  const heightPx = (widthPx * STAGE.height) / STAGE.width;
  const animatedItem = animatingId ? layout.items.find((i) => i.id === animatingId) : undefined;
  const animatedVisual = animatedItem ? orbs.get(animatedItem.id) : undefined;

  return (
    <div className={styles.stage} style={{ width: `${widthPx}px`, height: `${heightPx}px` }} data-testid="bowl-stage">
      <svg
        className={styles.outline}
        viewBox={`0 ${STAGE.minY} ${STAGE.width} ${STAGE.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path d={BOWL_PATH} />
      </svg>
      {props.overlay}
      {layout.items.map((item) => {
        if (item.id === animatingId) return null;
        const visual = orbs.get(item.id);
        if (!visual) return null;
        return (
          <button
            key={item.id}
            type="button"
            className={styles.orb}
            style={positionStyle(item, diameter)}
            aria-label={visual.label}
            aria-pressed={props.selectedId === item.id}
            aria-disabled={!props.interactive || undefined}
            data-orb-id={item.id}
            ref={(node: HTMLButtonElement | null) => props.orbRef?.(item.id, node)}
            onClick={() => {
              if (props.interactive) props.onSelect?.(item.id);
            }}
          >
            <span className={styles.fill} style={{ background: orbFill(visual) }} />
          </button>
        );
      })}
      {animatedItem && animatedVisual ? (
        <div
          key={`anim-${animatedItem.id}`}
          className={styles.animAnchor}
          style={positionStyle(animatedItem, diameter)}
          aria-hidden="true"
          data-animating-id={animatedItem.id}
        >
          <div className={styles.motion} ref={props.animatedRef}>
            <span className={styles.fill} style={{ background: orbFill(animatedVisual) }} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
