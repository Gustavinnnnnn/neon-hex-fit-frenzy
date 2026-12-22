import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Json } from "@/integrations/supabase/types";

export const trackAffiliateClick = createServerFn({ method: "POST" })
  .inputValidator(z.object({ code: z.string().trim().min(4).max(20) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const client: SupabaseClient = supabaseAdmin;
    const result = await client.rpc("hexa_register_affiliate_click", { p_code: data.code.toUpperCase() });
    if (result.error) throw new Error("Não foi possível registrar a visita.");
    return { ok: true };
  });

export const applyAffiliate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const client: SupabaseClient = context.supabase;
    const result = await client.rpc("hexa_affiliate_apply");
    if (result.error) throw new Error(result.error.message);
    return result.data as { status: string; code: string };
  });

export const getAffiliateDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const client: SupabaseClient = context.supabase;
    const result = await client.rpc("hexa_affiliate_dashboard");
    if (result.error) throw new Error("Não foi possível carregar seu painel de afiliado.");
    return result.data as Json;
  });

export const requestAffiliatePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    amount_cents: z.number().int().min(1000).max(100000000),
    pix_key_type: z.enum(["cpf", "cnpj", "email", "phone", "random"]),
    pix_key: z.string().trim().min(3).max(140),
  }))
  .handler(async ({ context, data }) => {
    const client: SupabaseClient = context.supabase;
    const result = await client.rpc("hexa_affiliate_request_payout", {
      p_amount: data.amount_cents, p_key_type: data.pix_key_type, p_key: data.pix_key,
    });
    if (result.error) throw new Error(result.error.message);
    return { ok: true, id: result.data as string };
  });

export const adminAffiliateAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    action: z.enum(["list", "approve", "reject", "block", "rate", "paid", "reject_payout"]),
    user_id: z.string().uuid().optional(),
    rate_bps: z.number().int().min(0).max(10000).optional(),
    note: z.string().max(300).optional(),
  }))
  .handler(async ({ context, data }) => {
    const client: SupabaseClient = context.supabase;
    const result = await client.rpc("hexa_admin_affiliates", {
      p_action: data.action,
      p_user: data.user_id ?? null,
      p_rate: data.rate_bps ?? null,
      p_note: data.note ?? "",
    });
    if (result.error) throw new Error(result.error.message);
    return result.data as Json;
  });
