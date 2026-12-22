import {supabaseAdmin} from '@/integrations/supabase/client.server';
export async function performSystemCheck(){
 const start=Date.now();
 const result=await supabaseAdmin.from('site_settings').select('id').eq('id',1).single();
 const checks=[{service:'Dados e API interna',status:result.error?'failed':'ok',latency_ms:Date.now()-start,detail:result.error?'A consulta falhou.':'Consulta autenticada executada com sucesso.'},
 {service:'Gateway de pagamentos',status:'unconfigured',latency_ms:null,detail:'Nenhum gateway de apostas foi conectado.'},
 {service:'Webhooks de pagamento',status:'unconfigured',latency_ms:null,detail:'Aguardando provedor e validação de assinatura.'}];
 const saved=await supabaseAdmin.from('system_checks').insert(checks);
 if(saved.error) throw new Error('Não foi possível registrar a verificação.');
 return {ok:!result.error,checkedAt:new Date().toISOString()};
}
