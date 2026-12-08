import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { isKnightJump, squareToPoint, type Orientation } from './geometry';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  /** 0..1, defaults to 0.85. */
  opacity?: number;
  /** Relative thickness, defaults to 1. */
  weight?: number;
}

interface Props {
  arrows: BoardArrow[];
  orientation: Orientation;
  squareSize: number;
}

const center = (square: string, orientation: Orientation, sq: number) => {
  const p = squareToPoint(square, orientation, sq);
  return { x: p.x + sq / 2, y: p.y + sq / 2 };
};

/** Path of one arrow (shaft + head) as a closed polygon. */
const arrowPath = (
  points: { x: number; y: number }[],
  sq: number,
  weight: number,
): string => {
  const shaft = sq * 0.16 * weight;
  const headWidth = sq * 0.42 * weight;
  const headLength = sq * 0.36 * weight;
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  // Stop the shaft where the head starts.
  const tip = { x: last.x - Math.cos(angle) * sq * 0.08, y: last.y - Math.sin(angle) * sq * 0.08 };
  const base = { x: tip.x - Math.cos(angle) * headLength, y: tip.y - Math.sin(angle) * headLength };
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);

  const segments = [...points.slice(0, -1), base];
  // Start a little away from the origin square's center.
  const first = segments[0];
  const second = segments[1];
  const startAngle = Math.atan2(second.y - first.y, second.x - first.x);
  segments[0] = {
    x: first.x + Math.cos(startAngle) * sq * 0.18,
    y: first.y + Math.sin(startAngle) * sq * 0.18,
  };

  // Offset each segment to both sides to build the shaft outline.
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  for (let i = 0; i < segments.length - 1; i++) {
    const a = segments[i];
    const b = segments[i + 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const ox = (-Math.sin(ang) * shaft) / 2;
    const oy = (Math.cos(ang) * shaft) / 2;
    if (i === 0) {
      left.push({ x: a.x + ox, y: a.y + oy });
      right.push({ x: a.x - ox, y: a.y - oy });
    } else {
      // Square corner for the L of knight moves.
      const prevSeg = segments[i - 1];
      const pang = Math.atan2(a.y - prevSeg.y, a.x - prevSeg.x);
      const pox = (-Math.sin(pang) * shaft) / 2;
      const poy = (Math.cos(pang) * shaft) / 2;
      left.push({ x: a.x + pox + ox, y: a.y + poy + oy });
      right.push({ x: a.x - pox - ox, y: a.y - poy - oy });
    }
    if (i === segments.length - 2) {
      left.push({ x: b.x + ox, y: b.y + oy });
      right.push({ x: b.x - ox, y: b.y - oy });
    }
  }

  const head = [
    { x: base.x + (nx * headWidth) / 2, y: base.y + (ny * headWidth) / 2 },
    tip,
    { x: base.x - (nx * headWidth) / 2, y: base.y - (ny * headWidth) / 2 },
  ];
  const outline = [...left, ...head, ...right.reverse()];
  return `M ${outline.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')} Z`;
};

export const Arrows = memo(function Arrows({ arrows, orientation, squareSize }: Props) {
  if (!arrows.length) return null;
  const size = squareSize * 8;
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
      {arrows.map((arrow, index) => {
        if (arrow.from === arrow.to) return null;
        const from = center(arrow.from, orientation, squareSize);
        const to = center(arrow.to, orientation, squareSize);
        const points = [from];
        if (isKnightJump(arrow.from, arrow.to)) {
          // Move along the longer leg first, like a knight.
          const horizontalFirst = Math.abs(to.x - from.x) > Math.abs(to.y - from.y);
          points.push(horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y });
        }
        points.push(to);
        return (
          <Path
            key={`${arrow.from}${arrow.to}${index}`}
            d={arrowPath(points, squareSize, arrow.weight ?? 1)}
            fill={arrow.color}
            opacity={arrow.opacity ?? 0.85}
          />
        );
      })}
    </Svg>
  );
});
