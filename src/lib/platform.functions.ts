import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getPlatform = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, wallet] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id,display_name,tutorial_seen")
        .eq("id", context.userId)
        .single(),
      context.supabase
        .from("demo_wallets")
        .select("credits")
        .eq("user_id", context.userId)
        .single(),
    ]);
    if (profile.error || wallet.error)
      throw new Error("Não foi possível carregar sua conta. Tente novamente.");
    return { profile: profile.data, credits: wallet.data.credits };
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
