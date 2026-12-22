import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
// Chamado só pelo agendamento do Lovable Cloud: confere com a NyxPag o que está em aberto e registra a saúde dos sistemas.
export const Route = createFileRoute("/api/public/finance-reconcile")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const failure = await authenticateCronRequest(request);
        if (failure) return failure;
        try {
          const { runReconciliation } = await import("@/lib/finance.server");
          const { performSystemCheck } = await import("@/lib/system-check.server");
          const summary = await runReconciliation("schedule", null);
          await performSystemCheck();
          return Response.json({ ok: summary.status !== "failed", status: summary.status });
        } catch {
          return Response.json({ ok: false }, { status: 503 });
        }
      },
    },
  },
});
