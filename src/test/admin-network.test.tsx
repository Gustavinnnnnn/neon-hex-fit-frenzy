import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AccessError from "@/components/hexa-access-error";
import { retryAdminRead } from "@/lib/admin.queries";

const { invalidate, resetQuery } = vi.hoisted(() => ({ invalidate: vi.fn(), resetQuery: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useQueryErrorResetBoundary: () => ({ reset: resetQuery }),
}));
vi.mock("@/lib/admin.functions", () => ({ getAdminAccess: vi.fn(), getAdminReport: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("recuperação da administração", () => {
  it("repete somente leituras com falha de rede, no máximo duas vezes", () => {
    expect(retryAdminRead(0, new Error("NetworkError when attempting to fetch resource."))).toBe(true);
    expect(retryAdminRead(1, new TypeError("Failed to fetch"))).toBe(true);
    expect(retryAdminRead(2, new TypeError("Failed to fetch"))).toBe(false);
    expect(retryAdminRead(0, new Error("Sem permissão"))).toBe(false);
  });
  it("verifica acesso e recarrega a rota ao tentar novamente", () => {
    const reset = vi.fn();
    render(<AccessError error={new Error("NetworkError")} reset={reset} />);
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(resetQuery).toHaveBeenCalledOnce();
    expect(invalidate).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});