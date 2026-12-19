// ===== 주문 (계좌이체) =====
// 주문서(order.html) → 주문 완료·상세(order-detail.html) → 마이페이지 주문 내역
// 금액(상품 가격·배송비·쿠폰 할인)은 서버(place_order 함수)가 다시 계산해서 저장해요.

const ORDER_STATUS = {
  pending: "입금 대기",
  paid: "입금 확인",
  preparing: "배송 준비중",
  shipping: "배송중",
  delivered: "배송 완료",
  cancelled: "주문 취소",
  refunded: "환불 완료",
};
const PAY_METHOD = { bank_transfer: "계좌이체", card: "카드결제" };
const TRACK_URL = {
  "CJ대한통운": "https://trace.cjlogistics.com/next/tracking.html?wblNo=",
  "우체국택배": "https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=",
  "한진택배": "https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2=",
  "롯데택배": "https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=",
  "로젠택배": "https://www.ilogen.com/web/personal/trace/",
};
const statusBadge = (s) => `<span class="o-st o-st-${s}">${ORDER_STATUS[s] || esc(s)}</span>`;
const orderDate = (v) => new Date(v).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
const payDue = (o) => new Date(new Date(o.created_at).getTime() + (SHOP.bank?.dueDays || 3) * 864e5);
const phoneOk = (v) => /^[0-9-]{9,14}$/.test(v) && v.replace(/\D/g, "").length >= 9;
function bankHtml() {
  const b = SHOP.bank || {};
  return b.account
    ? `<strong>${esc(b.name)} ${esc(b.account)}</strong><br>예금주 ${esc(b.holder)}`
    : `<span class="muted">입금 계좌는 주문 후 따로 안내드려요.</span>`;
}
function orderError(e) {
  const m = String(e?.message || e);
  if (/login required/.test(m)) return "로그인이 풀렸어요. 다시 로그인해 주세요.";
  if (/unavailable product/.test(m)) return "판매가 끝났거나 가격이 바뀐 상품이 있어요. 장바구니를 확인해 주세요.";
  if (/coupon expired/.test(m)) return "쿠폰 사용 기한이 지났어요. 쿠폰을 빼고 다시 주문해 주세요.";
  if (/coupon min order/.test(m)) return "쿠폰 최소 주문 금액이 안 돼요.";
  if (/coupon not needed/.test(m)) return "무료배송 쿠폰은 배송비가 있을 때 한 장만 쓸 수 있어요.";
  if (/coupon stacking off/.test(m)) return "지금은 쿠폰을 한 장만 쓸 수 있어요. 쿠폰을 다시 골라 주세요.";
  if (/coupon same kind/.test(m)) return "같은 쿠폰은 한 번에 한 장만 쓸 수 있어요.";
  if (/coupon/.test(m)) return "이 쿠폰은 쓸 수 없어요. (이미 썼거나 중지된 쿠폰)";
  if (/missing field|too long/.test(m)) return "입력한 내용을 다시 확인해 주세요.";
  if (/empty cart|bad qty|duplicate item/.test(m)) return "주문 상품을 다시 확인해 주세요.";
  if (/cannot cancel/.test(m)) return "입금 대기 중인 주문만 취소할 수 있어요. 고객센터로 문의해 주세요.";
  if (/fetch|network/i.test(m)) return "인터넷 연결을 확인해 주세요.";
  return "주문을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}
// 주소 검색 (카카오 우편번호 서비스). 못 불러오면 직접 입력.
function findAddress(form) {
  const open = () => new daum.Postcode({
    oncomplete(d) {
      form.zipcode.value = d.zonecode;
      form.address1.value = d.roadAddress || d.jibunAddress;
      form.address2.focus();
    },
  }).open();
  if (window.daum?.Postcode) return open();
  const s = document.createElement("script");
  s.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
  s.onload = open;
  s.onerror = () => { toast("주소 검색을 불러오지 못했어요. 직접 입력해 주세요"); form.address1.focus(); };
  document.head.appendChild(s);
}

// ---------- 주문서 ----------
async function renderCheckout() {
  const box = document.getElementById("order");
  if (!authReady()) return notReady(box);
  const user = await currentUser();
  if (!user) { location.replace("login.html?next=order.html"); return; }
  let co;
  try { co = JSON.parse(sessionStorage.getItem("checkout")); } catch { co = null; }
  const cart = getCart();
  const items = (co?.items || [])
    .map((i) => ({ ...i, qty: cart.find((c) => c.id === i.id)?.qty ?? i.qty, product: byId(i.id) }))
    .filter((i) => i.product && i.qty > 0);
  if (!items.length) {
    box.innerHTML = `<div class="cart-empty"><p>주문할 상품이 없어요.</p><a href="cart.html" class="btn-line">장바구니로 가기</a></div>`;
    return;
  }

  let mine = [], stacking = false;
  try {
    const [all, st] = await Promise.all([loadMyCoupons(), loadShopSettings()]);
    mine = all.filter((m) => m.usable);
    stacking = !!st.coupon_stacking;
  } catch { /* 쿠폰 없이 진행 */ }
  const last = store.get("lastShip", {});
  const name = user.user_metadata?.name || last.buyer_name || "";
  let couponIds = (co.coupons || []).filter((id) => mine.some((m) => m.id === id));
  if (!stacking) couponIds = couponIds.slice(0, 1);

  box.innerHTML = `
    <form class="order-form" id="oform" novalidate>
      <section class="o-sec">
        <h3>ORDER ITEMS <span>주문 상품 ${items.length}개</span></h3>
        <ul class="o-items">
          ${items.map((i) => `<li><img src="${i.product.image}" alt=""><div><p>${esc(i.product.name)}</p><span>${won(i.product.price)} · ${i.qty}개</span></div><strong>${won(i.product.price * i.qty)}</strong></li>`).join("")}
        </ul>
      </section>

      <section class="o-sec">
        <h3>ORDERER <span>주문하는 분</span></h3>
        <div class="auth-form">
          <label><span>이름 <span class="req">*</span></span><input name="buyer_name" value="${esc(name)}" maxlength="40" autocomplete="name"></label>
          <label><span>휴대폰 <span class="req">*</span></span><input name="buyer_phone" value="${esc(last.buyer_phone || "")}" maxlength="14" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000"></label>
          <label><span>이메일</span><input value="${esc(user.email)}" readonly></label>
        </div>
      </section>

      <section class="o-sec">
        <h3>SHIPPING <span>받는 분</span></h3>
        <label class="check o-same"><input type="checkbox" id="same"> 주문하는 분과 같아요</label>
        <div class="auth-form">
          <label><span>받는 분 <span class="req">*</span></span><input name="recipient_name" value="${esc(last.recipient_name || "")}" maxlength="40"></label>
          <label><span>휴대폰 <span class="req">*</span></span><input name="recipient_phone" value="${esc(last.recipient_phone || "")}" maxlength="14" inputmode="tel" placeholder="010-0000-0000"></label>
          <label><span>주소 <span class="req">*</span></span>
            <span class="o-zip"><input name="zipcode" value="${esc(last.zipcode || "")}" maxlength="10" placeholder="우편번호" inputmode="numeric"><button type="button" class="btn-line" id="find-addr">주소 검색</button></span>
          </label>
          <input name="address1" value="${esc(last.address1 || "")}" maxlength="200" placeholder="기본 주소" aria-label="기본 주소">
          <input name="address2" value="${esc(last.address2 || "")}" maxlength="200" placeholder="상세 주소 (동·호수)" aria-label="상세 주소">
          <label><span>배송 요청사항</span>
            <select name="memo_pick">
              <option value="">선택 안 함</option>
              <option>문 앞에 놓아 주세요</option>
              <option>경비실에 맡겨 주세요</option>
              <option>배송 전에 연락 주세요</option>
              <option value="__custom">직접 입력</option>
            </select>
          </label>
          <input name="request_memo" maxlength="200" placeholder="요청사항을 적어 주세요" hidden aria-label="배송 요청사항">
        </div>
      </section>

      ${mine.length ? `
      <section class="o-sec">
        <h3>COUPON <span>쿠폰</span></h3>
        <div id="cpicker"></div>
      </section>` : ""}

      <section class="o-sec">
        <h3>PAYMENT <span>결제 방법</span></h3>
        <div class="o-pay">
          <label class="o-pay-opt"><input type="radio" name="pay" value="bank_transfer" checked> 계좌이체 (무통장입금)</label>
          <label class="o-pay-opt ${SHOP.cardPayment ? "" : "off"}"><input type="radio" name="pay" value="card" ${SHOP.cardPayment ? "" : "disabled"}> 카드결제 ${SHOP.cardPayment ? "" : "<em>준비 중</em>"}</label>
        </div>
        <div class="o-bank">
          <p>입금 계좌</p>
          <div>${bankHtml()}</div>
          <label><span>입금하는 분 이름 <span class="req">*</span></span><input name="depositor_name" value="${esc(name)}" maxlength="40"></label>
          <p class="o-bank-note">주문 후 <strong>${SHOP.bank?.dueDays || 3}일 안에</strong> 결제 금액을 입금해 주세요. 입금이 확인되면 상품을 준비해요. 기한 안에 입금하지 않으면 주문이 취소될 수 있어요.</p>
        </div>
      </section>

      <section class="o-sec">
        <dl class="cart-sum" id="osum"></dl>
        <label class="check o-agree"><input type="checkbox" name="agree"> 주문 상품과 결제 금액을 확인했고, 주문에 동의해요. <span class="req">*</span></label>
        <p class="form-msg" hidden></p>
        <button type="submit" class="btn-dark o-submit" id="osubmit">주문하기</button>
        <a href="cart.html" class="o-back">← 장바구니로 돌아가기</a>
      </section>
    </form>`;

  const f = box.querySelector("#oform");
  const sumEl = box.querySelector("#osum");
  const submit = box.querySelector("#osubmit");
  const lines = items.map((i) => ({ ...i }));
  const picker = box.querySelector("#cpicker");

  function totals() {
    const t = cartTotals(lines);
    const cd = applyCoupons(mine, couponIds, t.subtotal, t.shipping);
    const disc = cd.discount + cd.shipDisc;
    return { ...t, cd, disc, total: t.subtotal + (t.shipping || 0) - disc };
  }
  function drawSum() {
    const t = totals();
    sumEl.innerHTML = `
      <div><dt>상품 금액</dt><dd>${won(t.subtotal)}</dd></div>
      <div><dt>배송비</dt><dd>${t.shipping ? won(t.shipping) : "무료"}</dd></div>
      ${t.disc ? `<div class="cart-sum-discount"><dt>쿠폰 할인</dt><dd>−${won(t.disc)}</dd></div>` : ""}
      <div class="cart-sum-total"><dt>결제 금액</dt><dd>${won(t.total)}</dd></div>`;
    submit.textContent = `${won(t.total)} 주문하기`;
    if (picker) picker.innerHTML = couponPickerHtml(mine, couponIds, t.subtotal, t.shipping, stacking);
  }
  drawSum();
  if (picker) picker.addEventListener("change", (e) => {
    if (!e.target.hasAttribute("data-cpick")) return;
    couponIds = readCouponPick(e.target, couponIds, stacking);
    drawSum();
  });

  const same = box.querySelector("#same");
  const copy = () => { if (same.checked) { f.recipient_name.value = f.buyer_name.value; f.recipient_phone.value = f.buyer_phone.value; } };
  same.onchange = copy;
  f.buyer_name.addEventListener("input", copy);
  f.buyer_phone.addEventListener("input", copy);
  f.buyer_name.addEventListener("change", () => { if (!f.depositor_name.dataset.touched) f.depositor_name.value = f.buyer_name.value; });
  f.depositor_name.addEventListener("input", () => (f.depositor_name.dataset.touched = "1"));
  box.querySelector("#find-addr").onclick = () => findAddress(f);
  f.memo_pick.onchange = () => {
    const custom = f.memo_pick.value === "__custom";
    f.request_memo.hidden = !custom;
    if (custom) f.request_memo.focus();
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = (n) => f[n].value.trim();
    const need = [["buyer_name", "주문하는 분 이름"], ["buyer_phone", "주문하는 분 휴대폰"], ["recipient_name", "받는 분 이름"], ["recipient_phone", "받는 분 휴대폰"], ["address1", "주소"], ["depositor_name", "입금하는 분 이름"]];
    const miss = need.find(([n]) => !v(n));
    if (miss) { f[miss[0]].focus(); return formMsg(f, `${miss[1]}을(를) 입력해 주세요.`); }
    if (!phoneOk(v("buyer_phone")) || !phoneOk(v("recipient_phone"))) return formMsg(f, "휴대폰 번호를 확인해 주세요. (숫자와 - 만)");
    if (!f.agree.checked) return formMsg(f, "주문 동의에 체크해 주세요.");
    const order = {
      buyer_name: v("buyer_name"), buyer_phone: v("buyer_phone"),
      recipient_name: v("recipient_name"), recipient_phone: v("recipient_phone"),
      zipcode: v("zipcode"), address1: v("address1"), address2: v("address2"),
      request_memo: f.memo_pick.value === "__custom" ? v("request_memo") : f.memo_pick.value,
      depositor_name: v("depositor_name"),
      source: currentSource().channel, source_detail: currentSource().campaign || currentSource().detail || "",
    };
    busy(f, true, "주문하는 중…");
    try {
      const sb = await getClient();
      const t = totals();
      const { data, error } = await sb.rpc("place_order", { p_items: lines.map(({ id, qty }) => ({ id, qty })), p_coupons: t.cd.okIds, p_order: order });
      if (error) throw error;
      const { request_memo, depositor_name, source, source_detail, ...ship } = order;
      store.set("lastShip", ship);
      saveCart(getCart().filter((c) => !lines.some((l) => l.id === c.id)));
      sessionStorage.removeItem("checkout");
      sessionStorage.removeItem("cartCoupons");
      location.replace(`order-detail.html?no=${encodeURIComponent(data.order_no)}&done=1`);
    } catch (err) {
      busy(f, false);
      formMsg(f, orderError(err));
    }
  };
}

// ---------- 주문 완료 · 상세 ----------
async function renderOrderDetail() {
  const box = document.getElementById("order");
  if (!authReady()) return notReady(box);
  const params = new URLSearchParams(location.search);
  const no = params.get("no") || "";
  const user = await currentUser();
  if (!user) { location.replace(`login.html?next=${encodeURIComponent("order-detail.html?no=" + no)}`); return; }
  const sb = await getClient();
  const { data: o, error } = await sb.from("orders").select("*").eq("order_no", no).eq("user_id", user.id).maybeSingle();
  if (error || !o) {
    box.innerHTML = `<div class="cart-empty"><p>${error ? "주문을 불러오지 못했어요." : "주문을 찾을 수 없어요."}</p><a href="mypage.html#my-orders" class="btn-line">주문 내역 보기</a></div>`;
    return;
  }
  const done = params.get("done") && o.status === "pending";
  const track = o.tracking_no && TRACK_URL[o.carrier] ? TRACK_URL[o.carrier] + encodeURIComponent(o.tracking_no) : "";
  document.querySelector(".order-page .section-title h2").textContent = done ? "THANK YOU" : "ORDER DETAIL";
  document.querySelector(".order-page .section-title p").textContent = done ? "주문이 접수됐어요" : "주문 상세";
  box.innerHTML = `
    ${o.status === "pending" ? `
      <div class="o-pay-guide">
        <p class="o-pay-title">${done ? "주문이 접수됐어요. 아래 계좌로 입금해 주세요." : "입금을 기다리고 있어요."}</p>
        <dl>
          <dt>입금 금액</dt><dd class="big">${won(o.total)}</dd>
          <dt>입금 계좌</dt><dd>${bankHtml()}</dd>
          <dt>입금하는 분</dt><dd>${esc(o.depositor_name || "-")}</dd>
          <dt>입금 기한</dt><dd>${orderDate(payDue(o))}까지</dd>
        </dl>
        <p class="o-bank-note">입금하는 분 이름과 금액이 주문과 같아야 빠르게 확인돼요.</p>
      </div>` : ""}
    <section class="o-sec">
      <h3>ORDER <span>${esc(o.order_no)}</span></h3>
      <dl class="o-dl">
        <dt>주문일시</dt><dd>${orderDate(o.created_at)}</dd>
        <dt>주문 상태</dt><dd>${statusBadge(o.status)}</dd>
        <dt>결제 방법</dt><dd>${PAY_METHOD[o.payment_method] || esc(o.payment_method || "-")}</dd>
        ${o.tracking_no ? `<dt>송장</dt><dd>${esc(o.carrier || "")} ${esc(o.tracking_no)} ${track ? `<a href="${track}" target="_blank" rel="noopener" class="text-link">배송 조회 ↗</a>` : ""}</dd>` : ""}
      </dl>
    </section>
    <section class="o-sec">
      <h3>ITEMS <span>주문 상품</span></h3>
      <ul class="o-items">
        ${(o.items || []).map((i) => { const p = byId(i.id); return `<li>${p ? `<img src="${p.image}" alt="">` : "<span></span>"}<div><p>${esc(i.name)}</p><span>${won(i.price)} · ${i.qty}개</span></div><strong>${won(i.price * i.qty)}</strong></li>`; }).join("")}
      </ul>
      <dl class="cart-sum">
        <div><dt>상품 금액</dt><dd>${won(o.subtotal)}</dd></div>
        <div><dt>배송비</dt><dd>${o.shipping_fee ? won(o.shipping_fee) : "무료"}</dd></div>
        ${o.discount ? `<div class="cart-sum-discount"><dt>쿠폰 할인</dt><dd>−${won(o.discount)}</dd></div>` : ""}
        ${(o.coupons || []).map((c) => `<div class="cart-sum-sub"><dt>· ${esc(c.name)}</dt><dd>−${won(c.discount)}</dd></div>`).join("")}
        <div class="cart-sum-total"><dt>결제 금액</dt><dd>${won(o.total)}</dd></div>
      </dl>
    </section>
    <section class="o-sec">
      <h3>SHIPPING <span>배송지</span></h3>
      <dl class="o-dl">
        <dt>받는 분</dt><dd>${esc(o.recipient_name)} · ${esc(o.recipient_phone)}</dd>
        <dt>주소</dt><dd>${o.zipcode ? `(${esc(o.zipcode)}) ` : ""}${esc(o.address1)} ${esc(o.address2 || "")}</dd>
        <dt>요청사항</dt><dd>${esc(o.request_memo || "-")}</dd>
      </dl>
    </section>
    <div class="cart-btns">
      ${o.status === "pending" ? `<button type="button" class="btn-line" id="ocancel">주문 취소</button>` : `<a href="index.html#products" class="btn-line">쇼핑 계속하기</a>`}
      <a href="mypage.html#my-orders" class="btn-dark">주문 내역 보기</a>
    </div>`;
  const cancel = box.querySelector("#ocancel");
  if (cancel) cancel.onclick = async () => {
    if (!confirm("이 주문을 취소할까요?" + (o.coupons?.length ? "\n사용한 쿠폰은 다시 쓸 수 있게 돌려드려요." : ""))) return;
    cancel.disabled = true;
    const { error: err } = await sb.rpc("cancel_my_order", { p_order_no: o.order_no });
    if (err) { cancel.disabled = false; return alert(orderError(err)); }
    toast("주문을 취소했어요");
    history.replaceState(null, "", `order-detail.html?no=${encodeURIComponent(o.order_no)}`);
    renderOrderDetail();
  };
}

// ---------- 마이페이지: 주문 내역 ----------
async function renderMyOrders(el) {
  try {
    const sb = await getClient();
    const { data, error } = await sb.from("orders").select("order_no, created_at, status, items, total").order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    el.innerHTML = data.length
      ? `<ul class="my-orders">${data.map((o) => {
          const first = o.items?.[0];
          const p = first && byId(first.id);
          return `<li><a href="order-detail.html?no=${encodeURIComponent(o.order_no)}">
            ${p ? `<img src="${p.image}" alt="">` : "<span></span>"}
            <div><p>${esc(first?.name || "-")}${o.items.length > 1 ? ` 외 ${o.items.length - 1}건` : ""}</p><span>${orderDate(o.created_at)} · ${esc(o.order_no)}</span></div>
            <div class="r"><strong>${won(o.total)}</strong>${statusBadge(o.status)}</div>
          </a></li>`;
        }).join("")}</ul>`
      : `<p class="empty-note small">주문 내역이 없어요.</p>`;
  } catch {
    el.innerHTML = `<p class="empty-note small">주문 내역을 불러오지 못했어요.</p>`;
  }
}
