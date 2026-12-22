create type public.hexa_role as enum ('owner','admin','support','analyst');
create table public.user_roles (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 role public.hexa_role not null, permissions text[] not null default '{}', unique(user_id)
);
grant select on public.user_roles to authenticated; grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create function public.has_role(_user_id uuid,_role public.hexa_role) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
create function public.hexa_permission(permission text) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.user_roles where user_id=auth.uid() and (role='owner' or permission=any(permissions)))
$$;
revoke all on function public.has_role(uuid,public.hexa_role),public.hexa_permission(text) from public,anon;
grant execute on function public.has_role(uuid,public.hexa_role),public.hexa_permission(text) to authenticated,service_role;
create policy roles_read on public.user_roles for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('team')));
create table public.account_blocks(user_id uuid primary key references public.profiles(id), reason text not null, actor_id uuid not null, created_at timestamptz not null default now());
grant select on public.account_blocks to authenticated; grant all on public.account_blocks to service_role;
alter table public.account_blocks enable row level security;
create policy blocks_read on public.account_blocks for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('security')));
create table public.wallet_transactions(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id), request_id uuid not null,
 direction text not null check(direction in ('deposit','withdraw')), amount integer not null check(amount between 1 and 10000), balance_after integer not null check(balance_after>=0), created_at timestamptz not null default now(), unique(user_id,request_id)
);
create index wallet_transactions_user_date on public.wallet_transactions(user_id,created_at desc);
create index wallet_transactions_date on public.wallet_transactions(created_at desc);
grant select on public.wallet_transactions to authenticated; grant all on public.wallet_transactions to service_role;
alter table public.wallet_transactions enable row level security;
create policy transactions_read on public.wallet_transactions for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));
create or replace function public.hexa_demo_transfer(amount integer,direction text,request_id uuid) returns integer language plpgsql security definer set search_path=public as $$
declare caller uuid:=auth.uid(); previous public.wallet_transactions; remaining integer;
begin
 if caller is null then raise exception 'Entre na conta'; end if;
 if exists(select 1 from public.account_blocks where user_id=caller) then raise exception 'Conta bloqueada. Procure o suporte.'; end if;
 if amount is null or amount<1 or amount>10000 or direction is null or direction not in ('deposit','withdraw') or request_id is null then raise exception 'Valor inválido'; end if;
 perform 1 from public.demo_wallets where user_id=caller for update;
 select * into previous from public.wallet_transactions t where t.user_id=caller and t.request_id=hexa_demo_transfer.request_id;
 if found then
  if previous.amount<>amount or previous.direction<>direction then raise exception 'Solicitação reutilizada com dados diferentes'; end if;
  return previous.balance_after;
 end if;
 update public.demo_wallets w set credits=w.credits+case when direction='deposit' then amount else -amount end where user_id=caller and (direction='deposit' or credits>=amount) returning credits into remaining;
 if remaining is null then raise exception 'Saldo virtual insuficiente'; end if;
 insert into public.wallet_transactions(user_id,request_id,direction,amount,balance_after) values(caller,request_id,direction,amount,remaining);
 return remaining;
end $$;
revoke all on function public.hexa_demo_transfer(integer,text,uuid) from public,anon; grant execute on function public.hexa_demo_transfer(integer,text,uuid) to authenticated,service_role;
create or replace function public.hexa_demo_transfer(amount integer,direction text) returns integer language plpgsql security definer set search_path=public as $$ begin return public.hexa_demo_transfer(amount,direction,gen_random_uuid()); end $$;
revoke all on function public.hexa_demo_transfer(integer,text) from public,anon; grant execute on function public.hexa_demo_transfer(integer,text) to authenticated,service_role;
create table public.game_sessions(
 id uuid primary key, user_id uuid not null references public.profiles(id), mode text not null check(mode in ('game','tutorial')), demo_amount integer not null default 0 check(demo_amount>=0),
 score integer not null default 0 check(score>=0), rounds integer not null default 0 check(rounds>=0), status text not null default 'started' check(status in ('started','completed','left')), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index game_sessions_user_date on public.game_sessions(user_id,created_at desc); create index game_sessions_date on public.game_sessions(created_at desc);
grant select on public.game_sessions to authenticated; grant all on public.game_sessions to service_role;
alter table public.game_sessions enable row level security;
create policy sessions_read on public.game_sessions for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('users')) or (select public.hexa_permission('dashboard')));
create function public.hexa_record_game(session_id uuid,game_mode text,demonstration integer,game_score integer,game_rounds integer,game_status text) returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or exists(select 1 from public.account_blocks where user_id=auth.uid()) then raise exception 'Acesso indisponível'; end if;
 if session_id is null or game_mode not in ('game','tutorial') or demonstration<0 or demonstration>10000 or game_score<0 or game_score>100000000 or game_rounds<0 or game_rounds>1000000 or game_status not in ('started','completed','left') then raise exception 'Partida inválida'; end if;
 insert into public.game_sessions(id,user_id,mode,demo_amount,score,rounds,status) values(session_id,auth.uid(),game_mode,demonstration,game_score,game_rounds,game_status)
 on conflict(id) do update set score=greatest(game_sessions.score,excluded.score), rounds=greatest(game_sessions.rounds,excluded.rounds), status=case when game_sessions.status='completed' then 'completed' else excluded.status end, updated_at=now() where game_sessions.user_id=auth.uid();
end $$;
revoke all on function public.hexa_record_game(uuid,text,integer,integer,integer,text) from public,anon; grant execute on function public.hexa_record_game(uuid,text,integer,integer,integer,text) to authenticated,service_role;
create table public.referrals(referred_id uuid primary key references public.profiles(id), referrer_id uuid not null references public.profiles(id), created_at timestamptz not null default now(), check(referred_id<>referrer_id));
create index referrals_referrer_date on public.referrals(referrer_id,created_at desc);
grant select on public.referrals to authenticated; grant all on public.referrals to service_role; alter table public.referrals enable row level security;
create policy referrals_read on public.referrals for select to authenticated using(referred_id=(select auth.uid()) or referrer_id=(select auth.uid()) or (select public.hexa_permission('referrals')));
create function public.hexa_claim_referral(referrer uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Entre na conta'; end if;
 if referrer<>auth.uid() and exists(select 1 from public.profiles where id=referrer) and exists(select 1 from public.profiles where id=auth.uid() and created_at>now()-interval '1 day') then
  insert into public.referrals(referred_id,referrer_id) values(auth.uid(),referrer) on conflict(referred_id) do nothing;
 end if;
end $$;
revoke all on function public.hexa_claim_referral(uuid) from public,anon; grant execute on function public.hexa_claim_referral(uuid) to authenticated,service_role;
create table public.site_settings(id integer primary key default 1 check(id=1), site_name text not null default 'HEXA NEON', tagline text not null default 'Boas ondas. Grandes jogadas.', updated_at timestamptz not null default now());
grant select on public.site_settings to authenticated; grant all on public.site_settings to service_role; alter table public.site_settings enable row level security;
create policy settings_read on public.site_settings for select to authenticated using(true);
insert into public.site_settings(id) values(1);
create table public.site_banners(slot text primary key check(slot in ('play','deposit','withdraw','invite')), storage_path text, width integer not null default 1600, height integer not null default 900, alt_text text not null default '', enabled boolean not null default false, updated_at timestamptz not null default now());
grant select on public.site_banners to authenticated; grant all on public.site_banners to service_role; alter table public.site_banners enable row level security;
create policy banners_read on public.site_banners for select to authenticated using(true);
insert into public.site_banners(slot) values('play'),('deposit'),('withdraw'),('invite');
create table public.support_tickets(id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id), subject text not null, message text not null, reply text not null default '', status text not null default 'open' check(status in ('open','answered','closed')), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index support_user_date on public.support_tickets(user_id,created_at desc); create index support_status_date on public.support_tickets(status,created_at desc);
grant select,insert on public.support_tickets to authenticated; grant all on public.support_tickets to service_role; alter table public.support_tickets enable row level security;
create policy tickets_read on public.support_tickets for select to authenticated using(user_id=(select auth.uid()) or (select public.hexa_permission('support')));
create policy tickets_insert on public.support_tickets for insert to authenticated with check(user_id=(select auth.uid()) and reply='' and status='open' and length(subject) between 3 and 120 and length(message) between 10 and 4000);
create table public.system_checks(id uuid primary key default gen_random_uuid(), service text not null, status text not null check(status in ('ok','failed','unconfigured')), latency_ms integer, detail text not null, created_at timestamptz not null default now());
create index checks_date on public.system_checks(created_at desc); grant select on public.system_checks to authenticated; grant all on public.system_checks to service_role; alter table public.system_checks enable row level security;
create policy checks_read on public.system_checks for select to authenticated using((select public.hexa_permission('reports')));
create table public.admin_audit(id uuid primary key default gen_random_uuid(),actor_id uuid not null, action text not null,target text not null,created_at timestamptz not null default now());
create index audit_actor_date on public.admin_audit(actor_id,created_at desc); create index audit_date on public.admin_audit(created_at desc); grant select on public.admin_audit to authenticated; grant all on public.admin_audit to service_role; alter table public.admin_audit enable row level security;
create policy audit_read on public.admin_audit for select to authenticated using((select public.hexa_permission('security')));
create function public.hexa_admin_access() returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce((select jsonb_build_object('role',role,'permissions',case when role='owner' then array['dashboard','finance','users','referrals','team','support','reports','security','settings','banners','payments'] else permissions end) from public.user_roles where user_id=auth.uid()),jsonb_build_object('role',null,'permissions','[]'::jsonb))
$$;
revoke all on function public.hexa_admin_access() from public,anon; grant execute on function public.hexa_admin_access() to authenticated,service_role;
create function public.hexa_admin_report(section text,days integer default 30,search_text text default '',page_number integer default 0) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare start_at timestamptz:=now()-make_interval(days=>least(greatest(days,1),365)); required text; result jsonb;
begin
 required:=case when section in ('dashboard','finance','users','referrals','team','support','reports','security','settings','banners','payments') then section else null end;
 if required is null or not public.hexa_permission(required) then raise exception 'Sem permissão para esta área'; end if;
 if section in ('dashboard','finance') then
 select jsonb_build_object(
 'users',(select count(*) from public.profiles),
 'new_users',(select count(*) from public.profiles where created_at>=start_at),
 'depositors',(select count(distinct user_id) from public.wallet_transactions where direction='deposit' and created_at>=start_at),
 'deposits',(select coalesce(sum(amount),0) from public.wallet_transactions where direction='deposit' and created_at>=start_at),
 'withdrawals',(select coalesce(sum(amount),0) from public.wallet_transactions where direction='withdraw' and created_at>=start_at),
 'sessions',(select count(*) from public.game_sessions where mode='game' and created_at>=start_at),
 'rounds',(select coalesce(sum(rounds),0) from public.game_sessions where mode='game' and created_at>=start_at),
 'referrals',(select count(*) from public.referrals where created_at>=start_at),
 'daily',coalesce((select jsonb_agg(row_to_json(d) order by d.date) from (select to_char(g::date,'YYYY-MM-DD') as date,
 (select coalesce(sum(amount),0) from public.wallet_transactions where direction='deposit' and created_at>=g and created_at<g+interval '1 day') deposits,
 (select coalesce(sum(amount),0) from public.wallet_transactions where direction='withdraw' and created_at>=g and created_at<g+interval '1 day') withdrawals,
 (select count(*) from public.game_sessions where mode='game' and created_at>=g and created_at<g+interval '1 day') sessions
 from generate_series(date_trunc('day',start_at),date_trunc('day',now()),interval '1 day') g) d),'[]'::jsonb),
 'transactions',coalesce((select jsonb_agg(row_to_json(t)) from (select w.*,p.display_name from public.wallet_transactions w join public.profiles p on p.id=w.user_id where w.created_at>=start_at order by w.created_at desc limit 50 offset greatest(page_number,0)*50) t),'[]'::jsonb),
 'total_transactions',(select count(*) from public.wallet_transactions where created_at>=start_at)) into result;
 elsif section='users' then
 select jsonb_build_object('total',(select count(*) from public.profiles where display_name ilike '%'||search_text||'%'), 'rows',coalesce((select jsonb_agg(row_to_json(t)) from (
 select p.id,p.display_name,p.created_at,w.credits,
 (select coalesce(sum(amount),0) from public.wallet_transactions where user_id=p.id and direction='deposit') deposits,
 (select coalesce(sum(amount),0) from public.wallet_transactions where user_id=p.id and direction='withdraw') withdrawals,
 (select count(*) from public.game_sessions where user_id=p.id and mode='game') sessions,
 (select coalesce(sum(rounds),0) from public.game_sessions where user_id=p.id and mode='game') rounds,
 (select coalesce(max(score),0) from public.game_sessions where user_id=p.id and mode='game') best,
 exists(select 1 from public.account_blocks where user_id=p.id) blocked
 from public.profiles p left join public.demo_wallets w on w.user_id=p.id where p.display_name ilike '%'||search_text||'%' order by p.created_at desc limit 50 offset greatest(page_number,0)*50) t),'[]'::jsonb)) into result;
 elsif section='referrals' then
 select jsonb_build_object('total',(select count(*) from public.referrals),'rows',coalesce((select jsonb_agg(row_to_json(t)) from (select r.*,a.display_name referrer_name,b.display_name referred_name,
 (select count(*) from public.game_sessions where user_id=r.referred_id and mode='game') sessions,
 (select coalesce(sum(amount),0) from public.wallet_transactions where user_id=r.referred_id and direction='deposit') deposits
 from public.referrals r join public.profiles a on a.id=r.referrer_id join public.profiles b on b.id=r.referred_id order by r.created_at desc limit 50 offset greatest(page_number,0)*50)t),'[]'::jsonb)) into result;
 elsif section='team' then
 select jsonb_build_object('rows',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'user_id',r.user_id,'role',r.role,'permissions',r.permissions,'name',p.display_name,'email',u.email)) from public.user_roles r join public.profiles p on p.id=r.user_id join auth.users u on u.id=r.user_id),'[]'::jsonb)) into result;
 elsif section='support' then
 select jsonb_build_object('total',(select count(*) from public.support_tickets),'rows',coalesce((select jsonb_agg(row_to_json(t)) from (select s.*,p.display_name from public.support_tickets s join public.profiles p on p.id=s.user_id order by s.created_at desc limit 50 offset greatest(page_number,0)*50)t),'[]'::jsonb)) into result;
 elsif section='reports' then
 select jsonb_build_object('rows',coalesce((select jsonb_agg(row_to_json(t)) from (select * from public.system_checks order by created_at desc limit 100)t),'[]'::jsonb)) into result;
 elsif section='security' then
 select jsonb_build_object('blocks',coalesce((select jsonb_agg(row_to_json(t)) from (select b.*,p.display_name from public.account_blocks b join public.profiles p on p.id=b.user_id)t),'[]'::jsonb),'audit',coalesce((select jsonb_agg(row_to_json(t)) from (select * from public.admin_audit order by created_at desc limit 100)t),'[]'::jsonb)) into result;
 elsif section='settings' then select to_jsonb(s) into result from public.site_settings s where id=1;
 elsif section='banners' then select jsonb_build_object('rows',jsonb_agg(to_jsonb(b) order by slot)) into result from public.site_banners b;
 else result:=jsonb_build_object('connected',false,'webhook_status','unconfigured','real_payments',false); end if;
 return result;
end $$;
revoke all on function public.hexa_admin_report(text,integer,text,integer) from public,anon; grant execute on function public.hexa_admin_report(text,integer,text,integer) to authenticated,service_role;
create function public.hexa_admin_action(action_name text,payload jsonb) returns void language plpgsql security definer set search_path=public as $$
declare target_id uuid; new_role public.hexa_role; permission_list text[];
begin
 if action_name='settings' then
  if not public.hexa_permission('settings') then raise exception 'Sem permissão'; end if;
  if length(trim(payload->>'site_name')) not between 2 and 40 or length(payload->>'tagline')>100 then raise exception 'Nome inválido'; end if;
  update public.site_settings set site_name=trim(payload->>'site_name'),tagline=payload->>'tagline',updated_at=now() where id=1;
 elsif action_name='banner' then
  if not public.hexa_permission('banners') then raise exception 'Sem permissão'; end if;
  if payload->>'slot' not in ('play','deposit','withdraw','invite') or (payload->>'width')::int not between 1 and 10000 or (payload->>'height')::int not between 1 and 10000 then raise exception 'Banner inválido'; end if;
  if payload->>'storage_path' is not null and payload->>'storage_path' not like auth.uid()::text||'/%' then raise exception 'Arquivo inválido'; end if;
  update public.site_banners set storage_path=payload->>'storage_path',width=(payload->>'width')::int,height=(payload->>'height')::int,alt_text=left(coalesce(payload->>'alt_text',''),160),enabled=(payload->>'enabled')::boolean,updated_at=now() where slot=payload->>'slot';
 elsif action_name='team' then
  if not public.has_role(auth.uid(),'owner') then raise exception 'Só o administrador principal gerencia a equipe'; end if;
  target_id:=(payload->>'user_id')::uuid;
  if target_id=auth.uid() or public.has_role(target_id,'owner') then raise exception 'O principal não pode ser alterado aqui'; end if;
  if payload->>'role'='remove' then delete from public.user_roles where user_id=target_id;
  else
   new_role:=(payload->>'role')::public.hexa_role;
   if new_role='owner' then raise exception 'Não é permitido criar outro principal'; end if;
   select coalesce(array_agg(v),'{}') into permission_list from jsonb_array_elements_text(payload->'permissions') v where v in ('dashboard','finance','users','referrals','support','reports','security','settings','banners','payments');
   insert into public.user_roles(user_id,role,permissions) values(target_id,new_role,permission_list) on conflict(user_id) do update set role=excluded.role,permissions=excluded.permissions;
  end if;
 elsif action_name='block' then
  if not public.hexa_permission('security') then raise exception 'Sem permissão'; end if;
  target_id:=(payload->>'user_id')::uuid;
  if exists(select 1 from public.user_roles where user_id=target_id) then raise exception 'Não bloqueie a equipe por aqui'; end if;
  if (payload->>'blocked')::boolean then insert into public.account_blocks(user_id,reason,actor_id) values(target_id,left(payload->>'reason',300),auth.uid()) on conflict(user_id) do update set reason=excluded.reason,actor_id=excluded.actor_id;
  else delete from public.account_blocks where user_id=target_id; end if;
 elsif action_name='reply' then
  if not public.hexa_permission('support') then raise exception 'Sem permissão'; end if;
  if payload->>'status' not in ('answered','closed') or length(payload->>'reply') not between 1 and 4000 then raise exception 'Resposta inválida'; end if;
  update public.support_tickets set reply=payload->>'reply',status=payload->>'status',updated_at=now() where id=(payload->>'id')::uuid;
 else raise exception 'Ação inválida'; end if;
 insert into public.admin_audit(actor_id,action,target) values(auth.uid(),action_name,coalesce(payload->>'user_id',payload->>'id',payload->>'slot','site'));
end $$;
revoke all on function public.hexa_admin_action(text,jsonb) from public,anon; grant execute on function public.hexa_admin_action(text,jsonb) to authenticated,service_role;
-- Preserve owner access while allowing only the corresponding staff permission to read.
alter policy profiles_read on public.profiles using(id=(select auth.uid()) or (select public.hexa_permission('users')));
alter policy wallets_read on public.demo_wallets using(user_id=(select auth.uid()) or (select public.hexa_permission('finance')));
