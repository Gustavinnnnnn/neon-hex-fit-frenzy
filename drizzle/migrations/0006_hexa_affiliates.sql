-- Affiliate program: 60% of each confirmed Pix deposit, in cents.
create table public.affiliate_accounts(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 code text not null unique,
 status text not null default 'pending' check(status in ('pending','active','rejected','blocked')),
 commission_bps integer not null default 6000 check(commission_bps between 0 and 10000),
 pix_key text,
 pix_key_type text check(pix_key_type in ('cpf','cnpj','email','phone','random')),
 created_at timestamptz not null default now(),
 approved_at timestamptz,
 approved_by uuid references auth.users(id),
 updated_at timestamptz not null default now()
);
create table public.affiliate_clicks(
 id bigint generated always as identity primary key,
 affiliate_id uuid not null references public.affiliate_accounts(user_id) on delete cascade,
 clicked_at timestamptz not null default now()
);
create index affiliate_clicks_owner_date on public.affiliate_clicks(affiliate_id,clicked_at desc);
create table public.affiliate_commissions(
 id uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references public.affiliate_accounts(user_id),
 referred_user_id uuid not null references public.profiles(id),
 deposit_id uuid not null unique references public.fin_deposits(id),
 deposit_amount_cents integer not null check(deposit_amount_cents>0),
 commission_bps integer not null check(commission_bps between 0 and 10000),
 commission_cents integer not null check(commission_cents>=0),
 refunded_cents integer not null default 0 check(refunded_cents>=0),
 status text not null default 'available' check(status in ('available','requested','paid','cancelled')),
 created_at timestamptz not null default now(),
 paid_at timestamptz
);
create index affiliate_commissions_owner_date on public.affiliate_commissions(affiliate_id,created_at desc);
create table public.affiliate_payout_requests(
 id uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references public.affiliate_accounts(user_id),
 amount_cents integer not null check(amount_cents>0),
 pix_key text not null,
 pix_key_type text not null check(pix_key_type in ('cpf','cnpj','email','phone','random')),
 status text not null default 'requested' check(status in ('requested','paid','rejected')),
 requested_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 note text not null default ''
);
create unique index affiliate_one_open_payout on public.affiliate_payout_requests(affiliate_id) where status='requested';
alter table public.affiliate_accounts enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.affiliate_commissions enable row level security;
alter table public.affiliate_payout_requests enable row level security;
grant select on public.affiliate_accounts,public.affiliate_commissions,public.affiliate_payout_requests to authenticated;
grant select on public.affiliate_clicks to authenticated;
grant all on public.affiliate_accounts,public.affiliate_clicks,public.affiliate_commissions,public.affiliate_payout_requests to service_role;
create policy affiliate_account_read on public.affiliate_accounts for select to authenticated using(user_id=auth.uid() or public.hexa_permission('referrals'));
create policy affiliate_clicks_read on public.affiliate_clicks for select to authenticated using(affiliate_id=auth.uid() or public.hexa_permission('referrals'));
create policy affiliate_commissions_read on public.affiliate_commissions for select to authenticated using(affiliate_id=auth.uid() or public.hexa_permission('referrals'));
create policy affiliate_payouts_read on public.affiliate_payout_requests for select to authenticated using(affiliate_id=auth.uid() or public.hexa_permission('referrals'));

create or replace function public.hexa_register_affiliate_click(p_code text) returns void
language plpgsql security definer set search_path=public as $$
declare v_owner uuid;
begin
 select user_id into v_owner from public.affiliate_accounts where code=upper(trim(p_code)) and status='active';
 if v_owner is not null then insert into public.affiliate_clicks(affiliate_id) values(v_owner); end if;
end $$;
revoke all on function public.hexa_register_affiliate_click(text) from public,anon,authenticated;
grant execute on function public.hexa_register_affiliate_click(text) to service_role;

create or replace function public.hexa_claim_affiliate(p_code text) returns void
language plpgsql security definer set search_path=public as $$
declare v_owner uuid; v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Entre na conta'; end if;
 select user_id into v_owner from public.affiliate_accounts where code=upper(trim(p_code)) and status='active';
 if v_owner is null or v_owner=v_user then return; end if;
 if exists(select 1 from public.affiliate_accounts where user_id=v_user) then return; end if;
 if exists(select 1 from public.profiles where id=v_user and created_at>now()-interval '1 day') then
  insert into public.referrals(referred_id,referrer_id) values(v_user,v_owner) on conflict(referred_id) do nothing;
 end if;
end $$;
revoke all on function public.hexa_claim_affiliate(text) from public,anon;
grant execute on function public.hexa_claim_affiliate(text) to authenticated;

create or replace function public.hexa_affiliate_apply() returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_code text;
begin
 if v_user is null then raise exception 'Entre na conta'; end if;
 if public.hexa_is_demo(v_user) or exists(select 1 from public.account_blocks where user_id=v_user) then raise exception 'Esta conta não pode participar do programa de afiliados'; end if;
 if exists(select 1 from public.affiliate_accounts where user_id=v_user) then raise exception 'Você já enviou uma solicitação.'; end if;
 v_code:=upper(substr(encode(gen_random_bytes(8),'hex'),1,10));
 insert into public.affiliate_accounts(user_id,code,status) values(v_user,v_code,'pending');
 return jsonb_build_object('status','pending','code',v_code);
end $$;
revoke all on function public.hexa_affiliate_apply() from public,anon;
grant execute on function public.hexa_affiliate_apply() to authenticated;

create or replace function public.hexa_affiliate_dashboard() returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_a public.affiliate_accounts; v_result jsonb;
begin
 if v_user is null then raise exception 'Entre na conta'; end if;
 select * into v_a from public.affiliate_accounts where user_id=v_user;
 if not found then return jsonb_build_object('applied',false); end if;
 select jsonb_build_object(
  'applied',true,'status',v_a.status,'code',v_a.code,'commission_bps',v_a.commission_bps,
  'clicks',(select count(*) from public.affiliate_clicks where affiliate_id=v_user),
  'signups',(select count(*) from public.referrals where referrer_id=v_user),
  'depositors',(select count(distinct referred_user_id) from public.affiliate_commissions where affiliate_id=v_user),
  'deposits_cents',(select coalesce(sum(deposit_amount_cents),0) from public.affiliate_commissions where affiliate_id=v_user),
  'earned_cents',(select coalesce(sum(greatest(commission_cents - (round(commission_cents*refunded_cents::numeric/nullif(deposit_amount_cents,0))::integer),0)),0) from public.affiliate_commissions where affiliate_id=v_user and status<>'cancelled'),
  'available_cents',(select coalesce(sum(greatest(commission_cents - (round(commission_cents*refunded_cents::numeric/nullif(deposit_amount_cents,0))::integer),0)),0) from public.affiliate_commissions where affiliate_id=v_user and status='available'),
  'paid_cents',(select coalesce(sum(greatest(commission_cents-round(commission_cents*refunded_cents::numeric/nullif(deposit_amount_cents,0))::integer,0)),0) from public.affiliate_commissions where affiliate_id=v_user and status='paid'),
  'commissions',coalesce((select jsonb_agg(row_to_json(t) order by t.created_at desc) from (select c.id,c.deposit_amount_cents,c.commission_cents,c.refunded_cents,c.status,c.created_at,p.display_name from public.affiliate_commissions c join public.profiles p on p.id=c.referred_user_id where c.affiliate_id=v_user order by c.created_at desc limit 50)t),'[]'::jsonb),
  'payouts',coalesce((select jsonb_agg(row_to_json(t) order by t.requested_at desc) from (select id,amount_cents,status,requested_at,reviewed_at,note from public.affiliate_payout_requests where affiliate_id=v_user order by requested_at desc limit 30)t),'[]'::jsonb)
 ) into v_result;
 return v_result;
end $$;
revoke all on function public.hexa_affiliate_dashboard() from public,anon;
grant execute on function public.hexa_affiliate_dashboard() to authenticated;

create or replace function public.hexa_affiliate_request_payout(p_amount integer,p_key_type text,p_key text) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_available bigint; v_id uuid;
begin
 if v_user is null then raise exception 'Entre na conta'; end if;
 if not exists(select 1 from public.affiliate_accounts where user_id=v_user and status='active') then raise exception 'Conta de afiliado não está ativa'; end if;
 if p_amount is null or p_amount<1000 or p_key_type not in ('cpf','cnpj','email','phone','random') or length(trim(coalesce(p_key,''))) not between 3 and 140 then raise exception 'Dados de saque inválidos'; end if;
 select coalesce(sum(greatest(commission_cents - (round(commission_cents*refunded_cents::numeric/nullif(deposit_amount_cents,0))::integer),0)),0) into v_available from public.affiliate_commissions where affiliate_id=v_user and status='available';
 if v_available<p_amount then raise exception 'Saldo de comissão insuficiente'; end if;
 if v_available<>p_amount then raise exception 'Solicite o saldo total disponível em uma única solicitação'; end if;
 if exists(select 1 from public.affiliate_payout_requests where affiliate_id=v_user and status='requested') then raise exception 'Você já possui um pagamento em análise'; end if;
 update public.affiliate_commissions set status='requested' where affiliate_id=v_user and status='available';
 insert into public.affiliate_payout_requests(affiliate_id,amount_cents,pix_key,pix_key_type) values(v_user,p_amount,trim(p_key),p_key_type) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.hexa_affiliate_request_payout(integer,text,text) from public,anon;
grant execute on function public.hexa_affiliate_request_payout(integer,text,text) to authenticated;

create or replace function public.hexa_admin_affiliates(p_action text,p_user uuid default null,p_rate integer default null,p_note text default '') returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_row jsonb;
begin
 if not public.hexa_permission('referrals') then raise exception 'Sem permissão'; end if;
 if p_action='list' then
  select jsonb_build_object('rows',coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc),'[]'::jsonb),'payouts',coalesce((select jsonb_agg(row_to_json(p) order by p.requested_at desc) from (select q.id,q.affiliate_id,q.amount_cents,q.pix_key,q.pix_key_type,q.status,q.requested_at,q.note,pr.display_name from public.affiliate_payout_requests q join public.profiles pr on pr.id=q.affiliate_id order by q.requested_at desc limit 100)p),'[]'::jsonb)) into v_row from (
   select a.user_id,a.code,a.status,a.commission_bps,a.created_at,a.approved_at,p.display_name,u.email,
    (select count(*) from public.affiliate_clicks c where c.affiliate_id=a.user_id) clicks,
    (select count(*) from public.referrals r where r.referrer_id=a.user_id) signups,
    (select count(*) from public.affiliate_commissions c where c.affiliate_id=a.user_id) deposits,
    (select coalesce(sum(c.deposit_amount_cents),0) from public.affiliate_commissions c where c.affiliate_id=a.user_id) deposits_cents,
    (select coalesce(sum(greatest(c.commission_cents-round(c.commission_cents*c.refunded_cents::numeric/nullif(c.deposit_amount_cents,0))::integer,0)),0) from public.affiliate_commissions c where c.affiliate_id=a.user_id) earned_cents
   from public.affiliate_accounts a join public.profiles p on p.id=a.user_id join auth.users u on u.id=a.user_id
  ) t;
  return v_row;
 elsif p_action='approve' then
  if public.hexa_is_demo(p_user) or exists(select 1 from public.account_blocks where user_id=p_user) then raise exception 'Esta conta não pode ser aprovada como afiliada'; end if;
  update public.affiliate_accounts set status='active',approved_at=now(),approved_by=auth.uid(),updated_at=now() where user_id=p_user;
 elsif p_action='reject' then
  update public.affiliate_accounts set status='rejected',updated_at=now() where user_id=p_user;
 elsif p_action='block' then
  update public.affiliate_accounts set status='blocked',updated_at=now() where user_id=p_user;
 elsif p_action='rate' then
  if p_rate is null or p_rate<0 or p_rate>10000 then raise exception 'Percentual inválido'; end if;
  update public.affiliate_accounts set commission_bps=p_rate,updated_at=now() where user_id=p_user;
 elsif p_action='paid' then
  update public.affiliate_payout_requests set status='paid',reviewed_at=now(),reviewed_by=auth.uid(),note=left(p_note,300) where id=p_user;
  update public.affiliate_commissions set status='paid',paid_at=now() where affiliate_id=(select affiliate_id from public.affiliate_payout_requests where id=p_user) and status='requested';
 elsif p_action='reject_payout' then
  update public.affiliate_payout_requests set status='rejected',reviewed_at=now(),reviewed_by=auth.uid(),note=left(p_note,300) where id=p_user;
  update public.affiliate_commissions set status='available' where affiliate_id=(select affiliate_id from public.affiliate_payout_requests where id=p_user) and status='requested';
 else raise exception 'Ação inválida'; end if;
 insert into public.fin_audit(actor_id,action,ref,detail) values(auth.uid(),'affiliate_'||p_action,coalesce(p_user::text,''),jsonb_build_object('rate',p_rate,'note',p_note));
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.hexa_admin_affiliates(text,uuid,integer,text) from public,anon;
grant execute on function public.hexa_admin_affiliates(text,uuid,integer,text) to authenticated;

-- Accrue the affiliate share only once, in the same transaction as Pix deposit credit.
create or replace function public.fin_apply_payment(p_provider_id text,p_status text,p_amount integer,p_fee integer,p_net integer,p_paid_at timestamptz,p_refunded integer,p_source text) returns text language plpgsql security definer set search_path=public as $$
declare v_d public.fin_deposits; v_delta integer; v_avail bigint; v_affiliate uuid; v_rate integer;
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
  select r.referrer_id into v_affiliate from public.referrals r join public.affiliate_accounts a on a.user_id=r.referrer_id and a.status='active' where r.referred_id=v_d.user_id;
  if v_affiliate is not null then
   select commission_bps into v_rate from public.affiliate_accounts where user_id=v_affiliate;
   insert into public.affiliate_commissions(affiliate_id,referred_user_id,deposit_id,deposit_amount_cents,commission_bps,commission_cents)
    values(v_affiliate,v_d.user_id,v_d.id,v_d.amount_cents,v_rate,round(v_d.amount_cents*v_rate/10000.0)::integer) on conflict(deposit_id) do nothing;
  end if;
  insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'deposit_credited',v_d.id::text,jsonb_build_object('amount_cents',v_d.amount_cents,'source',p_source));
  return 'credited';
 elsif p_status='expired' then
  if v_d.status in ('creating','pending') then update public.fin_deposits set status='expired',updated_at=now() where id=v_d.id; return 'expired'; end if;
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
  update public.affiliate_commissions set refunded_cents=least(deposit_amount_cents,refunded_cents+v_delta) where deposit_id=v_d.id and status in ('available','requested');
  update public.affiliate_payout_requests q set amount_cents=greatest(coalesce((select sum(greatest(c.commission_cents-(c.commission_cents*c.refunded_cents/nullif(c.deposit_amount_cents,0)),0)) from public.affiliate_commissions c where c.affiliate_id=q.affiliate_id and c.status='requested'),0),1),status=case when coalesce((select sum(greatest(c.commission_cents-(c.commission_cents*c.refunded_cents/nullif(c.deposit_amount_cents,0)),0)) from public.affiliate_commissions c where c.affiliate_id=q.affiliate_id and c.status='requested'),0)<=0 then 'rejected' else q.status end,note=case when coalesce((select sum(greatest(c.commission_cents-(c.commission_cents*c.refunded_cents/nullif(c.deposit_amount_cents,0)),0)) from public.affiliate_commissions c where c.affiliate_id=q.affiliate_id and c.status='requested'),0)<=0 then 'Comissão estornada antes do pagamento.' else q.note end,reviewed_at=case when coalesce((select sum(greatest(c.commission_cents-(c.commission_cents*c.refunded_cents/nullif(c.deposit_amount_cents,0)),0)) from public.affiliate_commissions c where c.affiliate_id=q.affiliate_id and c.status='requested'),0)<=0 then now() else q.reviewed_at end where q.status='requested' and q.affiliate_id=(select affiliate_id from public.affiliate_commissions where deposit_id=v_d.id);
  update public.affiliate_commissions set status='cancelled' where affiliate_id=(select affiliate_id from public.affiliate_commissions where deposit_id=v_d.id) and status='requested' and not exists(select 1 from public.affiliate_payout_requests q where q.affiliate_id=affiliate_commissions.affiliate_id and q.status='requested');
  insert into public.fin_audit(user_id,action,ref,detail) values(v_d.user_id,'deposit_refunded',v_d.id::text,jsonb_build_object('refund_cents',v_delta,'source',p_source));
  return 'refunded';
 end if;
 return 'noop';
end $$;
revoke all on function public.fin_apply_payment(text,text,integer,integer,integer,timestamptz,integer,text) from public,anon,authenticated;
grant execute on function public.fin_apply_payment(text,text,integer,integer,integer,timestamptz,integer,text) to service_role;
