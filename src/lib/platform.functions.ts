import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accessSchema } from './admin-contract';
export const getPlatform = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profile, settings, banners, access, summary, wallet, real, demo, demoUsable] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id,display_name,tutorial_seen,created_at")
        .eq("id", context.userId)
        .single(),
      context.supabase.from('site_settings').select('site_name,tagline').eq('id',1).single(),
      context.supabase.from('site_banners').select('slot,storage_path,width,height,alt_text,enabled').eq('enabled',true),
      context.supabase.rpc('hexa_admin_access'),
      context.supabase.rpc('hexa_personal_summary'),
      context.supabase
        .from("demo_wallets")
        .select("credits")
        .eq("user_id", context.userId)
        .single(),
      context.supabase.from("fin_accounts").select("available_cents,reserved_cents").eq("user_id", context.userId).maybeSingle(),
      (supabaseAdmin as any).rpc("hexa_is_demo", { p_user: context.userId }),
      (supabaseAdmin as any).rpc("hexa_demo_account_usable", { p_user: context.userId }),
    ]);
    if (profile.error || wallet.error)
      throw new Error("Não foi possível carregar sua conta. Tente novamente.");
    if (demo.error || demoUsable.error) throw new Error("Não foi possível validar o tipo de conta.");
    const isDemo = Boolean(demo.data);
    if (isDemo && !demoUsable.data) throw new Error("Esta conta DEMO está suspensa ou expirou. Entre em contato com a administração.");
    const bannerImages = [];
    for (const banner of banners.data ?? []) {
      if (!banner.storage_path) continue;
      const signed = await context.supabase.storage.from('hexa-banners').createSignedUrl(banner.storage_path,3600);
      if (!signed.error) bannerImages.push({...banner,url:signed.data.signedUrl});
    }
    const personal = z.object({sessions:z.number(),rounds:z.number(),best:z.number(),deposits:z.number(),withdrawals:z.number(),referrals:z.number()}).parse(summary.data);
    return { profile: profile.data, is_demo: isDemo, credits: wallet.data.credits, balance_cents: Number(real.data?.available_cents ?? 0), reserved_cents: Number(real.data?.reserved_cents ?? 0), settings: settings.data, banners:bannerImages, access:accessSchema.parse(access.data), summary:personal, email:String(context.claims['email']??'') };
  });
export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({ display_name: z.string().trim().min(1).max(80), tutorial_seen: z.boolean() })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase
      .from("profiles")
      .update(data)
      .eq("id", context.userId)
      .select("id")
      .single();
    if (result.error) throw new Error("Não foi possível salvar o perfil.");
    return { ok: true };
  });
export const transferDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        amount: z.number().int().min(1).max(10000),
        direction: z.enum(["deposit", "withdraw"]),
        request_id: z.string().uuid(),
      })
      .parse(data),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("hexa_demo_transfer", data);
    if (result.error)
      return {
        ok: false as const,
        error:
          data.direction === "withdraw"
            ? "Saldo insuficiente ou operação indisponível."
            : "Não foi possível adicionar créditos.",
      };
    return { ok: true as const, credits: result.data };
  });
export const recordGame = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({session_id:z.string().uuid(),game_mode:z.enum(['game','tutorial']),demonstration:z.number().int().min(0).max(10000),game_score:z.number().int().min(0).max(100000000),game_rounds:z.number().int().min(0).max(1000000),game_status:z.enum(['started','completed','left'])})).handler(async({context,data})=>{
 const result=await context.supabase.rpc('hexa_record_game',data);if(result.error)throw new Error('Não foi possível registrar a partida.');return {ok:true};
});
export const claimReferral = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({referrer:z.string().uuid()})).handler(async({context,data})=>{
 const result=await context.supabase.rpc('hexa_claim_referral',data);if(result.error)throw new Error('Não foi possível registrar o convite.');return {ok:true};
});
export const createSupportTicket = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({subject:z.string().trim().min(3).max(120),message:z.string().trim().min(10).max(4000)})).handler(async({context,data})=>{
 const result=await context.supabase.from('support_tickets').insert({...data,user_id:context.userId}).select('id').single();if(result.error)throw new Error('Não foi possível enviar.');return result.data;
});
export const getMyTickets = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const result=await context.supabase.from('support_tickets').select('id,subject,message,reply,status,created_at').eq('user_id',context.userId).order('created_at',{ascending:false}).limit(20);if(result.error)throw new Error('Não foi possível carregar chamados.');return result.data;
});
