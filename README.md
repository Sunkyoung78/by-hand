# Mellow Craft — 핸드메이드 공예 쇼핑몰

HTML/CSS/JS로만 만든 정적 사이트예요. 빌드 과정이 없고, GitHub Pages로 배포합니다.

## 파일 구조

| 경로 | 내용 |
| --- | --- |
| `index.html` | 메인 페이지 (배너, 신상품, 카테고리 베스트, 후기, 인스타그램) |
| `product.html` | 상품 상세 페이지 (`product.html?id=p01`) |
| `js/products.js` | **상품·배너·카테고리 데이터 (주로 여기만 고치면 됩니다)** |
| `js/main.js` | 헤더, 푸터, 상품 카드, 장바구니 동작 |
| `css/style.css` | 디자인. 맨 위 `:root`에서 색상을 바꿀 수 있어요 |
| `images/products/` | 상품 사진 (지금은 임시 이미지) |
| `images/banners/` | 메인 배너 (권장 크기 950 × 520) |

## 실제 사진으로 바꾸는 방법

1. 사진을 `images/products/`에 넣어요. 정사각형이 가장 잘 맞아요. (예: `p01.jpg`)
2. `js/products.js`에서 해당 상품의 `image` 값을 `"images/products/p01.jpg"`로 바꿔요.
3. 배너는 `images/banners/`에 넣고 `BANNERS`의 `image`를 바꿔요.

## 아직 채워야 할 것

- 푸터의 상호, 대표자, 주소, 사업자등록번호, 통신판매업 신고번호, 계좌 (지금은 `(입력 예정)`)
- 쇼핑몰 이름과 로고 (`js/products.js`의 `SHOP`)
- 장바구니와 찜은 방문자 브라우저에만 저장돼요. 실제 결제 기능은 없습니다.
