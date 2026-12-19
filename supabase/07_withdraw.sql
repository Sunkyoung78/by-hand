-- ===== 07. 회원 탈퇴 =====
-- 탈퇴하면 계정·쿠폰·초대 코드가 지워지고, 주문 기록은 회원 연결만 끊긴 채 남아요.
-- (전자상거래법: 계약·대금결제·배송 기록 5년 보관. orders.user_id 는 on delete set null)

-- 탈퇴 사유 통계용. 누가 탈퇴했는지는 남기지 않아요 (이름·이메일·아이디 없음).
create table if not exists public.withdrawals (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reason text check (length(reason) <= 40),
  memo text check (length(memo) <= 200)
);
alter table public.withdrawals enable row level security;
revoke all on public.withdrawals from anon, authenticated;
grant select on public.withdrawals to authenticated;
drop policy if exists "admin reads withdrawals" on public.withdrawals;
create policy "admin reads withdrawals" on public.withdrawals for select to authenticated using (public.is_admin());

-- 본인 탈퇴: 비밀번호를 서버에서 다시 확인해요 (로그인된 화면만으로는 탈퇴 불가).
create or replace function public.delete_my_account(p_password text, p_reason text default null, p_memo text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pw text;
begin
  if uid is null then raise exception 'login required'; end if;
  select encrypted_password into pw from auth.users where id = uid;
  if pw is null or pw = '' or p_password is null
     or pw <> extensions.crypt(p_password, pw) then
    raise exception 'wrong password';
  end if;
  if exists (select 1 from public.admins where user_id = uid) then
    raise exception 'admin cannot withdraw';
  end if;
  if exists (select 1 from public.orders where user_id = uid
             and status in ('pending', 'paid', 'preparing', 'shipping')) then
    raise exception 'order in progress';
  end if;
  insert into public.withdrawals (reason, memo)
  values (left(nullif(trim(p_reason), ''), 40), left(nullif(trim(p_memo), ''), 200));
  delete from auth.users where id = uid;   -- 쿠폰·초대 코드는 cascade, 주문은 user_id 만 비워져요
end $$;
revoke all on function public.delete_my_account(text, text, text) from public, anon;
grant execute on function public.delete_my_account(text, text, text) to authenticated;
