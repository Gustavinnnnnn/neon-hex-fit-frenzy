alter table public.site_settings
  add column min_deposit_cents integer not null default 100,
  add column max_deposit_cents integer not null default 500000,
  add column min_withdrawal_cents integer not null default 1000,
  add column max_withdrawal_cents integer not null default 500000;

create table public.fin_accounts(
  user_id uuid primary key references public.profiles(id),
  available_cents bigint not null default 0 check(available_cents>=0),
  reserved_cents bigint not null default 0 check(reserved_cents>=0),
  updated_at timestamptz not null default now()
);
grant select on public.fin_accounts to authenticated; grant all on public.fin_accounts to service_role;
alter table public.fin_accounts enable row level security;
create policy fin_accounts_read on public.fin_accounts for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')) or (select public.hexa_permission('users')));

create table public.fin_deposits(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  request_id uuid not null,
  amount_cents integer not null check(amount_cents>=100),
  status text not null default 'creating' check(status in ('creating','pending','paid','expired','failed','refunded')),
  provider text not null default 'nyxpag',
  idempotency_key text not null unique,
  provider_id text unique,
  copy_paste text,
  expires_at timestamptz,
  paid_at timestamptz,
  fee_cents integer,
  net_cents integer,
  refunded_cents integer not null default 0,
  last_error text,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index fin_deposits_user_date on public.fin_deposits(user_id,created_at desc);
create index fin_deposits_status_date on public.fin_deposits(status,created_at desc);
create index fin_deposits_paid_at on public.fin_deposits(paid_at) where paid_at is not null;
grant select on public.fin_deposits to authenticated; grant all on public.fin_deposits to service_role;
alter table public.fin_deposits enable row level security;
create policy fin_deposits_read on public.fin_deposits for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));

create table public.fin_withdrawals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  request_id uuid not null,
  amount_cents integer not null check(amount_cents>0),
  status text not null default 'requested' check(status in ('requested','sending','processing','completed','failed','rejected','cancelled')),
  key_type text not null check(key_type in ('cpf','cnpj','email','phone','random')),
  pix_key text not null check(length(pix_key) between 3 and 140),
  provider text not null default 'nyxpag',
  idempotency_key text not null unique,
  provider_id text unique,
  provider_fee_cents integer,
  end_to_end_id text,
  failure_reason text,
  last_error text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  completed_at timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create unique index fin_withdrawals_one_open on public.fin_withdrawals(user_id) where status in ('requested','sending','processing');
create index fin_withdrawals_user_date on public.fin_withdrawals(user_id,created_at desc);
create index fin_withdrawals_status_date on public.fin_withdrawals(status,created_at desc);
create index fin_withdrawals_completed_at on public.fin_withdrawals(completed_at) where completed_at is not null;
grant select on public.fin_withdrawals to authenticated; grant all on public.fin_withdrawals to service_role;
alter table public.fin_withdrawals enable row level security;
create policy fin_withdrawals_read on public.fin_withdrawals for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));

create table public.fin_withdrawal_events(
  id bigint generated always as identity primary key,
  withdrawal_id uuid not null references public.fin_withdrawals(id),
  user_id uuid not null,
  from_status text,
  to_status text not null,
  actor_id uuid,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index fin_withdrawal_events_wd on public.fin_withdrawal_events(withdrawal_id,created_at);
create index fin_withdrawal_events_user on public.fin_withdrawal_events(user_id);
grant select on public.fin_withdrawal_events to authenticated; grant all on public.fin_withdrawal_events to service_role;
alter table public.fin_withdrawal_events enable row level security;
create policy fin_withdrawal_events_read on public.fin_withdrawal_events for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));

create table public.fin_ledger(
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id),
  entry_type text not null check(entry_type in ('deposit_credit','deposit_refund','withdrawal_reserve','withdrawal_release','withdrawal_settle')),
  available_delta bigint not null,
  reserved_delta bigint not null,
  available_after bigint not null check(available_after>=0),
  reserved_after bigint not null check(reserved_after>=0),
  ref_type text not null check(ref_type in ('deposit','withdrawal')),
  ref_id uuid not null,
  created_at timestamptz not null default now()
);
create unique index fin_ledger_once on public.fin_ledger(ref_type,ref_id,entry_type) where entry_type<>'deposit_refund';
create index fin_ledger_user_date on public.fin_ledger(user_id,created_at desc);
create index fin_ledger_date on public.fin_ledger(created_at desc);
grant select on public.fin_ledger to authenticated; grant select,insert on public.fin_ledger to service_role;
alter table public.fin_ledger enable row level security;
create policy fin_ledger_read on public.fin_ledger for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));
create function public.fin_ledger_immutable() returns trigger language plpgsql set search_path=public as $$ begin raise exception 'O livro-razão financeiro não pode ser alterado'; end $$;
create trigger fin_ledger_no_change before update or delete on public.fin_ledger for each row execute function public.fin_ledger_immutable();
create trigger fin_ledger_no_truncate before truncate on public.fin_ledger for each statement execute function public.fin_ledger_immutable();

create table public.fin_webhook_events(
  event_id text primary key,
  event_type text not null,
  provider_ref text,
  delivery_id text,
  status text not null default 'received' check(status in ('received','processed','ignored','failed')),
  detail text not null default '',
  payload jsonb not null default '{}',
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index fin_webhook_events_date on public.fin_webhook_events(received_at desc);
grant select on public.fin_webhook_events to authenticated; grant all on public.fin_webhook_events to service_role;
alter table public.fin_webhook_events enable row level security;
create policy fin_webhook_events_read on public.fin_webhook_events for select to authenticated using((select public.hexa_permission('payments')));

create table public.fin_audit(
  id bigint generated always as identity primary key,
  actor_id uuid,
  user_id uuid,
  action text not null,
  ref text not null default '',
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index fin_audit_date on public.fin_audit(created_at desc);
create index fin_audit_user on public.fin_audit(user_id,created_at desc);
grant select on public.fin_audit to authenticated; grant select,insert on public.fin_audit to service_role;
alter table public.fin_audit enable row level security;
create policy fin_audit_read on public.fin_audit for select to authenticated using((select public.hexa_permission('security')) or (select public.hexa_permission('finance')));

create table public.fin_reconciliations(
  id uuid primary key default gen_random_uuid(),
  origin text not null check(origin in ('schedule','manual')),
  actor_id uuid,
  status text not null check(status in ('ok','issues','failed','unconfigured')),
  deposits_checked integer not null default 0,
  withdrawals_checked integer not null default 0,
  fixed integer not null default 0,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index fin_reconciliations_date on public.fin_reconciliations(created_at desc);
grant select on public.fin_reconciliations to authenticated; grant all on public.fin_reconciliations to service_role;
alter table public.fin_reconciliations enable row level security;
create policy fin_reconciliations_read on public.fin_reconciliations for select to authenticated using((select public.hexa_permission('payments')));

-- Único caminho que altera saldo: trava a conta, valida e grava no livro-razão na mesma transação.
create function public.fin_move(p_user uuid,p_avail bigint,p_res bigint,p_type text,p_ref_type text,p_ref uuid) returns void language plpgsql security definer set search_path=public as $$
declare v_a bigint; v_r bigint;
begin
  insert into public.fin_accounts(user_id) values(p_user) on conflict(user_id) do nothing;
  select available_cents,reserved_cents into v_a,v_r from public.fin_accounts where user_id=p_user for update;
  if v_a+p_avail<0 or v_r+p_res<0 then raise exception 'Saldo insuficiente'; end if;
  update public.fin_accounts set available_cents=v_a+p_avail,reserved_cents=v_r+p_res,updated_at=now() where user_id=p_user;
  insert into public.fin_ledger(user_id,entry_type,available_delta,reserved_delta,available_after,reserved_after,ref_type,ref_id)
    values(p_user,p_type,p_avail,p_res,v_a+p_avail,v_r+p_res,p_ref_type,p_ref);
end $$;
revoke all on function public.fin_move(uuid,bigint,bigint,text,text,uuid) from public,anon,authenticated;

create function public.fin_create_deposit(p_amount integer,p_request uuid) returns public.fin_deposits language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_row public.fin_deposits; v_min integer; v_max integer; v_id uuid:=gen_random_uuid();
begin
  if v_user is null then raise exception 'Entre na conta'; end if;
  if exists(select 1 from public.account_blocks where user_id=v_user) then raise exception 'Conta bloqueada. Procure o suporte.'; end if;
  if p_request is null or p_amount is null then raise exception 'Valor inválido'; end if;
  select * into v_row from public.fin_deposits where user_id=v_user and request_id=p_request;
  if found then
    if v_row.amount_cents<>p_amount then raise exception 'Solicitação reutilizada com dados diferentes'; end if;
    return v_row;
  end if;
  select min_deposit_cents,max_deposit_cents into v_min,v_max from public.site_settings where id=1;
  if p_amount<v_min or p_amount>v_max then raise exception 'Valor fora do limite de depósito'; end if;
  if (select count(*) from public.fin_deposits where user_id=v_user and status in ('creating','pending') and created_at>now()-interval '30 minutes')>=3 then raise exception 'Muitas cobranças em aberto. Aguarde alguns minutos.'; end if;
  insert into public.fin_deposits(id,user_id,request_id,amount_cents,idempotency_key) values(v_id,v_user,p_request,p_amount,'hexa-dep-'||v_id) returning * into v_row;
  insert into public.fin_audit(actor_id,user_id,action,ref,detail) values(v_user,v_user,'deposit_intent',v_id::text,jsonb_build_object('amount_cents',p_amount));
  return v_row;
end $$;
revoke all on function public.fin_create_deposit(integer,uuid) from public,anon; grant execute on function public.fin_create_deposit(integer,uuid) to authenticated,service_role;

create function public.fin_attach_charge(p_deposit uuid,p_provider_id text,p_copy text,p_expires timestamptz) returns void language plpgsql security definer set search_path=public as $$
begin
  if p_provider_id is null or length(p_provider_id)<3 then raise exception 'Cobrança inválida'; end if;
  update public.fin_deposits set status='pending',provider_id=p_provider_id,copy_paste=p_copy,expires_at=p_expires,last_error=null,updated_at=now() where id=p_deposit and status='creating';
end $$;
revoke all on function public.fin_attach_charge(uuid,text,text,timestamptz) from public,anon,authenticated; grant execute on function public.fin_attach_charge(uuid,text,text,timestamptz) to service_role;

create function public.fin_fail_deposit(p_deposit uuid,p_error text,p_definitive boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  update public.fin_deposits set status=case when p_definitive then 'failed' else status end,last_error=left(p_error,300),updated_at=now() where id=p_deposit and status='creating';
end $$;
revoke all on function public.fin_fail_deposit(uuid,text,boolean) from public,anon,authenticated; grant execute on function public.fin_fail_deposit(uuid,text,boolean) to service_role;

create function public.fin_apply_payment(p_provider_id text,p_status text,p_amount integer,p_fee integer,p_net integer,p_paid_at timestamptz,p_refunded integer,p_source text) returns text language plpgsql security definer set search_path=public as $$
declare v_d public.fin_deposits; v_delta integer; v_avail bigint;
begin
  select * into v_d from public.fin_deposits where provider_id=p_provider_id for update;
  if not found then return 'unknown'; end if;
  update public.fin_deposits set last_checked_at=now() where id=v_d.id;
  if p_status='paid' then
    if v_d.status in ('paid','refunded') then return 'already'; end if;
    if p_amount is distinct from v_d.amount_cents then
      update public.fin_deposits set last_error='Valor pago diferente do solicitado; crédito retido para análise.',updated_at=now() where id=v_d.id;
      insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'deposit_mismatch',v_d.id::text,jsonb_build_object('expected',v_d.amount_cents,'received',p_amount,'source',p_source));
      return 'mismatch';
    end if;
    perform public.fin_move(v_d.user_id,v_d.amount_cents,0,'deposit_credit','deposit',v_d.id);
    update public.fin_deposits set status='paid',paid_at=coalesce(p_paid_at,now()),fee_cents=p_fee,net_cents=p_net,last_error=null,updated_at=now() where id=v_d.id;
    insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'deposit_credited',v_d.id::text,jsonb_build_object('amount_cents',v_d.amount_cents,'source',p_source));
    return 'credited';
  elsif p_status='expired' then
    if v_d.status in ('creating','pending') then
      update public.fin_deposits set status='expired',updated_at=now() where id=v_d.id;
      return 'expired';
    end if;
    return 'noop';
  elsif p_status='refunded' then
    if v_d.status not in ('paid','refunded') then return 'noop'; end if;
    v_delta:=least(coalesce(p_refunded,v_d.amount_cents),v_d.amount_cents)-v_d.refunded_cents;
    if v_delta<=0 then return 'already'; end if;
    insert into public.fin_accounts(user_id) values(v_d.user_id) on conflict(user_id) do nothing;
    select available_cents into v_avail from public.fin_accounts where user_id=v_d.user_id for update;
    if v_avail<v_delta then
      update public.fin_deposits set last_error='Estorno no provedor sem saldo disponível para debitar; exige análise.',updated_at=now() where id=v_d.id;
      insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'refund_review',v_d.id::text,jsonb_build_object('refund_cents',v_delta,'source',p_source));
      return 'refund_review';
    end if;
    perform public.fin_move(v_d.user_id,-v_delta,0,'deposit_refund','deposit',v_d.id);
    update public.fin_deposits set refunded_cents=refunded_cents+v_delta,status=case when refunded_cents+v_delta>=amount_cents then 'refunded' else status end,updated_at=now() where id=v_d.id;
    insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'deposit_refunded',v_d.id::text,jsonb_build_object('refund_cents',v_delta,'source',p_source));
    return 'refunded';
  end if;
  return 'noop';
end $$;
revoke all on function public.fin_apply_payment(text,text,integer,integer,integer,timestamptz,integer,text) from public,anon,authenticated; grant execute on function public.fin_apply_payment(text,text,integer,integer,integer,timestamptz,integer,text) to service_role;

create function public.fin_request_withdrawal(p_amount integer,p_key_type text,p_key text,p_request uuid) returns public.fin_withdrawals language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_row public.fin_withdrawals; v_min integer; v_max integer; v_id uuid:=gen_random_uuid(); v_key text:=trim(coalesce(p_key,''));
begin
  if v_user is null then raise exception 'Entre na conta'; end if;
  if exists(select 1 from public.account_blocks where user_id=v_user) then raise exception 'Conta bloqueada. Procure o suporte.'; end if;
  if p_request is null or p_amount is null or p_key_type not in ('cpf','cnpj','email','phone','random') or length(v_key) not between 3 and 140 then raise exception 'Dados do saque inválidos'; end if;
  insert into public.fin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  perform 1 from public.fin_accounts where user_id=v_user for update;
  select * into v_row from public.fin_withdrawals where user_id=v_user and request_id=p_request;
  if found then
    if v_row.amount_cents<>p_amount or v_row.pix_key<>v_key or v_row.key_type<>p_key_type then raise exception 'Solicitação reutilizada com dados diferentes'; end if;
    return v_row;
  end if;
  select min_withdrawal_cents,max_withdrawal_cents into v_min,v_max from public.site_settings where id=1;
  if p_amount<v_min or p_amount>v_max then raise exception 'Valor fora do limite de saque'; end if;
  if exists(select 1 from public.fin_withdrawals where user_id=v_user and status in ('requested','sending','processing')) then raise exception 'Você já tem um saque em andamento'; end if;
  if (select available_cents from public.fin_accounts where user_id=v_user)<p_amount then raise exception 'Saldo insuficiente'; end if;
  insert into public.fin_withdrawals(id,user_id,request_id,amount_cents,key_type,pix_key,idempotency_key) values(v_id,v_user,p_request,p_amount,p_key_type,v_key,'hexa-saq-'||v_id) returning * into v_row;
  perform public.fin_move(v_user,-p_amount,p_amount,'withdrawal_reserve','withdrawal',v_id);
  insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,actor_id,detail) values(v_id,v_user,null,'requested',v_user,'Solicitado pelo jogador; valor reservado.');
  insert into public.fin_audit(actor_id,user_id,action,ref,detail) values(v_user,v_user,'withdrawal_requested',v_id::text,jsonb_build_object('amount_cents',p_amount));
  return v_row;
end $$;
revoke all on function public.fin_request_withdrawal(integer,text,text,uuid) from public,anon; grant execute on function public.fin_request_withdrawal(integer,text,text,uuid) to authenticated,service_role;

create function public.fin_cancel_withdrawal(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_w public.fin_withdrawals;
begin
  if v_user is null then raise exception 'Entre na conta'; end if;
  select * into v_w from public.fin_withdrawals where id=p_id and user_id=v_user for update;
  if not found or v_w.status<>'requested' then raise exception 'Este saque não pode mais ser cancelado'; end if;
  update public.fin_withdrawals set status='cancelled',updated_at=now() where id=p_id;
  perform public.fin_move(v_user,v_w.amount_cents,-v_w.amount_cents,'withdrawal_release','withdrawal',p_id);
  insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,actor_id,detail) values(p_id,v_user,'requested','cancelled',v_user,'Cancelado pelo jogador; valor devolvido.');
  insert into public.fin_audit(actor_id,user_id,action,ref) values(v_user,v_user,'withdrawal_cancelled',p_id::text);
end $$;
revoke all on function public.fin_cancel_withdrawal(uuid) from public,anon; grant execute on function public.fin_cancel_withdrawal(uuid) to authenticated,service_role;

create function public.fin_review_withdrawal(p_id uuid,p_approve boolean,p_reason text) returns public.fin_withdrawals language plpgsql security definer set search_path=public as $$
declare v_actor uuid:=auth.uid(); v_w public.fin_withdrawals;
begin
  if v_actor is null or not public.hexa_permission('finance') then raise exception 'Sem permissão'; end if;
  select * into v_w from public.fin_withdrawals where id=p_id for update;
  if not found then raise exception 'Saque não encontrado'; end if;
  if v_w.status<>'requested' then raise exception 'Este saque já foi analisado'; end if;
  if v_w.user_id=v_actor then raise exception 'Você não pode analisar o próprio saque'; end if;
  if p_approve then
    if exists(select 1 from public.account_blocks where user_id=v_w.user_id) then raise exception 'Conta bloqueada: recuse ou desbloqueie antes de aprovar'; end if;
    update public.fin_withdrawals set status='sending',reviewed_by=v_actor,reviewed_at=now(),last_error=null,updated_at=now() where id=p_id returning * into v_w;
    insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,actor_id,detail) values(p_id,v_w.user_id,'requested','sending',v_actor,'Aprovado; envio ao provedor iniciado.');
  else
    if length(trim(coalesce(p_reason,''))) not between 5 and 300 then raise exception 'Informe o motivo da recusa'; end if;
    update public.fin_withdrawals set status='rejected',reviewed_by=v_actor,reviewed_at=now(),failure_reason=trim(p_reason),updated_at=now() where id=p_id returning * into v_w;
    perform public.fin_move(v_w.user_id,v_w.amount_cents,-v_w.amount_cents,'withdrawal_release','withdrawal',p_id);
    insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,actor_id,detail) values(p_id,v_w.user_id,'requested','rejected',v_actor,'Recusado pela equipe; valor devolvido.');
  end if;
  insert into public.fin_audit(actor_id,user_id,action,ref,detail) values(v_actor,v_w.user_id,case when p_approve then 'withdrawal_approved' else 'withdrawal_rejected' end,p_id::text,jsonb_build_object('amount_cents',v_w.amount_cents));
  insert into public.admin_audit(actor_id,action,target) values(v_actor,case when p_approve then 'withdrawal_approved' else 'withdrawal_rejected' end,p_id::text);
  return v_w;
end $$;
revoke all on function public.fin_review_withdrawal(uuid,boolean,text) from public,anon; grant execute on function public.fin_review_withdrawal(uuid,boolean,text) to authenticated,service_role;

-- Resultado vindo do provedor (resposta da API, webhook ou conciliação). Idempotente.
create function public.fin_withdrawal_result(p_id uuid,p_provider_id text,p_status text,p_fee integer,p_e2e text,p_reason text,p_source text) returns text language plpgsql security definer set search_path=public as $$
declare v_w public.fin_withdrawals;
begin
  if p_id is not null then select * into v_w from public.fin_withdrawals where id=p_id for update;
  else select * into v_w from public.fin_withdrawals where provider_id=p_provider_id for update; end if;
  if not found then return 'unknown'; end if;
  update public.fin_withdrawals set last_checked_at=now() where id=v_w.id;
  if v_w.status in ('completed','failed','rejected','cancelled') then return 'already'; end if;
  if v_w.status='requested' then return 'noop'; end if;
  if p_status='processing' then
    if v_w.status='sending' then
      update public.fin_withdrawals set status='processing',provider_id=coalesce(provider_id,p_provider_id),provider_fee_cents=coalesce(p_fee,provider_fee_cents),last_error=null,updated_at=now() where id=v_w.id;
      insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,detail) values(v_w.id,v_w.user_id,'sending','processing','Aceito pelo provedor ('||p_source||').');
      return 'processing';
    end if;
    return 'noop';
  elsif p_status='completed' then
    update public.fin_withdrawals set status='completed',provider_id=coalesce(provider_id,p_provider_id),provider_fee_cents=coalesce(p_fee,provider_fee_cents),end_to_end_id=p_e2e,completed_at=now(),last_error=null,updated_at=now() where id=v_w.id;
    perform public.fin_move(v_w.user_id,0,-v_w.amount_cents,'withdrawal_settle','withdrawal',v_w.id);
    insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,detail) values(v_w.id,v_w.user_id,v_w.status,'completed','Pix concluído ('||p_source||').');
    insert into public.fin_audit(user_id,action,ref,detail) values(v_w.user_id,'withdrawal_completed',v_w.id::text,jsonb_build_object('amount_cents',v_w.amount_cents,'source',p_source));
    return 'completed';
  elsif p_status in ('failed','rejected') then
    update public.fin_withdrawals set status='failed',provider_id=coalesce(provider_id,p_provider_id),failure_reason=left(coalesce(p_reason,'Não realizado pelo provedor.'),300),updated_at=now() where id=v_w.id;
    perform public.fin_move(v_w.user_id,v_w.amount_cents,-v_w.amount_cents,'withdrawal_release','withdrawal',v_w.id);
    insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,detail) values(v_w.id,v_w.user_id,v_w.status,'failed','Falha definitiva; valor devolvido ('||p_source||').');
    insert into public.fin_audit(user_id,action,ref,detail) values(v_w.user_id,'withdrawal_failed',v_w.id::text,jsonb_build_object('amount_cents',v_w.amount_cents,'source',p_source));
    return 'failed';
  end if;
  return 'noop';
end $$;
revoke all on function public.fin_withdrawal_result(uuid,text,text,integer,text,text,text) from public,anon,authenticated; grant execute on function public.fin_withdrawal_result(uuid,text,text,integer,text,text,text) to service_role;

-- Envio não aconteceu por configuração (chave, IP, permissão): volta para a fila mantendo a reserva.
create function public.fin_withdrawal_requeue(p_id uuid,p_error text) returns void language plpgsql security definer set search_path=public as $$
declare v_w public.fin_withdrawals;
begin
  select * into v_w from public.fin_withdrawals where id=p_id for update;
  if not found or v_w.status<>'sending' then return; end if;
  update public.fin_withdrawals set status='requested',last_error=left(p_error,300),updated_at=now() where id=p_id;
  insert into public.fin_withdrawal_events(withdrawal_id,user_id,from_status,to_status,detail) values(p_id,v_w.user_id,'sending','requested','Envio não realizado: '||left(p_error,200));
end $$;
revoke all on function public.fin_withdrawal_requeue(uuid,text) from public,anon,authenticated; grant execute on function public.fin_withdrawal_requeue(uuid,text) to service_role;

create function public.fin_record_webhook(p_event_id text,p_type text,p_ref text,p_delivery text,p_payload jsonb) returns boolean language plpgsql security definer set search_path=public as $$
declare v_status text;
begin
  insert into public.fin_webhook_events(event_id,event_type,provider_ref,delivery_id,payload) values(p_event_id,p_type,p_ref,p_delivery,coalesce(p_payload,'{}')) on conflict(event_id) do nothing;
  if found then return true; end if;
  select status into v_status from public.fin_webhook_events where event_id=p_event_id for update;
  if v_status in ('received','failed') then
    update public.fin_webhook_events set delivery_id=p_delivery where event_id=p_event_id;
    return true;
  end if;
  return false;
end $$;
revoke all on function public.fin_record_webhook(text,text,text,text,jsonb) from public,anon,authenticated; grant execute on function public.fin_record_webhook(text,text,text,text,jsonb) to service_role;

create function public.fin_update_limits(p_min_dep integer,p_max_dep integer,p_min_wd integer,p_max_wd integer) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not public.hexa_permission('settings') then raise exception 'Sem permissão'; end if;
  if p_min_dep<100 or p_max_dep<p_min_dep or p_max_dep>10000000 or p_min_wd<100 or p_max_wd<p_min_wd or p_max_wd>10000000 then raise exception 'Limites inválidos'; end if;
  update public.site_settings set min_deposit_cents=p_min_dep,max_deposit_cents=p_max_dep,min_withdrawal_cents=p_min_wd,max_withdrawal_cents=p_max_wd,updated_at=now() where id=1;
  insert into public.admin_audit(actor_id,action,target) values(auth.uid(),'limits','site');
  insert into public.fin_audit(actor_id,action,ref,detail) values(auth.uid(),'limits_changed','site',jsonb_build_object('min_deposit',p_min_dep,'max_deposit',p_max_dep,'min_withdrawal',p_min_wd,'max_withdrawal',p_max_wd));
end $$;
revoke all on function public.fin_update_limits(integer,integer,integer,integer) from public,anon; grant execute on function public.fin_update_limits(integer,integer,integer,integer) to authenticated,service_role;

create function public.fin_period_totals(p_from timestamptz,p_to timestamptz) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'deposits_cents',(select coalesce(sum(amount_cents-refunded_cents),0) from public.fin_deposits where status in ('paid','refunded') and paid_at>=p_from and paid_at<p_to),
    'deposits_count',(select count(*) from public.fin_deposits where status in ('paid','refunded') and paid_at>=p_from and paid_at<p_to),
    'withdrawals_cents',(select coalesce(sum(amount_cents),0) from public.fin_withdrawals where status='completed' and completed_at>=p_from and completed_at<p_to),
    'withdrawals_count',(select count(*) from public.fin_withdrawals where status='completed' and completed_at>=p_from and completed_at<p_to),
    'fees_cents',(select coalesce(sum(fee_cents),0) from public.fin_deposits where status in ('paid','refunded') and paid_at>=p_from and paid_at<p_to)+(select coalesce(sum(provider_fee_cents),0) from public.fin_withdrawals where status='completed' and completed_at>=p_from and completed_at<p_to),
    'charges_created',(select count(*) from public.fin_deposits where created_at>=p_from and created_at<p_to),
    'declined_deposits',(select count(*) from public.fin_deposits where status in ('expired','failed') and created_at>=p_from and created_at<p_to),
    'declined_withdrawals',(select count(*) from public.fin_withdrawals where status in ('failed','rejected') and updated_at>=p_from and updated_at<p_to),
    'new_users',(select count(*) from public.profiles where created_at>=p_from and created_at<p_to),
    'new_depositors',(select count(*) from public.profiles p where p.created_at>=p_from and p.created_at<p_to and exists(select 1 from public.fin_deposits f where f.user_id=p.id and f.status in ('paid','refunded'))),
    'depositors',(select count(distinct user_id) from public.fin_deposits where status in ('paid','refunded') and paid_at>=p_from and paid_at<p_to),
    'active_users',(select count(*) from (select user_id from public.game_sessions where created_at>=p_from and created_at<p_to union select user_id from public.fin_deposits where created_at>=p_from and created_at<p_to union select user_id from public.fin_withdrawals where created_at>=p_from and created_at<p_to) a),
    'sessions',(select count(*) from public.game_sessions where mode='game' and created_at>=p_from and created_at<p_to)
  )
$$;
revoke all on function public.fin_period_totals(timestamptz,timestamptz) from public,anon,authenticated;

create function public.fin_admin_report(section text,days integer default 30,bucket text default 'day',status_filter text default '',search_text text default '',page_number integer default 0) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_days integer:=least(greatest(coalesce(days,30),1),365); v_start timestamptz; v_bucket text:=case when bucket in ('day','week','month') then bucket else 'day' end;
  v_tz constant text:='America/Sao_Paulo'; v_off integer:=greatest(coalesce(page_number,0),0)*25; v_q text:=coalesce(search_text,''); v_f text:=coalesce(status_filter,''); result jsonb;
begin
  v_start:=now()-make_interval(days=>v_days);
  if auth.uid() is null then raise exception 'Sem permissão'; end if;
  if section='dashboard' then
    if not public.hexa_permission('dashboard') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'current',public.fin_period_totals(v_start,now()),
      'previous',public.fin_period_totals(v_start-make_interval(days=>v_days),v_start),
      'users',(select count(*) from public.profiles),
      'custody_available',(select coalesce(sum(available_cents),0) from public.fin_accounts),
      'custody_reserved',(select coalesce(sum(reserved_cents),0) from public.fin_accounts),
      'pending_withdrawals',(select count(*) from public.fin_withdrawals where status in ('requested','sending','processing')),
      'pending_withdrawals_cents',(select coalesce(sum(amount_cents),0) from public.fin_withdrawals where status in ('requested','sending','processing')),
      'series',coalesce((select jsonb_agg(row_to_json(s) order by s.date) from (
        select to_char(g,'YYYY-MM-DD') as date,
          (select coalesce(sum(amount_cents-refunded_cents),0) from public.fin_deposits where status in ('paid','refunded') and paid_at>=v_start and date_trunc(v_bucket,paid_at at time zone v_tz)=g) as deposits,
          (select coalesce(sum(amount_cents),0) from public.fin_withdrawals where status='completed' and completed_at>=v_start and date_trunc(v_bucket,completed_at at time zone v_tz)=g) as withdrawals,
          (select count(*) from public.profiles where created_at>=v_start and date_trunc(v_bucket,created_at at time zone v_tz)=g) as new_users,
          (select count(*) from public.game_sessions where mode='game' and created_at>=v_start and date_trunc(v_bucket,created_at at time zone v_tz)=g) as sessions
        from generate_series(date_trunc(v_bucket,v_start at time zone v_tz),date_trunc(v_bucket,now() at time zone v_tz),('1 '||v_bucket)::interval) g) s),'[]'::jsonb)
    ) into result;
  elsif section='finance' then
    if not public.hexa_permission('finance') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'queue',(select count(*) from public.fin_withdrawals where status='requested'),
      'queue_cents',(select coalesce(sum(amount_cents),0) from public.fin_withdrawals where status='requested'),
      'in_flight',(select count(*) from public.fin_withdrawals where status in ('sending','processing')),
      'custody_available',(select coalesce(sum(available_cents),0) from public.fin_accounts),
      'custody_reserved',(select coalesce(sum(reserved_cents),0) from public.fin_accounts),
      'withdrawals_total',(select count(*) from public.fin_withdrawals w join public.profiles p on p.id=w.user_id where (v_f='' or w.status=v_f) and p.display_name ilike '%'||v_q||'%'),
      'withdrawals',coalesce((select jsonb_agg(row_to_json(t)) from (select w.id,w.user_id,w.amount_cents,w.status,w.key_type,w.pix_key,w.provider_id,w.provider_fee_cents,w.failure_reason,w.last_error,w.created_at,w.updated_at,w.completed_at,p.display_name from public.fin_withdrawals w join public.profiles p on p.id=w.user_id where (v_f='' or w.status=v_f) and p.display_name ilike '%'||v_q||'%' order by (w.status='requested') desc,w.created_at desc limit 25 offset v_off) t),'[]'::jsonb),
      'deposits_total',(select count(*) from public.fin_deposits f join public.profiles p on p.id=f.user_id where (v_f='' or f.status=v_f) and p.display_name ilike '%'||v_q||'%'),
      'deposits',coalesce((select jsonb_agg(row_to_json(t)) from (select f.id,f.user_id,f.amount_cents,f.status,f.provider_id,f.fee_cents,f.refunded_cents,f.last_error,f.created_at,f.paid_at,f.expires_at,p.display_name from public.fin_deposits f join public.profiles p on p.id=f.user_id where (v_f='' or f.status=v_f) and p.display_name ilike '%'||v_q||'%' order by f.created_at desc limit 25 offset v_off) t),'[]'::jsonb),
      'ledger_total',(select count(*) from public.fin_ledger l join public.profiles p on p.id=l.user_id where (v_f='' or l.entry_type=v_f) and p.display_name ilike '%'||v_q||'%'),
      'ledger',coalesce((select jsonb_agg(row_to_json(t)) from (select l.id,l.user_id,l.entry_type,l.available_delta,l.reserved_delta,l.available_after,l.reserved_after,l.ref_type,l.ref_id,l.created_at,p.display_name from public.fin_ledger l join public.profiles p on p.id=l.user_id where (v_f='' or l.entry_type=v_f) and p.display_name ilike '%'||v_q||'%' order by l.id desc limit 25 offset v_off) t),'[]'::jsonb)
    ) into result;
  elsif section='payments' then
    if not public.hexa_permission('payments') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'events_total',(select count(*) from public.fin_webhook_events where v_f='' or status=v_f),
      'events',coalesce((select jsonb_agg(row_to_json(t)) from (select event_id,event_type,provider_ref,status,detail,received_at,processed_at from public.fin_webhook_events where v_f='' or status=v_f order by received_at desc limit 25 offset v_off) t),'[]'::jsonb),
      'last_event_at',(select max(received_at) from public.fin_webhook_events),
      'events_24h',(select count(*) from public.fin_webhook_events where received_at>now()-interval '1 day'),
      'failed_24h',(select count(*) from public.fin_webhook_events where status='failed' and received_at>now()-interval '1 day'),
      'reconciliations',coalesce((select jsonb_agg(row_to_json(t)) from (select id,origin,status,deposits_checked,withdrawals_checked,fixed,detail,created_at from public.fin_reconciliations order by created_at desc limit 15) t),'[]'::jsonb),
      'open_deposits',(select count(*) from public.fin_deposits where status in ('creating','pending')),
      'open_withdrawals',(select count(*) from public.fin_withdrawals where status in ('sending','processing'))
    ) into result;
  elsif section='users' then
    if not public.hexa_permission('users') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'total',(select count(*) from public.profiles p where p.display_name ilike '%'||v_q||'%'
        and (v_f<>'depositors' or exists(select 1 from public.fin_deposits f where f.user_id=p.id and f.status in ('paid','refunded')))
        and (v_f<>'blocked' or exists(select 1 from public.account_blocks b where b.user_id=p.id))),
      'rows',coalesce((select jsonb_agg(row_to_json(t)) from (
        select p.id,p.display_name,p.created_at,coalesce(w.credits,0) as credits,
          coalesce(a.available_cents,0) as available_cents,coalesce(a.reserved_cents,0) as reserved_cents,
          (select coalesce(sum(amount_cents-refunded_cents),0) from public.fin_deposits where user_id=p.id and status in ('paid','refunded')) as paid_deposits_cents,
          (select count(*) from public.fin_deposits where user_id=p.id and status in ('paid','refunded')) as paid_deposits,
          (select coalesce(sum(amount_cents),0) from public.fin_withdrawals where user_id=p.id and status='completed') as completed_withdrawals_cents,
          (select count(*) from public.game_sessions where user_id=p.id and mode='game') as sessions,
          (select coalesce(sum(rounds),0) from public.game_sessions where user_id=p.id and mode='game') as rounds,
          (select coalesce(max(score),0) from public.game_sessions where user_id=p.id and mode='game') as best,
          (select count(*) from public.referrals where referrer_id=p.id) as referred,
          exists(select 1 from public.account_blocks where user_id=p.id) as blocked
        from public.profiles p left join public.demo_wallets w on w.user_id=p.id left join public.fin_accounts a on a.user_id=p.id
        where p.display_name ilike '%'||v_q||'%'
          and (v_f<>'depositors' or exists(select 1 from public.fin_deposits f where f.user_id=p.id and f.status in ('paid','refunded')))
          and (v_f<>'blocked' or exists(select 1 from public.account_blocks b where b.user_id=p.id))
        order by p.created_at desc limit 25 offset v_off) t),'[]'::jsonb)
    ) into result;
  elsif section='referrals' then
    if not public.hexa_permission('referrals') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'total',(select count(*) from public.referrals r join public.profiles a on a.id=r.referrer_id join public.profiles b on b.id=r.referred_id where a.display_name ilike '%'||v_q||'%' or b.display_name ilike '%'||v_q||'%'),
      'with_deposit',(select count(*) from public.referrals r where exists(select 1 from public.fin_deposits f where f.user_id=r.referred_id and f.status in ('paid','refunded'))),
      'rows',coalesce((select jsonb_agg(row_to_json(t)) from (
        select r.referred_id,r.referrer_id,r.created_at,a.display_name as referrer_name,b.display_name as referred_name,
          (select count(*) from public.game_sessions where user_id=r.referred_id and mode='game') as sessions,
          (select coalesce(sum(amount_cents-refunded_cents),0) from public.fin_deposits where user_id=r.referred_id and status in ('paid','refunded')) as paid_deposits_cents
        from public.referrals r join public.profiles a on a.id=r.referrer_id join public.profiles b on b.id=r.referred_id
        where a.display_name ilike '%'||v_q||'%' or b.display_name ilike '%'||v_q||'%'
        order by r.created_at desc limit 25 offset v_off) t),'[]'::jsonb)
    ) into result;
  elsif section='security' then
    if not public.hexa_permission('security') then raise exception 'Sem permissão'; end if;
    select jsonb_build_object(
      'audit_total',(select count(*) from public.fin_audit where v_f='' or action=v_f),
      'audit',coalesce((select jsonb_agg(row_to_json(t)) from (select f.id,f.action,f.ref,f.detail,f.created_at,a.display_name as actor_name,u.display_name as user_name from public.fin_audit f left join public.profiles a on a.id=f.actor_id left join public.profiles u on u.id=f.user_id where v_f='' or f.action=v_f order by f.id desc limit 25 offset v_off) t),'[]'::jsonb),
      'alerts',(select count(*) from public.fin_audit where action in ('deposit_mismatch','refund_review') and created_at>now()-interval '30 days')
    ) into result;
  else raise exception 'Área inválida'; end if;
  return result;
end $$;
revoke all on function public.fin_admin_report(text,integer,text,text,text,integer) from public,anon; grant execute on function public.fin_admin_report(text,integer,text,text,text,integer) to authenticated,service_role;