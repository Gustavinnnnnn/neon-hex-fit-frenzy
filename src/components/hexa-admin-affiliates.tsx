import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Ban, Percent, RefreshCw, X } from "lucide-react";
import { adminAffiliateAction } from "@/lib/affiliate.functions";
import { formatBRL } from "@/lib/money";
type AffiliateRow={user_id:string;display_name:string;email:string;code:string;status:string;commission_bps:number;clicks:number;signups:number;deposits:number;deposits_cents:number;earned_cents:number};
type PayoutRow={id:string;affiliate_id:string;display_name:string;amount_cents:number;pix_key:string;pix_key_type:string;status:string;requested_at:string;note:string};
type Result={rows?:AffiliateRow[];payouts?:PayoutRow[]};
const money=(c:number)=>formatBRL(c);
export default function AffiliateAdminArea(){
 const qc=useQueryClient();const actionFn=useServerFn(adminAffiliateAction);const [notice,setNotice]=useState("");
 const query=useQuery({queryKey:["admin-affiliates"],queryFn:()=>actionFn({data:{action:"list"}})});
 const mutation=useMutation({mutationFn:actionFn,onSuccess:()=>{setNotice("Alteração salva.");void qc.invalidateQueries({queryKey:["admin-affiliates"]});},onError:e=>setNotice(e.message)});
 const result=(query.data??{}) as Result;
 const act=(action:"approve"|"reject"|"block"|"rate"|"paid"|"reject_payout",user_id:string,rate_bps?:number)=>mutation.mutate({data:{action,user_id,rate_bps}});
 return <div className="admin-affiliates">
  <section className="admin-card"><div className="admin-card-heading"><div><h2>Programa de afiliados</h2><p>Solicitações, indicações e comissões por depósito confirmado.</p></div><button className="admin-text-button" onClick={()=>void query.refetch()}><RefreshCw size={16}/> Atualizar</button></div>
  {notice&&<p className="admin-notice">{notice}</p>}
  {query.isLoading?<p>Carregando afiliados...</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Afiliado</th><th>Link / código</th><th>Status</th><th>Cliques</th><th>Cadastros</th><th>Depósitos</th><th>Comissão</th><th>Gerado</th><th>Ações</th></tr></thead><tbody>{(result.rows??[]).map(a=><tr key={a.user_id}><td><strong>{a.display_name}</strong><small>{a.email}</small></td><td>{a.code}</td><td>{a.status}</td><td>{a.clicks}</td><td>{a.signups}</td><td>{a.deposits} · {money(a.deposits_cents)}</td><td>{(a.commission_bps/100).toLocaleString("pt-BR")}%</td><td>{money(a.earned_cents)}</td><td><div className="admin-affiliate-actions">{a.status==="pending"&&<><button title="Aprovar" onClick={()=>act("approve",a.user_id)}><Check size={16}/></button><button title="Rejeitar" onClick={()=>act("reject",a.user_id)}><X size={16}/></button></>}{a.status==="active"&&<><button title="Alterar comissão" onClick={()=>{const v=window.prompt("Percentual por depósito (0 a 100)",String(a.commission_bps/100));if(v!==null&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100)act("rate",a.user_id,Math.round(Number(v)*100));}}><Percent size={16}/></button><button title="Bloquear" onClick={()=>act("block",a.user_id)}><Ban size={16}/></button></>}{a.status==="blocked"&&<button onClick={()=>act("approve",a.user_id)}>Reativar</button>}</div></td></tr>)}</tbody></table>{!result.rows?.length&&<p>Nenhum afiliado cadastrado ainda.</p>}</div>}</section>
  <section className="admin-card"><div className="admin-card-heading"><div><h2>Solicitações de pagamento</h2><p>Confira a chave Pix e marque como pago após realizar a transferência.</p></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Afiliado</th><th>Valor</th><th>Chave Pix</th><th>Solicitado</th><th>Status</th><th>Ações</th></tr></thead><tbody>{(result.payouts??[]).map(p=><tr key={p.id}><td>{p.display_name}</td><td>{money(p.amount_cents)}</td><td>{p.pix_key} <small>{p.pix_key_type}</small></td><td>{new Date(p.requested_at).toLocaleString("pt-BR")}</td><td>{p.status}</td><td>{p.status==="requested"&&<div className="admin-affiliate-actions"><button onClick={()=>act("paid",p.id)} title="Marcar como pago"><Check size={16}/></button><button onClick={()=>act("reject_payout",p.id)} title="Recusar"><X size={16}/></button></div>}</td></tr>)}</tbody></table>{!result.payouts?.length&&<p>Nenhum pagamento solicitado.</p>}</div></section>
 </div>;
}
