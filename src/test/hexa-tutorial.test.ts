import { describe, expect, it } from "vitest";
import { LAYOUTS, place } from "@/lib/hexa-engine";
import { TUTORIAL_TARGETS, isTutorialTarget, tutorialSetup } from "@/lib/hexa-tutorial";

describe("rodada guiada", () => {
  it("completa uma linha ao encaixar as três peças e termina a rodada", () => {
    const setup = tutorialSetup();
    let board = setup.board;
    for (const [index, target] of TUTORIAL_TARGETS.entries()) {
      const result = place(board, setup.pieces[index]!, target, 0, LAYOUTS[0]!);
      expect(result).not.toBeNull();
      expect(result!.lines).toBe(index === 2 ? 1 : 0);
      board = result!.board;
    }
    expect(board).toEqual({});
  });
  it("orienta cada peça apenas para o encaixe indicado no treinamento", () => {
    expect(isTutorialTarget(0, 0, { q: -2, r: 0 })).toBe(true);
    expect(isTutorialTarget(0, 1, { q: -2, r: 0 })).toBe(false);
    expect(isTutorialTarget(0, 0, { q: -1, r: 0 })).toBe(false);
    expect(isTutorialTarget(3, 0, { q: -2, r: 0 })).toBe(false);
  });
});
