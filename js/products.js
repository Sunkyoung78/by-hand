// ===== 쇼핑몰 정보 =====
window.SHOP = {
  name: "By Hand",
  tagline: "핸드메이드 소품샵",
  slogan: "Handmade with care",       // 섹션 제목 아래 작은 영문 문구
  // 인스타그램 아이디 (@ 빼고). 예: "byhand_official"
  // 넣으면 헤더·푸터의 인스타그램 아이콘, 'Follow' 버튼, 사진 링크가 이 계정으로 연결돼요.
  instagram: "",
  shippingInfo: "4,000원 (50,000원 이상 무료)", // 상세 페이지에 보이는 문구. 예: "3,000원 (50,000원 이상 무료)"
  shippingFee: 4000,            // 장바구니 합계에 더할 배송비(원). 예: 3000 (정해지기 전에는 null → '별도 안내')
  freeShippingOver: 50000,       // 이 금액 이상이면 배송비 무료. 예: 50000 (없으면 null)
  // ※ 배송비·상품 가격을 바꾸면 관리자 페이지 → 상품 → '주문 가격 맞추기'를 한 번 눌러 주세요.

  // 계좌이체(무통장입금) 받을 계좌. 비워 두면 '입금 계좌는 따로 안내드려요'로 보여요.
  bank: {
    name: "",      // 은행 이름. 예: "국민은행"
    account: "",   // 계좌번호. 예: "123456-01-234567"
    holder: "",    // 예금주. 예: "홍길동(바이핸드)"
    dueDays: 3,    // 주문 후 며칠 안에 입금해야 하는지
  },
  cardPayment: false, // 카드결제를 연결하면 true로 바꿔요 (지금은 '준비 중'으로 보임)
};

// ===== 로그인 (Supabase) =====
// Supabase 프로젝트를 만든 뒤 Project Settings → API(또는 Data API)에서 두 값을 복사해 넣으세요.
// anonKey(publishable key)는 공개돼도 괜찮은 키예요. 'service_role'(secret) 키는 절대 넣지 마세요.
// 비워 두면 로그인 화면에 '준비 중' 안내가 떠요. 자세한 설정은 README의 '로그인' 부분을 보세요.
window.AUTH = {
  supabaseUrl: "https://jluvzqubjdvyqxkcrfcu.supabase.co",  // 예: "https://abcdefghijk.supabase.co"
  anonKey: "sb_publishable_0qGSkLOel6WJOlPV5AxmxA_5tvHAc_7",      // 예: "eyJhbGciOi..." 또는 "sb_publishable_..."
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
  { id: "rattan", en: "RATTAN", label: "라탄공예" },
  { id: "knit", en: "KNIT", label: "뜨개" },
  { id: "fabric", en: "LINEN & FABRIC", label: "린넨·패브릭" },
  { id: "pouch", en: "POUCH", label: "파우치" },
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

// ===== 메인 이미지 (첫 화면 3칸) =====
// image: 보여 줄 상품 id, link: 누르면 갈 곳
window.BANNERS = [
  { title: "RATTAN COLLECTION", sub: "손으로 엮은 라탄 바구니와 소품", image: "petal-basket", link: "index.html?cat=rattan" },
  { title: "KNIT & LACE", sub: "한 코씩 떠서 만든 가방과 도일리", image: "mocha-knit-bag", link: "index.html?cat=knit" },
  { title: "LINEN DAYS", sub: "린넨으로 만든 가방 · 앞치마 · 키링", image: "linen-check-bag", link: "index.html?cat=fabric" },
];
