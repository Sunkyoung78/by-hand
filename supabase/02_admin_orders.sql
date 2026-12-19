-- ===== 관리자 =====
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "see self" on public.admins;
create policy "see self" on public.admins for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ===== 쿠폰: 관리자는 모두 보고 만들고 고칠 수 있음 =====
grant insert, update, delete on public.coupons to authenticated;
drop policy if exists "admin read coupons" on public.coupons;
create policy "admin read coupons" on public.coupons for select to authenticated using (public.is_admin());
drop policy if exists "admin add coupons" on public.coupons;
create policy "admin add coupons" on public.coupons for insert to authenticated with check (public.is_admin());
drop policy if exists "admin edit coupons" on public.coupons;
create policy "admin edit coupons" on public.coupons for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete coupons" on public.coupons;
create policy "admin delete coupons" on public.coupons for delete to authenticated using (public.is_admin());
drop policy if exists "admin read user coupons" on public.user_coupons;
create policy "admin read user coupons" on public.user_coupons for select to authenticated using (public.is_admin());

-- ===== 주문 =====
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  order_no text not null unique default to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || '-' || lpad((floor(random() * 1000000))::int::text, 6, '0'),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'preparing', 'shipping', 'delivered', 'cancelled', 'refunded')),
  items jsonb not null default '[]',
  subtotal integer not null default 0,
  shipping_fee integer not null default 0,
  discount integer not null default 0,
  total integer not null default 0,
  coupon_code text,
  payment_method text,
  buyer_name text, buyer_phone text, buyer_email text,
  recipient_name text, recipient_phone text, zipcode text, address1 text, address2 text,
  request_memo text,
  carrier text, tracking_no text,
  admin_memo text,
  paid_at timestamptz, shipped_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_user_idx on public.orders (user_id);
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant update (status, carrier, tracking_no, admin_memo, paid_at, shipped_at, delivered_at, cancelled_at, updated_at) on public.orders to authenticated;
-- 손님은 자기 주문만 보기 (주문 생성은 결제 연결 때 서버에서)
drop policy if exists "own orders read" on public.orders;
create policy "own orders read" on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin edit orders" on public.orders;
create policy "admin edit orders" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 상태 바꾸면 시각 자동 기록
create or replace function public.orders_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if new.status = 'paid' and new.paid_at is null then new.paid_at := now(); end if;
    if new.status = 'shipping' and new.shipped_at is null then new.shipped_at := now(); end if;
    if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
    if new.status in ('cancelled', 'refunded') and new.cancelled_at is null then new.cancelled_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.orders_touch();

-- ===== 관리자 전용 함수 =====
-- 회원 목록 (auth.users는 브라우저에서 직접 못 읽어서 함수로 제공)
create or replace function public.admin_list_members()
returns table (id uuid, email text, name text, created_at timestamptz, last_sign_in_at timestamptz,
               is_admin boolean, coupons_owned bigint, coupons_used bigint, orders_count bigint, orders_total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, (u.raw_user_meta_data->>'name')::text, u.created_at, u.last_sign_in_at,
           exists (select 1 from public.admins a where a.user_id = u.id),
           (select count(*) from public.user_coupons c where c.user_id = u.id),
           (select count(*) from public.user_coupons c where c.user_id = u.id and c.used_at is not null),
           (select count(*) from public.orders o where o.user_id = u.id and o.status not in ('cancelled', 'refunded')),
           (select coalesce(sum(o.total), 0) from public.orders o where o.user_id = u.id and o.status not in ('pending', 'cancelled', 'refunded'))
    from auth.users u
    order by u.created_at desc;
end $$;

-- 한 회원의 쿠폰
create or replace function public.admin_member_coupons(target uuid)
returns table (coupon_code text, name text, claimed_at timestamptz, used_at timestamptz, valid_days int, ends_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select uc.coupon_code, c.name, uc.claimed_at, uc.used_at, c.valid_days, c.ends_at
    from public.user_coupons uc join public.coupons c on c.code = uc.coupon_code
    where uc.user_id = target order by uc.claimed_at desc;
end $$;

-- 회원에게 쿠폰 지급
create or replace function public.admin_give_coupon(target uuid, code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  insert into public.user_coupons (user_id, coupon_code) values (target, code);
end $$;

-- 대시보드 숫자
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select json_build_object(
    'members', (select count(*) from auth.users),
    'members_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'members_today', (select count(*) from auth.users where created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'),
    'orders_new', (select count(*) from public.orders where status in ('pending', 'paid')),
    'orders_preparing', (select count(*) from public.orders where status = 'preparing'),
    'orders_shipping', (select count(*) from public.orders where status = 'shipping'),
    'sales_month', (select coalesce(sum(total), 0) from public.orders where status not in ('pending', 'cancelled', 'refunded')
                      and created_at >= date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'),
    'sales_total', (select coalesce(sum(total), 0) from public.orders where status not in ('pending', 'cancelled', 'refunded')),
    'coupons_active', (select count(*) from public.coupons where active),
    'coupons_claimed', (select count(*) from public.user_coupons),
    'coupons_used', (select count(*) from public.user_coupons where used_at is not null)
  ) into r;
  return r;
end $$;

-- 쿠폰별 발급·사용 수
create or replace function public.admin_coupon_stats()
returns table (coupon_code text, claimed bigint, used bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query select uc.coupon_code, count(*), count(uc.used_at) from public.user_coupons uc group by uc.coupon_code;
end $$;

revoke all on function public.admin_list_members() from public, anon;
revoke all on function public.admin_member_coupons(uuid) from public, anon;
revoke all on function public.admin_give_coupon(uuid, text) from public, anon;
revoke all on function public.admin_stats() from public, anon;
revoke all on function public.admin_coupon_stats() from public, anon;
grant execute on function public.admin_list_members() to authenticated;
grant execute on function public.admin_member_coupons(uuid) to authenticated;
grant execute on function public.admin_give_coupon(uuid, text) to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_coupon_stats() to authenticated;
