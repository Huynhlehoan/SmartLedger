-- Chạy 1 lần trong SQL Editor
create table customers (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  phone text default '',
  note text default ''
);
create table transactions (
  id text primary key default gen_random_uuid()::text,
  customer text not null references customers(id),
  amount numeric not null,
  day_of_week text not null,
  week_start date not null,
  note text default ''
);
create table payments (
  id text primary key default gen_random_uuid()::text,
  customer text not null references customers(id),
  amount numeric not null,
  paid_date date not null,
  note text default ''
);

-- Danh sách email được phép dùng app
create table allowed_emails (email text primary key);

create function is_allowed() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from allowed_emails where lower(email) = lower(auth.jwt() ->> 'email')) $$;

alter table customers enable row level security;
alter table transactions enable row level security;
alter table payments enable row level security;
alter table allowed_emails enable row level security;  -- không có policy: app không đọc/sửa được

grant select, insert, update, delete on customers, transactions, payments to authenticated;

create policy "family" on customers for all to authenticated using (is_allowed()) with check (is_allowed());
create policy "family" on transactions for all to authenticated using (is_allowed()) with check (is_allowed());
create policy "family" on payments for all to authenticated using (is_allowed()) with check (is_allowed());
