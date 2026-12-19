-- ===== 06. 고객 유입경로 =====
-- 방문 기록: 경로(채널)·상세(사이트/캠페인)·첫 페이지·기기만. 이름·이메일·IP는 저장하지 않아요.
create table if not exists public.visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  channel text not null check (channel ~ '^[a-z0-9_-]{1,40}$'),
  detail text check (length(detail) <= 120),
  campaign text check (length(campaign) <= 80),
  landing text check (length(landing) <= 120),
  device text check (device in ('pc', 'mobile'))
);
create index if not exists visits_created_idx on public.visits (created_at);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant insert (channel, detail, campaign, landing, device) on public.visits to anon, authenticated;
grant select on public.visits to authenticated;
drop policy if exists "anyone logs visit" on public.visits;
create policy "anyone logs visit" on public.visits for insert to anon, authenticated with check (true);
drop policy if exists "admin reads visits" on public.visits;
create policy "admin reads visits" on public.visits for select to authenticated using (public.is_admin());

-- 주문에 유입경로
alter table public.orders add column if not exists source text;
alter table public.orders add column if not exists source_detail text;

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
  f_src text := left(nullif(btrim(coalesce(p_order->>'source', '')), ''), 40);
  f_srcd text := left(nullif(btrim(coalesce(p_order->>'source_detail', '')), ''), 120);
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
    buyer_name, buyer_phone, buyer_email, recipient_name, recipient_phone, zipcode, address1, address2, request_memo, depositor_name, source, source_detail)
  values (uid, 'pending', lines, subtotal, ship, disc + ship_disc, subtotal + ship - disc - ship_disc,
    nullif(array_to_string(used_codes, ','), ''), clist, 'bank_transfer',
    f_buyer, f_phone, f_email, f_rname, f_rphone, nullif(f_zip, ''), f_addr1, nullif(f_addr2, ''), nullif(f_memo, ''), f_dep, f_src, f_srcd)
  returning * into o;

  if array_length(used_ids, 1) > 0 then
    update public.user_coupons set used_at = now(), order_id = o.id where id = any(used_ids);
  end if;
  return json_build_object('order_no', o.order_no, 'total', o.total);
end $$;
revoke all on function public.place_order(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, jsonb) to authenticated;


-- 유입경로 집계 (관리자)
create or replace function public.admin_traffic(p_from timestamptz, p_to timestamptz)
returns json language plpgsql stable security definer set search_path = '' as $$
declare r json;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select json_build_object(
    'visits', (select coalesce(json_agg(x), '[]') from (
        select channel, coalesce(detail, '') detail, coalesce(campaign, '') campaign, device, count(*) n
        from public.visits where created_at >= p_from and created_at < p_to group by 1, 2, 3, 4) x),
    'landing', (select coalesce(json_agg(x), '[]') from (
        select coalesce(landing, '/') landing, count(*) n from public.visits
        where created_at >= p_from and created_at < p_to group by 1 order by 2 desc limit 15) x),
    'daily', (select coalesce(json_agg(x), '[]') from (
        select to_char(created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD') d, count(*) n from public.visits
        where created_at >= p_from and created_at < p_to group by 1) x),
    'signups', (select coalesce(json_agg(x), '[]') from (
        select coalesce(nullif(raw_user_meta_data->>'signup_source', ''), 'unknown') channel, count(*) n
        from auth.users where created_at >= p_from and created_at < p_to group by 1) x),
    'orders', (select coalesce(json_agg(x), '[]') from (
        select coalesce(source, 'unknown') channel, count(*) n, coalesce(sum(total), 0) amount
        from public.orders where status in ('paid', 'preparing', 'shipping', 'delivered')
          and paid_at >= p_from and paid_at < p_to group by 1) x)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_traffic(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_traffic(timestamptz, timestamptz) to authenticated;

-- 회원 목록에 가입 경로
drop function if exists public.admin_list_members();
create function public.admin_list_members()
returns table (id uuid, email text, name text, created_at timestamptz, last_sign_in_at timestamptz,
               is_admin boolean, coupons_owned bigint, coupons_used bigint, orders_count bigint, orders_total bigint,
               referred_by text, invites bigint, signup_source text)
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
           (select count(*) from public.referrals r where r.referrer = u.id),
           (u.raw_user_meta_data->>'signup_source')::text
    from auth.users u
    order by u.created_at desc;
end $$;
revoke all on function public.admin_list_members() from public, anon;
grant execute on function public.admin_list_members() to authenticated;
