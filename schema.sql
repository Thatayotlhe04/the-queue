create table if not exists public.queue_tickets (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null unique,
  number bigint generated always as identity unique,
  issued_at timestamptz not null default now(),
  status text not null default 'waiting' check (status in ('waiting','called','submitted','missed','removed')),
  called_at timestamptz,
  submitted_at timestamptz
);
create table if not exists public.queue_sentences (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.queue_tickets(id),
  sentence text not null check (char_length(sentence) between 1 and 280),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists queue_tickets_status_number on public.queue_tickets(status,number);
create index if not exists queue_sentences_status_created on public.queue_sentences(status,created_at);
alter table public.queue_tickets enable row level security;
alter table public.queue_sentences enable row level security;
-- No public policies. Only the server's service role can access raw records.

create or replace function public.issue_queue_ticket(p_secret_hash text)
returns public.queue_tickets language plpgsql security definer set search_path = public as $$
declare v_ticket public.queue_tickets;
begin
  perform pg_advisory_xact_lock(hashtext('queue-issue'));
  if (select count(*) from public.queue_tickets where (issued_at at time zone 'Africa/Gaborone')::date = (now() at time zone 'Africa/Gaborone')::date) >= 60 then
    raise exception 'Daily ticket capacity reached';
  end if;
  insert into public.queue_tickets(secret_hash) values (p_secret_hash) returning * into v_ticket;
  return v_ticket;
end $$;
revoke all on function public.issue_queue_ticket(text) from public, anon, authenticated;
grant execute on function public.issue_queue_ticket(text) to service_role;

create or replace function public.call_next_queue_ticket()
returns public.queue_tickets language plpgsql security definer set search_path = public as $$
declare v_ticket public.queue_tickets;
begin
  perform pg_advisory_xact_lock(hashtext('queue-call'));
  if exists (select 1 from public.queue_tickets where called_at > now() - interval '60 seconds') then
    return null;
  end if;
  update public.queue_tickets set status='missed'
    where status='called' and called_at < now() - interval '60 seconds';
  update public.queue_tickets set status='called', called_at=now()
    where id = (select id from public.queue_tickets where status='waiting' order by number limit 1 for update skip locked)
    returning * into v_ticket;
  return v_ticket;
end $$;
revoke all on function public.call_next_queue_ticket() from public, anon, authenticated;
grant execute on function public.call_next_queue_ticket() to service_role;
