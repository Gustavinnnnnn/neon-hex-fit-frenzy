import { createWorkflow } from "@lovable.dev/workflows-sdk";
import { z } from "zod";

export const financeReconcile = createWorkflow({
  id: "finance-reconcile",
  version: "v1",
  description: "Confere depósitos e saques em aberto com a NyxPag e registra a saúde dos sistemas.",
  output: z.object({ status: z.string(), fixed: z.number() }),
}).handler(async (ctx) => {
  const summary = await ctx.step(
    "reconcile-open-operations",
    async () => {
      const { runReconciliation } = await import("@/lib/finance.server");
      return runReconciliation("schedule", null);
    },
    {
      meta: {
        title: "Conciliar com a NyxPag",
        description: `Confere com a NyxPag os depósitos Pix e os saques que ainda estão em aberto.
- Credita depósitos pagos cujo aviso não chegou e encerra cobranças vencidas.
- Conclui saques confirmados e devolve o valor reservado dos saques que falharam.
- Reenvia, sem duplicar, saques aprovados cuja resposta do provedor se perdeu.
- Confere no máximo 40 depósitos e 40 saques por execução e registra o resultado no painel.`,
      },
    },
  );
  await ctx.step(
    "check-systems",
    async () => {
      const { performSystemCheck } = await import("@/lib/system-check.server");
      const result = await performSystemCheck();
      return { ok: result.ok };
    },
    {
      meta: {
        title: "Verificar os sistemas",
        description: "Testa o banco de dados, a conexão com a NyxPag e o recebimento de webhooks, e grava o resultado em Relatórios.",
      },
    },
  );
  return { status: summary.status, fixed: summary.fixed };
});
