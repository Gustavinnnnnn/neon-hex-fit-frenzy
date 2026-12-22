-- Managed DEMO accounts. These accounts use Supabase Auth and the real game,
-- but are permanently separated from all Pix/real-balance mutations.
create table public.hexa_demo_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  expires_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  check (expires_at is null or expires_at > created_at)
);
alter table public.hexa_demo_accounts enable row level security;
revoke all on public.hexa_demo_accounts from public, anon, authenticated;
grant all on public.hexa_demo_accounts to service_role;

create function public.hexa_is_demo(p_user uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.hexa_demo_accounts where user_id=p_user)
$$;
revoke all on function public.hexa_is_demo(uuid) from public, anon;
grant execute on function public.hexa_is_demo(uuid) to authenticated, service_role;

create function public.hexa_demo_account_usable(p_user uuid) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from public.hexa_demo_accounts
    where user_id=p_user and active=true and (expires_at is null or expires_at>now())
  )
$$;
revoke all on function public.hexa_demo_account_usable(uuid) from public, anon;
grant execute on function public.hexa_demo_account_usable(uuid) to authenticated, service_role;

-- The wallet RPC remains virtual, but suspended/expired demo users cannot mutate it.
create or replace function public.hexa_demo_transfer(amount integer,direction text,request_id uuid)
returns integer language plpgsql security definer set search_path=public as $$
declare caller uuid:=auth.uid(); previous public.wallet_transactions; remaining integer;
begin
 if caller is null then raise exception 'Entre na conta'; end if;
 if public.hexa_is_demo(caller) and not public.hexa_demo_account_usable(caller) then raise exception 'Conta DEMO suspensa ou expirada.'; end if;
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

create or replace function public.hexa_record_game(session_id uuid,game_mode text,demonstration integer,game_score integer,game_rounds integer,game_status text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if auth.uid() is null or exists(select 1 from public.account_blocks where user_id=auth.uid()) then raise exception 'Acesso indisponível'; end if;
 if public.hexa_is_demo(auth.uid()) and not public.hexa_demo_account_usable(auth.uid()) then raise exception 'Conta DEMO suspensa ou expirada.'; end if;
 if session_id is null or game_mode not in ('game','tutorial') or demonstration<0 or demonstration>10000 or game_score<0 or game_score>100000000 or game_rounds<0 or game_rounds>1000000 or game_status not in ('started','completed','left') then raise exception 'Partida inválida'; end if;
 insert into public.game_sessions(id,user_id,mode,demo_amount,score,rounds,status) values(session_id,auth.uid(),game_mode,demonstration,game_score,game_rounds,game_status)
 on conflict(id) do update set score=greatest(game_sessions.score,excluded.score), rounds=greatest(game_sessions.rounds,excluded.rounds), status=case when game_sessions.status='completed' then 'completed' else excluded.status end, updated_at=now() where game_sessions.user_id=auth.uid();
end $$;

-- Defense in depth: even a future server route or accidental RPC cannot create
-- a Pix balance, deposit, withdrawal, or financial ledger entry for a DEMO user.
create function public.hexa_reject_demo_finance() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if public.hexa_is_demo(new.user_id) then
   raise exception 'Contas DEMO não podem movimentar dinheiro real ou Pix.';
 end if;
 return new;
end $$;
revoke all on function public.hexa_reject_demo_finance() from public, anon, authenticated;
create trigger hexa_no_demo_fin_accounts before insert or update on public.fin_accounts
for each row execute function public.hexa_reject_demo_finance();
create trigger hexa_no_demo_fin_deposits before insert or update on public.fin_deposits
for each row execute function public.hexa_reject_demo_finance();
create trigger hexa_no_demo_fin_withdrawals before insert or update on public.fin_withdrawals
for each row execute function public.hexa_reject_demo_finance();
create trigger hexa_no_demo_fin_ledger before insert on public.fin_ledger
for each row execute function public.hexa_reject_demo_finance();

-- The DEMO section is part of user administration and inherits the existing
-- server-side users permission; no new client-controlled role is introduced.
