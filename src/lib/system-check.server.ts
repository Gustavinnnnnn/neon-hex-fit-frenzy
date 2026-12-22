import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { pingNyxPag } from './nyxpag.server';

export async function performSystemCheck() {
  const startedAt = Date.now();
  const database = await supabaseAdmin.from('site_settings').select('id').eq('id', 1).single();
  const databaseLatency = Date.now() - startedAt;

  let gatewayStatus: 'ok' | 'failed' | 'unconfigured' = 'unconfigured';
  let gatewayLatency: number | null = null;
  let gatewayDetail = 'Configure NYXPAG_API_KEY nos secrets do servidor.';
  if (process.env.NYXPAG_API_KEY) {
    const gatewayStartedAt = Date.now();
    try {
      await pingNyxPag();
      gatewayStatus = 'ok';
      gatewayDetail = 'A chave foi aceita pela API NyxPag.';
    } catch {
      gatewayStatus = 'failed';
      gatewayDetail = 'A API NyxPag não respondeu ou rejeitou a chave. Verifique a credencial e a conectividade.';
    }
    gatewayLatency = Date.now() - gatewayStartedAt;
  }

  const webhookStatus = process.env.NYXPAG_WEBHOOK_SECRET ? 'ok' : 'unconfigured';
  const checks = [
    {
      service: 'Dados e API interna',
      status: database.error ? 'failed' : 'ok',
      latency_ms: databaseLatency,
      detail: database.error ? 'A consulta ao banco falhou.' : 'Consulta autenticada executada com sucesso.',
    },
    {
      service: 'Gateway NyxPag',
      status: gatewayStatus,
      latency_ms: gatewayLatency,
      detail: gatewayDetail,
    },
    {
      service: 'Assinatura de webhooks NyxPag',
      status: webhookStatus,
      latency_ms: null,
      detail: webhookStatus === 'ok'
        ? 'O segredo de assinatura está configurado no servidor.'
        : 'Configure NYXPAG_WEBHOOK_SECRET e cadastre a URL HTTPS no painel NyxPag.',
    },
  ];
  const saved = await supabaseAdmin.from('system_checks').insert(checks);
  if (saved.error) throw new Error('Não foi possível registrar a verificação.');
  return {
    ok: !database.error && gatewayStatus !== 'failed',
    checkedAt: new Date().toISOString(),
  };
}
