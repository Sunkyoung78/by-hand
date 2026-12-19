// ===== 장바구니 페이지 (cart.html) =====
// 담긴 상품은 이 브라우저(localStorage "cart")에만 저장돼요. 로그인하지 않아도 쓸 수 있어요.
function renderCart() {
  const el = document.getElementById("cart");
  const picked = new Set(getCart().map((i) => i.id)); // 처음엔 전부 선택
  // 쿠폰: 로그인한 회원이 받은 쿠폰 중 쓸 수 있는 것 (한 주문에 한 장)
  const cp = { state: authReady() ? "loading" : "off", list: [], code: sessionStorage.getItem("cartCoupon") || "" };

  function draw() {
    const cart = getCart();
    const lines = cart.map((i) => ({ ...i, product: byId(i.id) }));
    [...picked].forEach((id) => { if (!cart.some((i) => i.id === id)) picked.delete(id); });

    if (!lines.length) {
      el.innerHTML = `
        <div class="cart-empty">
          <p>장바구니가 비어 있어요.</p>
          <a href="index.html#products" class="btn-line">CONTINUE SHOPPING</a>
        </div>`;
      return;
    }

    const sel = lines.filter((l) => picked.has(l.id));
    const t = cartTotals(sel);
    const chosen = cp.list.find((m) => m.coupon_code === cp.code);
    const cd = chosen && sel.length ? couponDiscount(chosen.coupon, t.subtotal, t.shipping) : { ok: false, discount: 0 };
    const shipping = cd.ok && cd.shippingFree ? 0 : t.shipping;
    const total = t.subtotal - (cd.ok ? cd.discount : 0) + (shipping || 0);
    const shipText = cd.ok && cd.shippingFree ? "무료 (쿠폰)" : t.shipping == null ? "주문 시 안내" : t.shipping === 0 ? (sel.length ? "무료" : "0원") : won(t.shipping);
    const allOn = sel.length === lines.length;

    el.innerHTML = `
      <div class="cart-head">
        <label class="check"><input type="checkbox" data-all ${allOn ? "checked" : ""}> 전체 선택 <span>(${sel.length}/${lines.length})</span></label>
        <span class="cart-head-btns">
          <button type="button" data-del-sel ${sel.length ? "" : "disabled"}>선택 삭제</button>
          <button type="button" data-del-all>전체 삭제</button>
        </span>
      </div>
      <ul class="cart-list">
        ${lines.map((l) => `
          <li class="cart-item" data-id="${l.id}">
            <label class="check"><input type="checkbox" data-pick ${picked.has(l.id) ? "checked" : ""} aria-label="${esc(l.product.name)} 선택"></label>
            <a class="cart-thumb" href="product.html?id=${l.id}"><img src="${l.product.image}" alt=""></a>
            <div class="cart-info">
              <a class="cart-name" href="product.html?id=${l.id}">${esc(l.product.name)}</a>
              <p class="cart-unit">${won(l.product.price)}</p>
              <div class="qty">
                <button type="button" data-q="-1" aria-label="수량 줄이기" ${l.qty <= 1 ? "disabled" : ""}>−</button>
                <input type="number" min="1" max="${MAX_QTY}" value="${l.qty}" aria-label="수량">
                <button type="button" data-q="1" aria-label="수량 늘리기" ${l.qty >= MAX_QTY ? "disabled" : ""}>+</button>
              </div>
            </div>
            <div class="cart-line-price">${won(l.product.price * l.qty)}</div>
            <button type="button" class="cart-remove" data-remove aria-label="${esc(l.product.name)} 삭제">${icon.close}</button>
          </li>`).join("")}
      </ul>
      ${couponBox(t, chosen, cd)}
      <dl class="cart-sum">
        <div><dt>상품 금액</dt><dd>${won(t.subtotal)}</dd></div>
        <div><dt>배송비</dt><dd>${shipText}</dd></div>
        ${cd.ok && cd.discount ? `<div class="cart-sum-discount"><dt>쿠폰 할인</dt><dd>−${won(cd.discount)}</dd></div>` : ""}
        <div class="cart-sum-total"><dt>합계</dt><dd>${won(total)}${shipping == null && sel.length ? ' <small>(배송비 별도)</small>' : ""}</dd></div>
      </dl>
      ${SHOP.freeShippingOver != null && SHOP.shippingFee != null && t.subtotal > 0 && t.subtotal < SHOP.freeShippingOver
        ? `<p class="cart-note">${won(SHOP.freeShippingOver - t.subtotal)} 더 담으면 무료 배송이에요.</p>` : ""}
      <div class="cart-btns">
        <a href="index.html#products" class="btn-line">CONTINUE SHOPPING</a>
        <button type="button" class="btn-dark" data-order ${sel.length ? "" : "disabled"}>ORDER (${sel.reduce((s, l) => s + l.qty, 0)})</button>
      </div>`;
  }

  function couponBox(t, chosen, cd) {
    if (cp.state === "off") return "";
    let body;
    if (cp.state === "loading") body = `<span class="muted">쿠폰을 확인하는 중…</span>`;
    else if (cp.state === "guest") body = `<span class="muted"><a href="login.html?next=cart.html">로그인</a>하면 쿠폰을 쓸 수 있어요.</span>`;
    else if (cp.state === "error") body = `<span class="muted">쿠폰을 불러오지 못했어요.</span>`;
    else if (!cp.list.length) body = `<span class="muted">사용할 수 있는 쿠폰이 없어요. <a href="coupon.html">쿠폰 받기 →</a></span>`;
    else body = `
      <select data-coupon aria-label="쿠폰 선택">
        <option value="">쿠폰을 선택하세요 (${cp.list.length}장)</option>
        ${cp.list.map((m) => {
          const r = couponDiscount(m.coupon, t.subtotal, t.shipping);
          return `<option value="${esc(m.coupon_code)}" ${m.coupon_code === cp.code ? "selected" : ""} ${r.ok || m.coupon_code === cp.code ? "" : "disabled"}>${esc(m.coupon.name)}${r.ok ? "" : ` — ${esc(r.reason)}`}</option>`;
        }).join("")}
      </select>
      ${chosen && !cd.ok && cd.reason ? `<p class="cart-coupon-msg">${esc(cd.reason)}</p>` : ""}
      ${chosen && cd.ok ? `<p class="cart-coupon-msg ok">${cd.shippingFree ? "배송비가 무료로 바뀌었어요" : `${won(cd.discount)} 할인돼요`} · ${fmtDate(chosen.expires)}까지</p>` : ""}`;
    return `<div class="cart-coupon"><span class="cart-coupon-label">COUPON</span><div>${body}</div></div>`;
  }
  if (cp.state === "loading") {
    currentUser()
      .then((u) => (u ? loadMyCoupons().then((all) => { cp.list = all.filter((m) => m.usable); cp.state = "ready"; }) : (cp.state = "guest")))
      .catch(() => (cp.state = "error"))
      .then(() => { if (!cp.list.some((m) => m.coupon_code === cp.code)) cp.code = ""; draw(); });
  }

  // 선택한 상품 + 쿠폰을 들고 주문서로
  function goCheckout() {
    const items = getCart().filter((i) => picked.has(i.id)).map(({ id, qty }) => ({ id, qty }));
    if (!items.length) return toast("주문할 상품을 선택해 주세요");
    sessionStorage.setItem("checkout", JSON.stringify({ items, coupon: cp.code || "" }));
    location.href = "order.html";
  }

  const setQty = (id, qty) => saveCart(getCart().map((i) => (i.id === id ? { ...i, qty } : i)));
  const remove = (ids) => saveCart(getCart().filter((i) => !ids.includes(i.id)));

  el.addEventListener("click", (e) => {
    const t = e.target.closest("button, input");
    if (!t) return;
    const id = t.closest(".cart-item")?.dataset.id;
    if (t.dataset.q) { const cur = getCart().find((i) => i.id === id); if (cur) setQty(id, cur.qty + +t.dataset.q); }
    else if (t.hasAttribute("data-remove")) remove([id]);
    else if (t.hasAttribute("data-del-sel")) { if (!confirm("선택한 상품을 삭제할까요?")) return; remove([...picked]); }
    else if (t.hasAttribute("data-del-all")) { if (!confirm("장바구니를 모두 비울까요?")) return; saveCart([]); }
    else if (t.hasAttribute("data-order")) return goCheckout();
    else return;
    draw();
  });
  el.addEventListener("change", (e) => {
    const t = e.target;
    const id = t.closest(".cart-item")?.dataset.id;
    if (t.hasAttribute("data-all")) { t.checked ? getCart().forEach((i) => picked.add(i.id)) : picked.clear(); }
    else if (t.hasAttribute("data-pick")) { t.checked ? picked.add(id) : picked.delete(id); }
    else if (t.type === "number") setQty(id, +t.value);
    else if (t.hasAttribute("data-coupon")) { cp.code = t.value; t.value ? sessionStorage.setItem("cartCoupon", t.value) : sessionStorage.removeItem("cartCoupon"); }
    draw();
  });
  // 다른 탭에서 바뀌면 다시 그리기 (새로 담긴 상품은 선택된 상태로)
  addEventListener("storage", (e) => {
    if (e.key !== "cart") return;
    const before = new Set(el.querySelectorAll(".cart-item").length ? [...el.querySelectorAll(".cart-item")].map((li) => li.dataset.id) : []);
    getCart().forEach((i) => { if (!before.has(i.id)) picked.add(i.id); });
    draw();
  });
  draw();
}
