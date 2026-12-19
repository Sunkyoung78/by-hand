// ===== 관리자 페이지 (admin.html) =====
// 관리자로 지정된 계정(Supabase admins 표)만 데이터를 볼 수 있어요.
// 화면을 숨기는 것만이 아니라, 데이터베이스 규칙에서 관리자가 아니면 읽기·수정이 막혀 있어요.

// 주문 상태 이름(ORDER_STATUS)은 order.js에 있어요.
const CARRIERS = ["CJ대한통운", "우체국택배", "한진택배", "롯데택배", "로젠택배", "편의점택배", "직접전달", "기타"];
const COUPON_TYPES = { amount: "정액 할인 (원)", percent: "정률 할인 (%)", shipping: "무료배송" };

const KST = { timeZone: "Asia/Seoul" };
const dt = (v) => (v ? new Date(v).toLocaleString("ko-KR", { ...KST, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) : "-");
const dOnly = (v) => (v ? new Date(v).toLocaleDateString("ko-KR", { ...KST, year: "numeric", month: "2-digit", day: "2-digit" }).replace(/\.$/, "") : "-");
const statusTag = (s) => `<span class="st st-${s}">${ORDER_STATUS[s] || esc(s)}</span>`;
const itemsSummary = (items) => {
  if (!items?.length) return "-";
  const first = items[0].name || byId(items[0].id)?.name || items[0].id;
  return esc(first) + (items.length > 1 ? ` 외 ${items.length - 1}건` : "");
};

let sb, me;
const adm = () => document.getElementById("adm");

async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}
function admError(e) {
  const m = String(e?.message || e);
  if (/admin only|permission|42501/.test(m)) return "관리자 권한이 없어요.";
  if (/duplicate key|23505/.test(m)) return "이미 있는 항목이에요.";
  if (/foreign key|23503/.test(m)) return "이미 사용된 항목이라 지울 수 없어요. 대신 '중지'로 바꿔 주세요.";
  if (/fetch|network/i.test(m)) return "인터넷 연결을 확인해 주세요.";
  return "처리하지 못했어요. (" + m + ")";
}
function loading(text = "불러오는 중…") { adm().innerHTML = `<p class="adm-empty">${text}</p>`; }

// CSV 내려받기 (엑셀에서 한글이 깨지지 않게 BOM 포함)
function downloadCsv(name, rows) {
  const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// 창 (상세 보기·수정)
function modal(title, html, { wide = false } = {}) {
  closeModal();
  const el = document.createElement("div");
  el.className = "adm-modal";
  el.innerHTML = `
    <div class="adm-modal-box ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="adm-modal-head"><h2>${esc(title)}</h2><button type="button" class="adm-x" data-close aria-label="닫기">${icon.close}</button></div>
      <div class="adm-modal-body">${html}</div>
    </div>`;
  el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-close]")) closeModal(); });
  document.body.appendChild(el);
  document.body.classList.add("adm-noscroll");
  return el.querySelector(".adm-modal-body");
}
function closeModal() {
  document.querySelector(".adm-modal")?.remove();
  document.body.classList.remove("adm-noscroll");
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

// ---------- 시작 ----------
async function renderAdmin() {
  if (!authReady()) return notReady(adm());
  loading();
  try {
    sb = await getClient();
    me = await currentUser();
  } catch { adm().innerHTML = `<p class="adm-empty">로그인 기능을 불러오지 못했어요.</p>`; return; }
  if (!me) { location.replace("login.html?next=admin.html"); return; }

  const logout = document.getElementById("adm-logout");
  logout.hidden = false;
  logout.onclick = async () => { await sb.auth.signOut(); location.href = "index.html"; };

  let ok = false;
  try { ok = await rpc("is_admin"); } catch { /* 아래 안내 */ }
  if (!ok) {
    adm().innerHTML = `
      <div class="adm-denied">
        <h1>관리자 권한이 없어요</h1>
        <p>지금 로그인한 계정(${esc(me.email)})은 관리자로 지정되지 않았어요.<br>관리자 계정으로 다시 로그인해 주세요.</p>
        <a href="index.html" class="btn-line">쇼핑몰로 가기</a>
      </div>`;
    return;
  }
  document.getElementById("adm-tabs").hidden = false;
  addEventListener("hashchange", route);
  route();
}

const TABS = { dashboard: renderDashboard, orders: renderOrders, members: renderMembers, coupons: renderCouponAdmin, products: renderProductsAdmin };
function route() {
  closeModal();
  const tab = TABS[location.hash.slice(1)] ? location.hash.slice(1) : "dashboard";
  document.querySelectorAll("#adm-tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  scrollTo(0, 0);
  TABS[tab]().catch((e) => { adm().innerHTML = `<p class="adm-empty">${esc(admError(e))}</p>`; });
}

// ---------- 대시보드 ----------
async function renderDashboard() {
  loading();
  const [s, orders, members] = await Promise.all([
    rpc("admin_stats"),
    sb.from("orders").select("*").order("created_at", { ascending: false }).limit(5).then((r) => { if (r.error) throw r.error; return r.data; }),
    rpc("admin_list_members"),
  ]);
  const card = (label, value, href, note = "") =>
    `<a class="adm-card" href="${href}"><span>${label}</span><strong>${value}</strong>${note ? `<em>${note}</em>` : ""}</a>`;
  let diffs = [];
  try { diffs = (await priceSyncState()).diffs; } catch { /* 표시만 생략 */ }
  adm().innerHTML = `
    <h1 class="adm-h1">대시보드</h1>
    ${syncBanner(diffs)}
    <section class="adm-cards">
      ${card("처리할 주문", num(s.orders_new), "#orders", "입금 대기 + 입금 확인")}
      ${card("배송 준비", num(s.orders_preparing), "#orders")}
      ${card("배송중", num(s.orders_shipping), "#orders")}
      ${card("이번 달 매출", won(s.sales_month), "#orders", `누적 ${won(s.sales_total)}`)}
    </section>
    <section class="adm-cards">
      ${card("전체 회원", num(s.members), "#members", `오늘 +${s.members_today} · 7일 +${s.members_7d}`)}
      ${card("진행 중 쿠폰", num(s.coupons_active), "#coupons")}
      ${card("쿠폰 발급", num(s.coupons_claimed), "#coupons", `사용 ${num(s.coupons_used)}`)}
      ${card("판매 상품", num(PRODUCTS.length), "#products")}
    </section>
    <div class="adm-two">
      <section class="adm-box">
        <div class="adm-box-head"><h2>최근 주문</h2><a href="#orders">전체 보기 →</a></div>
        ${orders.length ? `<table class="adm-table compact"><tbody>
          ${orders.map((o) => `<tr data-order="${o.id}" class="click"><td>${dt(o.created_at)}</td><td>${esc(o.buyer_name || "-")}</td><td class="r">${won(o.total)}</td><td>${statusTag(o.status)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="adm-empty small">아직 주문이 없어요.</p>`}
      </section>
      <section class="adm-box">
        <div class="adm-box-head"><h2>새 회원</h2><a href="#members">전체 보기 →</a></div>
        ${members.length ? `<table class="adm-table compact"><tbody>
          ${members.slice(0, 5).map((m) => `<tr data-member="${m.id}" class="click"><td>${dt(m.created_at)}</td><td>${esc(m.name || "-")}</td><td>${esc(m.email)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="adm-empty small">아직 회원이 없어요.</p>`}
      </section>
    </div>`;
  adm().querySelectorAll("[data-order]").forEach((tr) => (tr.onclick = () => openOrder(orders.find((o) => o.id == tr.dataset.order), renderDashboard)));
  bindSync(renderDashboard);
  adm().querySelectorAll("[data-member]").forEach((tr) => (tr.onclick = () => openMember(members.find((m) => m.id === tr.dataset.member))));
}

// ---------- 주문 관리 ----------
const orderView = { status: "", q: "" };
async function renderOrders() {
  loading();
  const { data: orders, error } = await sb.from("orders").select("*").order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  const counts = orders.reduce((c, o) => ((c[o.status] = (c[o.status] || 0) + 1), c), {});

  const draw = () => {
    const q = orderView.q.trim().toLowerCase();
    const list = orders.filter((o) => (!orderView.status || o.status === orderView.status)
      && (!q || [o.order_no, o.buyer_name, o.depositor_name, o.buyer_phone, o.buyer_email, o.recipient_name, o.tracking_no].some((v) => String(v || "").toLowerCase().includes(q))));
    adm().innerHTML = `
      <h1 class="adm-h1">주문 관리 <small>${num(orders.length)}건</small></h1>
      <div class="adm-filters">
        <button data-st="" class="${orderView.status ? "" : "on"}">전체 ${orders.length}</button>
        ${Object.entries(ORDER_STATUS).map(([k, v]) => `<button data-st="${k}" class="${orderView.status === k ? "on" : ""}">${v} ${counts[k] || 0}</button>`).join("")}
      </div>
      <div class="adm-toolbar">
        <input type="search" id="oq" placeholder="주문번호, 이름, 입금자명, 전화번호, 송장번호 검색" value="${esc(orderView.q)}">
        <button class="adm-btn" id="ocsv" ${list.length ? "" : "disabled"}>엑셀(CSV) 내려받기</button>
      </div>
      ${list.length ? `
      <div class="adm-scroll"><table class="adm-table">
        <thead><tr><th>주문일시</th><th>주문번호</th><th>주문자</th><th>상품</th><th class="r">결제금액</th><th>상태</th><th>송장</th></tr></thead>
        <tbody>
          ${list.map((o) => `<tr class="click" data-id="${o.id}">
            <td>${dt(o.created_at)}</td><td class="mono">${esc(o.order_no)}</td>
            <td>${esc(o.buyer_name || "-")}${o.user_id ? "" : ' <span class="muted">(비회원)</span>'}</td>
            <td>${itemsSummary(o.items)}</td><td class="r">${won(o.total)}</td><td>${statusTag(o.status)}</td>
            <td>${o.tracking_no ? esc(o.carrier || "") + " " + esc(o.tracking_no) : '<span class="muted">-</span>'}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>` : `<p class="adm-empty">${orders.length ? "조건에 맞는 주문이 없어요." : "아직 주문이 없어요.<br>손님이 주문하면 여기에 쌓이고, 입금 확인·송장 입력을 할 수 있어요."}</p>`}`;
    adm().querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { orderView.status = b.dataset.st; draw(); }));
    const qi = adm().querySelector("#oq");
    qi.oninput = () => { orderView.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { draw(); const n = adm().querySelector("#oq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    adm().querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => openOrder(orders.find((o) => o.id == tr.dataset.id), (upd) => { Object.assign(orders.find((o) => o.id === upd.id), upd); draw(); })));
    adm().querySelector("#ocsv").onclick = () => downloadCsv(`orders-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["주문일시", "주문번호", "상태", "입금자명", "주문자", "주문자 연락처", "이메일", "받는 분", "받는 분 연락처", "우편번호", "주소", "상세주소", "배송 요청", "상품", "상품금액", "배송비", "할인", "결제금액", "쿠폰", "택배사", "송장번호", "관리자 메모"],
      ...list.map((o) => [dt(o.created_at), o.order_no, ORDER_STATUS[o.status], o.depositor_name, o.buyer_name, o.buyer_phone, o.buyer_email, o.recipient_name, o.recipient_phone, o.zipcode, o.address1, o.address2, o.request_memo,
        (o.items || []).map((i) => `${i.name || i.id} x${i.qty}`).join(" / "), o.subtotal, o.shipping_fee, o.discount, o.total, o.coupon_code, o.carrier, o.tracking_no, o.admin_memo]),
    ]);
  };
  draw();
}

function openOrder(o, onSaved) {
  const items = o.items || [];
  const body = modal(`주문 ${o.order_no}`, `
    <div class="adm-detail">
      <section>
        <h3>주문 상품</h3>
        <table class="adm-table compact">
          ${items.map((i) => { const p = byId(i.id); return `<tr><td>${p ? `<img src="${p.image}" alt="" class="adm-thumb">` : ""}${esc(i.name || p?.name || i.id)}</td><td class="r">${won(i.price || p?.price || 0)} × ${i.qty}</td><td class="r">${won((i.price || p?.price || 0) * i.qty)}</td></tr>`; }).join("") || `<tr><td>-</td></tr>`}
        </table>
        <dl class="adm-dl">
          <dt>상품 금액</dt><dd>${won(o.subtotal)}</dd>
          <dt>배송비</dt><dd>${won(o.shipping_fee)}</dd>
          <dt>할인</dt><dd>${o.discount ? "−" + won(o.discount) : "0원"}${o.coupon_code ? ` (쿠폰 ${esc(o.coupon_code)})` : ""}</dd>
          <dt><strong>결제 금액</strong></dt><dd><strong>${won(o.total)}</strong> · ${PAY_METHOD[o.payment_method] || esc(o.payment_method || "-")}</dd>
          ${o.depositor_name ? `<dt>입금자명</dt><dd><strong>${esc(o.depositor_name)}</strong></dd>` : ""}
        </dl>
      </section>
      <section>
        <h3>주문자 · 배송지</h3>
        <dl class="adm-dl">
          <dt>주문자</dt><dd>${esc(o.buyer_name || "-")} · ${esc(o.buyer_phone || "-")}<br><span class="muted">${esc(o.buyer_email || "")}</span></dd>
          <dt>받는 분</dt><dd>${esc(o.recipient_name || "-")} · ${esc(o.recipient_phone || "-")}</dd>
          <dt>주소</dt><dd>${o.zipcode ? `(${esc(o.zipcode)}) ` : ""}${esc(o.address1 || "-")} ${esc(o.address2 || "")}</dd>
          <dt>배송 요청</dt><dd>${esc(o.request_memo || "-")}</dd>
          <dt>주문일시</dt><dd>${dt(o.created_at)}</dd>
          ${o.paid_at ? `<dt>결제</dt><dd>${dt(o.paid_at)}</dd>` : ""}
          ${o.shipped_at ? `<dt>발송</dt><dd>${dt(o.shipped_at)}</dd>` : ""}
          ${o.delivered_at ? `<dt>배송완료</dt><dd>${dt(o.delivered_at)}</dd>` : ""}
          ${o.cancelled_at ? `<dt>취소·환불</dt><dd>${dt(o.cancelled_at)}</dd>` : ""}
        </dl>
      </section>
      <form class="adm-form" id="oform">
        <h3>처리</h3>
        <label>주문 상태
          <select name="status">${Object.entries(ORDER_STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        </label>
        <div class="adm-row">
          <label>택배사
            <select name="carrier"><option value="">선택</option>${CARRIERS.map((c) => `<option ${o.carrier === c ? "selected" : ""}>${c}</option>`).join("")}</select>
          </label>
          <label>송장번호<input name="tracking_no" value="${esc(o.tracking_no || "")}" inputmode="numeric" autocomplete="off"></label>
        </div>
        <label>관리자 메모 <span class="muted">(손님에게 보이지 않아요)</span><textarea name="admin_memo" rows="3">${esc(o.admin_memo || "")}</textarea></label>
        <p class="form-msg" hidden></p>
        <div class="adm-form-btns"><button type="button" class="btn-line" data-close>닫기</button><button type="submit" class="btn-dark">저장</button></div>
      </form>
    </div>`, { wide: true });
  const f = body.querySelector("#oform");
  f.status.onchange = () => { if (f.status.value === "shipping" && !f.tracking_no.value) f.tracking_no.focus(); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const upd = { status: f.status.value, carrier: f.carrier.value || null, tracking_no: f.tracking_no.value.trim() || null, admin_memo: f.admin_memo.value.trim() || null };
    if (upd.status === "shipping" && !upd.tracking_no && !confirm("송장번호 없이 '배송중'으로 바꿀까요?")) return;
    if (["cancelled", "refunded"].includes(upd.status) && o.status !== upd.status && !confirm(`이 주문을 '${ORDER_STATUS[upd.status]}'로 바꿀까요?\n(결제 취소·환불은 결제 서비스에서 따로 처리해야 해요)`)) return;
    busy(f, true);
    const { data, error } = await sb.from("orders").update(upd).eq("id", o.id).select().single();
    busy(f, false);
    if (error) return formMsg(f, admError(error));
    closeModal();
    toast("저장했어요");
    onSaved?.(data);
  };
}

// ---------- 회원 관리 ----------
const memberView = { q: "" };
async function renderMembers() {
  loading();
  const members = await rpc("admin_list_members");
  const draw = () => {
    const q = memberView.q.trim().toLowerCase();
    const list = members.filter((m) => !q || [m.name, m.email].some((v) => String(v || "").toLowerCase().includes(q)));
    adm().innerHTML = `
      <h1 class="adm-h1">회원 관리 <small>${num(members.length)}명</small></h1>
      <div class="adm-toolbar">
        <input type="search" id="mq" placeholder="이름, 이메일 검색" value="${esc(memberView.q)}">
        <button class="adm-btn" id="mcsv" ${list.length ? "" : "disabled"}>엑셀(CSV) 내려받기</button>
      </div>
      ${list.length ? `<div class="adm-scroll"><table class="adm-table">
        <thead><tr><th>가입일</th><th>이름</th><th>이메일</th><th>최근 로그인</th><th class="r">주문</th><th class="r">구매 금액</th><th class="r">쿠폰 (보유/사용)</th></tr></thead>
        <tbody>${list.map((m) => `<tr class="click" data-id="${m.id}">
          <td>${dt(m.created_at)}</td><td>${esc(m.name || "-")}${m.is_admin ? ' <span class="st st-admin">관리자</span>' : ""}</td><td>${esc(m.email)}</td>
          <td>${dt(m.last_sign_in_at)}</td><td class="r">${num(m.orders_count)}</td><td class="r">${won(m.orders_total)}</td><td class="r">${m.coupons_owned} / ${m.coupons_used}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="adm-empty">${members.length ? "검색 결과가 없어요." : "아직 회원이 없어요."}</p>`}
      <p class="adm-note">회원 탈퇴·비밀번호 초기화 같은 계정 처리는 Supabase 대시보드 → Authentication → Users에서 할 수 있어요.</p>`;
    const qi = adm().querySelector("#mq");
    qi.oninput = () => { memberView.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { draw(); const n = adm().querySelector("#mq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    adm().querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => openMember(members.find((m) => m.id === tr.dataset.id))));
    adm().querySelector("#mcsv").onclick = () => downloadCsv(`members-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["가입일", "이름", "이메일", "최근 로그인", "주문 수", "구매 금액", "보유 쿠폰", "사용 쿠폰"],
      ...list.map((m) => [dt(m.created_at), m.name, m.email, dt(m.last_sign_in_at), m.orders_count, m.orders_total, m.coupons_owned, m.coupons_used]),
    ]);
  };
  draw();
}

async function openMember(m) {
  const body = modal(`${m.name || "이름 없음"} 회원`, `<p class="adm-empty small">불러오는 중…</p>`, { wide: true });
  let coupons, orders, defs;
  try {
    [coupons, orders, defs] = await Promise.all([
      rpc("admin_member_coupons", { target: m.id }),
      sb.from("orders").select("*").eq("user_id", m.id).order("created_at", { ascending: false }).then((r) => { if (r.error) throw r.error; return r.data; }),
      sb.from("coupons").select("*").order("sort").then((r) => { if (r.error) throw r.error; return r.data; }),
    ]);
  } catch (e) { if (body.isConnected) body.innerHTML = `<p class="adm-empty small">${esc(admError(e))}</p>`; return; }
  if (!body.isConnected) return; // 불러오는 사이 창을 닫았으면 다시 띄우지 않음
  const owned = new Set(coupons.map((c) => c.coupon_code));
  const giveable = defs.filter((c) => c.active && !owned.has(c.code));
  const state = (c) => c.used_at ? "사용 완료" : couponExpiry(c, c.claimed_at) < new Date() ? "기한 만료" : `${dOnly(couponExpiry(c, c.claimed_at))}까지`;
  body.innerHTML = `
    <div class="adm-detail">
      <section>
        <h3>회원 정보</h3>
        <dl class="adm-dl">
          <dt>이름</dt><dd>${esc(m.name || "-")}${m.is_admin ? ' <span class="st st-admin">관리자</span>' : ""}</dd>
          <dt>이메일</dt><dd>${esc(m.email)}</dd>
          <dt>가입일</dt><dd>${dt(m.created_at)}</dd>
          <dt>최근 로그인</dt><dd>${dt(m.last_sign_in_at)}</dd>
          <dt>구매</dt><dd>${num(m.orders_count)}건 · ${won(m.orders_total)}</dd>
        </dl>
      </section>
      <section>
        <h3>주문 내역</h3>
        ${orders.length ? `<table class="adm-table compact">${orders.map((o) => `<tr><td>${dt(o.created_at)}</td><td class="mono">${esc(o.order_no)}</td><td>${itemsSummary(o.items)}</td><td class="r">${won(o.total)}</td><td>${statusTag(o.status)}</td></tr>`).join("")}</table>`
          : `<p class="muted">주문 내역이 없어요.</p>`}
      </section>
      <section>
        <h3>쿠폰</h3>
        ${coupons.length ? `<table class="adm-table compact">${coupons.map((c) => `<tr><td>${esc(c.name)}</td><td class="muted">받은 날 ${dOnly(c.claimed_at)}</td><td class="r">${state(c)}</td></tr>`).join("")}</table>`
          : `<p class="muted">받은 쿠폰이 없어요.</p>`}
        ${giveable.length ? `
          <form class="adm-inline" id="give">
            <select name="code">${giveable.map((c) => `<option value="${esc(c.code)}">${esc(c.name)} (${couponValue(c)})</option>`).join("")}</select>
            <button class="adm-btn dark">쿠폰 지급</button>
          </form>` : ""}
        <p class="form-msg" hidden></p>
      </section>
    </div>`;
  const give = body.querySelector("#give");
  if (give) give.onsubmit = async (e) => {
    e.preventDefault();
    const c = defs.find((d) => d.code === give.code.value);
    if (!confirm(`${m.name || m.email}님에게 '${c.name}'을(를) 지급할까요?`)) return;
    try {
      await rpc("admin_give_coupon", { target: m.id, code: c.code });
      toast("쿠폰을 지급했어요");
      m.coupons_owned++;
      openMember(m);
    } catch (err) { formMsg(body.querySelector("section:last-child"), admError(err)); }
  };
}

// ---------- 쿠폰 관리 ----------
async function renderCouponAdmin() {
  loading();
  const [{ data: coupons, error }, stats] = await Promise.all([sb.from("coupons").select("*").order("sort").order("created_at"), rpc("admin_coupon_stats")]);
  if (error) throw error;
  const st = Object.fromEntries(stats.map((s) => [s.coupon_code, s]));
  const period = (c) => {
    if (!c.starts_at && !c.ends_at) return "상시";
    return `${c.starts_at ? dOnly(c.starts_at) : ""} ~ ${c.ends_at ? dOnly(c.ends_at) : ""}`;
  };
  const live = (c) => {
    if (!c.active) return `<span class="st st-off">중지</span>`;
    if (c.starts_at && new Date(c.starts_at) > new Date()) return `<span class="st st-wait">예정</span>`;
    if (c.ends_at && new Date(c.ends_at) <= new Date()) return `<span class="st st-off">종료</span>`;
    return `<span class="st st-on">받기 가능</span>`;
  };
  adm().innerHTML = `
    <h1 class="adm-h1">쿠폰 관리 <small>${coupons.length}종</small></h1>
    <div class="adm-toolbar"><span class="muted">손님은 <a href="coupon.html" target="_blank" rel="noopener">쿠폰 페이지 ↗</a>에서 '받기 가능' 쿠폰을 받아요.</span><button class="adm-btn dark" id="cnew">+ 새 쿠폰 만들기</button></div>
    ${coupons.length ? `<div class="adm-scroll"><table class="adm-table">
      <thead><tr><th>상태</th><th>쿠폰 이름</th><th>혜택</th><th>조건</th><th>사용 기한</th><th>받기 기간</th><th class="r">발급 / 사용</th><th></th></tr></thead>
      <tbody>${coupons.map((c) => `<tr>
        <td>${live(c)}</td>
        <td><strong>${esc(c.name)}</strong><br><span class="muted mono">${esc(c.code)}</span></td>
        <td>${couponValue(c)}</td><td>${esc(couponTerms(c) || "없음")}</td><td>받은 날부터 ${c.valid_days}일</td><td>${period(c)}</td>
        <td class="r">${num(st[c.code]?.claimed || 0)} / ${num(st[c.code]?.used || 0)}</td>
        <td class="r nowrap">
          <button class="adm-btn sm" data-edit="${esc(c.code)}">수정</button>
          <button class="adm-btn sm" data-toggle="${esc(c.code)}">${c.active ? "중지" : "다시 시작"}</button>
          ${st[c.code]?.claimed ? "" : `<button class="adm-btn sm danger" data-del="${esc(c.code)}">삭제</button>`}
        </td>
      </tr>`).join("")}</tbody>
    </table></div>` : `<p class="adm-empty">쿠폰이 없어요. '새 쿠폰 만들기'로 첫 쿠폰을 만들어 보세요.</p>`}
    <p class="adm-note">이미 손님이 받은 쿠폰은 지울 수 없어요. 더 이상 주지 않으려면 '중지'를 누르세요. 중지하면 손님이 새로 받을 수 없고, 이미 받은 쿠폰도 장바구니에서 쓸 수 없어요.</p>`;
  adm().querySelector("#cnew").onclick = () => couponForm(null, coupons);
  adm().querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => couponForm(coupons.find((c) => c.code === b.dataset.edit), coupons, st[b.dataset.edit]?.claimed)));
  adm().querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = async () => {
    const c = coupons.find((x) => x.code === b.dataset.toggle);
    if (c.active && !confirm(`'${c.name}' 쿠폰을 중지할까요?\n손님이 새로 받을 수 없고, 이미 받은 쿠폰도 쓸 수 없게 돼요.`)) return;
    const { error } = await sb.from("coupons").update({ active: !c.active }).eq("code", c.code);
    if (error) return alert(admError(error));
    toast(c.active ? "중지했어요" : "다시 시작했어요");
    renderCouponAdmin();
  }));
  adm().querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    const c = coupons.find((x) => x.code === b.dataset.del);
    if (!confirm(`'${c.name}' 쿠폰을 삭제할까요? 되돌릴 수 없어요.`)) return;
    const { error } = await sb.from("coupons").delete().eq("code", c.code);
    if (error) return alert(admError(error));
    toast("삭제했어요");
    renderCouponAdmin();
  }));
}

const toDateInput = (v) => (v ? new Date(new Date(v).getTime() + 9 * 3600e3).toISOString().slice(0, 10) : "");
const fromDateInput = (v, endOfDay) => (v ? new Date(`${v}T${endOfDay ? "23:59:59" : "00:00:00"}+09:00`).toISOString() : null);
const randomCode = () => "C" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");

function couponForm(c, all, claimed = 0) {
  const isNew = !c;
  c = c || { code: randomCode(), name: "", description: "", type: "amount", value: 3000, min_order: 0, max_discount: null, valid_days: 30, starts_at: null, ends_at: null, active: true, sort: (all.reduce((m, x) => Math.max(m, x.sort), 0) || 0) + 1 };
  const body = modal(isNew ? "새 쿠폰 만들기" : "쿠폰 수정", `
    <form class="adm-form" id="cform" novalidate>
      ${claimed ? `<p class="adm-warn">이미 ${claimed}명이 받은 쿠폰이에요. 혜택·조건을 바꾸면 받은 손님에게도 바뀐 내용이 적용돼요.</p>` : ""}
      <label>쿠폰 이름 <span class="req">*</span><input name="name" value="${esc(c.name)}" maxlength="40" placeholder="예: 신규 회원 3,000원 할인" required></label>
      <label>짧은 설명 <span class="muted">(쿠폰 아래에 보여요)</span><input name="description" value="${esc(c.description || "")}" maxlength="60" placeholder="예: 30,000원 이상 구매 시"></label>
      <fieldset class="adm-radios"><legend>혜택 종류</legend>
        ${Object.entries(COUPON_TYPES).map(([k, v]) => `<label><input type="radio" name="type" value="${k}" ${c.type === k ? "checked" : ""}> ${v}</label>`).join("")}
      </fieldset>
      <div class="adm-row">
        <label data-for="amount percent">할인 <span class="unit-label"></span><input name="value" type="number" min="1" value="${c.value || ""}"></label>
        <label data-for="percent">최대 할인 금액 (원) <span class="muted">비우면 제한 없음</span><input name="max_discount" type="number" min="0" step="100" value="${c.max_discount ?? ""}"></label>
      </div>
      <div class="adm-row">
        <label>최소 주문 금액 (원) <span class="muted">0이면 조건 없음</span><input name="min_order" type="number" min="0" step="1000" value="${c.min_order}"></label>
        <label>사용 기한 (받은 날부터 며칠) <span class="req">*</span><input name="valid_days" type="number" min="1" max="3650" value="${c.valid_days}"></label>
      </div>
      <div class="adm-row">
        <label>받기 시작일 <span class="muted">비우면 바로</span><input name="starts_at" type="date" value="${toDateInput(c.starts_at)}"></label>
        <label>받기 종료일 <span class="muted">비우면 계속</span><input name="ends_at" type="date" value="${toDateInput(c.ends_at)}"></label>
      </div>
      <div class="adm-row">
        <label>쿠폰 코드 <span class="muted">${isNew ? "자동으로 만들었어요. 영문 대문자·숫자" : "바꿀 수 없어요"}</span><input name="code" value="${esc(c.code)}" ${isNew ? "" : "readonly"} maxlength="40" autocomplete="off"></label>
        <label>보이는 순서 <span class="muted">작을수록 위</span><input name="sort" type="number" value="${c.sort}"></label>
      </div>
      <label class="adm-check"><input type="checkbox" name="active" ${c.active ? "checked" : ""}> 사용 (체크를 풀면 '중지' 상태로 저장돼요)</label>
      <div class="adm-preview"><span class="muted">미리보기</span><div id="cprev"></div></div>
      <p class="form-msg" hidden></p>
      <div class="adm-form-btns"><button type="button" class="btn-line" data-close>취소</button><button type="submit" class="btn-dark">${isNew ? "만들기" : "저장"}</button></div>
    </form>`);
  const f = body.querySelector("#cform");
  const read = () => ({
    code: f.code.value.trim().toUpperCase(),
    name: f.name.value.trim(),
    description: f.description.value.trim() || null,
    type: f.type.value,
    value: f.type.value === "shipping" ? 0 : Math.floor(+f.value.value) || 0,
    max_discount: f.type.value === "percent" && f.max_discount.value !== "" ? Math.floor(+f.max_discount.value) : null,
    min_order: Math.max(0, Math.floor(+f.min_order.value) || 0),
    valid_days: Math.floor(+f.valid_days.value) || 0,
    starts_at: fromDateInput(f.starts_at.value, false),
    ends_at: fromDateInput(f.ends_at.value, true),
    active: f.active.checked,
    sort: Math.floor(+f.sort.value) || 0,
  });
  const sync = () => {
    const t = f.type.value;
    f.querySelectorAll("[data-for]").forEach((l) => (l.hidden = !l.dataset.for.split(" ").includes(t)));
    f.querySelector(".unit-label").textContent = t === "percent" ? "(%)" : "(원)";
    const v = read();
    body.querySelector("#cprev").innerHTML = couponCard({ ...v, name: v.name || "쿠폰 이름", value: v.value || 0 }, `<span class="coupon-days">받은 날부터 ${v.valid_days || "?"}일</span>`);
  };
  f.addEventListener("input", sync);
  f.addEventListener("change", sync);
  sync();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = read();
    if (!v.name) return formMsg(f, "쿠폰 이름을 적어 주세요.");
    if (!/^[A-Z0-9_-]{2,40}$/.test(v.code)) return formMsg(f, "쿠폰 코드는 영문 대문자·숫자로 2~40자예요.");
    if (v.type === "amount" && v.value < 1) return formMsg(f, "할인 금액을 적어 주세요.");
    if (v.type === "percent" && (v.value < 1 || v.value > 100)) return formMsg(f, "할인율은 1~100% 사이로 적어 주세요.");
    if (v.type === "amount" && v.min_order && v.value >= v.min_order && !confirm("할인 금액이 최소 주문 금액보다 크거나 같아요. 그대로 저장할까요?")) return;
    if (v.valid_days < 1) return formMsg(f, "사용 기한은 1일 이상이에요.");
    if (v.starts_at && v.ends_at && v.starts_at > v.ends_at) return formMsg(f, "받기 종료일이 시작일보다 빨라요.");
    busy(f, true);
    const { code, ...rest } = v;
    const { error } = isNew ? await sb.from("coupons").insert(v) : await sb.from("coupons").update(rest).eq("code", c.code);
    busy(f, false);
    if (error) return formMsg(f, /duplicate|23505/.test(error.message + error.code) ? "같은 쿠폰 코드가 이미 있어요. 코드를 바꿔 주세요." : admError(error));
    closeModal();
    toast(isNew ? "쿠폰을 만들었어요" : "저장했어요");
    renderCouponAdmin();
  };
}

// ---------- 상품 ----------
// 손님 주문 금액은 서버(shop_products, shop_settings)의 가격으로 계산돼요.
// products.js에서 가격·배송비를 바꾸면 여기 '주문 가격 맞추기'로 서버 값도 맞춰 주세요.
async function priceSyncState() {
  const [p, st] = await Promise.all([sb.from("shop_products").select("*"), sb.from("shop_settings").select("*").maybeSingle()]);
  if (p.error) throw p.error;
  if (st.error) throw st.error;
  const server = Object.fromEntries(p.data.map((x) => [x.id, x]));
  const diffs = [];
  PRODUCTS.forEach((x) => {
    const s = server[x.id];
    if (!s) diffs.push({ id: x.id, text: `${x.name}: 주문 가격 없음 (주문 불가)` });
    else if (!s.active) diffs.push({ id: x.id, text: `${x.name}: 주문 중지 상태` });
    else if (s.price !== x.price || s.name !== x.name) diffs.push({ id: x.id, text: `${x.name}: 사이트 ${won(x.price)} / 주문 ${won(s.price)}` });
  });
  p.data.filter((s) => s.active && !byId(s.id)).forEach((s) => diffs.push({ id: s.id, text: `${s.name}: 사이트에 없는데 주문 가능` }));
  const fee = SHOP.shippingFee ?? 0, over = SHOP.freeShippingOver ?? null;
  if (!st.data || st.data.shipping_fee !== fee || st.data.free_shipping_over !== over)
    diffs.push({ id: "_ship", text: `배송비: 사이트 ${won(fee)}${over != null ? ` (${won(over)} 이상 무료)` : ""} / 주문 ${st.data ? won(st.data.shipping_fee) + (st.data.free_shipping_over != null ? ` (${won(st.data.free_shipping_over)} 이상 무료)` : "") : "없음"}` });
  return { server, diffs };
}
async function syncPrices() {
  const { server } = await priceSyncState();
  const up = PRODUCTS.map((p) => ({ id: p.id, name: p.name, price: p.price, active: true, updated_at: new Date().toISOString() }));
  let r = await sb.from("shop_products").upsert(up);
  if (r.error) throw r.error;
  const gone = Object.keys(server).filter((id) => !byId(id));
  if (gone.length) { r = await sb.from("shop_products").update({ active: false }).in("id", gone); if (r.error) throw r.error; }
  r = await sb.from("shop_settings").upsert({ id: true, shipping_fee: SHOP.shippingFee ?? 0, free_shipping_over: SHOP.freeShippingOver ?? null, updated_at: new Date().toISOString() });
  if (r.error) throw r.error;
}
function syncBanner(diffs) {
  if (!diffs.length) return "";
  return `<div class="adm-warn">
    <strong>사이트 가격과 주문 가격이 달라요 (${diffs.length}건)</strong>
    <ul>${diffs.slice(0, 8).map((d) => `<li>${esc(d.text)}</li>`).join("")}${diffs.length > 8 ? `<li>…</li>` : ""}</ul>
    <button class="adm-btn dark" data-sync>주문 가격 맞추기</button>
  </div>`;
}
function bindSync(after) {
  adm().querySelectorAll("[data-sync]").forEach((b) => (b.onclick = async () => {
    if (!confirm("주문 가격과 배송비를 지금 사이트(products.js)에 보이는 값으로 맞출까요?")) return;
    b.disabled = true;
    try { await syncPrices(); toast("주문 가격을 맞췄어요"); after(); } catch (e) { b.disabled = false; alert(admError(e)); }
  }));
}

async function renderProductsAdmin() {
  loading();
  const { server, diffs } = await priceSyncState();
  const cat = (id) => CATEGORIES.find((c) => c.id === id)?.label || id;
  adm().innerHTML = `
    <h1 class="adm-h1">상품 <small>${PRODUCTS.length}개</small></h1>
    ${syncBanner(diffs) || `<p class="adm-ok">✓ 사이트 가격과 주문 가격이 같아요. 배송비 ${won(SHOP.shippingFee ?? 0)}${SHOP.freeShippingOver != null ? ` (${won(SHOP.freeShippingOver)} 이상 무료)` : ""}</p>`}
    <p class="adm-note top">상품 추가·수정·품절 처리는 지금은 <code>js/products.js</code> 파일에서 해요. 바꿀 내용을 알려주시면 반영해 드릴게요.</p>
    <div class="adm-scroll"><table class="adm-table">
      <thead><tr><th></th><th>상품명</th><th>카테고리</th><th class="r">판매가</th><th class="r">주문 가격</th><th>베스트</th><th></th></tr></thead>
      <tbody>${PRODUCTS.map((p) => { const s = server[p.id]; const same = s && s.active && s.price === p.price; return `<tr>
        <td><img src="${p.image}" alt="" class="adm-thumb lg"></td><td><strong>${esc(p.name)}</strong><br><span class="muted mono">${esc(p.id)}</span></td>
        <td>${esc(cat(p.category))}</td><td class="r">${won(p.price)}</td>
        <td class="r">${same ? won(s.price) : `<span class="st st-off">${s ? (s.active ? won(s.price) : "중지") : "없음"}</span>`}</td>
        <td>${BEST.includes(p.id) ? "★" : ""}</td>
        <td class="r"><a class="adm-btn sm" href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">보기 ↗</a></td>
      </tr>`; }).join("")}</tbody>
    </table></div>`;
  bindSync(renderProductsAdmin);
}
