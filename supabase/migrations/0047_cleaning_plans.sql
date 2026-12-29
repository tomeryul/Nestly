-- Who took a cleaning task on, and the day it is planned for. Kept per period,
-- like the ticks in cleaning_completions, so every new week/month starts open.
create table if not exists public.cleaning_plans (
  id               uuid primary key default gen_random_uuid(),
  cleaning_task_id uuid not null references public.cleaning_tasks (id) on delete cascade,
  home_id          uuid not null references public.homes (id) on delete cascade,
  period_key       text not null,          -- as in cleaning_completions
  user_id          uuid references auth.users (id) on delete set null,
  planned_date     date,
  created_at       timestamptz not null default now(),
  unique (cleaning_task_id, period_key)
);
alter table public.cleaning_plans enable row level security;
create index if not exists cleaning_plans_home_date_idx on public.cleaning_plans (home_id, planned_date);

drop policy if exists cleaning_plans_all on public.cleaning_plans;
create policy cleaning_plans_all on public.cleaning_plans for all
  using (public.is_home_member(home_id))
  with check (
    public.is_home_member(home_id)
    and exists (select 1 from public.cleaning_tasks c where c.id = cleaning_task_id and c.home_id = cleaning_plans.home_id)
  );

-- Reminders now go to whoever took the task this period (then the task's
-- assignee, then the members responsible for cleaning), and there is a new one
-- on the morning of the day a task is planned for.
create or replace function public.cleaning_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  dow int := extract(dow from today)::int;
  week_start date := today - dow;
  week_key text := to_char(week_start, 'YYYY-MM-DD');
  month_key text := to_char(today, 'YYYY-MM');
  last_dom date := (date_trunc('month', today) + interval '1 month - 1 day')::date;
  rec record;
begin
  -- the day itself
  for rec in
    select m.home_id, m.user_id, count(*) as cnt, string_agg(c.title, ', ' order by c.position, c.created_at) as titles
    from public.cleaning_plans p
    join public.cleaning_tasks c on c.id = p.cleaning_task_id
    join public.home_members m on m.home_id = c.home_id
    where p.planned_date = today
      and p.period_key = case when c.frequency = 'weekly' then week_key else month_key end
      and not exists (select 1 from public.cleaning_completions cc where cc.cleaning_task_id = c.id and cc.period_key = p.period_key)
      and (coalesce(p.user_id, c.assigned_to) = m.user_id
           or (coalesce(p.user_id, c.assigned_to) is null and 'cleaning' = any (m.responsibilities)))
    group by m.home_id, m.user_id
  loop
    if not exists (select 1 from public.notifications n where n.user_id = rec.user_id and n.home_id = rec.home_id and n.type = 'cleaning_day'
                   and (n.created_at at time zone 'Asia/Jerusalem')::date = today) then
      insert into public.notifications (home_id, user_id, type, title, body, link)
      values (rec.home_id, rec.user_id, 'cleaning_day', 'ניקיון להיום 🧽',
              case when rec.cnt = 1 then rec.titles else rec.cnt || ' משימות: ' || left(rec.titles, 140) end, '/#/cleaning');
    end if;
  end loop;

  if dow = 5 then  -- Friday: weekly reminder
    for rec in
      select m.home_id, m.user_id, count(*) as cnt
      from public.home_members m
      join public.cleaning_tasks c on c.home_id = m.home_id and c.frequency = 'weekly'
      left join public.cleaning_plans p on p.cleaning_task_id = c.id and p.period_key = week_key
      where not exists (select 1 from public.cleaning_completions cc where cc.cleaning_task_id = c.id and cc.period_key = week_key)
        and (coalesce(p.user_id, c.assigned_to) = m.user_id
             or (coalesce(p.user_id, c.assigned_to) is null and 'cleaning' = any (m.responsibilities)))
      group by m.home_id, m.user_id
    loop
      if not exists (select 1 from public.notifications n where n.user_id = rec.user_id and n.type = 'cleaning_weekly' and n.created_at >= week_start) then
        insert into public.notifications (home_id, user_id, type, title, body, link)
        values (rec.home_id, rec.user_id, 'cleaning_weekly', 'תזכורת ניקיון שבועי 🧽',
                'נשארו ' || rec.cnt || ' משימות ניקיון להשלים לפני סוף השבוע', '/#/cleaning');
      end if;
    end loop;
  end if;

  if today = last_dom - 2 then  -- near month end: monthly reminder
    for rec in
      select m.home_id, m.user_id, count(*) as cnt
      from public.home_members m
      join public.cleaning_tasks c on c.home_id = m.home_id and c.frequency = 'monthly'
      left join public.cleaning_plans p on p.cleaning_task_id = c.id and p.period_key = month_key
      where not exists (select 1 from public.cleaning_completions cc where cc.cleaning_task_id = c.id and cc.period_key = month_key)
        and (coalesce(p.user_id, c.assigned_to) = m.user_id
             or (coalesce(p.user_id, c.assigned_to) is null and 'cleaning' = any (m.responsibilities)))
      group by m.home_id, m.user_id
    loop
      if not exists (select 1 from public.notifications n where n.user_id = rec.user_id and n.type = 'cleaning_monthly' and n.created_at >= date_trunc('month', today)) then
        insert into public.notifications (home_id, user_id, type, title, body, link)
        values (rec.home_id, rec.user_id, 'cleaning_monthly', 'תזכורת ניקיון חודשי 🧽',
                'נשארו ' || rec.cnt || ' משימות ניקיון חודשיות להשלים עד סוף החודש', '/#/cleaning');
      end if;
    end loop;
  end if;
end;
$$;
revoke execute on function public.cleaning_reminders() from public, anon, authenticated;
