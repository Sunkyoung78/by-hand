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
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>',
};

function renderHeader() {
  const el = document.getElementById("site-header");
  if (!el) return;
  el.innerHTML = `
  <div class="top-bar">💗 신상품 및 혜택을 안내해 드려요! 💗 <button class="top-bar-close" aria-label="닫기">✕</button></div>
  <header class="header">
    <div class="header-inner">
      <a href="index.html" class="logo">
        <span class="logo-sub">DIY HANDMADE SHOP</span>
        <span class="logo-main">${SHOP.name}</span>
        <span class="logo-since">${SHOP.since}</span>
      </a>
      <div class="header-icons">
        <a href="#" aria-label="검색">${icon.search}</a>
        <a href="#" aria-label="혜택" class="gift">${icon.gift}<span class="point-badge">+ 1,000</span></a>
        <a href="#" aria-label="마이페이지">${icon.user}</a>
        <a href="#" aria-label="장바구니" class="cart">${icon.cart}<span class="cart-count">${cartCount()}</span></a>
        <span class="lang">🇰🇷 KR ⌄</span>
      </div>
      <button class="menu-toggle" aria-label="메뉴">☰</button>
    </div>
    <nav class="gnb">
      <ul>
        ${CATEGORIES.map((c) => `<li><a href="index.html#${c.id}">${c.label}</a></li>`).join("")}
        <li><a href="#">게시판 메뉴</a></li>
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
        <p>토/일 · 법정공휴일 휴무</p>
        <p class="phone">000-0000-0000</p>
        <p>OPEN / 10:00 AM - 5 PM<br>BREAK / 12:00 PM - 1:00 PM<br>SAT, SUN, HOLIDAY OFF</p>
      </div>
      <div class="footer-col wide">
        <h4>COMPANY</h4>
        <p>상호 : ${SHOP.nameKo} (입력 예정) &nbsp; 대표자 : (입력 예정) &nbsp; 전화 : 000-0000-0000</p>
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

function renderBanners() {
  const el = document.getElementById("banners");
  el.innerHTML = BANNERS.map((b) => `<a href="${b.link}"><img src="${b.image}" alt="${b.alt}"></a>`).join("");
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

function renderInsta(id) {
  const el = document.getElementById(id);
  const imgs = [...PRODUCTS, ...PRODUCTS].slice(0, 12);
  el.innerHTML = imgs.map((p) => `<li><a href="#"><img src="${p.image}" alt="" loading="lazy"></a></li>`).join("");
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
        <dt>배송비</dt><dd>3,000원 (50,000원 이상 구매 시 무료)</dd>
        <dt>적립금</dt><dd>${won(Math.round(p.price * 0.01))} (1%)</dd>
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
  el.querySelector(".buy").onclick = () => toast("결제 기능은 준비 중이에요");
  renderGrid("related", PRODUCTS.filter((x) => x.id !== p.id).slice(0, 4));
}

renderHeader();
renderFooter();
