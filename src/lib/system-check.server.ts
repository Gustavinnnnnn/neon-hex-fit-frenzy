import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { nyxStatus } from "./nyxpag.server";

export async function performSystemCheck() {
  const start = Date.now();
  const result = await supabaseAdmin.from("site_settings").select("id").eq("id", 1).single();
  const databaseMs = Date.now() - start;
  const gatewayStart = Date.now();
  const gateway = await nyxStatus();
  const gatewayMs = Date.now() - gatewayStart;
  const lastEvent = await supabaseAdmin.from("fin_webhook_events").select("received_at,status").order("received_at", { ascending: false }).limit(1).maybeSingle();
  const checks = [
    {
      service: "Dados e API interna",
      status: result.error ? "failed" : "ok",
      latency_ms: databaseMs,
      detail: result.error ? "A consulta falhou." : "Consulta executada com sucesso.",
    },
    {
      service: "NyxPag (API)",
      status: !gateway.apiKey ? "unconfigured" : gateway.reachable && !gateway.error ? "ok" : "failed",
      latency_ms: gateway.apiKey ? gatewayMs : null,
      detail: !gateway.apiKey ? "Chave da NyxPag não configurada." : gateway.error ? `Resposta com erro: ${gateway.error}.` : "Chave aceita e saldo consultado.",
    },
    {
      service: "Webhooks da NyxPag",
      status: !gateway.webhookSecret ? "unconfigured" : lastEvent.data?.status === "failed" ? "failed" : "ok",
      latency_ms: null,
      detail: !gateway.webhookSecret
        ? "Segredo de assinatura não configurado."
        : lastEvent.data
          ? `Último evento recebido em ${new Date(lastEvent.data.received_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`
          : "Segredo configurado; nenhum evento recebido ainda.",
    },
  ];
  const saved = await supabaseAdmin.from("system_checks").insert(checks);
  if (saved.error) throw new Error("Não foi possível registrar a verificação.");
  return { ok: !result.error, checkedAt: new Date().toISOString() };
}
