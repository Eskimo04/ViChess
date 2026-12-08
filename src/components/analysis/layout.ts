import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { spacing } from '@/theme';

export interface Box {
  width: number;
  height: number;
}

/** Size of the view the board screen lays itself out in (null until measured). */
export function useMeasuredBox() {
  const [box, setBox] = useState<Box | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBox((previous) =>
      previous && Math.abs(previous.width - width) < 1 && Math.abs(previous.height - height) < 1
        ? previous
        : { width, height },
    );
  };
  return { box, onLayout };
}

export interface BoardLayout {
  /** Board beside the panel (tablets, desktop browsers). */
  wide: boolean;
  boardSize: number;
  panelWidth: number;
}

const floorTo8 = (value: number) => Math.floor(value / 8) * 8;

/**
 * Board size for a screen: as wide as possible on phones while leaving
 * `minPanelHeight` for the content under it; side by side on wide screens.
 */
export function computeBoardLayout(
  box: Box,
  options: {
    /** Height of the fixed rows around the board (player bars, move list...). */
    reservedHeight: number;
    minPanelHeight: number;
    /** Width of things beside the board (eval bar). */
    sideWidth?: number;
    maxBoard?: number;
  },
): BoardLayout {
  const side = options.sideWidth ?? 0;
  const maxBoard = options.maxBoard ?? 720;
  const wide = box.width >= 820 && box.width > box.height * 1.15;
  if (wide) {
    const panelWidth = Math.min(440, Math.max(320, box.width * 0.36));
    const size = Math.min(
      box.height - options.reservedHeight - spacing.lg * 2,
      box.width - panelWidth - side - spacing.lg * 3,
      maxBoard,
    );
    return { wide, boardSize: floorTo8(Math.max(160, size)), panelWidth };
  }
  const size = Math.min(
    box.width - side - spacing.sm * 2,
    box.height - options.reservedHeight - options.minPanelHeight,
    maxBoard,
  );
  return { wide, boardSize: floorTo8(Math.max(160, size)), panelWidth: box.width };
}
