// ===== 쿠폰 =====
// 쿠폰 종류는 Supabase의 coupons 표에서 관리해요. (README '쿠폰' 참고)
// 손님이 받은 쿠폰은 user_coupons 표에 회원별로 저장돼요. 로그인해야 받을 수 있어요.
const DAY = 864e5;
const couponValue = (c) => (c.type === "amount" ? won(c.value) : c.type === "percent" ? `${c.value}%` : "무료배송");
const fmtDate = (d) => d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" }).replace(/\.$/, "");

// 쿠폰 조건 문구
function couponTerms(c) {
  const t = [];
  if (c.min_order) t.push(`${won(c.min_order)} 이상 구매 시`);
  if (c.type === "percent" && c.max_discount) t.push(`최대 ${won(c.max_discount)} 할인`);
  return t.join(" · ");
}
// 사용 기한: 받은 날부터 valid_days일 (쿠폰 종료일이 더 빠르면 그날까지)
function couponExpiry(c, claimedAt) {
  let d = new Date(new Date(claimedAt).getTime() + c.valid_days * DAY);
  if (c.ends_at && new Date(c.ends_at) < d) d = new Date(c.ends_at);
  return d;
}
// 할인 금액 계산. shipping = 현재 배송비(모르면 null)
function couponDiscount(c, subtotal, shipping) {
  if (!c) return { ok: false, discount: 0 };
  if (subtotal < c.min_order) return { ok: false, discount: 0, reason: `${won(c.min_order)} 이상 구매 시 사용할 수 있어요` };
  let discount = 0;
  if (c.type === "amount") discount = c.value;
  if (c.type === "percent") {
    discount = Math.floor((subtotal * c.value) / 100 / 10) * 10; // 10원 단위 버림
    if (c.max_discount) discount = Math.min(discount, c.max_discount);
  }
  if (c.type === "shipping") {
    if (shipping == null) return { ok: true, discount: 0, shippingFree: true };
    if (shipping === 0) return { ok: false, discount: 0, reason: "이미 무료배송이에요" };
    return { ok: true, discount: 0, shippingFree: true };
  }
  return { ok: true, discount: Math.min(discount, subtotal) };
}

// 쇼핑몰 설정 (쿠폰 중복 사용 여부, 지인 소개 쿠폰)
let _settings;
function loadShopSettings() {
  _settings ||= getClient()
    .then((sb) => sb.from("shop_settings").select("*").maybeSingle())
    .then(({ data, error }) => { if (error) throw error; return data || {}; });
  _settings.catch(() => (_settings = null));
  return _settings;
}

// 여러 쿠폰 할인 계산 (서버 place_order와 같은 규칙)
// list: 내 쿠폰(loadMyCoupons 결과), ids: 고른 쿠폰 id 순서대로
function applyCoupons(list, ids, subtotal, shipping) {
  let discount = 0, shipDisc = 0;
  const codes = new Set();
  const rows = [];
  for (const id of ids) {
    const m = list.find((x) => x.id === id);
    if (!m) continue;
    let r = couponDiscount(m.coupon, subtotal, shipping);
    if (r.ok && codes.has(m.coupon_code)) r = { ok: false, discount: 0, reason: "같은 쿠폰은 한 번에 한 장만 쓸 수 있어요" };
    if (r.ok && r.shippingFree && shipDisc) r = { ok: false, discount: 0, reason: "무료배송 쿠폰은 한 장만 쓸 수 있어요" };
    if (r.ok) {
      codes.add(m.coupon_code);
      if (r.shippingFree) { shipDisc = shipping || 0; r = { ...r, discount: shipDisc }; }
      else { const d = Math.min(r.discount, subtotal - discount); discount += d; r = { ...r, discount: d }; }
    }
    rows.push({ m, ...r });
  }
  return { discount, shipDisc, shippingFree: rows.some((r) => r.ok && r.shippingFree), rows, okIds: rows.filter((r) => r.ok).map((r) => r.m.id) };
}

// 쿠폰 고르기 목록 (중복 사용 꺼짐: 하나만 / 켜짐: 여러 장)
function couponPickerHtml(list, ids, subtotal, shipping, stacking) {
  const res = applyCoupons(list, ids, subtotal, shipping);
  const type = stacking ? "checkbox" : "radio";
  const row = (m) => {
    const on = ids.includes(m.id);
    const r = on ? res.rows.find((x) => x.m.id === m.id) : couponDiscount(m.coupon, subtotal, shipping);
    const note = on && r.ok ? (r.shippingFree ? "배송비 무료" : `−${won(r.discount)}`) : r.ok ? "" : r.reason;
    return `<label class="cpick ${on ? "on" : ""} ${r.ok ? "" : "no"}">
      <input type="${type}" name="cpick" value="${m.id}" data-cpick ${on ? "checked" : ""} ${r.ok || on ? "" : "disabled"}>
      <span class="cpick-v">${couponValue(m.coupon)}</span>
      <span class="cpick-n">${esc(m.coupon.name)}<small>${fmtDate(m.expires)}까지${m.source === "referral" ? " · 지인 소개" : ""}</small></span>
      <span class="cpick-r ${on && r.ok ? "ok" : ""}">${esc(note || "")}</span>
    </label>`;
  };
  return `
    <p class="cpick-head">${stacking ? "쿠폰을 여러 장 함께 쓸 수 있어요 (같은 쿠폰은 한 장씩)" : "주문 한 번에 쿠폰 한 장만 쓸 수 있어요"}</p>
    <div class="cpick-list">
      ${stacking ? "" : `<label class="cpick ${ids.length ? "" : "on"}"><input type="radio" name="cpick" value="" data-cpick ${ids.length ? "" : "checked"}><span class="cpick-n">쿠폰 사용 안 함</span></label>`}
      ${list.map(row).join("")}
    </div>`;
}
// 고르기 목록에서 바뀐 값 읽기
function readCouponPick(input, ids, stacking) {
  const id = +input.value || 0;
  if (!stacking) return id ? [id] : [];
  return input.checked ? [...ids.filter((x) => x !== id), id] : ids.filter((x) => x !== id);
}

let _coupons;
function loadCoupons() {
  _coupons ||= getClient()
    .then((sb) => sb.from("coupons").select("*").order("sort"))
    .then(({ data, error }) => {
      if (error) throw error;
      const now = Date.now();
      return data.filter((c) => c.claimable !== false && (!c.starts_at || new Date(c.starts_at) <= now) && (!c.ends_at || new Date(c.ends_at) > now));
    });
  _coupons.catch(() => (_coupons = null));
  return _coupons;
}
async function loadMyCoupons() {
  const sb = await getClient();
  const [{ data, error }, defs] = await Promise.all([sb.from("user_coupons").select("id, coupon_code, claimed_at, used_at, source"), loadAllCouponDefs()]);
  if (error) throw error;
  return data
    .map((u) => ({ ...u, coupon: defs.find((c) => c.code === u.coupon_code) }))
    .filter((u) => u.coupon)
    .map((u) => ({ ...u, expires: couponExpiry(u.coupon, u.claimed_at) }))
    .map((u) => ({ ...u, usable: !u.used_at && u.expires > new Date() }))
    .sort((a, b) => b.usable - a.usable || a.expires - b.expires);
}
// 받은 쿠폰은 종료일이 지났어도 기한 표시를 위해 전체 정의가 필요
async function loadAllCouponDefs() {
  const sb = await getClient();
  const { data, error } = await sb.from("coupons").select("*");
  if (error) throw error;
  return data;
}

function couponCard(c, right) {
  const terms = couponTerms(c);
  return `
    <div class="coupon">
      <div class="coupon-value">${couponValue(c)}</div>
      <div class="coupon-body">
        <strong>${esc(c.name)}</strong>
        ${c.description ? `<p>${esc(c.description)}</p>` : ""}
        ${terms ? `<p class="coupon-terms">${esc(terms)}</p>` : ""}
      </div>
      <div class="coupon-side">${right}</div>
    </div>`;
}

// ----- 쿠폰 받기 페이지 (coupon.html) -----
async function renderCoupons() {
  const box = document.getElementById("coupons");
  if (!authReady()) return notReady(box);
  box.innerHTML = `<p class="empty-note small center">쿠폰을 불러오는 중…</p>`;
  let coupons, user, mine = [];
  try {
    [coupons, user] = await Promise.all([loadCoupons(), currentUser()]);
    if (user) mine = await loadMyCoupons();
  } catch {
    box.innerHTML = `<p class="empty-note">쿠폰을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>`;
    return;
  }
  const have = new Set(mine.filter((m) => m.source === "download").map((m) => m.coupon_code));
  const draw = () => {
    if (!coupons.length) { box.innerHTML = `<p class="empty-note">지금 받을 수 있는 쿠폰이 없어요.</p>`; return; }
    const left = coupons.filter((c) => !have.has(c.code)).length;
    box.innerHTML = `
      ${user ? "" : `<p class="coupon-login">쿠폰은 <a href="login.html?next=coupon.html">로그인</a> 후 받을 수 있어요. 아직 회원이 아니라면 <a href="join.html">회원가입</a>해 주세요.</p>`}
      <div class="coupon-list">
        ${coupons.map((c) => couponCard(c, `
          ${have.has(c.code)
            ? `<button class="coupon-btn done" disabled>받음 ✓</button>`
            : `<button class="coupon-btn" data-code="${esc(c.code)}">DOWNLOAD</button>`}
          <span class="coupon-days">받은 날부터 ${c.valid_days}일${c.ends_at ? `<br>~${fmtDate(new Date(c.ends_at))}까지 받기` : ""}</span>`)).join("")}
      </div>
      <div class="coupon-all">
        <button class="btn-dark" data-all ${left ? "" : "disabled"}>${left ? `쿠폰 모두 받기 (${left})` : "모든 쿠폰을 받았어요"}</button>
        ${user ? `<a href="mypage.html#my-coupons" class="btn-line">내 쿠폰 보기</a>` : ""}
      </div>
      <ul class="coupon-guide">
        <li>쿠폰은 회원 한 분당 종류별로 한 장씩 받을 수 있어요.</li>
        <li>장바구니나 주문서에서 쓸 쿠폰을 골라 주세요.</li>
        <li>지인 소개 쿠폰은 마이페이지의 '친구 초대'로 받을 수 있어요.</li>
        <li>사용 기한이 지난 쿠폰은 쓸 수 없어요.</li>
      </ul>`;
  };
  async function claim(codes, btn) {
    if (!user) { location.href = "login.html?next=coupon.html"; return; }
    btn.disabled = true;
    const sb = await getClient();
    let got = 0, fail = false;
    for (const code of codes) {
      const { error } = await sb.from("user_coupons").insert({ coupon_code: code });
      if (!error || error.code === "23505") { have.add(code); if (!error) got++; } // 23505 = 이미 받음
      else fail = true;
    }
    draw();
    toast(fail ? "쿠폰을 받지 못했어요. 다시 시도해 주세요." : got ? `쿠폰 ${got}장을 받았어요` : "이미 받은 쿠폰이에요");
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.code) claim([b.dataset.code], b);
    else if (b.hasAttribute("data-all")) claim(coupons.filter((c) => !have.has(c.code)).map((c) => c.code), b);
  });
  draw();
}

// ----- 마이페이지: 내 쿠폰 -----
async function renderMyCoupons(el) {
  try {
    const mine = await loadMyCoupons();
    const usable = mine.filter((m) => m.usable);
    el.innerHTML = mine.length
      ? `<p class="coupon-count">사용 가능한 쿠폰 <strong>${usable.length}</strong>장</p>
         <div class="coupon-list small">
           ${mine.map((m) => `<div class="${m.usable ? "" : "coupon-off"}">${couponCard(m.coupon,
             `<span class="coupon-days">${m.used_at ? "사용 완료" : m.usable ? `${fmtDate(m.expires)}까지` : "기한 만료"}</span>`)}</div>`).join("")}
         </div>
         <p class="coupon-more"><a href="coupon.html">더 받을 수 있는 쿠폰 보기 →</a></p>`
      : `<p class="empty-note small">받은 쿠폰이 없어요. <a href="coupon.html" class="text-link">쿠폰 받으러 가기 →</a></p>`;
  } catch {
    el.innerHTML = `<p class="empty-note small">쿠폰을 불러오지 못했어요.</p>`;
  }
}

// ----- 마이페이지: 친구 초대 (지인 소개 쿠폰) -----
async function renderInvite(el) {
  try {
    const sb = await getClient();
    const st = await loadShopSettings();
    if (!st.referral_coupon) { el.innerHTML = `<p class="empty-note small">지금은 친구 초대 이벤트가 없어요.</p>`; return; }
    const [{ data: code, error }, { data: refs }, { data: cps }] = await Promise.all([
      sb.rpc("my_referral_code"),
      sb.from("referrals").select("referrer, rewarded_at"),
      sb.from("coupons").select("*").eq("code", st.referral_coupon),
    ]);
    if (error) throw error;
    const c = cps?.[0];
    if (!c) { el.innerHTML = `<p class="empty-note small">지금은 친구 초대 이벤트가 없어요.</p>`; return; }
    const me = (await currentUser()).id;
    const mine = (refs || []).filter((r) => r.referrer === me);
    const link = pagePath("join.html") + "?ref=" + encodeURIComponent(code);
    el.innerHTML = `
      <div class="invite">
        <p class="invite-lead">친구가 내 추천 코드로 가입하면 친구에게 <strong>${esc(c.name)}</strong> 쿠폰을 드려요.<br>
        그 친구가 첫 주문을 하고 입금이 확인되면 나에게도 같은 쿠폰을 드려요.</p>
        <div class="invite-code"><span>내 추천 코드</span><strong>${esc(code)}</strong></div>
        <div class="invite-link"><input value="${esc(link)}" readonly aria-label="초대 링크"><button type="button" class="btn-dark" data-copy>링크 복사</button></div>
        <p class="invite-count">초대한 친구 <strong>${mine.length}</strong>명 · 쿠폰 받음 <strong>${mine.filter((r) => r.rewarded_at).length}</strong>번</p>
      </div>`;
    el.querySelector("[data-copy]").onclick = async () => {
      const input = el.querySelector(".invite-link input");
      try {
        if (navigator.share && matchMedia("(max-width: 1024px)").matches) await navigator.share({ title: SHOP.name, text: `${SHOP.name}에 가입하면 ${c.name} 쿠폰을 받아요. 추천 코드: ${code}`, url: link });
        else { await navigator.clipboard.writeText(link); toast("초대 링크를 복사했어요"); }
      } catch { input.select(); document.execCommand("copy"); toast("초대 링크를 복사했어요"); }
    };
  } catch {
    el.innerHTML = `<p class="empty-note small">친구 초대 정보를 불러오지 못했어요.</p>`;
  }
}
