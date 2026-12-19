// ===== 공통: 헤더 / 푸터 / 상품 카드 / 장바구니 =====
const won = (n) => n.toLocaleString("ko-KR") + "원";
const discount = (p) => p.originalPrice ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;

// 장바구니·찜은 이 브라우저(localStorage)에만 저장됩니다. 실제 결제 기능은 없어요.
const store = {
  get(key, def) { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } },
  set(key, v) { localStorage.setItem(key, JSON.stringify(v)); },
};
const cartCount = () => store.get("cart", []).reduce((s, i) => s + i.qty, 0);
function addToCart(id, qty = 1) {
  const cart = store.get("cart", []);
  const found = cart.find((i) => i.id === id);
  found ? (found.qty += qty) : cart.push({ id, qty });
  store.set("cart", cart);
  document.querySelectorAll(".cart-count").forEach((el) => (el.textContent = cartCount()));
  toast("장바구니에 담았어요 🛒");
}
// 장바구니 한 줄씩 상품 정보와 합쳐서 돌려줘요 (없어진 상품은 빼요)
function cartLines(cart = store.get("cart", [])) {
  return cart.map((i) => ({ ...i, product: PRODUCTS.find((p) => p.id === i.id) })).filter((i) => i.product);
}
function orderTotals(lines) {
  const subtotal = lines.reduce((s, i) => s + i.product.price * i.qty, 0);
  const free = SHOP.freeShippingOver != null && subtotal >= SHOP.freeShippingOver;
  const shipping = subtotal === 0 || free ? 0 : SHOP.shippingFee || 0;
  return { subtotal, shipping, total: subtotal + shipping };
}
function updateCartBadge() {
  document.querySelectorAll(".cart-count").forEach((el) => (el.textContent = cartCount()));
}
function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1600);
}

const icon = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  gift: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.5 11h11L21 7H6.5"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg>',
  insta: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>',
};

function renderHeader() {
  const el = document.getElementById("site-header");
  if (!el) return;
  el.innerHTML = `
  <div class="top-bar">🤍 손으로 만든 소품을 소개해요 · ${SHOP.name} 🤍 <button class="top-bar-close" aria-label="닫기">✕</button></div>
  <header class="header">
    <div class="header-inner">
      <a href="index.html" class="logo">
        <span class="logo-sub">HANDMADE SHOP</span>
        <span class="logo-main">${SHOP.name}</span>
        <span class="logo-since">${SHOP.tagline}</span>
      </a>
      <div class="header-icons">
        <a href="#" aria-label="검색">${icon.search}</a>
        ${instaUrl() ? `<a href="${instaUrl()}" target="_blank" rel="noopener" aria-label="인스타그램">${icon.insta}</a>` : ""}
        <a href="#" aria-label="마이페이지">${icon.user}</a>
        <a href="cart.html" aria-label="장바구니" class="cart">${icon.cart}<span class="cart-count">${cartCount()}</span></a>
        <span class="lang">🇰🇷 KR ⌄</span>
      </div>
      <button class="menu-toggle" aria-label="메뉴">☰</button>
    </div>
    <nav class="gnb">
      <ul>
        ${CATEGORIES.map((c) => `<li><a href="index.html?cat=${c.id}#products">${c.label}</a></li>`).join("")}
        <li><a href="index.html#products">✨ 전체 상품</a></li>
      </ul>
    </nav>
  </header>
  <div class="quick">
    <button data-go="top" aria-label="맨 위로">︿</button>
    <button data-go="recent" aria-label="최근 본 상품">◷</button>
    <button data-go="bottom" aria-label="맨 아래로">﹀</button>
  </div>`;
  el.querySelector(".top-bar-close").onclick = (e) => e.target.closest(".top-bar").remove();
  el.querySelector(".menu-toggle").onclick = () => el.querySelector(".gnb").classList.toggle("open");
  el.querySelectorAll(".quick button").forEach((b) => (b.onclick = () => {
    if (b.dataset.go === "top") scrollTo({ top: 0, behavior: "smooth" });
    if (b.dataset.go === "bottom") scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    if (b.dataset.go === "recent") toast("최근 본 상품이 없어요");
  }));
}

function renderFooter() {
  const el = document.getElementById("site-footer");
  if (!el) return;
  el.innerHTML = `
  <footer class="footer">
    <div class="footer-cols">
      <div class="footer-col">
        <h4>C / S CENTER</h4>
        <p>배송 · 교환 반품 · 제품 문의</p>
        <a href="#" class="kakao-btn">카카오톡 상담하기</a>
        <p class="phone">000-0000-0000</p>
        <p>운영 시간 : (입력 예정)</p>
      </div>
      <div class="footer-col wide">
        <h4>COMPANY</h4>
        <p>상호 : ${SHOP.name} &nbsp; 대표자 : (입력 예정) &nbsp; 전화 : 000-0000-0000</p>
        <p>주소 : (입력 예정)</p>
        <p>사업자등록번호 : 000-00-00000 &nbsp; 통신판매업 신고 : (입력 예정)</p>
        <p>개인정보보호책임자 : (입력 예정)</p>
        <p class="copy">Copyright © ${SHOP.name}. All rights reserved.</p>
      </div>
      <div class="footer-col">
        <h4>BANK INFO</h4>
        <p>(은행명) 000-000000-00-000</p>
        <p>예금주 : (입력 예정)</p>
      </div>
    </div>
    <div class="footer-box">RETURN &amp; EXCHANGE</div>
    <ul class="footer-links">
      <li><a href="#">회사소개</a></li><li><a href="#">이용약관</a></li>
      <li><a href="#"><strong>개인정보처리방침</strong></a></li><li><a href="#">이용안내</a></li>
      ${instaUrl() ? `<li><a href="${instaUrl()}" target="_blank" rel="noopener">Instagram</a></li>` : ""}
    </ul>
  </footer>`;
}

function card(p) {
  const d = discount(p);
  const liked = store.get("likes", []).includes(p.id);
  return `
  <li class="card">
    <div class="card-media">
      <a href="product.html?id=${p.id}" class="card-thumb">
        <img src="${p.image}" alt="${p.name}" loading="lazy">
        ${d ? `<span class="badge">${d}%</span>` : ""}
      </a>
      <button class="like ${liked ? "on" : ""}" data-id="${p.id}" aria-label="찜하기">${icon.heart}<span>${p.likes + (liked ? 1 : 0)}</span></button>
    </div>
    <a href="product.html?id=${p.id}" class="card-name">${p.name}</a>
    <p class="card-price">
      ${p.originalPrice ? `<del>${won(p.originalPrice)}</del>` : ""}
      <strong>${won(p.price)}</strong>
    </p>
  </li>`;
}

function bindLikes(root) {
  root.querySelectorAll(".like").forEach((b) => (b.onclick = () => {
    const likes = store.get("likes", []);
    const id = b.dataset.id;
    const p = PRODUCTS.find((x) => x.id === id);
    const on = !likes.includes(id);
    store.set("likes", on ? [...likes, id] : likes.filter((x) => x !== id));
    document.querySelectorAll(`.like[data-id="${id}"]`).forEach((el) => {
      el.classList.toggle("on", on);
      el.querySelector("span").textContent = p.likes + (on ? 1 : 0);
    });
  }));
}

const byId = (id) => PRODUCTS.find((p) => p.id === id);

function renderBanners() {
  const el = document.getElementById("banners");
  el.innerHTML = BANNERS.map((b) => `
    <a href="${b.link}#products" class="banner" style="--bg:${b.bg};--accent:${b.color}">
      <div class="banner-text">
        <span class="banner-kicker">${SHOP.name}</span>
        <strong class="banner-title">${b.title}</strong>
        <span class="banner-sub">${b.sub}</span>
        <span class="banner-more">SHOP NOW →</span>
      </div>
      <div class="banner-imgs n${b.images.length}">
        ${b.images.map((id) => `<img src="${byId(id).image}" alt="${byId(id).name}">`).join("")}
      </div>
    </a>`).join("");
}

// 메인의 상품 목록 (?cat=rattan 처럼 카테고리로 거를 수 있어요)
function renderProductList() {
  const cat = new URLSearchParams(location.search).get("cat");
  const c = CATEGORIES.find((x) => x.id === cat);
  const list = c ? PRODUCTS.filter((p) => p.category === c.id) : PRODUCTS;
  document.getElementById("list-title").textContent = c ? c.label : "전체 상품";
  const tabs = document.getElementById("cat-tabs");
  tabs.innerHTML = [{ id: "", label: "전체" }, ...CATEGORIES].map((x) =>
    `<a href="index.html${x.id ? `?cat=${x.id}` : ""}#products" class="${(x.id || null) === (c ? c.id : null) ? "on" : ""}">${x.label}</a>`).join("");
  renderGrid("new-items", list);
}

function renderGrid(id, list) {
  const el = document.getElementById(id);
  el.innerHTML = list.map(card).join("");
  bindLikes(el);
}

function renderCarousel(id, list) {
  const track = document.getElementById(id);
  track.innerHTML = list.map(card).join("");
  bindLikes(track);
  const wrap = track.closest(".carousel");
  let page = 0;
  const pages = () => Math.ceil(track.children.length / perPage());
  const perPage = () => (innerWidth < 768 ? 2 : 4);
  const go = (n) => {
    page = (n + pages()) % pages();
    track.style.transform = `translateX(-${page * 100}%)`;
  };
  wrap.querySelector(".prev").onclick = () => go(page - 1);
  wrap.querySelector(".next").onclick = () => go(page + 1);
  addEventListener("resize", () => go(0));
}

const instaUrl = () => (SHOP.instagram ? `https://www.instagram.com/${SHOP.instagram}/` : "");

// 인스타그램: 게시물 주소가 있으면 공식 임베드, 없으면 상품 사진으로 채워요.
function renderInsta(id) {
  const el = document.getElementById(id);
  const handle = document.getElementById("insta-handle");
  const follow = document.getElementById("insta-follow");
  const url = instaUrl();
  if (handle) handle.textContent = SHOP.instagram ? `@${SHOP.instagram}` : "인스타그램 계정 (입력 예정)";
  if (follow) {
    follow.hidden = !url;
    follow.href = url || "#";
    follow.innerHTML = `${icon.insta} @${SHOP.instagram} 팔로우하기`;
  }
  const posts = (window.INSTAGRAM_POSTS || []).filter(Boolean).slice(0, 6);
  if (posts.length) {
    el.className = "insta-embeds";
    el.innerHTML = posts.map((u) =>
      `<li><blockquote class="instagram-media" data-instgrm-permalink="${u}" data-instgrm-version="14"><a href="${u}" target="_blank" rel="noopener">인스타그램에서 보기</a></blockquote></li>`).join("");
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
    return;
  }
  el.innerHTML = PRODUCTS.slice(0, 12).map((p) => {
    const href = url || `product.html?id=${p.id}`;
    const ext = url ? ' target="_blank" rel="noopener"' : "";
    return `<li><a href="${href}"${ext}><img src="${p.image}" alt="${p.name}" loading="lazy">${url ? `<span class="insta-hover">${icon.insta}</span>` : ""}</a></li>`;
  }).join("");
}

function renderDetail() {
  const id = new URLSearchParams(location.search).get("id");
  const p = PRODUCTS.find((x) => x.id === id) || PRODUCTS[0];
  document.title = `${p.name} · ${SHOP.name}`;
  const d = discount(p);
  const el = document.getElementById("detail");
  el.innerHTML = `
    <div class="detail-img"><img src="${p.image}" alt="${p.name}"></div>
    <div class="detail-info">
      <p class="detail-cat">${(CATEGORIES.find((c) => c.id === p.category) || {}).label || ""}</p>
      <h1>${p.name}</h1>
      <p class="detail-price">
        ${d ? `<span class="detail-rate">${d}%</span>` : ""}
        <strong>${won(p.price)}</strong>
        ${p.originalPrice ? `<del>${won(p.originalPrice)}</del>` : ""}
      </p>
      <p class="detail-desc">${p.desc}</p>
      <dl class="detail-meta">
        <dt>배송비</dt><dd>${SHOP.shippingInfo}</dd>
        <dt>제작</dt><dd>${SHOP.name} 핸드메이드</dd>
      </dl>
      <div class="qty">
        <button data-q="-1" aria-label="수량 빼기">−</button><input type="number" value="1" min="1" aria-label="수량"><button data-q="1" aria-label="수량 더하기">+</button>
      </div>
      <p class="detail-total">총 상품금액 <strong>${won(p.price)}</strong></p>
      <div class="detail-btns">
        <button class="btn-line add-cart">장바구니</button>
        <button class="btn-fill buy">구매하기</button>
      </div>
    </div>`;
  const input = el.querySelector(".qty input");
  const total = el.querySelector(".detail-total strong");
  const update = () => { input.value = Math.max(1, +input.value || 1); total.textContent = won(p.price * input.value); };
  el.querySelectorAll(".qty button").forEach((b) => (b.onclick = () => { input.value = +input.value + +b.dataset.q; update(); }));
  input.oninput = update;
  el.querySelector(".add-cart").onclick = () => addToCart(p.id, +input.value);
  el.querySelector(".buy").onclick = () => { location.href = `checkout.html?buy=${p.id}&qty=${+input.value}`; };
  renderGrid("related", PRODUCTS.filter((x) => x.id !== p.id).slice(0, 4));
}

renderHeader();
renderFooter();
