// ===== 상품 데이터 =====
// 실제 사진이 준비되면 image 경로만 바꾸면 됩니다. (예: "images/products/p01.jpg")
// price: 판매가, originalPrice: 할인 전 가격(할인 없으면 null)
window.SHOP = {
  name: "Mellow Craft",
  nameKo: "멜로우크래프트",
  since: "SINCE 2026",
};

window.CATEGORIES = [
  { id: "knit", label: "🧸 뜨개·인형" },
  { id: "resin", label: "💎 레진아트" },
  { id: "beads", label: "📿 비즈공예" },
  { id: "ceramic", label: "🏺 도자기" },
  { id: "flower", label: "🌸 압화·플라워" },
  { id: "candle", label: "🕯️ 캔들·디퓨저" },
  { id: "wood", label: "🪵 우드공예" },
  { id: "tool", label: "✂️ 도구·포장" },
];

window.PRODUCTS = [
  {
    id: "p01", category: "resin", name: "레진 꽃잎 키링",
    price: 8900, originalPrice: null, likes: 12, isNew: true,
    image: "images/products/p01.svg",
    desc: "말린 꽃잎을 투명 레진에 담아 만든 키링이에요. 하나하나 손으로 만들어 꽃잎 모양이 조금씩 달라요.",
  },
  {
    id: "p02", category: "beads", name: "파스텔 비즈 팔찌 키트",
    price: 9600, originalPrice: 12000, likes: 8, isNew: true,
    image: "images/products/p02.svg",
    desc: "파스텔톤 유리 비즈와 우레탄 줄, 설명서가 함께 들어 있는 DIY 키트예요. 팔찌 2개를 만들 수 있어요.",
  },
  {
    id: "p03", category: "ceramic", name: "미니 도자기 화병",
    price: 18000, originalPrice: null, likes: 21, isNew: true,
    image: "images/products/p03.svg",
    desc: "물레로 빚어 구운 손바닥만 한 화병이에요. 드라이플라워 한두 송이를 꽂기 좋아요.",
  },
  {
    id: "p04", category: "wood", name: "마크라메 벽걸이",
    price: 24000, originalPrice: null, likes: 5, isNew: true,
    image: "images/products/p04.svg",
    desc: "면 로프를 손으로 매듭지어 만든 벽걸이예요. 원목 봉이 함께 들어 있어요.",
  },
  {
    id: "p05", category: "knit", name: "뜨개 토끼 인형 키링",
    price: 11900, originalPrice: 15000, likes: 34, isNew: true,
    image: "images/products/p05.svg",
    desc: "보송한 실로 한 코씩 뜬 토끼 키링이에요. 가방이나 파우치에 달기 좋은 크기예요.",
  },
  {
    id: "p06", category: "flower", name: "압화 엽서 세트 (5장)",
    price: 6500, originalPrice: null, likes: 3, isNew: true,
    image: "images/products/p06.svg",
    desc: "직접 말린 들꽃을 올려 만든 엽서 5장 세트예요. 봉투가 함께 들어 있어요.",
  },
  {
    id: "p07", category: "wood", name: "우드 버닝 코스터 2종",
    price: 9800, originalPrice: null, likes: 9, isNew: true,
    image: "images/products/p07.svg",
    desc: "원목에 인두로 그림을 새긴 코스터 2개 세트예요.",
  },
  {
    id: "p08", category: "candle", name: "라벤더 소이 캔들",
    price: 11200, originalPrice: 14000, likes: 17, isNew: true,
    image: "images/products/p08.svg",
    desc: "소이 왁스와 라벤더 향으로 만든 캔들이에요. 약 25시간 동안 탈 수 있어요.",
  },
];

window.BANNERS = [
  { image: "images/banners/b01.svg", alt: "뜨개 인형 키링 컬렉션", link: "product.html?id=p05" },
  { image: "images/banners/b02.svg", alt: "꽃잎 레진 키트", link: "product.html?id=p01" },
  { image: "images/banners/b03.svg", alt: "미니 도자기", link: "product.html?id=p03" },
];
