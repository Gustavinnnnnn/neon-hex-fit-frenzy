import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { accessSchema, adminActionSchema, PERMISSIONS, type AdminReport } from './admin-contract';
export const getAdminAccess = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const result=await context.supabase.rpc('hexa_admin_access');
 if(result.error) throw new Error('Não foi possível verificar seu acesso.');
 return accessSchema.parse(result.data);
});
export const getAdminReport = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(z.object({section:z.enum(PERMISSIONS),days:z.number().int().min(1).max(365),search:z.string().max(100),page:z.number().int().min(0).max(10000)})).handler(async({context,data})=>{
 const result=await context.supabase.rpc('hexa_admin_report',{section:data.section,days:data.days,search_text:data.search,page_number:data.page});
 if(result.error) throw new Error('Não foi possível carregar esta área ou seu acesso não permite.');
 return result.data as unknown as AdminReport;
});
export const adminAction = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(adminActionSchema).handler(async({context,data})=>{
 const result=await context.supabase.rpc('hexa_admin_action',{action_name:data.action,payload:data.payload});
 if(result.error) throw new Error(result.error.message.includes('principal')?'Só o administrador principal pode gerenciar a equipe.':'Não foi possível salvar. Confira os dados e sua permissão.');
 return {ok:true};
});
export const createTeamAccount = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({email:z.string().email(),name:z.string().trim().min(2).max(80),password:z.string().min(12).max(100),role:z.enum(['admin','support','analyst']),permissions:z.array(z.enum(PERMISSIONS))})).handler(async({context,data})=>{
 const allowed=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'owner'});
 if(allowed.error || !allowed.data) throw new Error('Só o administrador principal pode criar acessos.');
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const created=await supabaseAdmin.auth.admin.createUser({email:data.email,password:data.password,email_confirm:true,user_metadata:{display_name:data.name}});
 if(created.error || !created.data.user) throw new Error('Não foi possível criar. O e-mail pode já existir ou a senha ser fraca.');
 const result=await context.supabase.rpc('hexa_admin_action',{action_name:'team',payload:{user_id:created.data.user.id,role:data.role,permissions:data.permissions}});
 if(result.error) {
  await supabaseAdmin.auth.admin.deleteUser(created.data.user.id).catch(() => ({ error: new Error('cleanup failed') }));
  throw new Error('Não foi possível atribuir as permissões. A criação da conta foi revertida quando possível.');
 }
 return {ok:true};
});
export const runSystemCheck = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const allowed=await context.supabase.rpc('hexa_permission',{permission:'reports'});
 if(allowed.error || !allowed.data) throw new Error('Sem permissão.');
 const {performSystemCheck}=await import('./system-check.server');
 return performSystemCheck();
});
export const getBannerPreview = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator(z.object({path:z.string().max(300)})).handler(async({context,data})=>{
 const allowed=await context.supabase.rpc('hexa_permission',{permission:'banners'});
 if(allowed.error || !allowed.data) throw new Error('Sem permissão.');
 const result=await context.supabase.storage.from('hexa-banners').createSignedUrl(data.path,3600);
 if(result.error) throw new Error('Não foi possível abrir este banner.');
 return result.data.signedUrl;
});

export const getNyxPagHealth = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const allowed=await context.supabase.rpc('hexa_permission',{permission:'payments'});
 if(allowed.error || !allowed.data) throw new Error('Sem permissão.');
 const configured=Boolean(process.env.NYXPAG_API_KEY);
 const webhookConfigured=Boolean(process.env.NYXPAG_WEBHOOK_SECRET);
 if(!configured) return {configured:false,connected:false,webhookConfigured,checkedAt:new Date().toISOString(),message:'Configure NYXPAG_API_KEY nos secrets do servidor.'};
 try{
  const {pingNyxPag}=await import('./nyxpag.server');
  await pingNyxPag();
  return {configured:true,connected:true,webhookConfigured,checkedAt:new Date().toISOString(),message:'Chave aceita pela API NyxPag.'};
 }catch{
  return {configured:true,connected:false,webhookConfigured,checkedAt:new Date().toISOString(),message:'A API não aceitou a chave ou está indisponível. Confira as credenciais.'};
 }
});
