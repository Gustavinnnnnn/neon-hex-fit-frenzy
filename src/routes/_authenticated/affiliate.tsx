import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, MousePointerClick, Users, Wallet, Clock3, CheckCircle2 } from "lucide-react";
import { getAffiliateDashboard, applyAffiliate, requestAffiliatePayout, trackAffiliateClick } from "@/lib/affiliate.functions";
import { formatBRL } from "@/lib/money";
import "@/components/affiliate.css";

type Commission = { id:string; deposit_amount_cents:number; commission_cents:number; refunded_cents:number; status:string; created_at:string; display_name:string };
type Payout = { id:string; amount_cents:number; status:string; requested_at:string; note:string };
type Dashboard = { applied?:boolean; status?:string; code?:string; commission_bps?:number; clicks?:number; signups?:number; depositors?:number; deposits_cents?:number; earned_cents?:number; available_cents?:number; paid_cents?:number; commissions?:Commission[]; payouts?:Payout[] };
const money=(cents:number)=>formatBRL(cents);
function AffiliatePage(){
 const queryClient=useQueryClient();
 const dataQuery=useQuery({queryKey:["affiliate-dashboard"],queryFn:()=>getAffiliateDashboard()});
 const applyFn=useServerFn(applyAffiliate), payoutFn=useServerFn(requestAffiliatePayout);
 const apply=useMutation({mutationFn:applyFn,onSuccess:()=>void queryClient.invalidateQueries({queryKey:["affiliate-dashboard"]})});
 const payout=useMutation({mutationFn:payoutFn,onSuccess:()=>void queryClient.invalidateQueries({queryKey:["affiliate-dashboard"]})});
 const data=(dataQuery.data??{}) as Dashboard;
 const [amount,setAmount]=useState(""),[keyType,setKeyType]=useState("cpf"),[pixKey,setPixKey]=useState(""),[copied,setCopied]=useState(false);
 useEffect(()=>{const ref=new URLSearchParams(window.location.search).get("ref");if(ref){void trackAffiliateClick({data:{code:ref}}).catch(()=>{});}},[]);
 const link=data.code?window.location.origin+"/auth?af="+encodeURIComponent(data.code):"";
 const copy=async()=>{await navigator.clipboard.writeText(link);setCopied(true);window.setTimeout(()=>setCopied(false),1800);};
 if(dataQuery.isLoading)return <main className="affiliate-page"><div className="affiliate-shell">Carregando painel...</div></main>;
 return <main className="affiliate-page"><div className="affiliate-shell">
  <header className="affiliate-header"><Link to="/plataforma" className="affiliate-back"><ArrowLeft size={17}/> Voltar à plataforma</Link><span>HEXA NEON · PARCEIROS</span></header>
  <section className="affiliate-hero"><div><span className="affiliate-eyebrow">PROGRAMA DE AFILIADOS</span><h1>Ganhe indicando<br/><em>novos depositantes.</em></h1><p>Receba uma comissão sobre cada depósito confirmado feito por usuários que chegaram pelo seu link.</p></div><div className="affiliate-rate"><strong>{((data.commission_bps??6000)/100).toLocaleString("pt-BR")}%</strong><span>por depósito confirmado</span></div></section>
  {!data.applied?<section className="affiliate-card affiliate-apply"><h2>Faça parte do programa</h2><p>Envie sua solicitação. O administrador analisará seu cadastro e, após a aprovação, seu link exclusivo será liberado.</p><button className="affiliate-primary" disabled={apply.isPending} onClick={()=>apply.mutate({})}>{apply.isPending?"Enviando...":"Quero ser afiliado"}</button>{apply.isError&&<p className="affiliate-error">{apply.error.message}</p>}</section>:
  data.status!=="active"?<section className="affiliate-card affiliate-pending"><Clock3/><h2>{data.status==="pending"?"Solicitação em análise":data.status==="blocked"?"Acesso suspenso":"Solicitação não aprovada"}</h2><p>{data.status==="pending"?"Seu cadastro foi recebido. Assim que for aprovado, seu link e suas métricas aparecerão aqui.":"Entre em contato com o suporte da plataforma para mais informações."}</p></section>:
  <>
   <section className="affiliate-link-card"><div><span>SEU LINK EXCLUSIVO</span><strong>{link}</strong></div><button onClick={()=>void copy()}><Copy size={17}/>{copied?"Copiado":"Copiar link"}</button></section>
   <div className="affiliate-metrics">
    <article><MousePointerClick/><span>Cliques</span><strong>{data.clicks??0}</strong></article>
    <article><Users/><span>Cadastros indicados</span><strong>{data.signups??0}</strong></article>
    <article><Wallet/><span>Depósitos indicados</span><strong>{data.depositors??0}</strong></article>
    <article><CheckCircle2/><span>Comissões geradas</span><strong>{money(data.earned_cents??0)}</strong></article>
   </div>
   <div className="affiliate-columns"><section className="affiliate-card"><span className="affiliate-eyebrow">SEU RESULTADO</span><h2>{money(data.available_cents??0)}</h2><p>Saldo disponível para solicitar pagamento</p><div className="affiliate-total-row"><span>Volume depositado</span><strong>{money(data.deposits_cents??0)}</strong></div><div className="affiliate-total-row"><span>Total já pago</span><strong>{money(data.paid_cents??0)}</strong></div></section>
   <section className="affiliate-card"><span className="affiliate-eyebrow">SOLICITAR PAGAMENTO</span><h2>Receba via Pix</h2><p>Valor mínimo de R$ 10,00. Solicitações são analisadas pelo administrador.</p><form onSubmit={e=>{e.preventDefault();payout.mutate({data:{amount_cents:Math.round(Number(amount.replace(",","."))*100),pix_key_type:keyType as "cpf"|"cnpj"|"email"|"phone"|"random",pix_key:pixKey}});}}><label>Valor em reais<input value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal" placeholder="Ex.: 50,00" required/></label><label>Tipo da chave<select value={keyType} onChange={e=>setKeyType(e.target.value)}><option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option><option value="phone">Telefone</option><option value="random">Aleatória</option></select></label><label>Chave Pix<input value={pixKey} onChange={e=>setPixKey(e.target.value)} required/></label><button className="affiliate-primary" disabled={payout.isPending}>{payout.isPending?"Enviando...":"Solicitar pagamento"}</button>{payout.isError&&<p className="affiliate-error">{payout.error.message}</p>}{payout.isSuccess&&<p className="affiliate-success">Solicitação enviada para análise.</p>}</form></section></div>
   <section className="affiliate-card"><h2>Comissões recentes</h2><div className="affiliate-table-wrap"><table><thead><tr><th>Depositante</th><th>Depósito</th><th>Sua comissão</th><th>Status</th><th>Data</th></tr></thead><tbody>{(data.commissions??[]).map(c=><tr key={c.id}><td>{c.display_name}</td><td>{money(c.deposit_amount_cents)}</td><td>{money(Math.max(0,c.commission_cents-Math.round(c.commission_cents*c.refunded_cents/Math.max(1,c.deposit_amount_cents))) )}</td><td>{c.status==="available"?"Disponível":c.status==="requested"?"Em análise":c.status==="paid"?"Paga":"Cancelada"}</td><td>{new Date(c.created_at).toLocaleDateString("pt-BR")}</td></tr>)}</tbody></table>{!data.commissions?.length&&<p className="affiliate-empty">As comissões aparecerão aqui após os primeiros depósitos confirmados.</p>}</div></section>
   <section className="affiliate-card"><h2>Histórico de pagamentos</h2>{(data.payouts??[]).map(p=><div className="affiliate-total-row" key={p.id}><span>{new Date(p.requested_at).toLocaleDateString("pt-BR")} · {p.status==="requested"?"Em análise":p.status==="paid"?"Pago":"Recusado"}</span><strong>{money(p.amount_cents)}</strong></div>)}{!data.payouts?.length&&<p className="affiliate-empty">Nenhuma solicitação realizada.</p>}</section>
  </>}
 </div></main>;
}
export const Route=createFileRoute("/_authenticated/affiliate")({component:AffiliatePage,head:()=>({meta:[{title:"HEXA NEON — Painel de afiliado"},{name:"robots",content:"noindex,nofollow"}]})});
