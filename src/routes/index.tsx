import { createFileRoute } from "@tanstack/react-router";
import AuthScreen from "@/components/hexa-auth";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "HEXA NEON — Encaixe. Combine. Brilhe." },
      {
        name: "description",
        content:
          "Acenda sua mente com HEXA NEON. Um puzzle hexagonal de peças neon, combos e infinitas possibilidades. Jogue no celular ou computador.",
      },
      { property: "og:title", content: "HEXA NEON — Seu próximo momento de flow" },
      {
        property: "og:description",
        content: "Encaixe peças, complete linhas e supere seu recorde em um universo neon.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthScreen,
});
