-- Sharing to Nestly from the iPhone share sheet, through an iOS Shortcut.
--
-- A home-screen web app can't appear in the share sheet, so a Shortcut posts
-- what was shared (text, or a screenshot) to the `share` edge function. It
-- proves who it is with a personal connection code made in Settings; only the
-- code's SHA-256 is kept. What arrives waits in share_inbox until the person
-- next opens the app, which reads it with the AI and asks before adding anything.

create table if not exists public.share_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  home_id uuid not null references public.homes (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table public.share_tokens enable row level security;
create index if not exists share_tokens_user_idx on public.share_tokens (user_id);

-- Your own codes only: see them, make one for a home you're in, revoke them.
drop policy if exists share_tokens_select on public.share_tokens;
create policy share_tokens_select on public.share_tokens for select using (user_id = auth.uid());
drop policy if exists share_tokens_insert on public.share_tokens;
create policy share_tokens_insert on public.share_tokens for insert
  with check (user_id = auth.uid() and public.is_home_member(home_id));
drop policy if exists share_tokens_delete on public.share_tokens;
create policy share_tokens_delete on public.share_tokens for delete using (user_id = auth.uid());

create table if not exists public.share_inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  home_id uuid not null references public.homes (id) on delete cascade,
  text text,
  image text,        -- base64, as shared (the app shrinks it before the AI reads it)
  media_type text,   -- image/png, image/jpeg, ...
  created_at timestamptz not null default now()
);
alter table public.share_inbox enable row level security;
create index if not exists share_inbox_user_idx on public.share_inbox (user_id, created_at);

-- Written only by the share function (service role); the person reads and clears their own.
drop policy if exists share_inbox_select on public.share_inbox;
create policy share_inbox_select on public.share_inbox for select using (user_id = auth.uid());
drop policy if exists share_inbox_delete on public.share_inbox;
create policy share_inbox_delete on public.share_inbox for delete using (user_id = auth.uid());
