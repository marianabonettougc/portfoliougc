-- CRM da Conectee (18/12/2026). Só a dona lê e grava. Dados ficam só no banco, nunca no repositório.
create table if not exists public.conectee_campanhas (id uuid primary key default gen_random_uuid(), dados jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create table if not exists public.conectee_influencers (id uuid primary key default gen_random_uuid(), dados jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
alter table public.conectee_campanhas enable row level security;
alter table public.conectee_influencers enable row level security;
revoke all on public.conectee_campanhas, public.conectee_influencers from anon;
grant select, insert, update, delete on public.conectee_campanhas, public.conectee_influencers to authenticated;
create policy "conectee: dona faz tudo" on public.conectee_campanhas for all to authenticated using ((select public.e_a_dona())) with check ((select public.e_a_dona()));
create policy "conectee: dona faz tudo" on public.conectee_influencers for all to authenticated using ((select public.e_a_dona())) with check ((select public.e_a_dona()));
