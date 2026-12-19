-- ===== 주문에 필요한 가격·배송비 (서버 기준값) =====
create table if not exists public.shop_products (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  price integer not null check (price >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.shop_products enable row level security;
revoke all on public.shop_products from anon, authenticated;
grant select on public.shop_products to anon, authenticated;
grant insert, update, delete on public.shop_products to authenticated;
drop policy if exists "products readable" on public.shop_products;
create policy "products readable" on public.shop_products for select to anon, authenticated using (true);
drop policy if exists "admin write products" on public.shop_products;
create policy "admin write products" on public.shop_products for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.shop_settings (
  id boolean primary key default true check (id),
  shipping_fee integer not null default 0 check (shipping_fee >= 0),
  free_shipping_over integer check (free_shipping_over is null or free_shipping_over >= 0),
  updated_at timestamptz not null default now()
);
alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from anon, authenticated;
grant select on public.shop_settings to anon, authenticated;
grant insert, update on public.shop_settings to authenticated;
drop policy if exists "settings readable" on public.shop_settings;
create policy "settings readable" on public.shop_settings for select to anon, authenticated using (true);
drop policy if exists "admin write settings" on public.shop_settings;
create policy "admin write settings" on public.shop_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
insert into public.shop_settings (id, shipping_fee, free_shipping_over) values (true, 4000, 50000) on conflict (id) do nothing;

-- ===== 주문 보강 =====
alter table public.orders add column if not exists depositor_name text;
alter table public.user_coupons add column if not exists order_id bigint references public.orders(id) on delete set null;

-- 주문 취소되면 그 주문에 쓴 쿠폰을 되돌려 줌
create or replace function public.orders_restore_coupon() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.user_coupons set used_at = null, order_id = null where order_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists orders_restore_coupon on public.orders;
create trigger orders_restore_coupon after update on public.orders for each row execute function public.orders_restore_coupon();

-- ===== 주문하기 (계좌이체) =====
create or replace function public.place_order(p_items jsonb, p_coupon text, p_order jsonb)
returns json language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it jsonb; pid text; q int; pr record;
  lines jsonb := '[]'; subtotal int := 0; ship int; disc int := 0;
  st record; cp record; uc record; expires timestamptz;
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

  if nullif(btrim(coalesce(p_coupon, '')), '') is not null then
    select * into uc from public.user_coupons where user_id = uid and coupon_code = p_coupon for update;
    if not found or uc.used_at is not null then raise exception 'coupon unavailable' using errcode = 'P0001'; end if;
    select * into cp from public.coupons where code = p_coupon and active;
    if not found then raise exception 'coupon unavailable' using errcode = 'P0001'; end if;
    expires := uc.claimed_at + make_interval(days => cp.valid_days);
    if cp.ends_at is not null and cp.ends_at < expires then expires := cp.ends_at; end if;
    if expires <= now() then raise exception 'coupon expired' using errcode = 'P0001'; end if;
    if subtotal < cp.min_order then raise exception 'coupon min order' using errcode = 'P0001'; end if;
    if cp.type = 'amount' then disc := least(cp.value, subtotal);
    elsif cp.type = 'percent' then
      disc := floor(subtotal * cp.value / 100.0 / 10) * 10;
      if cp.max_discount is not null then disc := least(disc, cp.max_discount); end if;
      disc := least(disc, subtotal);
    elsif cp.type = 'shipping' then
      if ship = 0 then raise exception 'coupon not needed' using errcode = 'P0001'; end if;
      disc := ship;
    end if;
  end if;

  insert into public.orders (user_id, status, items, subtotal, shipping_fee, discount, total, coupon_code, payment_method,
    buyer_name, buyer_phone, buyer_email, recipient_name, recipient_phone, zipcode, address1, address2, request_memo, depositor_name)
  values (uid, 'pending', lines, subtotal, ship, disc, subtotal + ship - disc, nullif(btrim(coalesce(p_coupon, '')), ''), 'bank_transfer',
    f_buyer, f_phone, f_email, f_rname, f_rphone, nullif(f_zip, ''), f_addr1, nullif(f_addr2, ''), nullif(f_memo, ''), f_dep)
  returning * into o;

  if o.coupon_code is not null then
    update public.user_coupons set used_at = now(), order_id = o.id where user_id = uid and coupon_code = o.coupon_code;
  end if;
  return json_build_object('order_no', o.order_no, 'total', o.total);
end $$;
revoke all on function public.place_order(jsonb, text, jsonb) from public, anon;
grant execute on function public.place_order(jsonb, text, jsonb) to authenticated;

-- 손님이 입금 전 주문 취소
create or replace function public.cancel_my_order(p_order_no text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'cancelled'
   where order_no = p_order_no and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'cannot cancel' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.cancel_my_order(text) from public, anon;
grant execute on function public.cancel_my_order(text) to authenticated;
