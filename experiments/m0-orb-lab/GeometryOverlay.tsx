/** Dev-only overlay: collision polygon, rim, collision circles and the newest orb's fall path. */
import { STAGE, spawnY, wallVertices } from '../../src/orb-engine/bowlGeometry';
import type { CollectionLayout } from '../../src/orb-engine/layout';

export function GeometryOverlay({ layout }: { layout: CollectionLayout }) {
  const pts = wallVertices().map((p) => `${p.x},${p.y}`).join(' ');
  const last = layout.items[layout.items.length - 1];
  const r = layout.radius;
  return (
    <svg
      viewBox={`0 ${STAGE.minY} ${STAGE.width} ${STAGE.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none', zIndex: 2 }}
    >
      <polyline points={pts} fill="none" stroke="#B43B42" strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <line x1={0} y1={0} x2={STAGE.width} y2={0} stroke="#818A99" strokeWidth={1} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
      {layout.items.map((i) => (
        <g key={i.id}>
          <circle cx={i.x} cy={i.y} r={r + 0.5} fill="none" stroke="#242A34" strokeWidth={1} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
          <text x={i.x} y={i.y + 4} fontSize={12} textAnchor="middle" fill="#242A34">
            {i.slot + 1}
          </text>
        </g>
      ))}
      {last ? (
        <g>
          <line x1={last.x} y1={spawnY(r)} x2={last.x} y2={last.y} stroke="#4166A4" strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          <circle cx={last.x} cy={spawnY(r)} r={r} fill="none" stroke="#4166A4" strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        </g>
      ) : null}
    </svg>
  );
}
