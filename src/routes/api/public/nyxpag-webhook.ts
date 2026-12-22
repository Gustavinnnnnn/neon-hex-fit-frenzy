import { createFileRoute } from "@tanstack/react-router";
// Webhook da NyxPag. Público por natureza: a assinatura HMAC-SHA256 do corpo bruto é a autenticação.
export const Route = createFileRoute("/api/public/nyxpag-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text();
        const { receiveNyxWebhook } = await import("@/lib/finance.server");
        try {
          const outcome = await receiveNyxWebhook({
            rawBody,
            signature: request.headers.get("x-nyxpag-signature") ?? "",
            delivery: request.headers.get("x-nyxpag-delivery"),
          });
          return Response.json({ received: outcome.status === 200, result: outcome.result }, { status: outcome.status });
        } catch {
          return Response.json({ received: false, result: "error" }, { status: 500 });
        }
      },
    },
  },
});
