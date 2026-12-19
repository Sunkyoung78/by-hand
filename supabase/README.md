# Supabase 데이터베이스 설정

이 SQL들은 이미 쇼핑몰 Supabase 프로젝트에 적용돼 있어요. 새 프로젝트를 만들 때 Supabase 대시보드 → SQL Editor에서 순서대로 실행하면 같은 구조가 만들어져요.

1. `01_coupons.sql` – 쿠폰(coupons), 회원이 받은 쿠폰(user_coupons), 기본 쿠폰 3종
2. `02_admin_orders.sql` – 관리자(admins), 주문(orders), 관리자 전용 함수
3. `03_place_order.sql` – 주문 가격 기준(shop_products, shop_settings), 주문하기·주문 취소 함수
4. `04_referral_stacking.sql` – 지인 소개(추천 코드·보상), 쿠폰 중복 사용 설정, 주문하기(쿠폰 여러 장)
5. `05_sales.sql` – 매출 집계용 입금일 기록
6. `06_traffic.sql` – 유입경로(방문 기록·집계), 주문·가입 경로 (주문하기 함수 최신판 포함)
7. `07_withdraw.sql` – 회원 탈퇴 (비밀번호 재확인, 진행 중 주문·관리자 차단, 탈퇴 사유 통계)

그다음:
- 관리자 지정: `insert into public.admins(user_id) select id from auth.users where email = '관리자 이메일';`
- 관리자 페이지 → 상품 → '주문 가격 맞추기'를 눌러 상품 가격·배송비를 등록
