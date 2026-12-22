import { createFileRoute } from "@tanstack/react-router";
import AuthScreen from "@/components/hexa-auth";
export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "HEXA NEON — Entre no seu universo" },
      {
        name: "description",
        content: "Entre ou crie sua conta para jogar HEXA NEON com créditos virtuais.",
      },
      { property: "og:title", content: "HEXA NEON — Entre no seu universo" },
      {
        property: "og:description",
        content: "Uma nova onda de diversão. Apenas créditos virtuais.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthScreen,
});
