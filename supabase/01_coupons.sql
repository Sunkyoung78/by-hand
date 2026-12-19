-- 쿠폰 정의 (누구나 읽기만 가능, 수정은 Supabase 대시보드에서)
create table if not exists public.coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{2,40}$'),
  name text not null,
  description text,
  type text not null check (type in ('amount', 'percent', 'shipping')),
  value integer not null default 0 check (value >= 0),
  min_order integer not null default 0 check (min_order >= 0),
  max_discount integer check (max_discount is null or max_discount >= 0),
  valid_days integer not null default 30 check (valid_days > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
grant select on public.coupons to anon, authenticated;
drop policy if exists "coupons readable" on public.coupons;
create policy "coupons readable" on public.coupons for select to anon, authenticated using (active);

-- 회원이 다운로드한 쿠폰
create table if not exists public.user_coupons (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  coupon_code text not null references public.coupons(code) on update cascade,
  claimed_at timestamptz not null default now(),
  used_at timestamptz,
  unique (user_id, coupon_code)
);
alter table public.user_coupons enable row level security;
revoke all on public.user_coupons from anon, authenticated;
grant select on public.user_coupons to authenticated;
grant insert (coupon_code) on public.user_coupons to authenticated;  -- 날짜·사용 여부는 손님이 못 바꿈
drop policy if exists "own coupons read" on public.user_coupons;
create policy "own coupons read" on public.user_coupons for select to authenticated using (auth.uid() = user_id);
drop policy if exists "claim active coupon" on public.user_coupons;
create policy "claim active coupon" on public.user_coupons for insert to authenticated with check (
  auth.uid() = user_id and used_at is null and exists (
    select 1 from public.coupons c where c.code = coupon_code and c.active
      and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
  )
);

insert into public.coupons (code, name, description, type, value, min_order, max_discount, valid_days, sort) values
  ('WELCOME3000', '신규 회원 3,000원 할인', '30,000원 이상 구매 시', 'amount', 3000, 30000, null, 30, 1),
  ('FREESHIP', '무료배송 쿠폰', '금액 상관없이 배송비 무료', 'shipping', 0, 0, null, 14, 2),
  ('HANDMADE10', '10% 할인 쿠폰', '50,000원 이상 구매 시 · 최대 10,000원', 'percent', 10, 50000, 10000, 30, 3)
on conflict (code) do nothing;
