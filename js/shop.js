// ===== 장바구니 · 주문서 · 결제 결과 =====
// 결제는 토스페이먼츠 결제위젯(v2)을 써요. 설정은 js/products.js의 PAYMENT에 있어요.

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isTestKey = () => /^test_/.test(PAYMENT.clientKey || "");
const pageUrl = (file) => new URL(file, location.href).href.split("?")[0];

function totalsHtml(t) {
  return `
    <dt>상품 금액</dt><dd>${won(t.subtotal)}</dd>
    <dt>배송비</dt><dd>${t.shipping ? won(t.shipping) : "무료"}</dd>
    <dt class="grand">총 결제 금액</dt><dd class="grand">${won(t.total)}</dd>`;
}

function lineHtml(i, editable) {
  const p = i.product;
  return `
  <li class="line" data-id="${p.id}">
    <a href="product.html?id=${p.id}" class="line-img"><img src="${p.image}" alt="${esc(p.name)}"></a>
    <div class="line-info">
      <a href="product.html?id=${p.id}" class="line-name">${esc(p.name)}</a>
      <span class="line-price">${won(p.price)}</span>
    </div>
    ${editable
      ? `<div class="qty"><button data-q="-1" aria-label="수량 빼기">−</button><input type="number" value="${i.qty}" min="1" aria-label="수량"><button data-q="1" aria-label="수량 더하기">+</button></div>`
      : `<span class="line-qty">${i.qty}개</span>`}
    <strong class="line-sum">${won(p.price * i.qty)}</strong>
    ${editable ? `<button class="line-del" aria-label="삭제">✕</button>` : ""}
  </li>`;
}

// ---------- 장바구니 ----------
function renderCart() {
  const el = document.getElementById("cart");
  const lines = cartLines();
  if (!lines.length) {
    el.innerHTML = `<p class="empty-note">장바구니가 비어 있어요.</p><div class="center"><a href="index.html#products" class="pill-btn">상품 보러 가기</a></div>`;
    return;
  }
  const t = orderTotals(lines);
  el.innerHTML = `
    <ul class="cart-lines">${lines.map((i) => lineHtml(i, true)).join("")}</ul>
    <div class="cart-bottom">
      <dl class="summary-dl">${totalsHtml(t)}</dl>
      <div class="detail-btns">
        <a href="index.html#products" class="btn-line">계속 쇼핑하기</a>
        <a href="checkout.html" class="btn-fill">주문하기</a>
      </div>
    </div>`;
  const save = (id, qty) => {
    const cart = store.get("cart", []).map((i) => (i.id === id ? { ...i, qty } : i)).filter((i) => i.qty > 0);
    store.set("cart", cart);
    updateCartBadge();
    renderCart();
  };
  el.querySelectorAll(".line").forEach((row) => {
    const id = row.dataset.id;
    const input = row.querySelector("input");
    row.querySelectorAll(".qty button").forEach((b) => (b.onclick = () => save(id, Math.max(1, +input.value + +b.dataset.q))));
    input.onchange = () => save(id, Math.max(1, Math.floor(+input.value) || 1));
    row.querySelector(".line-del").onclick = () => save(id, 0);
  });
}

// ---------- 주문서 ----------
async function renderCheckout() {
  const q = new URLSearchParams(location.search);
  const buyId = q.get("buy");
  const lines = buyId
    ? cartLines([{ id: buyId, qty: Math.max(1, Math.floor(+q.get("qty")) || 1) }])
    : cartLines();
  const el = document.getElementById("checkout");
  if (!lines.length) {
    el.innerHTML = `<p class="empty-note">주문할 상품이 없어요.</p><div class="center"><a href="index.html#products" class="pill-btn">상품 보러 가기</a></div>`;
    return;
  }
  document.getElementById("test-notice").hidden = !isTestKey();
  const t = orderTotals(lines);
  document.getElementById("order-lines").innerHTML = lines.map((i) => lineHtml(i, false)).join("");
  document.getElementById("totals").innerHTML = totalsHtml(t);

  const form = document.getElementById("order-form");
  const same = document.getElementById("same-as-buyer");
  const recv = document.getElementById("receiver-fields");
  same.onchange = () => {
    recv.hidden = same.checked;
    recv.querySelectorAll("input").forEach((i) => (i.required = !same.checked));
  };
  document.getElementById("find-addr").onclick = () => openPostcode(form);

  const payBtn = document.getElementById("pay-btn");
  const errEl = document.getElementById("pay-error");
  const showError = (msg) => { errEl.textContent = msg; errEl.hidden = !msg; };

  if (typeof TossPayments !== "function") {
    showError("결제창을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
    return;
  }

  let widgets;
  try {
    const toss = TossPayments(PAYMENT.clientKey);
    widgets = toss.widgets({ customerKey: TossPayments.ANONYMOUS });
    await widgets.setAmount({ currency: "KRW", value: t.total });
    await Promise.all([
      widgets.renderPaymentMethods({ selector: "#payment-method", variantKey: "DEFAULT" }),
      widgets.renderAgreement({ selector: "#agreement", variantKey: "AGREEMENT" }),
    ]);
    payBtn.disabled = false;
    payBtn.textContent = `${won(t.total)} 결제하기`;
  } catch (e) {
    showError(`결제창을 불러오지 못했어요. (${e.message || e})`);
    return;
  }

  payBtn.onclick = async () => {
    showError("");
    const order = readOrderForm(form, same.checked);
    if (order.error) { showError(order.error); return; }
    const orderId = `BH${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
    const orderName = lines.length > 1 ? `${lines[0].product.name} 외 ${lines.length - 1}건` : lines[0].product.name;
    // 결제 후 돌아왔을 때 금액·주문 내용을 확인하려고 이 브라우저에 잠깐 저장해요.
    sessionStorage.setItem("pendingOrder", JSON.stringify({
      orderId, orderName, amount: t.total, totals: t, fromCart: !buyId,
      lines: lines.map((i) => ({ id: i.id, qty: i.qty, name: i.product.name, price: i.product.price })),
      buyer: order,
    }));
    try {
      await widgets.requestPayment({
        orderId,
        orderName,
        successUrl: pageUrl("order-success.html"),
        failUrl: pageUrl("order-fail.html"),
        customerName: order.name,
        customerEmail: order.email || undefined,
        customerMobilePhone: order.phone,
      });
    } catch (e) {
      // 구매자가 결제창을 닫은 경우 등
      if (e && e.code !== "USER_CANCEL") showError(e.message || "결제를 진행하지 못했어요.");
    }
  };
}

function readOrderForm(form, same) {
  const v = (n) => (form.elements[n]?.value || "").trim();
  const digits = (s) => s.replace(/\D/g, "");
  const o = {
    name: v("name"), phone: digits(v("phone")), email: v("email"),
    receiver: same ? v("name") : v("receiver"),
    receiverPhone: same ? digits(v("phone")) : digits(v("receiverPhone")),
    zip: v("zip"), addr1: v("addr1"), addr2: v("addr2"), memo: v("memo"),
  };
  if (!o.name) return { error: "주문자 이름을 입력해 주세요." };
  if (!/^01\d{8,9}$/.test(o.phone)) return { error: "휴대폰 번호를 정확히 입력해 주세요. (예: 01012345678)" };
  if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) return { error: "이메일 주소를 확인해 주세요." };
  if (!o.receiver || !/^0\d{8,10}$/.test(o.receiverPhone)) return { error: "받는 분 이름과 연락처를 입력해 주세요." };
  if (!o.zip || !o.addr1) return { error: "배송 주소를 입력해 주세요." };
  return o;
}

// 카카오(다음) 우편번호 검색. 불러오지 못하면 직접 입력하면 돼요.
function openPostcode(form) {
  const open = () => new daum.Postcode({
    oncomplete: (d) => {
      form.elements.zip.value = d.zonecode;
      form.elements.addr1.value = d.roadAddress || d.jibunAddress;
      form.elements.addr2.focus();
    },
  }).open();
  if (window.daum && daum.Postcode) return open();
  const s = document.createElement("script");
  s.src = "https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
  s.onload = open;
  s.onerror = () => toast("주소 검색을 불러오지 못했어요. 직접 입력해 주세요.");
  document.body.appendChild(s);
}

// ---------- 결제 결과 ----------
async function renderSuccess() {
  const el = document.getElementById("result");
  const q = new URLSearchParams(location.search);
  const paymentKey = q.get("paymentKey"), orderId = q.get("orderId"), amount = +q.get("amount");
  const pending = JSON.parse(sessionStorage.getItem("pendingOrder") || "null");

  if (!paymentKey || !pending || pending.orderId !== orderId || pending.amount !== amount) {
    el.innerHTML = `<h1>주문 정보를 확인할 수 없어요</h1><p>결제 금액이나 주문번호가 맞지 않아요. 결제가 되었는지 판매자에게 문의해 주세요.</p><a href="index.html" class="pill-btn">홈으로</a>`;
    return;
  }

  let confirmed = false;
  if (PAYMENT.confirmUrl) {
    el.innerHTML = `<p class="empty-note">결제를 승인하고 있어요…</p>`;
    try {
      const res = await fetch(PAYMENT.confirmUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentKey, orderId, amount }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `HTTP ${res.status}`);
      confirmed = true;
    } catch (e) {
      el.innerHTML = `<h1>결제 승인에 실패했어요</h1><p>${esc(e.message)}</p><p>카드에서 돈이 빠져나가지 않았어요. 다시 시도해 주세요.</p><a href="${backToCheckoutUrl()}" class="pill-btn">주문서로 돌아가기</a>`;
      return;
    }
  }

  sessionStorage.removeItem("pendingOrder");
  if (pending.fromCart) { store.set("cart", []); updateCartBadge(); }
  const b = pending.buyer;
  el.innerHTML = `
    <div class="result-icon">🧺</div>
    <h1>${confirmed ? "주문이 완료됐어요" : "테스트 결제가 끝났어요"}</h1>
    ${confirmed ? "" : `<p class="test-notice">🧪 테스트 결제라서 실제로 돈이 빠져나가지 않았고, 주문도 접수되지 않았어요.</p>`}
    <dl class="summary-dl result-dl">
      <dt>주문번호</dt><dd>${esc(orderId)}</dd>
      <dt>주문 상품</dt><dd>${pending.lines.map((l) => `${esc(l.name)} × ${l.qty}`).join("<br>")}</dd>
      <dt>받는 분</dt><dd>${esc(b.receiver)} (${esc(b.receiverPhone)})</dd>
      <dt>배송지</dt><dd>[${esc(b.zip)}] ${esc(b.addr1)} ${esc(b.addr2)}</dd>
      ${totalsHtml(pending.totals)}
    </dl>
    <a href="index.html" class="pill-btn">쇼핑 계속하기</a>`;
}

// 결제 실패 후 '주문서로 돌아가기'가 원래 주문(바로 구매/장바구니)으로 가도록
function backToCheckoutUrl() {
  const p = JSON.parse(sessionStorage.getItem("pendingOrder") || "null");
  return p && !p.fromCart && p.lines.length === 1 ? `checkout.html?buy=${p.lines[0].id}&qty=${p.lines[0].qty}` : "checkout.html";
}

function renderFail() {
  const el = document.getElementById("result");
  const q = new URLSearchParams(location.search);
  const code = q.get("code") || "", msg = q.get("message") || "결제가 완료되지 않았어요.";
  el.innerHTML = `
    <div class="result-icon">😢</div>
    <h1>결제가 완료되지 않았어요</h1>
    <p>${esc(msg)}</p>
    ${code ? `<p class="muted">오류 코드: ${esc(code)}</p>` : ""}
    <p>카드에서 돈이 빠져나가지 않았어요.</p>
    <a href="${backToCheckoutUrl()}" class="pill-btn">주문서로 돌아가기</a>`;
}
