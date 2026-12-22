import { LAYOUTS, key, type Board, type Hex, type Piece } from "./hexa-engine";

export const TUTORIAL_TARGETS: Hex[] = [
  { q: -2, r: 0 },
  { q: -1, r: 0 },
  { q: 0, r: 0 },
];
export function tutorialSetup(): { board: Board; pieces: Piece[] } {
  const board: Board = {};
  const holes = new Set(TUTORIAL_TARGETS.map(key));
  for (const cell of LAYOUTS[0]!.cells) {
    if (cell.r === 0 && !holes.has(key(cell))) board[key(cell)] = "cyan";
  }
  return {
    board,
    pieces: TUTORIAL_TARGETS.map((_, id) => ({ id, cells: [{ q: 0, r: 0 }], color: "cyan" })),
  };
}
export function isTutorialTarget(step: number, index: number, at: Hex) {
  const target = TUTORIAL_TARGETS[step];
  return Boolean(target && index === step && key(at) === key(target));
}
