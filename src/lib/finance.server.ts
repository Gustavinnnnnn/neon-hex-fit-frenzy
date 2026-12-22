// Liga as regras de finance-core ao banco (operações atômicas restritas ao servidor) e à NyxPag.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { handleWebhook, reconcile, sendWithdrawal, startCharge, type DepositRow, type Store, type WebhookInput, type WithdrawalRow } from "./finance-core";
import { nyxConfigured, nyxGateway } from "./nyxpag.server";

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}
const older = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

export const financeStore: Store = {
  async attachCharge(depositId, payment) {
    must(
      await supabaseAdmin.rpc("fin_attach_charge", {
        p_deposit: depositId,
        p_provider_id: payment.id,
        p_copy: payment.copyPaste ?? "",
        p_expires: payment.expiresAt ?? new Date(Date.now() + 15 * 60000).toISOString(),
      }),
    );
  },
  async failDeposit(depositId, error, definitive) {
    must(await supabaseAdmin.rpc("fin_fail_deposit", { p_deposit: depositId, p_error: error, p_definitive: definitive }));
  },
  async applyPayment(payment, source) {
    const outcome = must(
      await supabaseAdmin.rpc("fin_apply_payment", {
        p_provider_id: payment.id,
        p_status: payment.status,
        p_amount: payment.amount,
        p_fee: (payment.fee ?? null) as number,
        p_net: (payment.netAmount ?? null) as number,
        p_paid_at: (payment.paidAt ?? null) as string,
        p_refunded: payment.refundedAmount ?? 0,
        p_source: source,
      }),
    );
    return outcome ?? "noop";
  },
  async withdrawalResult(withdrawalId, result, source) {
    const outcome = must(
      await supabaseAdmin.rpc("fin_withdrawal_result", {
        p_id: withdrawalId as string,
        p_provider_id: (result.id || null) as string,
        p_status: result.status,
        p_fee: (result.fee ?? null) as number,
        p_e2e: (result.endToEndId ?? null) as string,
        p_reason: (result.failureReason ?? null) as string,
        p_source: source,
      }),
    );
    return outcome ?? "noop";
  },
  async requeueWithdrawal(withdrawalId, error) {
    must(await supabaseAdmin.rpc("fin_withdrawal_requeue", { p_id: withdrawalId, p_error: error }));
  },
  async noteWithdrawal(withdrawalId, error) {
    must(await supabaseAdmin.from("fin_withdrawals").update({ last_error: error.slice(0, 300), last_checked_at: new Date().toISOString() }).eq("id", withdrawalId).eq("status", "sending"));
  },
  async recordWebhook(event) {
    const first = must(
      await supabaseAdmin.rpc("fin_record_webhook", {
        p_event_id: event.id,
        p_type: event.type,
        p_ref: event.ref as string,
        p_delivery: event.delivery as string,
        p_payload: event.payload as Json,
      }),
    );
    return first === true;
  },
  async finishWebhook(eventId, status, detail) {
    must(await supabaseAdmin.from("fin_webhook_events").update({ status, detail, processed_at: new Date().toISOString() }).eq("event_id", eventId));
  },
  async openDeposits(limit) {
    const pending = must(
      await supabaseAdmin.from("fin_deposits").select("id,status,amount_cents,idempotency_key,provider_id").eq("status", "pending").order("created_at").limit(limit),
    );
    const creating = must(
      await supabaseAdmin
        .from("fin_deposits")
        .select("id,status,amount_cents,idempotency_key,provider_id")
        .eq("status", "creating")
        .lt("created_at", older(90))
        .order("created_at")
        .limit(10),
    );
    return [...(pending ?? []), ...(creating ?? [])];
  },
  async openWithdrawals(limit) {
    const columns = "id,status,amount_cents,key_type,pix_key,idempotency_key,provider_id";
    const processing = must(await supabaseAdmin.from("fin_withdrawals").select(columns).eq("status", "processing").order("created_at").limit(limit));
    const sending = must(await supabaseAdmin.from("fin_withdrawals").select(columns).eq("status", "sending").lt("updated_at", older(90)).order("created_at").limit(8));
    return [...(processing ?? []), ...(sending ?? [])];
  },
};

export async function startDepositCharge(deposit: DepositRow) {
  return startCharge(financeStore, nyxGateway, deposit);
}
export async function sendApprovedWithdrawal(row: WithdrawalRow) {
  return sendWithdrawal(financeStore, nyxGateway, row);
}
export async function refreshDeposit(providerId: string) {
  return financeStore.applyPayment(await nyxGateway.getPayment(providerId), "poll");
}
export async function receiveNyxWebhook(input: Omit<WebhookInput, "secret" | "nowSeconds">) {
  return handleWebhook(financeStore, nyxConfigured().apiKey ? nyxGateway : null, {
    ...input,
    secret: process.env["NYXPAG_WEBHOOK_SECRET"],
    nowSeconds: Math.floor(Date.now() / 1000),
  });
}

export async function runReconciliation(origin: "schedule" | "manual", actorId: string | null) {
  if (!nyxConfigured().apiKey) {
    must(await supabaseAdmin.from("fin_reconciliations").insert({ origin, actor_id: actorId, status: "unconfigured", detail: "Chave da NyxPag não configurada." }));
    return { status: "unconfigured" as const, deposits: 0, withdrawals: 0, fixed: 0, issues: 0 };
  }
  try {
    const summary = await reconcile(financeStore, nyxGateway);
    const status = summary.issues.length ? ("issues" as const) : ("ok" as const);
    must(
      await supabaseAdmin.from("fin_reconciliations").insert({
        origin,
        actor_id: actorId,
        status,
        deposits_checked: summary.deposits,
        withdrawals_checked: summary.withdrawals,
        fixed: summary.fixed,
        detail: summary.issues.slice(0, 8).join(" · ").slice(0, 900),
      }),
    );
    return { status, deposits: summary.deposits, withdrawals: summary.withdrawals, fixed: summary.fixed, issues: summary.issues.length };
  } catch {
    must(await supabaseAdmin.from("fin_reconciliations").insert({ origin, actor_id: actorId, status: "failed", detail: "A conciliação não pôde ser concluída." }));
    return { status: "failed" as const, deposits: 0, withdrawals: 0, fixed: 0, issues: 1 };
  }
}
