# By Hand — 핸드메이드 소품샵

사이트 주소: https://sunkyoung78.github.io/mellow-craft/

HTML/CSS/JS로만 만든 정적 사이트예요. 빌드 과정이 없고, GitHub Pages로 배포합니다.

## 파일 구조

| 경로 | 내용 |
| --- | --- |
| `index.html` | 메인 페이지 (배너, 신상품, 카테고리 베스트, 후기, 인스타그램) |
| `product.html` | 상품 상세 페이지 (`product.html?id=p01`) |
| `js/products.js` | **쇼핑몰 정보·상품·카테고리·배너 데이터 (주로 여기만 고치면 됩니다)** |
| `js/main.js` | 헤더, 푸터, 상품 카드, 장바구니 동작 |
| `css/style.css` | 디자인. 맨 위 `:root`에서 색상을 바꿀 수 있어요 |
| `images/products/` | 상품 사진 (900 × 900 정사각형, 파일 이름 = 상품 id) |

## 상품 추가·수정 방법

1. 사진을 `images/products/`에 `상품id.jpg` 이름으로 넣어요. 정사각형이 가장 잘 맞아요. (예: `new-basket.jpg`)
2. `js/products.js`의 `PRODUCTS` 목록에 한 줄을 추가해요. `id`는 사진 파일 이름과 같아야 해요.
3. 메인 배너는 `BANNERS`에서 문구·색상·보여 줄 상품 id를 바꿀 수 있어요.
4. '카테고리 베스트'에 나오는 상품은 `BEST` 목록에서 골라요.

## 아직 채워야 할 것

- 상품 설명 (`desc`): 사진을 보고 쓴 초안이라 소재·크기 등을 확인해 주세요
- 배송비 안내 (`SHOP.shippingInfo`), 인스타그램 계정 (`SHOP.instagram`)
- 푸터의 대표자, 주소, 사업자등록번호, 통신판매업 신고번호, 연락처, 계좌 (지금은 `(입력 예정)`)
- 장바구니와 찜은 방문자 브라우저에만 저장돼요. 실제 결제 기능은 없습니다.
