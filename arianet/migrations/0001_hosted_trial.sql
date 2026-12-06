-- Only the trial function's service role can access these tables or RPCs.
begin;
create table public.trial_checks (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references auth.users(id),
  service text not null check (service in ('docs','sitemap','package')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status integer,
  latency integer,
  ready boolean not null default false
);
create index trial_check_history on public.trial_checks(member, created_at desc);
create index trial_check_expiry on public.trial_checks(expires_at);

create table public.trial_orders (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references auth.users(id),
  plan text not null check (plan in ('week','month')),
  asset text not null,
  network text not null,
  wallet text not null,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now(),
  quote_until timestamptz not null default (now() + interval '30 minutes'),
  state text not null default 'quoted' check (state in ('quoted','review','approved','rejected','expired')),
  tx text,
  submitted_at timestamptz,
  decided_at timestamptz,
  access_until timestamptz,
  notice_sent timestamptz,
  notice_lease timestamptz
);
create unique index trial_one_quote on public.trial_orders(member) where state='quoted';
create unique index trial_payment_amount on public.trial_orders(network,wallet,asset,amount) where state in ('quoted','review');
create unique index trial_payment_tx on public.trial_orders(network,tx) where state in ('review','approved');
create index trial_order_history on public.trial_orders(member, created_at desc);

create function public.trial_reserve(p_member uuid,p_service text)
returns public.trial_checks language plpgsql set search_path = '' as $$
declare
  tier text;
  keep_days integer;
  max_checks integer;
  result public.trial_checks;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_member::text,0));
  select plan into tier from public.trial_orders
    where member=p_member and state='approved' and access_until>now()
    order by access_until desc limit 1;
  keep_days := case tier when 'week' then 7 when 'month' then 30 else 1 end;
  max_checks := case tier when 'week' then 20 when 'month' then 50 else 5 end;
  if (select count(*) from public.trial_checks where member=p_member
        and created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >= max_checks then
    raise exception 'quota';
  end if;
  insert into public.trial_checks(member,service,expires_at)
    values(p_member,p_service,now()+make_interval(days=>keep_days)) returning * into result;
  return result;
end $$;

create function public.trial_quote(p_member uuid,p_plan text,p_asset text,p_network text,p_wallet text,p_amount numeric)
returns public.trial_orders language plpgsql set search_path = '' as $$
declare result public.trial_orders;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_member::text,0));
  update public.trial_orders set state='expired' where member=p_member and state='quoted' and quote_until<=now();
  select * into result from public.trial_orders where member=p_member and state in ('quoted','review') order by created_at desc limit 1;
  if found then return result; end if;
  if exists(select from public.trial_orders where member=p_member and access_until>now()) then raise exception 'active_plan'; end if;
  if (select count(*) from public.trial_orders where member=p_member and created_at>now()-interval '24 hours')>=5 then raise exception 'quota'; end if;
  insert into public.trial_orders(member,plan,asset,network,wallet,amount)
    values(p_member,p_plan,p_asset,p_network,p_wallet,p_amount) returning * into result;
  return result;
end $$;

create function public.trial_receipt(p_member uuid,p_id uuid,p_tx text)
returns public.trial_orders language plpgsql set search_path = '' as $$
declare result public.trial_orders;
begin
  select * into result from public.trial_orders where id=p_id and member=p_member for update;
  if not found then raise exception 'order_missing'; end if;
  if result.tx=p_tx and result.state in ('review','approved') then return result; end if;
  if result.state not in ('quoted','expired') or now()>result.quote_until+interval '1 day' then raise exception 'order_closed'; end if;
  update public.trial_orders set state='review',tx=p_tx,submitted_at=now() where id=p_id returning * into result;
  return result;
end $$;

create function public.trial_decide(p_id uuid,p_approve boolean)
returns void language plpgsql set search_path = '' as $$
declare candidate public.trial_orders;
begin
  select * into candidate from public.trial_orders where id=p_id for update;
  if not found then raise exception 'order_missing'; end if;
  if candidate.state=(case when p_approve then 'approved' else 'rejected' end) then return; end if;
  if candidate.state<>'review' then raise exception 'order_closed'; end if;
  perform pg_advisory_xact_lock(hashtextextended(candidate.member::text,0));
  update public.trial_orders set state=case when p_approve then 'approved' else 'rejected' end,
    decided_at=now(),access_until=case when p_approve then
      greatest(now(),(select max(access_until) from public.trial_orders where member=candidate.member))
      +interval '30 days' end where id=p_id;
end $$;

create function public.trial_claim_notices() returns setof public.trial_orders
language sql set search_path = '' as $$
  update public.trial_orders set notice_lease=now()+interval '10 minutes'
  where id in (select id from public.trial_orders where state='review' and notice_sent is null
    and (notice_lease is null or notice_lease<=now()) order by submitted_at limit 5 for update skip locked)
  returning *;
$$;

alter table public.trial_checks enable row level security;
alter table public.trial_orders enable row level security;
revoke all on public.trial_checks,public.trial_orders from public,anon,authenticated;
grant select,insert,update,delete on public.trial_checks,public.trial_orders to service_role;
do $$
declare signature regprocedure;
begin
  for signature in select oid::regprocedure from pg_proc
    where pronamespace='public'::regnamespace and proname in
    ('trial_reserve','trial_quote','trial_receipt','trial_decide','trial_claim_notices')
  loop
    execute format('revoke all on function %s from public,anon,authenticated',signature);
    execute format('grant execute on function %s to service_role',signature);
  end loop;
end $$;
commit;
