// ===== 공통: 레이아웃(사이드 메뉴·헤더·푸터) / 상품 카드 / 장바구니 =====
const won = (n) => n.toLocaleString("ko-KR") + "원";
const num = (n) => n.toLocaleString("ko-KR");
const byId = (id) => PRODUCTS.find((p) => p.id === id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// 장바구니는 이 브라우저(localStorage)에만 저장됩니다. 실제 결제 기능은 아직 없어요.
const store = {
  get(key, def) { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } },
  set(key, v) { localStorage.setItem(key, JSON.stringify(v)); },
};
// ----- 장바구니 (이 브라우저에 저장) -----
const MAX_QTY = 99;
const getCart = () => store.get("cart", []).filter((i) => byId(i.id) && i.qty > 0);
const cartCount = () => getCart().reduce((s, i) => s + i.qty, 0);
function saveCart(cart) {
  store.set("cart", cart.map((i) => ({ id: i.id, qty: Math.min(MAX_QTY, Math.max(1, Math.floor(i.qty) || 1)) })));
  updateCartBadge();
}
function updateCartBadge() {
  const n = cartCount();
  document.querySelectorAll(".cart-count").forEach((el) => (el.textContent = n));
}
function addToCart(id, qty = 1, { silent = false } = {}) {
  const cart = getCart();
  const found = cart.find((i) => i.id === id);
  found ? (found.qty += qty) : cart.push({ id, qty });
  saveCart(cart);
  if (!silent) cartAddedLayer(byId(id));
}
// 담은 뒤 '쇼핑 계속하기 / 장바구니 보기'
function cartAddedLayer(p) {
  document.querySelector(".cart-layer")?.remove();
  const el = document.createElement("div");
  el.className = "cart-layer";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "장바구니 담기 완료");
  el.innerHTML = `
    <div class="cart-layer-box">
      <p class="cart-layer-title">장바구니에 담았어요</p>
      <div class="cart-layer-item"><img src="${p.image}" alt=""><span>${esc(p.name)}</span></div>
      <div class="cart-layer-btns">
        <button class="btn-line" data-act="close">CONTINUE SHOPPING</button>
        <a class="btn-dark" href="cart.html">VIEW CART</a>
      </div>
    </div>`;
  el.onclick = (e) => { if (e.target === el || e.target.dataset.act === "close") el.remove(); };
  document.addEventListener("keydown", function onKey(e) { if (e.key === "Escape") { el.remove(); document.removeEventListener("keydown", onKey); } });
  document.body.appendChild(el);
  el.querySelector("[data-act=close]").focus();
}
// 합계: 배송비가 정해지지 않았으면(null) '별도 안내'
function cartTotals(lines) {
  const subtotal = lines.reduce((s, i) => s + i.product.price * i.qty, 0);
  const fee = SHOP.shippingFee;
  const free = SHOP.freeShippingOver != null && subtotal >= SHOP.freeShippingOver;
  const shipping = fee == null ? null : subtotal === 0 || free ? 0 : fee;
  return { subtotal, shipping, total: subtotal + (shipping || 0) };
}
// 다른 탭에서 장바구니가 바뀌면 개수 맞추기
addEventListener("storage", (e) => { if (e.key === "cart") updateCartBadge(); });

function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1600);
}

const icon = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  cart: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  insta: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/></svg>',
};
const instaUrl = () => (SHOP.instagram ? `https://www.instagram.com/${SHOP.instagram}/` : "");
// 인스타그램 링크: 계정이 있으면 새 창으로 열고, 아직 없으면 '준비 중' 안내를 띄워요.
const instaAttrs = () => (instaUrl()
  ? `href="${instaUrl()}" target="_blank" rel="noopener"`
  : `href="#" data-soon="인스타그램"`);
const soon = (what) => toast(`${what} 기능은 준비 중이에요`);

// 왼쪽 메뉴 (PC: 왼쪽 고정 / 모바일: 서랍 메뉴)
function navHtml() {
  return `
    <ul class="side-menu">
      <li><a href="index.html#products">ALL ITEMS</a></li>
      ${CATEGORIES.map((c) => `<li><a href="index.html?cat=${c.id}">${c.en}</a></li>`).join("")}
    </ul>
    <ul class="side-menu">
      <li><a href="index.html#best">BEST</a></li>
      <li><a href="index.html#products">NEW ARRIVALS</a></li>
      <li><a href="coupon.html">COUPON</a></li>
      <li><a href="index.html#gallery">GALLERY</a></li>
      <li><a ${instaAttrs()}>INSTAGRAM</a></li>
    </ul>
    <form class="side-search" action="index.html" role="search">
      <input name="q" placeholder="SEARCH" aria-label="상품 검색">
      <button aria-label="검색">${icon.search}</button>
    </form>`;
}

// 오른쪽 정보 칸 (계좌·고객센터)
function infoHtml() {
  return `
    <dl class="side-info">
      <dt>ACCOUNT NO</dt>
      ${SHOP.bank?.account ? `<dd class="big">${esc(SHOP.bank.account)}</dd><dd>${esc(SHOP.bank.name)} · ${esc(SHOP.bank.holder)}</dd>` : "<dd>(입력 예정)</dd>"}
      <dt>CUSTOMER CENTER</dt>
      <dd class="big">T. (입력 예정)</dd>
      <dd>운영 시간 (입력 예정)</dd>
    </dl>
    <p class="side-copy">© ${SHOP.name}. ${SHOP.tagline}</p>`;
}

function renderHeader() {
  const el = document.getElementById("site-header");
  if (!el) return;
  el.innerHTML = `
  <aside class="side side-left">
    <a href="index.html" class="logo"><span class="logo-main">BY HAND</span><span class="logo-sub">${SHOP.tagline}</span></a>
    <nav>${navHtml()}</nav>
  </aside>
  <aside class="side side-right">${infoHtml()}</aside>

  <header class="topbar">
    <button class="m-only icon-btn" id="open-drawer" aria-label="메뉴">${icon.menu}</button>
    <a href="index.html" class="logo m-only"><span class="logo-main">BY HAND</span></a>
    <ul class="util">
      <li><a ${instaAttrs()} class="insta-link" aria-label="인스타그램">${icon.insta}</a></li>
      <li class="pc-only"><a href="login.html" class="acc-login">LOGIN</a></li>
      <li class="pc-only"><a href="join.html" class="acc-join">JOIN</a></li>
      <li><a href="cart.html" class="cart-link"><span class="pc-only">CART</span><span class="m-only">${icon.cart}</span><span class="cart-count">${cartCount()}</span></a></li>
      <li class="pc-only"><a href="mypage.html#my-orders">ORDER</a></li>
      <li class="pc-only"><a href="mypage.html" class="acc-my">MY SHOP</a></li>
    </ul>
  </header>

  <div class="drawer" id="drawer" aria-hidden="true">
    <div class="drawer-panel">
      <button class="icon-btn drawer-close" id="close-drawer" aria-label="닫기">${icon.close}</button>
      <a href="index.html" class="logo"><span class="logo-main">BY HAND</span><span class="logo-sub">${SHOP.tagline}</span></a>
      <ul class="side-menu drawer-account">
        <li><a href="login.html" class="acc-login">LOGIN</a></li>
        <li><a href="join.html" class="acc-join">JOIN</a></li>
        <li><a href="mypage.html" class="acc-my">MY SHOP</a></li>
        <li><a href="mypage.html#my-orders">ORDER</a></li>
      </ul>
      <nav>${navHtml()}</nav>
      ${infoHtml()}
    </div>
  </div>

  <div class="quick">
    <button data-go="top" aria-label="맨 위로">${icon.up}</button>
    <button data-go="bottom" aria-label="맨 아래로">${icon.down}</button>
  </div>`;

  const drawer = el.querySelector("#drawer");
  const setDrawer = (open) => { drawer.classList.toggle("open", open); drawer.setAttribute("aria-hidden", String(!open)); };
  el.querySelector("#open-drawer").onclick = () => setDrawer(true);
  el.querySelector("#close-drawer").onclick = () => setDrawer(false);
  drawer.onclick = (e) => { if (e.target === drawer) setDrawer(false); };
  el.querySelectorAll("[data-soon]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); soon(a.dataset.soon); }));
  el.querySelectorAll(".quick button").forEach((b) => (b.onclick = () =>
    scrollTo({ top: b.dataset.go === "top" ? 0 : document.body.scrollHeight, behavior: "smooth" })));
}

function renderFooter() {
  const el = document.getElementById("site-footer");
  if (!el) return;
  el.innerHTML = `
  <footer class="footer">
    <ul class="footer-links">
      <li><a href="index.html">HOME</a></li>
      <li><a href="#" data-soon="회사 소개">ABOUT US</a></li>
      <li><a href="#" data-soon="이용약관">AGREEMENT</a></li>
      <li><a href="#" data-soon="개인정보처리방침"><strong>PRIVACY POLICY</strong></a></li>
      <li><a href="#" data-soon="이용 안내">STORE GUIDE</a></li>
      <li><a ${instaAttrs()}>INSTAGRAM</a></li>
    </ul>
    <p class="footer-info">
      <span>COMPANY <b>${SHOP.name}</b></span>
      <span>OWNER <b>(입력 예정)</b></span>
      <span>BUSINESS LICENSE <b>(입력 예정)</b></span>
      <span>ONLINE BUSINESS LICENSE <b>(입력 예정)</b></span>
      <br>
      <span>TEL <b>(입력 예정)</b></span>
      <span>ADDRESS <b>(입력 예정)</b></span>
      <span>PRIVACY OFFICER <b>(입력 예정)</b></span>
    </p>
    <p class="footer-copy">Copyright © ${SHOP.name}. All rights reserved.</p>
  </footer>`;
  el.querySelectorAll("[data-soon]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); soon(a.dataset.soon); }));
}

// ===== 상품 카드 =====
function card(p) {
  return `
  <li class="card">
    <a href="product.html?id=${p.id}" class="card-thumb"><img src="${p.image}" alt="${esc(p.name)}" loading="lazy"></a>
    <div class="card-body">
      <a href="product.html?id=${p.id}" class="card-name">${esc(p.name)}</a>
      <p class="card-price">${p.originalPrice ? `<del>${num(p.originalPrice)}</del>` : ""}${num(p.price)}</p>
    </div>
  </li>`;
}

function renderGrid(id, list) {
  document.getElementById(id).innerHTML = list.map(card).join("");
}

// ===== 메인 =====
function renderHero() {
  const el = document.getElementById("hero");
  el.innerHTML = BANNERS.map((b) => {
    const p = byId(b.image);
    return `
    <a href="${b.link}" class="hero-item">
      <img src="${p.image}" alt="${esc(b.sub)}">
      <span class="hero-cap"><strong>${b.title}</strong><span>${b.sub}</span></span>
    </a>`;
  }).join("");
}

const SORTS = [
  { id: "new", label: "신상품", fn: () => 0 },
  { id: "low", label: "낮은가격", fn: (a, b) => a.price - b.price },
  { id: "high", label: "높은가격", fn: (a, b) => b.price - a.price },
  { id: "name", label: "상품명", fn: (a, b) => a.name.localeCompare(b.name, "ko") },
];

// 상품 목록: ?cat=rattan (카테고리), ?q=바구니 (검색), ?sort=low (정렬)
function renderProductList() {
  const params = new URLSearchParams(location.search);
  const c = CATEGORIES.find((x) => x.id === params.get("cat"));
  const q = (params.get("q") || "").trim();
  const sort = SORTS.find((s) => s.id === params.get("sort")) || SORTS[0];

  let list = PRODUCTS.filter((p) => (!c || p.category === c.id) && (!q || p.name.includes(q) || p.desc.includes(q)));
  list = [...list].sort(sort.fn);

  // 카테고리·검색 화면에서는 첫 화면 이미지·베스트·갤러리를 숨겨요
  const listing = !!(c || q);
  document.body.classList.toggle("is-listing", listing);
  document.getElementById("list-title").textContent = c ? c.en : q ? `SEARCH` : "NEW ARRIVALS";
  document.getElementById("list-sub").textContent = c ? c.label : q ? `'${q}' 검색 결과` : SHOP.slogan;
  document.getElementById("item-count").textContent = `${list.length} items`;

  const link = (s) => {
    const u = new URLSearchParams(params);
    s.id === "new" ? u.delete("sort") : u.set("sort", s.id);
    const qs = u.toString();
    return `index.html${qs ? `?${qs}` : ""}#products`;
  };
  document.getElementById("sorts").innerHTML = SORTS.map((s) =>
    `<li><a href="${link(s)}" class="${s === sort ? "on" : ""}">${s.label}</a></li>`).join("");

  document.getElementById("new-items").innerHTML = list.length
    ? list.map(card).join("")
    : `<li class="empty-note">찾는 상품이 없어요.</li>`;
}

// 인스타그램: 게시물 주소가 있으면 공식 임베드, 없으면 상품 사진으로 채워요.
function renderInsta(id) {
  const el = document.getElementById(id);
  const handle = document.getElementById("insta-handle");
  const follow = document.getElementById("insta-follow");
  const url = instaUrl();
  if (handle) handle.textContent = SHOP.instagram ? `@${SHOP.instagram}` : "Instagram · 계정 준비 중";
  if (follow) {
    follow.hidden = false;
    follow.href = url || "#";
    if (!url) follow.removeAttribute("target");
    follow.innerHTML = url ? `${icon.insta} FOLLOW @${esc(SHOP.instagram)}` : `${icon.insta} FOLLOW US ON INSTAGRAM`;
    follow.onclick = url ? null : (e) => { e.preventDefault(); soon("인스타그램"); };
  }
  const posts = (window.INSTAGRAM_POSTS || []).filter(Boolean).slice(0, 6);
  if (posts.length) {
    el.className = "insta-embeds";
    el.innerHTML = posts.map((u) =>
      `<li><blockquote class="instagram-media" data-instgrm-permalink="${esc(u)}" data-instgrm-version="14"><a href="${esc(u)}" target="_blank" rel="noopener">인스타그램에서 보기</a></blockquote></li>`).join("");
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
    return;
  }
  el.innerHTML = PRODUCTS.slice(0, 12).map((p) => {
    const href = url || `product.html?id=${p.id}`;
    const ext = url ? ' target="_blank" rel="noopener"' : "";
    return `<li><a href="${href}"${ext}><img src="${p.image}" alt="${esc(p.name)}" loading="lazy"></a></li>`;
  }).join("");
}

// ===== 상품 상세 =====
function renderDetail() {
  const id = new URLSearchParams(location.search).get("id");
  const p = byId(id) || PRODUCTS[0];
  const c = CATEGORIES.find((x) => x.id === p.category) || {};
  document.title = `${p.name} · ${SHOP.name}`;
  const el = document.getElementById("detail");
  el.innerHTML = `
    <div class="detail-img"><img src="${p.image}" alt="${esc(p.name)}"></div>
    <div class="detail-info">
      <p class="detail-cat"><a href="index.html?cat=${c.id}">${c.en || ""}</a></p>
      <h1>${esc(p.name)}</h1>
      <table class="detail-table">
        <tr><th>판매가</th><td><strong>${won(p.price)}</strong>${p.originalPrice ? ` <del>${won(p.originalPrice)}</del>` : ""}</td></tr>
        <tr><th>배송비</th><td>${esc(SHOP.shippingInfo)}</td></tr>
        <tr><th>제작</th><td>${SHOP.name} 핸드메이드</td></tr>
      </table>
      <p class="detail-desc">${esc(p.desc)}</p>
      <div class="detail-qty">
        <span>${esc(p.name)}</span>
        <div class="qty">
          <button data-q="-1" aria-label="수량 빼기">−</button><input type="number" value="1" min="1" aria-label="수량"><button data-q="1" aria-label="수량 더하기">+</button>
        </div>
      </div>
      <p class="detail-total">TOTAL <strong>${won(p.price)}</strong></p>
      <div class="detail-btns">
        <button class="btn-dark buy">BUY NOW</button>
        <button class="btn-line add-cart">ADD TO CART</button>
      </div>
    </div>`;
  const input = el.querySelector(".qty input");
  const total = el.querySelector(".detail-total strong");
  const update = () => { input.value = Math.min(MAX_QTY, Math.max(1, Math.floor(+input.value) || 1)); total.textContent = won(p.price * input.value); };
  el.querySelectorAll(".qty button").forEach((b) => (b.onclick = () => { input.value = +input.value + +b.dataset.q; update(); }));
  input.onchange = update;
  el.querySelector(".add-cart").onclick = () => addToCart(p.id, +input.value);
  el.querySelector(".buy").onclick = () => { addToCart(p.id, +input.value, { silent: true }); location.href = "cart.html"; };
  renderGrid("related", PRODUCTS.filter((x) => x.id !== p.id && x.category === p.category)
    .concat(PRODUCTS.filter((x) => x.id !== p.id && x.category !== p.category)).slice(0, 3));
}

// ----- 유입경로 기록 -----
// 손님이 어디서 왔는지(인스타그램·네이버·구글 등) 방문당 한 번 기록해요. 이름·이메일·IP는 남기지 않아요.
// 가입·주문 때도 마지막 유입경로(30일 유지)를 함께 저장해서 관리자 페이지 '유입경로'에서 봐요.
const CHANNELS = { instagram: "인스타그램", naver: "네이버", google: "구글", kakao: "카카오·다음", facebook: "페이스북", youtube: "유튜브", referral: "지인 소개", other: "기타 사이트", direct: "직접 방문", unknown: "기록 없음" };
const channelLabel = (k) => CHANNELS[k] || k;
function detectSource() {
  const q = new URLSearchParams(location.search);
  const alias = { ig: "instagram", insta: "instagram", fb: "facebook", kakaotalk: "kakao", daum: "kakao", yt: "youtube", blog: "naver" };
  const utm = (q.get("utm_source") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  if (utm) return { channel: alias[utm] || utm, detail: (q.get("utm_medium") || "").slice(0, 120), campaign: (q.get("utm_campaign") || "").slice(0, 80) };
  if (q.get("ref")) return { channel: "referral", detail: "", campaign: "" };
  let host = "";
  try { host = document.referrer ? new URL(document.referrer).hostname : ""; } catch { host = ""; }
  if (!host || host === location.hostname) return null;
  const rules = [[/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)naver\.(com|me)$/, "naver"], [/(^|\.)google\./, "google"], [/(^|\.)(daum\.net|kakao\.com)$/, "kakao"], [/(^|\.)(facebook\.com|fb\.me)$/, "facebook"], [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"]];
  const hit = rules.find(([re]) => re.test(host));
  return { channel: hit ? hit[1] : "other", detail: host.slice(0, 120), campaign: "" };
}
const currentSource = () => store.get("bh_src", { channel: "direct", detail: "" });
function trackVisit() {
  if (document.body.classList.contains("admin-body")) return;
  let src = null;
  try { src = detectSource(); } catch { src = null; }
  const now = Date.now(), saved = store.get("bh_src", null);
  if (src) store.set("bh_src", { ...src, at: now });
  else if (!saved || now - saved.at > 30 * 864e5) store.set("bh_src", { channel: "direct", detail: "", campaign: "", at: now });
  try { if (sessionStorage.getItem("bh_visit")) return; sessionStorage.setItem("bh_visit", "1"); } catch { return; }
  if (!window.AUTH?.supabaseUrl || !AUTH.anonKey) return;
  const v = src || { channel: "direct", detail: "", campaign: "" };
  fetch(`${AUTH.supabaseUrl}/rest/v1/visits`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: AUTH.anonKey, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      channel: v.channel, detail: v.detail || null, campaign: v.campaign || null,
      landing: (location.pathname.split("/").pop() || "index.html").slice(0, 120),
      device: matchMedia("(max-width: 1024px)").matches ? "mobile" : "pc",
    }),
  }).catch(() => {});
}

renderHeader();
renderFooter();
trackVisit();
