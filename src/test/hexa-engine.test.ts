import { describe, expect, it } from "vitest";
import {
  CELLS,
  LINES,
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
});
