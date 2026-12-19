-- ===== 05. 매출 집계용: 입금 이후 상태로 바뀌면 입금일(paid_at) 기록 =====
create or replace function public.orders_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if new.status in ('paid', 'preparing', 'shipping', 'delivered') and new.paid_at is null then new.paid_at := now(); end if;
    if new.status in ('shipping', 'delivered') and new.shipped_at is null then new.shipped_at := now(); end if;
    if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
    if new.status in ('cancelled', 'refunded') and new.cancelled_at is null then new.cancelled_at := now(); end if;
  end if;
  return new;
end $$;
create index if not exists orders_paid_idx on public.orders (paid_at);
