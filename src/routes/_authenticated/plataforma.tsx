import { createFileRoute } from "@tanstack/react-router";
import { platformQuery } from "@/lib/platform.queries";
import Platform from "@/components/hexa-platform";
export const Route = createFileRoute("/_authenticated/plataforma")({
  loader: ({ context }) => context.queryClient.ensureQueryData(platformQuery(context.userId)),
  head: () => ({
    meta: [
      { title: "HEXA NEON — Sua plataforma" },
      { name: "description", content: "Seu jogo neon, perfil e créditos virtuais em um só lugar." },
      { property: "og:title", content: "HEXA NEON — Sua plataforma" },
      {
        property: "og:description",
        content: "Encaixe, combine e divirta-se. Somente créditos virtuais.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  pendingComponent: () => <div className="platform-loading">Preparando seu universo...</div>,
  errorComponent: ({ reset }) => (
    <div className="platform-loading">
      <p>Não foi possível carregar sua conta.</p>
      <button className="secondary-button" onClick={reset}>
        Tentar novamente
      </button>
    </div>
  ),
  notFoundComponent: () => <div className="platform-loading">Conta não encontrada.</div>,
  component: Platform,
});
