// Regras de orquestração entre o banco e a NyxPag, sem dependências de ambiente:
// recebem um Store (banco) e um Gateway (provedor) para poderem ser testadas com mocks.
import { z } from "zod";
import { verifyNyxSignature } from "./nyxpag-signature";

export const nyxPaymentSchema = z.object({
  id: z.string().min(3).max(120),
  status: z.enum(["pending", "paid", "expired", "refunded"]),
  amount: z.number().int().nonnegative(),
  fee: z.number().int().nullable().optional(),
  netAmount: z.number().int().nullable().optional(),
  refundedAmount: z.number().int().nonnegative().optional(),
  copyPaste: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  paidAt: z.string().nullable().optional(),
});
export type NyxPayment = z.infer<typeof nyxPaymentSchema>;

export const nyxWithdrawalSchema = z.object({
  id: z.string().min(3).max(120),
  status: z.enum(["processing", "completed", "failed", "rejected"]),
  amount: z.number().int().nonnegative(),
  fee: z.number().int().nullable().optional(),
  endToEndId: z.string().nullable().optional(),
  failureReason: z.string().nullable().optional(),
});
export type NyxWithdrawal = z.infer<typeof nyxWithdrawalSchema>;

/**
 * config: nada foi feito, falta configuração (chave, permissão, IP). Repetir depois de corrigir.
 * refused: nada foi feito e repetir igual dá o mesmo erro. Falha definitiva.
 * uncertain: não se sabe se foi feito (rede, 5xx, 409, 429). Repetir com a MESMA chave de idempotência.
 */
export type GatewayErrorKind = "config" | "refused" | "uncertain";
export class GatewayError extends Error {
  constructor(
    public readonly kind: GatewayErrorKind,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

export function classifyNyxError(status: number, code: string): GatewayErrorKind {
  if (status === 401 || status === 403) return "config";
  if (status === 409 || status === 429 || status >= 500) return "uncertain";
  if (code === "IDEMPOTENCY_KEY_REQUIRED") return "config";
  return "refused";
}

export type WithdrawalInput = { amount: number; keyType: string; key: string; description: string };
export interface Gateway {
  createCharge(amount: number, idempotencyKey: string, description: string): Promise<NyxPayment>;
  getPayment(id: string): Promise<NyxPayment>;
  createWithdrawal(input: WithdrawalInput, idempotencyKey: string): Promise<NyxWithdrawal>;
  getWithdrawal(id: string): Promise<NyxWithdrawal>;
}

export type DepositRow = { id: string; status: string; amount_cents: number; idempotency_key: string; provider_id: string | null };
export type WithdrawalRow = {
  id: string;
  status: string;
  amount_cents: number;
  key_type: string;
  pix_key: string;
  idempotency_key: string;
  provider_id: string | null;
};
export type WebhookRecord = { id: string; type: string; ref: string | null; delivery: string | null; payload: Record<string, unknown> };

export interface Store {
  attachCharge(depositId: string, payment: NyxPayment): Promise<void>;
  failDeposit(depositId: string, error: string, definitive: boolean): Promise<void>;
  /** credited | already | expired | refunded | refund_review | mismatch | unknown | noop */
  applyPayment(payment: NyxPayment, source: string): Promise<string>;
  /** processing | completed | failed | already | unknown | noop */
  withdrawalResult(withdrawalId: string | null, result: NyxWithdrawal, source: string): Promise<string>;
  requeueWithdrawal(withdrawalId: string, error: string): Promise<void>;
  noteWithdrawal(withdrawalId: string, error: string): Promise<void>;
  /** true quando o evento deve ser processado (novo, ou uma tentativa anterior falhou). */
  recordWebhook(event: WebhookRecord): Promise<boolean>;
  finishWebhook(eventId: string, status: "processed" | "ignored" | "failed", detail: string): Promise<void>;
  openDeposits(limit: number): Promise<DepositRow[]>;
  openWithdrawals(limit: number): Promise<WithdrawalRow[]>;
}

const DEPOSIT_DESCRIPTION = "Depósito HEXA NEON";
const WITHDRAWAL_DESCRIPTION = "Saque HEXA NEON";

function describe(error: unknown): { kind: GatewayErrorKind; code: string; message: string } {
  if (error instanceof GatewayError) return { kind: error.kind, code: error.code, message: error.message };
  return { kind: "uncertain", code: "UNEXPECTED", message: "Falha inesperada ao falar com o provedor." };
}

/** Cria a cobrança Pix de um depósito ainda sem cobrança. Repetir é seguro: usa sempre a mesma chave. */
export async function startCharge(store: Store, gateway: Gateway, deposit: DepositRow): Promise<{ ok: true } | { ok: false; kind: GatewayErrorKind; code: string }> {
  if (deposit.status !== "creating") return { ok: true };
  try {
    const payment = await gateway.createCharge(deposit.amount_cents, deposit.idempotency_key, DEPOSIT_DESCRIPTION);
    if (payment.amount !== deposit.amount_cents || !payment.copyPaste) {
      await store.failDeposit(deposit.id, "Cobrança devolvida com dados inesperados.", true);
      return { ok: false, kind: "refused", code: "UNEXPECTED_CHARGE" };
    }
    await store.attachCharge(deposit.id, payment);
    if (payment.status !== "pending") await store.applyPayment(payment, "api");
    return { ok: true };
  } catch (error) {
    const info = describe(error);
    await store.failDeposit(deposit.id, `${info.code}: ${info.message}`, info.kind === "refused");
    return { ok: false, kind: info.kind, code: info.code };
  }
}

/** Envia ao provedor um saque já aprovado (situação "sending"). Repetir é seguro: mesma chave e mesmo corpo. */
export async function sendWithdrawal(store: Store, gateway: Gateway, row: WithdrawalRow): Promise<string> {
  if (row.status !== "sending") return "noop";
  try {
    const result = await gateway.createWithdrawal(
      { amount: row.amount_cents, keyType: row.key_type, key: row.pix_key, description: WITHDRAWAL_DESCRIPTION },
      row.idempotency_key,
    );
    return await store.withdrawalResult(row.id, result, "api");
  } catch (error) {
    const info = describe(error);
    if (info.kind === "config") {
      await store.requeueWithdrawal(row.id, `${info.code}: ${info.message}`);
      return "requeued";
    }
    if (info.kind === "refused") {
      return await store.withdrawalResult(
        row.id,
        { id: row.provider_id ?? "", status: "failed", amount: row.amount_cents, failureReason: `${info.code}: ${info.message}` },
        "api",
      );
    }
    await store.noteWithdrawal(row.id, `${info.code}: ${info.message}`);
    return "uncertain";
  }
}

const webhookSchema = z.object({
  id: z.string().min(3).max(200),
  type: z.string().min(3).max(80),
  data: z.record(z.string(), z.unknown()).optional(),
});

/** Remove dados pessoais (pagador, destinatário) e o código Pix antes de guardar o evento. */
function sanitize(data: Record<string, unknown>): Record<string, unknown> {
  const { payer: _payer, destination: _destination, copyPaste: _copyPaste, ...rest } = data;
  return rest;
}

export type WebhookInput = { rawBody: string; signature: string; delivery: string | null; secret: string | undefined; nowSeconds: number };
export type WebhookOutcome = { status: number; result: string };

export async function handleWebhook(store: Store, gateway: Gateway | null, input: WebhookInput): Promise<WebhookOutcome> {
  if (!input.secret) return { status: 503, result: "unconfigured" };
  if (input.rawBody.length > 65536) return { status: 413, result: "too_large" };
  if (!(await verifyNyxSignature(input.rawBody, input.signature, input.secret, input.nowSeconds))) return { status: 401, result: "invalid_signature" };
  let event: z.infer<typeof webhookSchema>;
  try {
    event = webhookSchema.parse(JSON.parse(input.rawBody));
  } catch {
    return { status: 400, result: "invalid_body" };
  }
  const data = event.data ?? {};
  const ref = typeof data["id"] === "string" ? data["id"] : null;
  const first = await store.recordWebhook({ id: event.id, type: event.type, ref, delivery: input.delivery, payload: sanitize(data) });
  if (!first) return { status: 200, result: "duplicate" };
  try {
    let result = "ignored";
    if (event.type === "payment.paid" || event.type === "payment.expired" || event.type === "payment.refunded") {
      let payment = nyxPaymentSchema.parse(data);
      // Eventos podem chegar fora de ordem: antes de mexer em saldo, confirma a situação atual no provedor.
      if (gateway) {
        try {
          payment = await gateway.getPayment(payment.id);
        } catch {
          // Sem confirmação, vale o evento, que já teve a assinatura validada.
        }
      }
      result = await store.applyPayment(payment, "webhook");
    } else if (event.type === "withdrawal.requested" || event.type === "withdrawal.completed" || event.type === "withdrawal.failed") {
      result = await store.withdrawalResult(null, nyxWithdrawalSchema.parse(data), "webhook");
    }
    const failed = result === "unknown" || result === "mismatch" || result === "refund_review";
    await store.finishWebhook(event.id, result === "ignored" ? "ignored" : failed ? "failed" : "processed", result);
    return { status: 200, result };
  } catch {
    await store.finishWebhook(event.id, "failed", "Erro ao processar; reenvie pelo painel do provedor ou concilie.");
    return { status: 500, result: "error" };
  }
}

export type ReconcileSummary = { deposits: number; withdrawals: number; fixed: number; issues: string[] };

/** Confere com o provedor tudo que está em aberto. Cobre webhooks perdidos e respostas que não chegaram. */
export async function reconcile(store: Store, gateway: Gateway, limit = 40): Promise<ReconcileSummary> {
  const summary: ReconcileSummary = { deposits: 0, withdrawals: 0, fixed: 0, issues: [] };
  for (const deposit of await store.openDeposits(limit)) {
    summary.deposits++;
    try {
      if (deposit.status === "creating") {
        const started = await startCharge(store, gateway, deposit);
        if (started.ok) summary.fixed++;
        else summary.issues.push(`Depósito ${deposit.id}: ${started.code}`);
      } else if (deposit.provider_id) {
        const result = await store.applyPayment(await gateway.getPayment(deposit.provider_id), "reconcile");
        if (["credited", "expired", "refunded"].includes(result)) summary.fixed++;
        if (["mismatch", "refund_review", "unknown"].includes(result)) summary.issues.push(`Depósito ${deposit.id}: ${result}`);
      }
    } catch (error) {
      summary.issues.push(`Depósito ${deposit.id}: ${describe(error).code}`);
    }
  }
  for (const row of await store.openWithdrawals(limit)) {
    summary.withdrawals++;
    try {
      if (row.status === "sending") {
        const result = await sendWithdrawal(store, gateway, row);
        if (["processing", "completed", "failed"].includes(result)) summary.fixed++;
        else summary.issues.push(`Saque ${row.id}: ${result}`);
      } else if (row.provider_id) {
        const result = await store.withdrawalResult(row.id, await gateway.getWithdrawal(row.provider_id), "reconcile");
        if (["completed", "failed"].includes(result)) summary.fixed++;
      }
    } catch (error) {
      summary.issues.push(`Saque ${row.id}: ${describe(error).code}`);
    }
  }
  return summary;
}
