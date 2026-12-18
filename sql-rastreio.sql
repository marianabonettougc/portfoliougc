-- Rastreio dos produtos dos jobs (dez/2026). Lido e gravado pela função "rastreio" (17TRACK).
create table if not exists public.rastreios (
  id uuid primary key default gen_random_uuid(),
  job_id text,
  marca text,
  nome text,
  codigo text not null,
  carrier int,
  transportadora text,
  status text,
  sub_status text,
  ultimo_evento jsonb,
  eventos jsonb not null default '[]'::jsonb,
  entregue boolean not null default false,
  parado boolean not null default false,
  registrado boolean not null default false,
  erro text,
  verificado_em timestamptz,
  mudou_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists rastreios_job on public.rastreios (job_id);
alter table public.rastreios enable row level security;
drop policy if exists "rastreios: dona faz tudo" on public.rastreios;
create policy "rastreios: dona faz tudo" on public.rastreios for all to authenticated using (e_a_dona()) with check (e_a_dona());

-- 8h07 e 20h07 de Brasília (11h07 e 23h07 UTC)
select cron.schedule('rastreio-2x-dia', '7 11,23 * * *', $$
  select net.http_post(
    url := 'https://gewkdiaeyfrxrichkdad.supabase.co/functions/v1/rastreio',
    headers := jsonb_build_object('Content-Type','application/json',
      'x-cron', (select valor from public.segredos_servidor where chave = 'cron_painel')),
    body := '{"acao":"cron"}'::jsonb)
$$);
