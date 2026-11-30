create table if not exists public.hcmn441_live_session (
 id smallint primary key check(id=1),
 revision bigint not null default 0,
 state jsonb not null default '{"members":{},"votes":{},"poll":"family","phase":"ready","session":""}'
);
alter table public.hcmn441_live_session enable row level security;
revoke all on public.hcmn441_live_session from public, anon, authenticated;
grant select,insert,update on public.hcmn441_live_session to service_role;
insert into public.hcmn441_live_session(id) values (1) on conflict do nothing;