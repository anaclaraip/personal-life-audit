-- Personal Life Universe: schema.
--
-- Every table is keyed by (user_id, id). Foreign keys include user_id too, so a
-- row can only ever point at something belonging to the same person, and one
-- account can never occupy or probe another account's ids.
--
-- Rows are soft-deleted (deleted_at) and finally blanked (purged_at) rather than
-- removed, so that a device which was offline still learns about the deletion.

create table public.preferences (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  display_name text not null default '',
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  onboarded_at timestamptz,
  daily_questions jsonb not null default '[]',
  weekly_questions jsonb not null default '[]',
  features jsonb not null default '{}',
  primary key (user_id, id)
);

create table public.universes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  name text not null check (char_length(name) between 1 and 60),
  preset text,
  description text not null default '',
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'sparkles',
  pattern text not null default 'crescent' check (pattern in ('crescent', 'rings', 'dots', 'plain')),
  cover_attachment_id uuid,
  sort_order double precision not null default 0,
  pos_x double precision check (pos_x between 0 and 1),
  pos_y double precision check (pos_y between 0 and 1),
  size double precision not null default 1 check (size between 0.6 and 1.6),
  show_progress boolean not null default true,
  primary key (user_id, id)
);

create table public.sections (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid not null,
  kind text not null check (kind in ('overview', 'goals', 'projects', 'tasks', 'notes', 'calendar', 'metrics', 'vision', 'timeline', 'resources', 'journal', 'time', 'finance_overview', 'budget', 'transactions', 'recurring', 'savings')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '',
  width text not null default 'full' check (width in ('full', 'half')),
  collapsed boolean not null default false,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id) on delete cascade
);

create table public.goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  title text not null default '',
  description text not null default '',
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  role text check (role in ('savings', 'emergency_fund')),
  image_attachment_id uuid,
  status text not null default 'active' check (status in ('idea', 'active', 'paused', 'completed', 'released')),
  start_date date,
  target_date date,
  progress_mode text not null default 'manual' check (progress_mode in ('manual', 'measurable')),
  progress double precision not null default 0 check (progress between 0 and 100),
  start_value double precision not null default 0,
  current_value double precision not null default 0,
  target_value double precision,
  unit text not null default '',
  completed_at timestamptz,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.milestones (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  goal_id uuid not null,
  title text not null default '',
  due_date date,
  completed_at timestamptz,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade
);

create table public.projects (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  goal_id uuid,
  title text not null default '',
  description text not null default '',
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  status text not null default 'active' check (status in ('idea', 'active', 'paused', 'completed', 'released')),
  start_date date,
  target_date date,
  completed_at timestamptz,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id)
);

create table public.tasks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  section_id uuid,
  project_id uuid,
  goal_id uuid,
  parent_task_id uuid,
  previous_task_id uuid,
  title text not null default '',
  description text not null default '',
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  due_date date,
  priority text not null default 'none' check (priority in ('none', 'low', 'medium', 'high')),
  recurrence jsonb,
  completed_at timestamptz,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id),
  foreign key (user_id, section_id) references public.sections (user_id, id),
  foreign key (user_id, project_id) references public.projects (user_id, id),
  foreign key (user_id, goal_id) references public.goals (user_id, id)
  -- parent_task_id and previous_task_id point within this table and arrive in any order while syncing.
);

create table public.notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  section_id uuid,
  title text not null default '',
  content jsonb,
  plain_text text not null default '',
  kind text not null default 'note' check (kind in ('note', 'idea', 'checklist', 'link')),
  url text,
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  pinned boolean not null default false,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id),
  foreign key (user_id, section_id) references public.sections (user_id, id)
);

create table public.tags (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  name text not null default '',
  primary key (user_id, id)
);

-- taggings, links and attachments can point at several kinds of record, so the
-- target is a (type, id) pair rather than a foreign key.
create table public.taggings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  tag_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  primary key (user_id, id),
  foreign key (user_id, tag_id) references public.tags (user_id, id) on delete cascade
);

create table public.links (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  from_type text not null,
  from_id uuid not null,
  to_type text not null,
  to_id uuid not null,
  primary key (user_id, id)
);

create table public.attachments (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  name text not null default '',
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  sort_order double precision not null default 0,
  primary key (user_id, id)
);

create table public.boards (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  title text not null default '',
  mode text not null default 'freeform' check (mode in ('freeform', 'moodboard')),
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.board_elements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  board_id uuid not null,
  mode text not null default 'freeform' check (mode in ('freeform', 'moodboard')),
  kind text not null check (kind in ('image', 'text', 'quote', 'shape', 'link', 'item')),
  x double precision not null default 0,
  y double precision not null default 0,
  width double precision not null default 200 check (width > 0),
  height double precision not null default 150 check (height > 0),
  rotation double precision not null default 0,
  sort_order double precision not null default 0,
  text text not null default '',
  url text,
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  shape text not null default 'rect' check (shape in ('rect', 'circle')),
  attachment_id uuid,
  linked_type text,
  linked_id uuid,
  primary key (user_id, id),
  foreign key (user_id, board_id) references public.boards (user_id, id) on delete cascade
);

create table public.metrics (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  name text not null default '',
  unit text not null default '',
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  aggregation text not null default 'latest' check (aggregation in ('latest', 'sum', 'average')),
  target_value double precision,
  sort_order double precision not null default 0,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.metric_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  metric_id uuid not null,
  date date not null,
  value double precision not null default 0,
  note text not null default '',
  primary key (user_id, id),
  foreign key (user_id, metric_id) references public.metrics (user_id, id) on delete cascade
);

create table public.events (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  title text not null default '',
  description text not null default '',
  dimension text check (dimension in ('personal_growth', 'life_admin')),
  kind text not null default 'event' check (kind in ('event', 'deadline', 'reminder')),
  start_date date not null,
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_date date,
  end_time text check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  recurrence jsonb,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.journal_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  kind text not null default 'free' check (kind in ('daily', 'weekly', 'free')),
  date date not null,
  title text not null default '',
  answers jsonb not null default '[]',
  body text not null default '',
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.achievements (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  title text not null default '',
  description text not null default '',
  date date not null,
  source_type text,
  source_id uuid,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id)
);

create table public.finance_categories (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  name text not null default '',
  type text not null default 'expense' check (type in ('income', 'expense')),
  sort_order double precision not null default 0,
  primary key (user_id, id)
);

create table public.recurring_payments (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  name text not null default '',
  type text not null default 'expense' check (type in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  category_id uuid,
  recurrence jsonb not null,
  next_date date not null,
  is_subscription boolean not null default false,
  primary key (user_id, id),
  foreign key (user_id, category_id) references public.finance_categories (user_id, id)
);

create table public.transactions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  type text not null default 'expense' check (type in ('income', 'expense')),
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  date date not null,
  description text not null default '',
  category_id uuid,
  recurring_payment_id uuid,
  primary key (user_id, id),
  foreign key (user_id, category_id) references public.finance_categories (user_id, id),
  foreign key (user_id, recurring_payment_id) references public.recurring_payments (user_id, id)
);

create table public.budgets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  month date not null,
  category_id uuid,
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  primary key (user_id, id),
  foreign key (user_id, category_id) references public.finance_categories (user_id, id)
);

create table public.time_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null,
  universe_id uuid,
  project_id uuid,
  task_id uuid,
  description text not null default '',
  started_at timestamptz not null,
  ended_at timestamptz,
  primary key (user_id, id),
  foreign key (user_id, universe_id) references public.universes (user_id, id),
  foreign key (user_id, project_id) references public.projects (user_id, id),
  foreign key (user_id, task_id) references public.tasks (user_id, id)
);

-- Last write wins, judged by when the edit was made rather than when it arrived:
-- a phone that reconnects after a week must not overwrite newer edits.
create function public.keep_newest_edit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

-- Bookkeeping columns, ownership policy, sync index and trigger: identical for every table.
do $$
declare t text;
begin
  foreach t in array array[
    'preferences', 'universes', 'sections', 'goals', 'milestones', 'projects', 'tasks', 'notes', 'tags', 'taggings', 'links',
    'attachments', 'boards', 'board_elements', 'metrics', 'metric_entries', 'events', 'journal_entries', 'achievements',
    'finance_categories', 'recurring_payments', 'transactions', 'budgets', 'time_entries'
  ] loop
    execute format('alter table public.%I
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now(),
      add column archived_at timestamptz,
      add column deleted_at timestamptz,
      add column purged_at timestamptz,
      add column synced_at timestamptz not null default clock_timestamp()', t);
    execute format('create index %I on public.%I (user_id, synced_at, id)', t || '_sync_idx', t);
    execute format('create trigger keep_newest_edit before insert or update on public.%I
      for each row execute function public.keep_newest_edit()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Owner only" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Lookups by parent.
create index on public.sections (user_id, universe_id);
create index on public.goals (user_id, universe_id);
create index on public.milestones (user_id, goal_id);
create index on public.projects (user_id, universe_id);
create index on public.tasks (user_id, universe_id);
create index on public.notes (user_id, universe_id);
create index on public.board_elements (user_id, board_id);
create index on public.metric_entries (user_id, metric_id, date);
create index on public.transactions (user_id, date);
