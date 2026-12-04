-- VC Composer: comments and suggestions sent from the app (Help > Comments
-- and Suggestions...). Each one is kept here, and emailed to the comments
-- address as it arrives, so nothing is lost if the email is.

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- suggestion | workflow | comment | problem
  kind text not null check (kind in ('suggestion', 'workflow', 'comment', 'problem')),
  message text not null check (char_length(message) between 1 and 5000),
  -- Optional: where to answer. Given by the sender, or the signed-in account.
  email text check (email is null or char_length(email) <= 320),
  user_id uuid references auth.users (id) on delete set null,
  app_version text check (app_version is null or char_length(app_version) <= 64),
  platform text check (platform is null or char_length(platform) <= 32),
  os text check (os is null or char_length(os) <= 128),
  -- new -> read -> done: for the team working through them.
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  emailed boolean not null default false
);

create index feedback_created_at on public.feedback (created_at desc);

alter table public.feedback enable row level security;
-- No policies on purpose: written and read only by the service role (the
-- route and the admin console).
