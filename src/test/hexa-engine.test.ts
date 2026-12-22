import { describe, expect, it } from "vitest";
import {
  CELLS,
  LAYOUTS,
  LINES,
  layoutForStage,
  stageForScore,
  stageTarget,
  stageObstacles,
  shapesForStage,
  obstacleShare,
  canPlace,
  fromPoint,
  generatePieces,
  hasMoves,
  key,
  place,
  position,
  type Board,
  type Piece,
} from "@/lib/hexa-engine";
const single: Piece = { id: 1, cells: [{ q: 0, r: 0 }], color: "cyan" };
describe("geometria e regras HEXA NEON", () => {
  it("forma um tabuleiro simétrico de 61 células e 27 linhas nos três eixos", () => {
    expect(CELLS).toHaveLength(61);
    expect(LINES).toHaveLength(27);
    expect(new Set(CELLS.map(key)).size).toBe(61);
  });
  it("converte cada centro visual exatamente para sua célula", () => {
    for (const cell of CELLS) {
      const p = position(cell);
      expect(fromPoint(p.x, p.y)).toEqual(cell);
    }
  });
  it("recusa peças fora dos limites e sobre peças existentes", () => {
    expect(canPlace({}, single, { q: 5, r: 0 })).toBe(false);
    expect(canPlace({ "0,0": "pink" }, single, { q: 0, r: 0 })).toBe(false);
    expect(place({ "0,0": "pink" }, single, { q: 0, r: 0 }, 0)).toBeNull();
  });
  it("dá 10 pontos por hexágono encaixado e zera sequência sem linha", () => {
    const p = {
      ...single,
      cells: [
        { q: 0, r: 0 },
        { q: 1, r: 0 },
      ],
    };
    const result = place({}, p, { q: 0, r: 0 }, 3);
    expect(result?.points).toBe(20);
    expect(result?.streak).toBe(0);
    expect(Object.keys(result?.board ?? {})).toHaveLength(2);
  });
  it.each([0, 1, 2])("elimina uma linha completa do eixo %i, não uma linha quadrada", (axis) => {
    const line = LINES[axis * 9 + 4]!;
    const board: Board = {};
    line
      .filter((c) => key(c) !== "0,0")
      .forEach((c) => {
        board[key(c)] = "pink";
      });
    const r = place(board, single, { q: 0, r: 0 }, 0);
    expect(r?.lines).toBe(1);
    expect(r?.cleared).toHaveLength(9);
    expect(r?.points).toBe(240);
    expect(r?.board).toEqual({});
  });
  it("elimina três linhas cruzadas sem contar a célula central três vezes", () => {
    const board: Board = {};
    [LINES[4]!, LINES[13]!, LINES[22]!]
      .flat()
      .filter((c) => key(c) !== "0,0")
      .forEach((c) => {
        board[key(c)] = "purple";
      });
    const r = place(board, single, { q: 0, r: 0 }, 1);
    expect(r?.lines).toBe(3);
    expect(r?.cleared).toHaveLength(25);
    expect(r?.multiplier).toBe(2);
    expect(r?.points).toBe(1310);
  });
  it("limita o multiplicador a cinco em sequências longas", () => {
    const board: Board = {};
    LINES[4]!
      .filter((c) => key(c) !== "0,0")
      .forEach((c) => {
        board[key(c)] = "cyan";
      });
    expect(place(board, single, { q: 0, r: 0 }, 8)?.multiplier).toBe(5);
  });
  it("detecta fim quando nenhuma peça restante cabe", () => {
    const board: Board = {};
    CELLS.forEach((c) => {
      board[key(c)] = "blue";
    });
    expect(hasMoves(board, [single, null, null])).toBe(false);
    delete board["0,0"];
    expect(hasMoves(board, [single, null, null])).toBe(true);
    expect(hasMoves({}, [null, null, null])).toBe(false);
  });
  it("gera exatamente três peças conectadas com identificadores únicos", () => {
    const pieces = generatePieces(2, () => 0.5);
    expect(pieces).toHaveLength(3);
    expect(new Set(pieces.map((p) => p.id)).size).toBe(3);
    for (const p of pieces) {
      const visited = new Set([key(p.cells[0]!)]);
      for (let n = 0; n < p.cells.length; n++)
        for (const c of p.cells)
          if (
            p.cells.some(
              (v) =>
                visited.has(key(v)) &&
                Math.max(
                  Math.abs(c.q - v.q),
                  Math.abs(c.r - v.r),
                  Math.abs(c.q + c.r - v.q - v.r),
                ) === 1,
            )
          )
            visited.add(key(c));
      expect(visited.size).toBe(p.cells.length);
    }
  });
  it.each(LAYOUTS.map((l) => [l.name, l] as const))(
    "formato %s: toda célula pertence a uma linha contínua de 4 ou mais",
    (_name, layout) => {
      expect(layout.cells.length).toBeGreaterThanOrEqual(36);
      expect(new Set(layout.cells.map(key)).size).toBe(layout.cells.length);
      for (const line of layout.lines) expect(line.length).toBeGreaterThanOrEqual(4);
      const covered = new Set(layout.lines.flat().map(key));
      for (const c of layout.cells) expect(covered.has(key(c))).toBe(true);
    },
  );
  it("usa o formato da fase para validar encaixe e eliminar linhas", () => {
    const layout = LAYOUTS[0]!;
    expect(canPlace({}, single, { q: 0, r: -4 }, layout)).toBe(false);
    const line = layout.lines.find((l) => l.every((c) => c.r === 0))!;
    expect(line).toHaveLength(8);
    const board: Board = {};
    line.slice(1).forEach((c) => {
      board[key(c)] = "lime";
    });
    const r = place(board, single, line[0]!, 0, layout);
    expect(r?.lines).toBe(1);
    expect(r?.board).toEqual({});
  });
  it("muda de fase aos 500 e 1500 pontos e alterna os formatos", () => {
    expect(stageTarget(1)).toBe(500);
    expect(stageTarget(2)).toBe(1500);
    expect(stageForScore(499)).toBe(1);
    expect(stageForScore(500)).toBe(2);
    expect(stageForScore(1500)).toBe(3);
    expect(layoutForStage(1).name).not.toBe(layoutForStage(2).name);
    expect(layoutForStage(LAYOUTS.length + 1)).toBe(layoutForStage(1));
  });
  it("dificulta cada fase: blocos travados e peças maiores, para a partida poder acabar", () => {
    expect(obstacleShare(1)).toBe(0);
    expect(obstacleShare(2)).toBeCloseTo(0.12);
    expect(obstacleShare(20)).toBe(0.5);
    expect(stageObstacles(LAYOUTS[0]!, 1)).toEqual({});
    for (const layout of LAYOUTS) {
      for (const stage of [2, 4, 9]) {
        const board = stageObstacles(layout, stage);
        const filled = Object.keys(board);
        expect(filled.length).toBeGreaterThan(0);
        expect(filled.length).toBeLessThanOrEqual(Math.floor(layout.cells.length * obstacleShare(stage)));
        expect(filled.every((k) => layout.keys.has(k))).toBe(true);
        expect(layout.lines.some((line) => line.every((c) => board[key(c)]))).toBe(false);
      }
    }
    expect(Math.min(...shapesForStage(1).map((s) => s.length))).toBe(1);
    expect(Math.min(...shapesForStage(3).map((s) => s.length))).toBe(3);
    expect(Math.min(...shapesForStage(5).map((s) => s.length))).toBe(4);
    expect(Math.max(...shapesForStage(1).map((s) => s.length))).toBe(4);
    expect(Math.max(...shapesForStage(2).map((s) => s.length))).toBe(5);
    expect(generatePieces(1, () => 0, 5).every((p) => p.cells.length >= 4)).toBe(true);
  });
  it("encerra a partida quando nenhuma peça cabe no tabuleiro", () => {
    const layout = LAYOUTS[0]!;
    const board: Board = {};
    layout.cells.forEach((c, i) => {
      if (i % 2 === 0) board[key(c)] = "pink";
    });
    const big = generatePieces(1, () => 0.99, 5);
    expect(hasMoves(board, big, layout)).toBe(false);
    expect(hasMoves({}, big, layout)).toBe(true);
  });
});
