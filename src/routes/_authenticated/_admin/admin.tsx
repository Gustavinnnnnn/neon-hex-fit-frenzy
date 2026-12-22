import {createFileRoute} from '@tanstack/react-router';
import {adminReportQuery} from '@/lib/admin.queries';
import {PERMISSIONS,canAccess,type Permission} from '@/lib/admin-contract';
import AdminPanel from '@/components/hexa-admin';
export const Route=createFileRoute('/_authenticated/_admin/admin')({
 validateSearch:(s:Record<string,unknown>):{section?:string;days?:number;search?:string;page?:number;bucket?:string;status?:string;tab?:string}=>({section:typeof s['section']==='string'?s['section']:'dashboard',days:Number(s['days'])||30,search:typeof s['search']==='string'?s['search']:'',page:Number(s['page'])||0,bucket:typeof s['bucket']==='string'?s['bucket']:'day',status:typeof s['status']==='string'?s['status']:'',tab:typeof s['tab']==='string'?s['tab']:''}),
 loaderDeps:({search})=>({section:search.section,days:search.days,search:search.search,page:search.page}),
 loader:async({context,deps})=>{
  const requested=PERMISSIONS.includes(deps.section as Permission)?deps.section as Permission:'dashboard';
  const section=canAccess(context.adminAccess,requested)?requested:context.adminAccess.permissions[0];
  if(!section)return;
  await context.queryClient.ensureQueryData(adminReportQuery(context.userId,section,Math.min(365,Math.max(1,deps.days??30)),deps.search??'',Math.max(0,deps.page??0)));
 },
 head:()=>({meta:[{title:'HEXA NEON — Administração'},{name:'description',content:'Painel privado de métricas, usuários e configuração.'},{property:'og:title',content:'HEXA NEON — Administração'},{property:'og:description',content:'Gestão privada da plataforma.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'},{name:'robots',content:'noindex,nofollow'}]}),
 pendingComponent:()=> <div className="platform-loading">Carregando administração...</div>,
 errorComponent:({reset})=><div className="platform-loading"><p>Não foi possível carregar a área.</p><button onClick={reset}>Tentar novamente</button></div>,
 notFoundComponent:()=> <div className="platform-loading">Área não encontrada.</div>,component:AdminPanel,
});
