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
export function canPlace(board: Board, piece: Piece, at: Hex): boolean {
  return targets(piece, at).every((c) => CELL_KEYS.has(key(c)) && !board[key(c)]);
}
export const LINES: Hex[][] = [];
for (let axis = 0; axis < 3; axis++) {
  for (let n = -RADIUS; n <= RADIUS; n++)
    LINES.push(CELLS.filter((c) => (axis === 0 ? c.q : axis === 1 ? c.r : c.q + c.r) === n));
}
export function place(board: Board, piece: Piece, at: Hex, streak: number) {
  if (!canPlace(board, piece, at)) return null;
  const next = { ...board };
  targets(piece, at).forEach((c) => {
    next[key(c)] = piece.color;
  });
  const lines = LINES.filter((line) => line.every((c) => next[key(c)]));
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
export function hasMoves(board: Board, pieces: (Piece | null)[]) {
  return pieces.some((p) => p !== null && CELLS.some((c) => canPlace(board, p, c)));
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
const COLORS: Color[] = ["cyan", "purple", "pink", "blue", "lime", "orange", "yellow"];
export function generatePieces(round: number, random = Math.random): Piece[] {
  return Array.from({ length: 3 }, (_, i) => ({
    id: round * 3 + i,
    cells: SHAPES[Math.floor(random() * SHAPES.length)] ?? SHAPES[0]!,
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
