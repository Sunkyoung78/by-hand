-- ===== 04. 지인 소개 쿠폰 · 쿠폰 중복 사용 설정 =====

-- 쿠폰: 손님이 쿠폰 페이지에서 직접 받을 수 있는지 (지인 소개 쿠폰은 직접 못 받음)
alter table public.coupons add column if not exists claimable boolean not null default true;

-- 설정: 쿠폰 중복 사용, 지인 소개에 쓰는 쿠폰
alter table public.shop_settings add column if not exists coupon_stacking boolean not null default false;
alter table public.shop_settings add column if not exists referral_coupon text references public.coupons(code) on update cascade on delete set null;

-- 받은 쿠폰: 어디서 받았는지. 직접 받기는 종류별 1장, 관리자 지급·지인 소개는 여러 장 가능
alter table public.user_coupons add column if not exists source text not null default 'download';
do $$ begin
  alter table public.user_coupons add constraint user_coupons_source_check check (source in ('download', 'admin', 'referral'));
exception when duplicate_object then null; end $$;
alter table public.user_coupons drop constraint if exists user_coupons_user_id_coupon_code_key;
create unique index if not exists user_coupons_download_once on public.user_coupons (user_id, coupon_code) where source = 'download';

drop policy if exists "claim active coupon" on public.user_coupons;
create policy "claim active coupon" on public.user_coupons for insert to authenticated with check (
  auth.uid() = user_id and used_at is null and source = 'download' and exists (
    select 1 from public.coupons c where c.code = coupon_code and c.active and c.claimable
      and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
  )
);

-- 주문: 여러 쿠폰 기록
alter table public.orders add column if not exists coupons jsonb not null default '[]';

-- 관리자 쿠폰 지급: 같은 쿠폰도 여러 장 지급 가능
create or replace function public.admin_give_coupon(target uuid, code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  insert into public.user_coupons (user_id, coupon_code, source) values (target, code, 'admin');
end $$;

-- 회원 쿠폰 목록(관리자): 받은 경로 포함
drop function if exists public.admin_member_coupons(uuid);
create function public.admin_member_coupons(target uuid)
returns table (coupon_code text, name text, claimed_at timestamptz, used_at timestamptz, valid_days int, ends_at timestamptz, source text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select uc.coupon_code, c.name, uc.claimed_at, uc.used_at, c.valid_days, c.ends_at, uc.source
    from public.user_coupons uc join public.coupons c on c.code = uc.coupon_code
    where uc.user_id = target order by uc.claimed_at desc;
end $$;
revoke all on function public.admin_member_coupons(uuid) from public, anon;
grant execute on function public.admin_member_coupons(uuid) to authenticated;

-- ===== 지인 소개 =====
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.referral_codes enable row level security;
revoke all on public.referral_codes from anon, authenticated;
grant select on public.referral_codes to authenticated;
drop policy if exists "own code" on public.referral_codes;
create policy "own code" on public.referral_codes for select to authenticated using (user_id = auth.uid() or public.is_admin());

create table if not exists public.referrals (
  id bigint generated always as identity primary key,
  referrer uuid references auth.users(id) on delete set null,
  referee uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz
);
alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;
drop policy if exists "own referrals" on public.referrals;
create policy "own referrals" on public.referrals for select to authenticated using (referrer = auth.uid() or referee = auth.uid() or public.is_admin());

-- 내 추천 코드 (없으면 만들기)
create or replace function public.my_referral_code() returns text
language plpgsql security definer set search_path = '' as $$
declare c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  if auth.uid() is null then raise exception 'login required' using errcode = '42501'; end if;
  select code into c from public.referral_codes where user_id = auth.uid();
  if c is not null then return c; end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1); end loop;
    begin
      insert into public.referral_codes (user_id, code) values (auth.uid(), c);
      return c;
    exception when unique_violation then
      select code into c from public.referral_codes where user_id = auth.uid();
      if c is not null then return c; end if;
    end;
  end loop;
end $$;
revoke all on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;

-- 가입 화면에서 코드 확인 (있는지만 알려줌)
create or replace function public.check_referral_code(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.referral_codes where code = upper(btrim(p_code)))
     and exists (select 1 from public.shop_settings s join public.coupons c on c.code = s.referral_coupon where c.active);
$$;
revoke all on function public.check_referral_code(text) from public;
grant execute on function public.check_referral_code(text) to anon, authenticated;

-- 가입할 때 추천 코드(raw_user_meta_data.ref_code)가 있으면 새 회원에게 쿠폰 지급
create or replace function public.handle_referral_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rc text := upper(btrim(coalesce(new.raw_user_meta_data->>'ref_code', ''))); rid uuid; cp text;
begin
  if rc = '' then return new; end if;
  begin
    select user_id into rid from public.referral_codes where code = rc;
    select s.referral_coupon into cp from public.shop_settings s join public.coupons c on c.code = s.referral_coupon where c.active;
    if rid is null or rid = new.id or cp is null then return new; end if;
    insert into public.referrals (referrer, referee) values (rid, new.id) on conflict (referee) do nothing;
    insert into public.user_coupons (user_id, coupon_code, source) values (new.id, cp, 'referral');
  exception when others then
    raise warning 'referral skipped: %', sqlerrm;  -- 추천 처리에 문제가 있어도 가입은 막지 않음
  end;
  return new;
end $$;
drop trigger if exists on_auth_user_referral on auth.users;
create trigger on_auth_user_referral after insert on auth.users for each row execute function public.handle_referral_signup();

-- 소개받은 친구의 첫 주문이 '입금 확인'되면 소개한 회원에게 쿠폰 지급
create or replace function public.orders_referral_reward() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; cp text;
begin
  if new.status in ('paid', 'preparing', 'shipping', 'delivered') and old.status = 'pending' and new.user_id is not null then
    select * into r from public.referrals where referee = new.user_id and rewarded_at is null and referrer is not null for update;
    if found then
      select s.referral_coupon into cp from public.shop_settings s join public.coupons c on c.code = s.referral_coupon where c.active;
      if cp is not null then
        insert into public.user_coupons (user_id, coupon_code, source) values (r.referrer, cp, 'referral');
        update public.referrals set rewarded_at = now() where id = r.id;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_referral_reward on public.orders;
create trigger orders_referral_reward after update on public.orders for each row execute function public.orders_referral_reward();

-- ===== 주문하기 (쿠폰 여러 장 지원) =====
drop function if exists public.place_order(jsonb, text, jsonb);
create or replace function public.place_order(p_items jsonb, p_coupons jsonb, p_order jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it jsonb; pid text; q int; pr record;
  lines jsonb := '[]'; subtotal int := 0; ship int; disc int := 0; ship_disc int := 0; d int;
  st record; cp record; uc record; expires timestamptz; cid bigint;
  used_ids bigint[] := '{}'; used_codes text[] := '{}'; clist jsonb := '[]';
  f_buyer text := btrim(coalesce(p_order->>'buyer_name', ''));
  f_phone text := btrim(coalesce(p_order->>'buyer_phone', ''));
  f_rname text := btrim(coalesce(p_order->>'recipient_name', ''));
  f_rphone text := btrim(coalesce(p_order->>'recipient_phone', ''));
  f_zip text := btrim(coalesce(p_order->>'zipcode', ''));
  f_addr1 text := btrim(coalesce(p_order->>'address1', ''));
  f_addr2 text := btrim(coalesce(p_order->>'address2', ''));
  f_memo text := btrim(coalesce(p_order->>'request_memo', ''));
  f_dep text := btrim(coalesce(p_order->>'depositor_name', ''));
  f_email text;
  o record;
begin
  if uid is null then raise exception 'login required' using errcode = '42501'; end if;
  select email into f_email from auth.users where id = uid;
  if f_buyer = '' or f_phone = '' or f_rname = '' or f_rphone = '' or f_addr1 = '' or f_dep = '' then
    raise exception 'missing field' using errcode = '22023'; end if;
  if length(f_buyer) > 40 or length(f_rname) > 40 or length(f_dep) > 40 or length(f_phone) > 20 or length(f_rphone) > 20
     or length(f_zip) > 10 or length(f_addr1) > 200 or length(f_addr2) > 200 or length(f_memo) > 200 then
    raise exception 'field too long' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'empty cart' using errcode = '22023'; end if;

  for it in select * from jsonb_array_elements(p_items) loop
    pid := it->>'id';
    q := (it->>'qty')::int;
    if q is null or q < 1 or q > 99 then raise exception 'bad qty' using errcode = '22023'; end if;
    if lines @> jsonb_build_array(jsonb_build_object('id', pid)) then raise exception 'duplicate item' using errcode = '22023'; end if;
    select * into pr from public.shop_products where id = pid and active;
    if not found then raise exception 'unavailable product: %', pid using errcode = 'P0002'; end if;
    lines := lines || jsonb_build_object('id', pr.id, 'name', pr.name, 'price', pr.price, 'qty', q);
    subtotal := subtotal + pr.price * q;
  end loop;

  select * into st from public.shop_settings where id;
  ship := case when st.free_shipping_over is not null and subtotal >= st.free_shipping_over then 0 else coalesce(st.shipping_fee, 0) end;

  if p_coupons is not null and jsonb_typeof(p_coupons) = 'array' and jsonb_array_length(p_coupons) > 0 then
    if jsonb_array_length(p_coupons) > 1 and not coalesce(st.coupon_stacking, false) then
      raise exception 'coupon stacking off' using errcode = 'P0001'; end if;
    if jsonb_array_length(p_coupons) > 10 then raise exception 'too many coupons' using errcode = 'P0001'; end if;
    for it in select * from jsonb_array_elements(p_coupons) loop
      cid := (it #>> '{}')::bigint;
      select * into uc from public.user_coupons where id = cid and user_id = uid for update;
      if not found or uc.used_at is not null then raise exception 'coupon unavailable' using errcode = 'P0001'; end if;
      if uc.coupon_code = any(used_codes) then raise exception 'coupon same kind' using errcode = 'P0001'; end if;
      select * into cp from public.coupons where code = uc.coupon_code and active;
      if not found then raise exception 'coupon unavailable' using errcode = 'P0001'; end if;
      expires := uc.claimed_at + make_interval(days => cp.valid_days);
      if cp.ends_at is not null and cp.ends_at < expires then expires := cp.ends_at; end if;
      if expires <= now() then raise exception 'coupon expired' using errcode = 'P0001'; end if;
      if subtotal < cp.min_order then raise exception 'coupon min order' using errcode = 'P0001'; end if;
      d := 0;
      if cp.type = 'amount' then d := cp.value;
      elsif cp.type = 'percent' then
        d := floor(subtotal * cp.value / 100.0 / 10) * 10;
        if cp.max_discount is not null then d := least(d, cp.max_discount); end if;
      elsif cp.type = 'shipping' then
        if ship = 0 or ship_disc > 0 then raise exception 'coupon not needed' using errcode = 'P0001'; end if;
        ship_disc := ship; d := ship;
      end if;
      if cp.type <> 'shipping' then
        d := least(d, subtotal - disc);  -- 상품 금액보다 많이 깎지 않음
        disc := disc + d;
      end if;
      used_ids := used_ids || uc.id;
      used_codes := used_codes || uc.coupon_code;
      clist := clist || jsonb_build_object('id', uc.id, 'code', cp.code, 'name', cp.name, 'discount', d);
    end loop;
  end if;

  insert into public.orders (user_id, status, items, subtotal, shipping_fee, discount, total, coupon_code, coupons, payment_method,
    buyer_name, buyer_phone, buyer_email, recipient_name, recipient_phone, zipcode, address1, address2, request_memo, depositor_name)
  values (uid, 'pending', lines, subtotal, ship, disc + ship_disc, subtotal + ship - disc - ship_disc,
    nullif(array_to_string(used_codes, ','), ''), clist, 'bank_transfer',
    f_buyer, f_phone, f_email, f_rname, f_rphone, nullif(f_zip, ''), f_addr1, nullif(f_addr2, ''), nullif(f_memo, ''), f_dep)
  returning * into o;

  if array_length(used_ids, 1) > 0 then
    update public.user_coupons set used_at = now(), order_id = o.id where id = any(used_ids);
  end if;
  return json_build_object('order_no', o.order_no, 'total', o.total);
end $$;
revoke all on function public.place_order(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, jsonb) to authenticated;

-- ===== 관리자: 회원 목록에 소개 정보 =====
drop function if exists public.admin_list_members();
create function public.admin_list_members()
returns table (id uuid, email text, name text, created_at timestamptz, last_sign_in_at timestamptz,
               is_admin boolean, coupons_owned bigint, coupons_used bigint, orders_count bigint, orders_total bigint,
               referred_by text, invites bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, (u.raw_user_meta_data->>'name')::text, u.created_at, u.last_sign_in_at,
           exists (select 1 from public.admins a where a.user_id = u.id),
           (select count(*) from public.user_coupons c where c.user_id = u.id),
           (select count(*) from public.user_coupons c where c.user_id = u.id and c.used_at is not null),
           (select count(*) from public.orders o where o.user_id = u.id and o.status not in ('cancelled', 'refunded')),
           (select coalesce(sum(o.total), 0) from public.orders o where o.user_id = u.id and o.status not in ('pending', 'cancelled', 'refunded')),
           (select ru.email::text from public.referrals r join auth.users ru on ru.id = r.referrer where r.referee = u.id),
           (select count(*) from public.referrals r where r.referrer = u.id)
    from auth.users u
    order by u.created_at desc;
end $$;
revoke all on function public.admin_list_members() from public, anon;
grant execute on function public.admin_list_members() to authenticated;

-- 대시보드 매출: 입금 확인일 기준
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = '' as $$
declare r json; m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select json_build_object(
    'members', (select count(*) from auth.users),
    'members_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'members_today', (select count(*) from auth.users where created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'),
    'orders_new', (select count(*) from public.orders where status in ('pending', 'paid')),
    'orders_preparing', (select count(*) from public.orders where status = 'preparing'),
    'orders_shipping', (select count(*) from public.orders where status = 'shipping'),
    'sales_month', (select coalesce(sum(total), 0) from public.orders where status in ('paid', 'preparing', 'shipping', 'delivered') and coalesce(paid_at, created_at) >= m0),
    'sales_total', (select coalesce(sum(total), 0) from public.orders where status in ('paid', 'preparing', 'shipping', 'delivered')),
    'coupons_active', (select count(*) from public.coupons where active),
    'coupons_claimed', (select count(*) from public.user_coupons),
    'coupons_used', (select count(*) from public.user_coupons where used_at is not null)
  ) into r;
  return r;
end $$;

-- 지인 소개 쿠폰 (5%) 기본값
insert into public.coupons (code, name, description, type, value, min_order, max_discount, valid_days, sort, claimable)
values ('FRIEND5', '지인 소개 5% 할인', '지인 소개로 받은 쿠폰', 'percent', 5, 0, null, 30, 4, false)
on conflict (code) do nothing;
update public.shop_settings set referral_coupon = 'FRIEND5' where id and referral_coupon is null;
