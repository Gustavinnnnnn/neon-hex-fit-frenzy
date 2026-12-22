import {useState} from 'react';
import {useMutation,useSuspenseQuery,queryOptions,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {getMyTickets,createSupportTicket} from '@/lib/platform.functions';
export default function HexaSupport({userId}:{userId:string}){
 const {data}=useSuspenseQuery(queryOptions({queryKey:['my-tickets',userId],queryFn:()=>getMyTickets()}));
 const qc=useQueryClient();const fn=useServerFn(createSupportTicket);const [note,setNote]=useState('');
 const save=useMutation({mutationFn:fn,onSuccess:()=>{setNote('Mensagem enviada. A resposta aparecerá aqui.');void qc.invalidateQueries({queryKey:['my-tickets',userId]});},onError:()=>setNote('Não foi possível enviar. Tente novamente.')});
 return <div className="player-support"><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save.mutate({data:{subject:String(f.get('subject')),message:String(f.get('message'))}});}}><label>Assunto<input name="subject" required minLength={3} maxLength={120}/></label><label>Sua mensagem<textarea name="message" required minLength={10} maxLength={4000}/></label><button className="play-button" disabled={save.isPending}>ENVIAR MENSAGEM</button></form>{note&&<p role="status">{note}</p>}<div className="player-tickets">{data.map(t=><article key={t.id}><strong>{t.subject}</strong><span>{t.status==='open'?'Aguardando resposta':'Respondido'}</span><p>{t.reply||t.message}</p></article>)}{!data.length&&<p>Nenhum chamado enviado ainda.</p>}</div></div>;
}
