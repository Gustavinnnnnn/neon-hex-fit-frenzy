import { createFileRoute } from "@tanstack/react-router";
import HexaGame from "@/components/hexa-game";
import { z } from "zod";
export const Route = createFileRoute("/_authenticated/jogo")({
  validateSearch: z.object({
    mode: z.enum(["game", "tutorial"]).optional(),
    amount: z.number().optional(),
  }),
  head: () => ({
    meta: [
      { title: "HEXA NEON — Vamos jogar" },
      {
        name: "description",
        content: "Jogue ou aprenda com o tutorial guiado. Sem dinheiro real.",
      },
      { property: "og:title", content: "HEXA NEON — Vamos jogar" },
      { property: "og:description", content: "Seu próximo encaixe perfeito." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GamePage,
});
function GamePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <HexaGame
        startMode={search.mode ?? "game"}
        onHome={() => void navigate({ to: "/plataforma" })}
      />
      {search.mode !== "tutorial" && search.amount && (
        <span className="demo-game-label">{search.amount} créditos · Só demonstração</span>
      )}
    </>
  );
}
