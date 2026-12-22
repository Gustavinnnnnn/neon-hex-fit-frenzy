import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizePixKey, PIX_KEY_TYPES } from "./money";

// Mensagens que as operações do banco devolvem para o jogador; qualquer outra vira um aviso genérico.
const KNOWN = [
  "Conta bloqueada. Procure o suporte.",
  "Valor fora do limite de depósito",
  "Valor fora do limite de saque",
  "Muitas cobranças em aberto. Aguarde alguns minutos.",
  "Você já tem um saque em andamento",
  "Saldo insuficiente",
  "Este saque não pode mais ser cancelado",
  "Este saque já foi analisado",
  "Você não pode analisar o próprio saque",
  "Conta bloqueada: recuse ou desbloqueie antes de aprovar",
  "Informe o motivo da recusa",
  "Sem permissão",
  "Limites inválidos",
];
const friendly = (message: string, fallback: string) => KNOWN.find((known) => message.includes(known)) ?? fallback;
const DEPOSIT_COLUMNS = "id,amount_cents,status,copy_paste,expires_at,paid_at,created_at,last_checked_at,provider_id";
const WITHDRAWAL_COLUMNS = "id,amount_cents,status,key_type,pix_key,failure_reason,created_at,completed_at";

export const getFinance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [account, limits, deposits, withdrawals] = await Promise.all([
      context.supabase.from("fin_accounts").select("available_cents,reserved_cents").eq("user_id", context.userId).maybeSingle(),
      context.supabase.from("site_settings").select("min_deposit_cents,max_deposit_cents,min_withdrawal_cents,max_withdrawal_cents").eq("id", 1).single(),
      context.supabase.from("fin_deposits").select("id,amount_cents,status,created_at").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(4),
      context.supabase.from("fin_withdrawals").select(WITHDRAWAL_COLUMNS).eq("user_id", context.userId).order("created_at", { ascending: false }).limit(4),
    ]);
    if (account.error || limits.error || deposits.error || withdrawals.error) throw new Error("Não foi possível carregar sua carteira.");
    const { nyxConfigured } = await import("./nyxpag.server");
    return {
      available_cents: Number(account.data?.available_cents ?? 0),
      reserved_cents: Number(account.data?.reserved_cents ?? 0),
      limits: limits.data,
      deposits: deposits.data,
      withdrawals: withdrawals.data,
      pix_active: nyxConfigured().apiKey,
    };
  });

export const createDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ amount_cents: z.number().int().min(100).max(10000000), request_id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { nyxConfigured } = await import("./nyxpag.server");
    if (!nyxConfigured().apiKey) return { ok: false as const, error: "Os depósitos por Pix ainda não foram ativados." };
    const intent = await context.supabase.rpc("fin_create_deposit", { p_amount: data.amount_cents, p_request: data.request_id });
    if (intent.error) return { ok: false as const, error: friendly(intent.error.message, "Não foi possível criar o depósito.") };
    if (intent.data.status === "creating") {
      const { startDepositCharge } = await import("./finance.server");
      const started = await startDepositCharge(intent.data);
      if (!started.ok)
        return {
          ok: false as const,
          error: started.kind === "uncertain" ? "A cobrança ainda não foi confirmada. Toque novamente para tentar." : "Não foi possível gerar o Pix agora. Tente mais tarde.",
        };
    }
    const row = await context.supabase.from("fin_deposits").select(DEPOSIT_COLUMNS).eq("id", intent.data.id).single();
    if (row.error) return { ok: false as const, error: "Não foi possível abrir a cobrança." };
    return { ok: true as const, deposit: row.data };
  });

export const checkDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const read = () => context.supabase.from("fin_deposits").select(DEPOSIT_COLUMNS).eq("id", data.id).eq("user_id", context.userId).single();
    let row = await read();
    if (row.error) throw new Error("Cobrança não encontrada.");
    // O webhook é o caminho principal; a consulta ao provedor é só uma rede de segurança, no máximo a cada 20 s.
    const stale = !row.data.last_checked_at || Date.now() - new Date(row.data.last_checked_at).getTime() > 20000;
    if (row.data.status === "pending" && row.data.provider_id && stale) {
      try {
        const { refreshDeposit } = await import("./finance.server");
        await refreshDeposit(row.data.provider_id);
        row = await read();
        if (row.error) throw new Error("Cobrança não encontrada.");
      } catch {
        // Mantém a situação conhecida; a próxima consulta ou o webhook atualiza.
      }
    }
    const { provider_id: _provider, last_checked_at: _checked, ...deposit } = row.data;
    return deposit;
  });

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ amount_cents: z.number().int().min(100).max(10000000), key_type: z.enum(PIX_KEY_TYPES), pix_key: z.string().trim().min(3).max(140), request_id: z.string().uuid() }),
  )
  .handler(async ({ context, data }) => {
    const key = normalizePixKey(data.key_type, data.pix_key);
    if (!key) return { ok: false as const, error: "Confira a chave Pix informada." };
    const result = await context.supabase.rpc("fin_request_withdrawal", { p_amount: data.amount_cents, p_key_type: data.key_type, p_key: key, p_request: data.request_id });
    if (result.error) return { ok: false as const, error: friendly(result.error.message, "Não foi possível solicitar o saque.") };
    return { ok: true as const, id: result.data.id };
  });

export const cancelWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("fin_cancel_withdrawal", { p_id: data.id });
    if (result.error) return { ok: false as const, error: friendly(result.error.message, "Não foi possível cancelar.") };
    return { ok: true as const };
  });

// ---- Administração ----
export const reviewWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), approve: z.boolean(), reason: z.string().trim().max(300) }))
  .handler(async ({ context, data }) => {
    // A permissão "financeiro" é verificada dentro da operação do banco, com a identidade de quem chamou.
    const reviewed = await context.supabase.rpc("fin_review_withdrawal", { p_id: data.id, p_approve: data.approve, p_reason: data.reason });
    if (reviewed.error) throw new Error(friendly(reviewed.error.message, "Não foi possível analisar o saque."));
    if (!data.approve) return { message: "Saque recusado e valor devolvido ao jogador." };
    const { sendApprovedWithdrawal } = await import("./finance.server");
    const outcome = await sendApprovedWithdrawal(reviewed.data);
    const messages: Record<string, string> = {
      processing: "Saque enviado à NyxPag. Aguardando a confirmação do Pix.",
      completed: "Saque concluído.",
      failed: "A NyxPag não realizou o saque. O valor voltou ao saldo do jogador.",
      requeued: "O envio não foi feito: confira a chave da NyxPag, a permissão de saque e os IPs liberados. O saque voltou para a fila, com o valor reservado.",
      uncertain: "A NyxPag não confirmou o envio. O saque será conferido na próxima conciliação, sem duplicar.",
    };
    return { message: messages[outcome] ?? "Saque atualizado." };
  });

export const reconcileNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const allowed = await context.supabase.rpc("hexa_permission", { permission: "payments" });
    if (allowed.error || !allowed.data) throw new Error("Sem permissão.");
    const { runReconciliation } = await import("./finance.server");
    return runReconciliation("manual", context.userId);
  });

export const getGatewayStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const allowed = await context.supabase.rpc("hexa_permission", { permission: "payments" });
    if (allowed.error || !allowed.data) throw new Error("Sem permissão.");
    const { nyxStatus } = await import("./nyxpag.server");
    return nyxStatus();
  });

export const FINANCE_SECTIONS = ["dashboard", "finance", "payments", "users", "referrals", "security"] as const;
export const getFinanceReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      section: z.enum(FINANCE_SECTIONS),
      days: z.number().int().min(1).max(365),
      bucket: z.enum(["day", "week", "month"]),
      status: z.string().max(40),
      search: z.string().max(100),
      page: z.number().int().min(0).max(10000),
    }),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("fin_admin_report", {
      section: data.section,
      days: data.days,
      bucket: data.bucket,
      status_filter: data.status,
      search_text: data.search,
      page_number: data.page,
    });
    if (result.error) throw new Error("Não foi possível carregar esta área ou seu acesso não permite.");
    return result.data as unknown as FinanceReport;
  });

export const updateLimits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        min_deposit_cents: z.number().int().min(100).max(10000000),
        max_deposit_cents: z.number().int().min(100).max(10000000),
        min_withdrawal_cents: z.number().int().min(100).max(10000000),
        max_withdrawal_cents: z.number().int().min(100).max(10000000),
      })
      .refine((v) => v.max_deposit_cents >= v.min_deposit_cents && v.max_withdrawal_cents >= v.min_withdrawal_cents),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("fin_update_limits", {
      p_min_dep: data.min_deposit_cents,
      p_max_dep: data.max_deposit_cents,
      p_min_wd: data.min_withdrawal_cents,
      p_max_wd: data.max_withdrawal_cents,
    });
    if (result.error) throw new Error(friendly(result.error.message, "Não foi possível salvar os limites."));
    return { ok: true };
  });

export const getLimits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.from("site_settings").select("min_deposit_cents,max_deposit_cents,min_withdrawal_cents,max_withdrawal_cents").eq("id", 1).single();
    if (result.error) throw new Error("Não foi possível carregar os limites.");
    return result.data;
  });

export type FinanceRow = Record<string, string | number | boolean | null | Record<string, unknown>>;
export type PeriodTotals = {
  deposits_cents: number;
  deposits_count: number;
  withdrawals_cents: number;
  withdrawals_count: number;
  fees_cents: number;
  charges_created: number;
  declined_deposits: number;
  declined_withdrawals: number;
  new_users: number;
  new_depositors: number;
  depositors: number;
  active_users: number;
  sessions: number;
};
export type SeriesPoint = { date: string; deposits: number; withdrawals: number; new_users: number; sessions: number };
export type FinanceReport = {
  current?: PeriodTotals;
  previous?: PeriodTotals;
  users?: number;
  custody_available?: number;
  custody_reserved?: number;
  pending_withdrawals?: number;
  pending_withdrawals_cents?: number;
  series?: SeriesPoint[];
  queue?: number;
  queue_cents?: number;
  in_flight?: number;
  withdrawals?: FinanceRow[];
  withdrawals_total?: number;
  deposits?: FinanceRow[];
  deposits_total?: number;
  ledger?: FinanceRow[];
  ledger_total?: number;
  events?: FinanceRow[];
  events_total?: number;
  last_event_at?: string | null;
  events_24h?: number;
  failed_24h?: number;
  reconciliations?: FinanceRow[];
  open_deposits?: number;
  open_withdrawals?: number;
  total?: number;
  rows?: FinanceRow[];
  with_deposit?: number;
  audit?: FinanceRow[];
  audit_total?: number;
  alerts?: number;
};
