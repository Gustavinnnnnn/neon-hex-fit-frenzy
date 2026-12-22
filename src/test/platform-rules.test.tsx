import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Platform from "@/components/hexa-platform";
const { mutate, navigate } = vi.hoisted(() => ({ mutate: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useRouteContext: () => ({ userId: "test-owner" }) }),
  useNavigate: () => navigate,
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <a
      className={className}
      href="/jogo"
      onClick={(e) => {
        e.preventDefault();
        navigate();
      }}
    >
      {children}
    </a>
  ),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-query", () => ({
  useSuspenseQuery: () => ({
    data: {
      profile: { id: "test-owner", display_name: "Luna", tutorial_seen: true },
      credits: 1000,
    },
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate, mutateAsync: mutate, isPending: false, reset: vi.fn() }),
  queryOptions: (options: unknown) => options,
}));
vi.mock("@/lib/platform.functions", () => ({
  getPlatform: vi.fn(),
  updateProfile: vi.fn(),
  transferDemo: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("partida apenas demonstrativa", () => {
  it("abre o jogo com valor escolhido sem movimentar a carteira", () => {
    render(<Platform />);
    fireEvent.change(screen.getByLabelText("VALOR DEMONSTRATIVO"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("link", { name: "JOGAR" }));
    expect(navigate).toHaveBeenCalledOnce();
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByTestId("wallet-balance")).toHaveTextContent("1.000 créditos");
  });
  it("recusa um valor demonstrativo negativo ou maior que o saldo disponível", () => {
    render(<Platform />);
    const input = screen.getByLabelText("VALOR DEMONSTRATIVO");
    for (const value of ["-1", "1001"]) {
      fireEvent.change(input, { target: { value } });
      expect(screen.getByRole("button", { name: "INFORME UM VALOR VÁLIDO" })).toBeDisabled();
      expect(screen.queryByRole("link", { name: "JOGAR" })).not.toBeInTheDocument();
    }
  });
});
