# By Hand — 핸드메이드 소품샵

사이트 주소: https://sunkyoung78.github.io/by-hand/

HTML/CSS/JS로만 만든 정적 사이트예요. 빌드 과정이 없고, GitHub Pages로 배포합니다.

## 파일 구조

| 경로 | 내용 |
| --- | --- |
| `index.html` | 메인 페이지 (첫 화면 사진, 베스트, 전체 상품·카테고리·검색·정렬, 갤러리) |
| `product.html` | 상품 상세 페이지 (`product.html?id=p01`) |
| `js/products.js` | **쇼핑몰 정보·상품·카테고리·배너 데이터 (주로 여기만 고치면 됩니다)** |
| `js/main.js` | 헤더, 푸터, 상품 카드, 장바구니 담기·개수 |
| `cart.html`, `js/cart.js` | 장바구니 페이지 (수량 변경, 선택·전체 삭제, 합계) |
| `js/auth.js` | 로그인·회원가입·비밀번호 찾기·마이페이지 (Supabase) |
| `login.html` `join.html` `reset.html` `mypage.html` | 회원 페이지 |
| `assets/vendor/` | Supabase 공식 라이브러리 (MIT) |
| `css/style.css` | 디자인. 맨 위 `:root`에서 색상과 양옆 메뉴 폭을 바꿀 수 있어요 |
| `images/products/` | 상품 사진 (900 × 900 정사각형, 파일 이름 = 상품 id) |

## 상품 추가·수정 방법

1. 사진을 `images/products/`에 `상품id.jpg` 이름으로 넣어요. 정사각형이 가장 잘 맞아요. (예: `new-basket.jpg`)
2. `js/products.js`의 `PRODUCTS` 목록에 한 줄을 추가해요. `id`는 사진 파일 이름과 같아야 해요.
3. 첫 화면의 큰 사진 3칸은 `BANNERS`에서 문구와 보여 줄 상품 id를 바꿀 수 있어요.
4. '카테고리 베스트'에 나오는 상품은 `BEST` 목록에서 골라요.

## 인스타그램 연동

`js/products.js`에서 두 곳만 채우면 돼요.

1. `SHOP.instagram`에 인스타그램 아이디를 넣어요. (`@` 빼고, 예: `"byhand_official"`)
   → 헤더·푸터에 인스타그램 아이콘이 생기고, 'Instagram' 칸의 사진과 '팔로우하기' 버튼이 계정으로 연결돼요.
2. (선택) `INSTAGRAM_POSTS`에 보여 줄 게시물 주소를 넣어요. (앱에서 게시물 ⋯ → 링크 복사, 최대 6개)
   → 인스타그램 공식 임베드로 실제 게시물이 보여요. 공개 계정의 게시물만 보여요.

게시물 주소를 비워 두면 상품 사진으로 채워져요.

## 로그인 (Supabase) 설정

로그인은 Supabase 프로젝트(`jluvzqubjdvyqxkcrfcu`)에 연결돼 있어요. 사이트 주소·돌아올 주소·비밀번호 최소 8자는 설정을 마쳤어요.

지금은 **이메일 인증 없이 가입하면 바로 로그인**되도록 설정돼 있어요. (Authentication → Sign In / Providers → Email → "Confirm email" 꺼짐)
SMTP를 연결한 뒤에는 "Confirm email"을 다시 켜는 걸 권장해요. 사이트 코드는 두 경우 모두 처리하게 만들어 두었어요.

⚠️ Supabase 무료 기본 메일은 **프로젝트 팀원 이메일로만** 발송돼요. 일반 손님이 가입 인증 메일과 비밀번호 재설정 메일을 받으려면 아래 5번의 SMTP 연결이 필요해요. (메일 문구를 한국어로 바꾸는 것도 SMTP를 연결해야 가능해요)

아래는 처음부터 다시 설정할 때의 순서예요.

1. https://supabase.com 에서 가입하고 **New project**를 만들어요. (Region은 Seoul 추천, 무료 플랜으로 충분해요)
2. **Project Settings → API(Data API)** 에서 두 값을 복사해 `js/products.js`의 `AUTH`에 넣어요.
   - `Project URL` → `supabaseUrl`
   - `anon public` 키(또는 `publishable` 키) → `anonKey`
   - ⚠️ `service_role`/`secret` 키는 절대 넣지 마세요. 사이트에 넣으면 누구나 볼 수 있어요.
3. **Authentication → URL Configuration**
   - Site URL: `https://sunkyoung78.github.io/by-hand/`
   - Redirect URLs에 추가: `https://sunkyoung78.github.io/by-hand/**`
4. **Authentication → Sign In / Providers → Email**이 켜져 있는지 확인해요.
   - "Confirm email"을 켜 두면 가입 후 인증 메일의 링크를 눌러야 로그인할 수 있어요. (권장)
5. (권장) 기본 메일 발송은 시간당 몇 통으로 제한돼 있어요. 실제 운영 전에 **Authentication → Emails → SMTP Settings**에서 메일 발송 서비스를 연결하고, 메일 문구를 한국어로 바꿔 주세요.

회원 정보(이름·이메일)는 Supabase의 Authentication → Users에서 볼 수 있어요.
가입 화면의 개인정보 수집·이용 동의 문구는 실제 개인정보처리방침에 맞게 확인해 주세요.

## 장바구니
- 상세 페이지 **ADD TO CART** → '쇼핑 계속하기 / 장바구니 보기' 창, **BUY NOW** → 담고 바로 장바구니로 이동
- 담긴 상품은 방문자 브라우저(localStorage)에 저장돼요. 로그인 없이 쓸 수 있고, 다른 기기와는 공유되지 않아요.
- 배송비: `js/products.js`의 `SHOP.shippingFee`(예: `3000`)와 `SHOP.freeShippingOver`(예: `50000`)를 넣으면 합계에 반영돼요. `null`이면 '주문 시 안내 / 배송비 별도'로 보여요.
- **ORDER** 버튼은 결제 기능을 붙이기 전까지 '준비 중' 안내만 띄워요. (결제 작업은 `wip/card-payment` 브랜치에 보관 중)

## 아직 채워야 할 것

- 상품 설명 (`desc`): 사진을 보고 쓴 초안이라 소재·크기 등을 확인해 주세요
- 배송비 안내 (`SHOP.shippingInfo`, `SHOP.shippingFee`, `SHOP.freeShippingOver`), 인스타그램 계정 (`SHOP.instagram`, 위 설명 참고)
- 푸터의 대표자, 주소, 사업자등록번호, 통신판매업 신고번호, 연락처, 계좌 (지금은 `(입력 예정)`)
- 장바구니는 방문자 브라우저에만 저장돼요. 실제 결제 기능은 아직 없습니다.
