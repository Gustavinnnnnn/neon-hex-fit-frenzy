import './hexa-demo-accounts.css';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Activity, Ban, CheckCircle2, Clock3, KeyRound, Plus, ShieldAlert, Trash2, Wallet } from 'lucide-react';
import { createDemoAccount, getDemoAccounts, manageDemoAccount } from '@/lib/demo-account.functions';

type DemoAccount = {
  user_id: string; name: string; email: string; active: boolean; expires_at: string | null;
  created_at: string; credits: number; sessions: number; best_score: number;
  last_played_at: string | null; last_access_at: string | null; history: { score: number; rounds: number; created_at: string; status: string }[];
};
const fmt = (v: string | null) => v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Sem registro';
const count = (v: number) => Number(v ?? 0).toLocaleString('pt-BR');

export default function DemoAccountsArea() {
  const qc = useQueryClient();
  const listFn = useServerFn(getDemoAccounts);
  const createFn = useServerFn(createDemoAccount);
  const actionFn = useServerFn(manageDemoAccount);
  const query = useQuery({ queryKey: ['admin-demo-accounts'], queryFn: () => listFn(), retry: false });
  const [createOpen, setCreateOpen] = useState(false);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-demo-accounts'] });
  const create = useMutation({ mutationFn: createFn, onSuccess: () => { setCreateOpen(false); setNotice('Conta DEMO criada e pronta para login.'); void refresh(); }, onError: e => setNotice(e.message) });
  const action = useMutation({ mutationFn: actionFn, onSuccess: () => { setNotice('Conta DEMO atualizada.'); void refresh(); }, onError: e => setNotice(e.message) });
  const accounts = (query.data ?? []) as DemoAccount[];
  const selected = accounts.find(a => a.user_id === historyId);

  return <section className="admin-card admin-demo-accounts">
    <div className="admin-card-heading"><div><h2>Contas DEMO</h2><p>Crie logins de demonstração e controle créditos virtuais, validade e acesso.</p></div>
      <button type="button" className="admin-primary" aria-expanded={createOpen} disabled={!createOpen && (query.isError || query.isLoading)} onClick={() => { setNotice(''); setCreateOpen(v => !v); }}><Plus size={18}/> {createOpen ? 'Fechar cadastro' : 'Criar conta DEMO'}</button>
    </div>
    <div className="admin-demo-warning"><ShieldAlert size={18}/><span>Estas contas jogam normalmente, mas não podem depositar, sacar ou movimentar Pix. Os créditos são exclusivamente virtuais.</span></div>
    {notice && <p className="admin-notice" role="status">{notice}</p>}
    {query.isLoading && <p>Carregando contas DEMO...</p>}
    {query.isError && <div role="alert"><p>{query.error.message}</p><button className="admin-text-button" disabled={query.isFetching} onClick={() => void query.refetch()}>Tentar carregar contas DEMO novamente</button></div>}
    <div className="admin-table-wrap"><table><thead><tr><th>Conta</th><th>Créditos virtuais</th><th>Partidas</th><th>Validade</th><th>Status</th><th>Gerenciar</th></tr></thead>
      <tbody>{accounts.map(a => <tr key={a.user_id}>
        <td><strong>{a.name}</strong><small className="admin-demo-email">{a.email}</small><small className="admin-demo-email">Criada: {fmt(a.created_at)}</small><small className="admin-demo-email">Último acesso: {fmt(a.last_access_at)}</small></td>
        <td><strong>{count(a.credits)}</strong> cr.</td><td>{count(a.sessions)}<small className="admin-demo-email">Recorde: {count(a.best_score)}</small></td>
        <td>{a.expires_at ? fmt(a.expires_at) : 'Sem expiração'}</td>
        <td><span className={`admin-badge ${a.active && (!a.expires_at || new Date(a.expires_at) > new Date()) ? 'lime' : 'pink'}`}>{a.active && (!a.expires_at || new Date(a.expires_at) > new Date()) ? 'Ativa' : 'Suspensa / expirada'}</span></td>
        <td><div className="admin-demo-actions">
          <button className="admin-text-button" onClick={() => setHistoryId(historyId === a.user_id ? null : a.user_id)}><Activity size={15}/> Histórico</button>
          <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); action.mutate({ data: { action: 'credits', user_id: a.user_id, credits: Number(f.get('credits')) } }); }}><input aria-label={`Créditos de ${a.name}`} name="credits" type="number" min="0" max="10000000" defaultValue={a.credits}/><button className="admin-text-button" disabled={action.isPending}><Wallet size={15}/> Salvar</button></form>
          <button className="admin-text-button" disabled={action.isPending} onClick={() => { const name = window.prompt("Novo nome da conta:", a.name); if (name) action.mutate({ data: { action: "name", user_id: a.user_id, name } }); }}>Editar nome</button>
          <button className="admin-text-button" disabled={action.isPending} onClick={() => { const password = window.prompt('Defina a nova senha (mínimo 10 caracteres):'); if (password) action.mutate({ data: { action: 'password', user_id: a.user_id, password } }); }}><KeyRound size={15}/> Senha</button>
          <button className="admin-text-button" disabled={action.isPending} onClick={() => action.mutate({ data: { action: 'toggle', user_id: a.user_id, active: !a.active } })}>{a.active ? <><Ban size={15}/> Suspender</> : <><CheckCircle2 size={15}/> Ativar</>}</button>
          <button className="admin-danger" disabled={action.isPending} onClick={() => { if (window.confirm(`Excluir definitivamente a conta DEMO ${a.email}?`)) action.mutate({ data: { action: 'delete', user_id: a.user_id } }); }}><Trash2 size={15}/> Excluir</button>
        </div></td>
      </tr>)}</tbody></table>{!accounts.length && !query.isLoading && !query.isError && <div className="admin-empty"><Activity size={26}/><strong>Nenhuma conta DEMO criada</strong><span>Use “Criar conta DEMO” para gerar o primeiro acesso.</span></div>}</div>
    {selected && <div className="admin-card admin-demo-history"><div className="admin-card-heading"><div><h2>Histórico de {selected.name}</h2><p>Últimas partidas registradas · último acesso ao jogo: {fmt(selected.last_played_at)}</p></div><button className="admin-text-button" onClick={() => setHistoryId(null)}>Fechar</button></div>
      {selected.history.length ? <div className="admin-table-wrap"><table><thead><tr><th>Data</th><th>Pontuação</th><th>Rodadas</th><th>Status</th></tr></thead><tbody>{selected.history.map((h,i)=><tr key={i}><td>{fmt(h.created_at)}</td><td>{count(h.score)}</td><td>{count(h.rounds)}</td><td>{h.status}</td></tr>)}</tbody></table></div> : <p>Esta conta ainda não possui partidas.</p>}
    </div>}
    {createOpen && <section className="admin-card admin-demo-create-panel" aria-label="Cadastro de conta DEMO">
      <div className="admin-card-heading"><div><h2>Nova conta DEMO</h2><p>Será criado um login real do Supabase, identificado como demonstração e sem acesso financeiro.</p></div><button type="button" className="admin-text-button" onClick={() => setCreateOpen(false)}>Fechar</button></div>
      <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const raw = String(f.get('expires_at') ?? ''); create.mutate({ data: { name: String(f.get('name')), email: String(f.get('email')), password: String(f.get('password')), credits: Number(f.get('credits')), expires_at: raw ? new Date(raw).toISOString() : null } }); }}>
        <label>Nome de identificação<input name="name" required minLength={2} maxLength={80} placeholder="Ex.: Demonstração Parceiro 01"/></label>
        <label>E-mail de login<input name="email" type="email" required autoComplete="off" placeholder="demo@seudominio.com"/></label>
        <label>Senha inicial<input name="password" type="password" required minLength={10} maxLength={100} autoComplete="new-password"/></label>
        <label>Créditos virtuais iniciais<input name="credits" type="number" min="0" max="10000000" defaultValue="1000" required/></label>
        <label><Clock3 size={15}/> Expiração (opcional)<input name="expires_at" type="datetime-local"/></label>
        <button type="submit" className="admin-primary" disabled={create.isPending}>{create.isPending ? 'Criando conta...' : 'Criar conta DEMO'}</button>
        {create.isError && <p role="alert">{create.error.message}</p>}
      </form>
    </section>}
  </section>;
}
