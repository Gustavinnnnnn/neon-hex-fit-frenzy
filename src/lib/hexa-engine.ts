export type Hex = { q: number; r: number };
export type Color = "cyan" | "blue" | "purple" | "pink" | "lime" | "orange" | "yellow";
export type Piece = { id: number; cells: Hex[]; color: Color };
export type Board = Record<string, Color>;
export const RADIUS = 4;
export const SIZE = 23;
export const CENTER = 215;
export const key = (h: Hex) => `${h.q},${h.r}`;
export const CELLS: Hex[] = [];
for (let r = -RADIUS; r <= RADIUS; r++) {
  for (let q = -RADIUS; q <= RADIUS; q++) {
    if (Math.abs(q + r) <= RADIUS) CELLS.push({ q, r });
  }
}
export const CELL_KEYS = new Set(CELLS.map(key));
export const position = (h: Hex) => ({
  x: CENTER + Math.sqrt(3) * SIZE * (h.q + h.r / 2),
  y: CENTER + 1.5 * SIZE * h.r,
});
export function fromPoint(x: number, y: number): Hex {
  const px = (x - CENTER) / SIZE,
    py = (y - CENTER) / SIZE;
  const q = (Math.sqrt(3) / 3) * px - py / 3,
    r = (py * 2) / 3,
    s = -q - r;
  let rq = Math.round(q),
    rr = Math.round(r),
    rs = Math.round(s);
  const dq = Math.abs(rq - q),
    dr = Math.abs(rr - r),
    ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}
export const targets = (piece: Piece, at: Hex) =>
  piece.cells.map((c) => ({ q: c.q + at.q, r: c.r + at.r }));
export type Layout = {
  name: string;
  cells: Hex[];
  keys: Set<string>;
  lines: Hex[][];
  angles: number[];
};
const MIN_LINE = 4;
export function makeLayout(name: string, cells: Hex[], angles: number[]): Layout {
  const lines: Hex[][] = [];
  for (let axis = 0; axis < 3; axis++) {
    const groups = new Map<number, Hex[]>();
    for (const c of cells) {
      const n = axis === 0 ? c.q : axis === 1 ? c.r : c.q + c.r;
      groups.set(n, [...(groups.get(n) ?? []), c]);
    }
    for (const n of [...groups.keys()].sort((x, y) => x - y)) {
      const along = (c: Hex) => (axis === 0 ? c.r : c.q);
      const sorted = (groups.get(n) ?? []).sort((x, y) => along(x) - along(y));
      let run: Hex[] = [];
      for (const c of sorted) {
        const last = run[run.length - 1];
        if (last && along(c) - along(last) > 1) {
          if (run.length >= MIN_LINE) lines.push(run);
          run = [];
        }
        run.push(c);
      }
      if (run.length >= MIN_LINE) lines.push(run);
    }
  }
  return { name, cells, keys: new Set(cells.map(key)), lines, angles };
}
export const HEX_LAYOUT = makeLayout("Colmeia", CELLS, [0]);
export const LINES = HEX_LAYOUT.lines;
const grid = (test: (q: number, r: number) => boolean) => {
  const out: Hex[] = [];
  for (let r = -6; r <= 6; r++) for (let q = -8; q <= 8; q++) if (test(q, r)) out.push({ q, r });
  return out;
};
/** Board formats played in sequence, one per phase; angles vary per round. */
export const LAYOUTS: Layout[] = [
  makeLayout(
    "Mosaico",
    grid((q, r) => {
      const col = q + 4 + Math.floor(r / 2);
      return Math.abs(r) <= 3 && col >= 0 && col <= 7;
    }),
    [90, 0],
  ),
  makeLayout(
    "Estrela",
    grid((q, r) => {
      const s = -q - r;
      return (q <= 2 && r <= 2 && s <= 2) || (q >= -2 && r >= -2 && s >= -2);
    }),
    [30, 0, 90],
  ),
  makeLayout(
    "Pirâmide",
    grid((q, r) => q >= -3 && r >= -3 && q + r <= 2),
    [180, 90, 0, -90],
  ),
  makeLayout(
    "Diamante",
    grid((q, r) => q >= -3 && q <= 2 && r >= -3 && r <= 2),
    [-30, 90, 0],
  ),
];
/** Score needed to finish a phase (1-based): 500, 1500, 3000, 5000... */
export const stageTarget = (stage: number) => (500 * stage * (stage + 1)) / 2;
export function stageForScore(score: number) {
  let stage = 1;
  while (score >= stageTarget(stage)) stage++;
  return stage;
}
export const layoutForStage = (stage: number) =>
  LAYOUTS[(stage - 1) % LAYOUTS.length] ?? HEX_LAYOUT;
/** SVG viewBox that tightly frames a layout after rotating it around the centre. */
export function layoutBounds(cells: Hex[], angle: number) {
  const rad = (angle * Math.PI) / 180;
  const pts = cells.map(position).map((p) => ({
    x: CENTER + (p.x - CENTER) * Math.cos(rad) - (p.y - CENTER) * Math.sin(rad),
    y: CENTER + (p.x - CENTER) * Math.sin(rad) + (p.y - CENTER) * Math.cos(rad),
  }));
  const pad = SIZE + 5;
  const x = Math.min(...pts.map((p) => p.x)) - pad,
    y = Math.min(...pts.map((p) => p.y)) - pad;
  return {
    x,
    y,
    width: Math.max(...pts.map((p) => p.x)) + pad - x,
    height: Math.max(...pts.map((p) => p.y)) + pad - y,
  };
}
export function canPlace(board: Board, piece: Piece, at: Hex, layout = HEX_LAYOUT): boolean {
  return targets(piece, at).every((c) => layout.keys.has(key(c)) && !board[key(c)]);
}
export function place(board: Board, piece: Piece, at: Hex, streak: number, layout = HEX_LAYOUT) {
  if (!canPlace(board, piece, at, layout)) return null;
  const next = { ...board };
  targets(piece, at).forEach((c) => {
    next[key(c)] = piece.color;
  });
  const lines = layout.lines.filter((line) => line.every((c) => next[key(c)]));
  const cleared = [...new Set(lines.flat().map(key))];
  const removed = Object.fromEntries(cleared.map((k) => [k, next[k]])) as Board;
  cleared.forEach((k) => {
    delete next[k];
  });
  const combo = lines.length ? streak + 1 : 0;
  const multiplier = Math.min(combo || 1, 5);
  const points = piece.cells.length * 10 + (cleared.length * 20 + lines.length * 50) * multiplier;
  return { board: next, points, cleared, removed, lines: lines.length, streak: combo, multiplier };
}
export function hasMoves(board: Board, pieces: (Piece | null)[], layout = HEX_LAYOUT) {
  return pieces.some((p) => p !== null && layout.cells.some((c) => canPlace(board, p, c, layout)));
}
const SHAPES: Hex[][] = [
  [{ q: 0, r: 0 }],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
  ],
  [
    { q: 0, r: 0 },
    { q: 0, r: 1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
  ],
  [
    { q: 0, r: 0 },
    { q: 0, r: 1 },
    { q: 0, r: 2 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 0, r: 1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 1, r: -1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: 1, r: 1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 1, r: 1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 0, r: 1 },
    { q: 1, r: 1 },
    { q: 1, r: 2 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 1, r: -1 },
    { q: 2, r: -1 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 3, r: 0 },
  ],
];
/** Five-cell pieces that only enter from phase 2 on. */
const BIG_SHAPES: Hex[][] = [
  [0, 1, 2, 3, 4].map((q) => ({ q, r: 0 })),
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 2, r: 1 },
    { q: 2, r: 2 },
  ],
  [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: 1, r: 1 },
    { q: -1, r: 1 },
  ],
];
/** Later phases drop the small pieces and add the big ones, so the board fills up. */
export function shapesForStage(stage: number): Hex[][] {
  const min = stage >= 5 ? 4 : stage >= 3 ? 3 : stage >= 2 ? 2 : 1;
  const pool = SHAPES.filter((shape) => shape.length >= min);
  return stage >= 2 ? [...pool, ...BIG_SHAPES] : pool;
}
/** Share of the board that starts locked in a phase: 0%, 12%, 24%... up to 50%. */
export const obstacleShare = (stage: number) => Math.min(0.5, Math.max(0, stage - 1) * 0.12);
const COLORS: Color[] = ["cyan", "purple", "pink", "blue", "lime", "orange", "yellow"];
/** Blocks already on the board when a phase starts; never a complete line. */
export function stageObstacles(layout: Layout, stage: number, random = Math.random): Board {
  const pool = [...layout.cells];
  const board: Board = {};
  const count = Math.floor(pool.length * obstacleShare(stage));
  for (let i = 0; i < count; i++) {
    const [cell] = pool.splice(Math.floor(random() * pool.length), 1);
    if (cell) board[key(cell)] = COLORS[Math.floor(random() * COLORS.length)] ?? "cyan";
  }
  for (const line of layout.lines) {
    if (line.every((c) => board[key(c)])) delete board[key(line[0]!)];
  }
  return board;
}
export function generatePieces(round: number, random = Math.random, stage = 1): Piece[] {
  const shapes = shapesForStage(stage);
  return Array.from({ length: 3 }, (_, i) => ({
    id: round * 3 + i,
    cells: shapes[Math.floor(random() * shapes.length)] ?? SHAPES[0]!,
    color: COLORS[Math.floor(random() * COLORS.length)] ?? "cyan",
  }));
}
export function pieceBounds(piece: Piece) {
  const p = piece.cells.map(position);
  const minX = Math.min(...p.map((c) => c.x)) - SIZE,
    minY = Math.min(...p.map((c) => c.y)) - SIZE;
  const width = Math.max(...p.map((c) => c.x)) + SIZE - minX,
    height = Math.max(...p.map((c) => c.y)) + SIZE - minY;
  return { minX, minY, width, height };
}
