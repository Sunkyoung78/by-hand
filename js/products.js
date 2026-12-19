// ===== 쇼핑몰 정보 =====
window.SHOP = {
  name: "By Hand",
  tagline: "핸드메이드 소품샵",
  // 인스타그램 아이디 (@ 빼고). 예: "byhand_official"
  // 넣으면 헤더·푸터의 인스타그램 아이콘, 'Follow' 버튼, 사진 링크가 이 계정으로 연결돼요.
  instagram: "",
  shippingInfo: "(입력 예정)", // 상세 페이지에 보이는 문구. 예: "3,000원 (50,000원 이상 무료)"
  shippingFee: 0,               // 주문서에서 더해지는 배송비(원). 예: 3000
  freeShippingOver: null,       // 이 금액 이상이면 배송비 무료. 예: 50000 (없으면 null)
};

// ===== 카드 결제 (토스페이먼츠) =====
// 지금은 토스페이먼츠 '테스트 키'라서 결제창은 실제처럼 뜨지만 돈은 빠져나가지 않아요.
// 실제 판매를 하려면: 사업자 등록 → 토스페이먼츠 가입·계약 → 받은 '라이브 클라이언트 키(live_gck_...)'로 바꾸고
// 결제 승인 서버(confirmUrl)를 연결해야 해요. 자세한 내용은 README의 '카드 결제' 부분을 보세요.
window.PAYMENT = {
  clientKey: "test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm", // 토스페이먼츠 공식 문서용 테스트 키
  confirmUrl: "", // 결제 승인 서버 주소 (실제 판매 시 필요). 비어 있으면 테스트 결제로 표시돼요.
};

// ===== 인스타그램 게시물 =====
// 메인 'Instagram' 칸에 보여 줄 게시물 주소를 넣으면, 인스타그램 공식 임베드로 실제 게시물이 보여요.
// 게시물 주소는 인스타그램 앱에서 게시물 ⋯ → '링크 복사'로 얻을 수 있어요. (최대 6개 권장, 공개 계정만 가능)
// 비워 두면 상품 사진으로 채워져요.
window.INSTAGRAM_POSTS = [
  // "https://www.instagram.com/p/XXXXXXXXXXX/",
];

// ===== 카테고리 =====
window.CATEGORIES = [
  { id: "rattan", label: "🧺 라탄공예" },
  { id: "knit", label: "🧶 뜨개" },
  { id: "fabric", label: "🧵 린넨·패브릭" },
  { id: "pouch", label: "👝 파우치" },
];

// ===== 상품 =====
// price: 판매가 / originalPrice: 할인 전 가격 (할인 없으면 null)
// 사진은 images/products/ 폴더에 있어요. 정사각형(900×900)으로 맞춰 두었어요.
// desc(설명)는 사진을 보고 쓴 초안이에요. 소재·크기 등을 자유롭게 고쳐 주세요.
window.PRODUCTS = [
  { id: "ribbon-keyring", category: "fabric", name: "린넨 리본 키링", price: 25000, originalPrice: null, likes: 0,
    desc: "린넨 리본에 진주 비즈 줄과 스마일 꽃, 곰돌이 참을 달아 만든 키링이에요." },
  { id: "rattan-mirror", category: "rattan", name: "다각 라탄 거울", price: 55000, originalPrice: null, likes: 0,
    desc: "라탄을 땋아 테두리를 두른 육각 거울이에요." },
  { id: "linen-apron", category: "fabric", name: "체크 린넨 앞치마", price: 40000, originalPrice: null, likes: 0,
    desc: "블루 체크 린넨으로 만든 앞치마예요. 앞주머니가 달려 있어요." },
  { id: "quilted-pouch", category: "pouch", name: "퀼팅 파우치", price: 35000, originalPrice: null, likes: 0,
    desc: "블랙 퀼팅 원단으로 만든 파우치에 손뜨개 눈꽃 장식을 달았어요." },
  { id: "rattan-tray", category: "rattan", name: "타원 라탄 트레이", price: 65000, originalPrice: null, likes: 0,
    desc: "라탄을 촘촘히 엮어 만든 타원형 트레이예요." },
  { id: "round-basket", category: "rattan", name: "원형 바구니", price: 40000, originalPrice: null, likes: 0,
    desc: "원목 바닥 위로 라탄을 엮어 올린 원형 바구니예요." },
  { id: "petal-basket", category: "rattan", name: "꽃잎 바구니", price: 55000, originalPrice: null, likes: 0,
    desc: "가장자리가 꽃잎처럼 물결치는 라탄 바구니예요." },
  { id: "ruffle-holder", category: "rattan", name: "러플 다용도 꽂이", price: 55000, originalPrice: null, likes: 0,
    desc: "윗부분을 러플 모양으로 엮은 라탄 꽂이예요. 필기구나 드라이플라워를 꽂아 두기 좋아요." },
  { id: "mocha-knit-bag", category: "knit", name: "모카 뜨개 가방", price: 95000, originalPrice: null, likes: 0,
    desc: "모카색 실로 한 코씩 떠서 만든 손가방이에요." },
  { id: "lace-doily", category: "knit", name: "레이스 도일리", price: 10000, originalPrice: null, likes: 0,
    desc: "꽃 모양으로 뜬 레이스 도일리예요. 컵받침이나 장식용으로 쓰기 좋아요." },
  { id: "waterproof-pouch", category: "pouch", name: "방수 파우치", price: 40000, originalPrice: null, likes: 0,
    desc: "방수 원단으로 만든 넉넉한 크기의 파우치예요." },
  { id: "linen-check-bag", category: "fabric", name: "린넨 체크 가방", price: 40000, originalPrice: null, likes: 0,
    desc: "체크 린넨으로 만든 손가방이에요." },
].map((p) => ({ ...p, image: `images/products/${p.id}.jpg` }));

// '카테고리 베스트'에 보여 줄 상품 (순서대로)
window.BEST = ["mocha-knit-bag", "ruffle-holder", "ribbon-keyring", "quilted-pouch",
  "petal-basket", "linen-check-bag", "lace-doily", "rattan-mirror"];

// ===== 메인 배너 =====
// images: 배너에 보여 줄 상품 id (2~3개)
window.BANNERS = [
  { title: "Rattan Collection", sub: "손으로 엮은 라탄 바구니와 소품", bg: "#f5ede1", color: "#b5895a",
    images: ["petal-basket", "ruffle-holder", "rattan-mirror"], link: "index.html?cat=rattan" },
  { title: "Knit & Lace", sub: "한 코씩 떠서 만든 가방과 도일리", bg: "#fbeee8", color: "#c98a7a",
    images: ["mocha-knit-bag", "lace-doily"], link: "index.html?cat=knit" },
  { title: "Linen Days", sub: "린넨으로 만든 가방 · 앞치마 · 키링", bg: "#e9eff8", color: "#5f82c0",
    images: ["linen-check-bag", "linen-apron", "ribbon-keyring"], link: "index.html?cat=fabric" },
];
