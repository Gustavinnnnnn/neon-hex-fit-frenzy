import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const demoInput = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(100),
  credits: z.number().int().min(0).max(10000000),
  expires_at: z.string().datetime().nullable(),
});

async function requireDemoAdmin(context: { supabase: any }) {
  const { data, error } = await context.supabase.rpc('hexa_permission', { permission: 'users' });
  if (error || !data) throw new Error('Você não tem permissão para gerenciar contas DEMO.');
}

export const getDemoAccounts = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireDemoAdmin(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const [accounts, authUsers] = await Promise.all([
      (supabaseAdmin as any).from('hexa_demo_accounts').select('user_id,active,expires_at,created_at').order('created_at', { ascending: false }).limit(500),
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    if (accounts.error) {
      if (['42P01', 'PGRST205'].includes(accounts.error.code))
        throw new Error('A área de contas DEMO ainda não foi ativada. As demais áreas continuam disponíveis.');
      throw new Error('Não foi possível carregar as contas DEMO. Tente novamente.');
    }
    const ids = (accounts.data ?? []).map((a: any) => a.user_id);
    if (!ids.length) return [];
    const [profiles, wallets, sessions] = await Promise.all([
      supabaseAdmin.from('profiles').select('id,display_name,created_at').in('id', ids),
      supabaseAdmin.from('demo_wallets').select('user_id,credits').in('user_id', ids),
      supabaseAdmin.from('game_sessions').select('user_id,score,rounds,created_at').in('user_id', ids).order('created_at', { ascending: false }).limit(2000),
    ]);
    const authMap = new Map<string, any>((authUsers.data?.users ?? []).map((u: any): [string, any] => [u.id, u]));
    const profileMap = new Map<string, any>((profiles.data ?? []).map((p: any): [string, any] => [p.id, p]));
    const walletMap = new Map<string, any>((wallets.data ?? []).map((w: any): [string, any] => [w.user_id, w]));
    const sessionMap = new Map<string, any[]>();
    for (const s of sessions.data ?? []) sessionMap.set(s.user_id, [...(sessionMap.get(s.user_id) ?? []), s]);
    return (accounts.data ?? []).map((a: any) => {
      const p = profileMap.get(a.user_id);
      const u: any = authMap.get(a.user_id);
      const history = sessionMap.get(a.user_id) ?? [];
      return {
        user_id: a.user_id,
        name: p?.display_name ?? 'Jogador DEMO',
        email: u?.email ?? '',
        active: a.active,
        expires_at: a.expires_at,
        created_at: a.created_at,
        credits: walletMap.get(a.user_id)?.credits ?? 0,
        sessions: history.length,
        best_score: history.reduce((n: number, s: any) => Math.max(n, s.score ?? 0), 0),
        last_played_at: history[0]?.created_at ?? null,
        last_access_at: u?.last_sign_in_at ?? null,
        history: history.slice(0, 20).map((s: any) => ({ score: s.score ?? 0, rounds: s.rounds ?? 0, created_at: s.created_at, status: s.status })),
      };
    });
  });

export const createDemoAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(demoInput)
  .handler(async ({ context, data }) => {
    await requireDemoAdmin(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      app_metadata: { hexa_demo: true },
      user_metadata: { display_name: data.name },
    });
    if (created.error || !created.data.user) throw new Error(created.error?.message ?? 'Não foi possível criar a conta.');
    const userId = created.data.user.id;
    // Ensure the profile and virtual wallet exist even if the Auth signup trigger
    // was not installed or did not run in the connected Supabase project.
    const profile = await supabaseAdmin.from('profiles').upsert(
      { id: userId, display_name: data.name },
      { onConflict: 'id' },
    );
    if (profile.error) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(`Falha ao criar o perfil DEMO: ${profile.error.message}`);
    }

    const wallet = await supabaseAdmin.from('demo_wallets').upsert(
      { user_id: userId, credits: data.credits },
      { onConflict: 'user_id' },
    );
    if (wallet.error) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(`Falha ao configurar os créditos DEMO: ${wallet.error.message}`);
    }

    const inserted = await (supabaseAdmin as any).from('hexa_demo_accounts').insert({
      user_id: userId,
      active: true,
      expires_at: data.expires_at,
      created_by: context.userId,
    });
    if (inserted.error) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(`Falha ao registrar a conta DEMO: ${inserted.error.message}`);
    }

    // Audit is supplementary; it must not turn a successfully created account
    // into a failed request.
    await supabaseAdmin.from('admin_audit').insert({ actor_id: context.userId, action: 'demo_create', target: userId });
    return { ok: true };
  });

const actionInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('credits'), user_id: z.string().uuid(), credits: z.number().int().min(0).max(10000000) }),
  z.object({ action: z.literal('toggle'), user_id: z.string().uuid(), active: z.boolean() }),
  z.object({ action: z.literal('password'), user_id: z.string().uuid(), password: z.string().min(10).max(100) }),
  z.object({ action: z.literal('name'), user_id: z.string().uuid(), name: z.string().trim().min(2).max(80) }),
  z.object({ action: z.literal('delete'), user_id: z.string().uuid() }),
]);

export const manageDemoAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(actionInput)
  .handler(async ({ context, data }) => {
    await requireDemoAdmin(context);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const exists = await (supabaseAdmin as any).from('hexa_demo_accounts').select('user_id').eq('user_id', data.user_id).maybeSingle();
    if (exists.error || !exists.data) throw new Error('Conta DEMO não encontrada.');
    if (data.action === 'credits') {
      const result = await supabaseAdmin.from('demo_wallets').update({ credits: data.credits }).eq('user_id', data.user_id);
      if (result.error) throw new Error('Não foi possível atualizar os créditos.');
    } else if (data.action === 'toggle') {
      const result = await (supabaseAdmin as any).from('hexa_demo_accounts').update({ active: data.active }).eq('user_id', data.user_id);
      if (result.error) throw new Error('Não foi possível alterar o status.');
    } else if (data.action === 'name') {
      const result = await supabaseAdmin.from('profiles').update({ display_name: data.name }).eq('id', data.user_id);
      if (result.error) throw new Error('Não foi possível atualizar o nome.');
    } else if (data.action === 'password') {
      const result = await supabaseAdmin.auth.admin.updateUserById(data.user_id, { password: data.password });
      if (result.error) throw new Error('Não foi possível redefinir a senha.');
    } else {
      const cleanup = await Promise.all([
        supabaseAdmin.from('game_sessions').delete().eq('user_id', data.user_id),
        supabaseAdmin.from('wallet_transactions').delete().eq('user_id', data.user_id),
        supabaseAdmin.from('support_tickets').delete().eq('user_id', data.user_id),
        supabaseAdmin.from('account_blocks').delete().eq('user_id', data.user_id),
        supabaseAdmin.from('referrals').delete().eq('referred_id', data.user_id),
        supabaseAdmin.from('referrals').delete().eq('referrer_id', data.user_id),
      ]);
      if (cleanup.some((item: any) => item.error)) throw new Error('Não foi possível preparar a exclusão do histórico DEMO.');
      const result = await supabaseAdmin.auth.admin.deleteUser(data.user_id);
      if (result.error) throw new Error('Não foi possível excluir a conta.');
    }
    await supabaseAdmin.from('admin_audit').insert({ actor_id: context.userId, action: 'demo_' + data.action, target: data.user_id });
    return { ok: true };
  });
