// ===== 관리자 페이지 (admin.html) =====
// 관리자로 지정된 계정(Supabase admins 표)만 데이터를 볼 수 있어요.
// 화면을 숨기는 것만이 아니라, 데이터베이스 규칙에서 관리자가 아니면 읽기·수정이 막혀 있어요.

// 주문 상태 이름(ORDER_STATUS)은 order.js에 있어요.
const CARRIERS = ["CJ대한통운", "우체국택배", "한진택배", "롯데택배", "로젠택배", "편의점택배", "직접전달", "기타"];
const SOURCE = { download: "직접 받음", admin: "관리자 지급", referral: "지인 소개" };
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

const TABS = { dashboard: renderDashboard, sales: renderSales, traffic: renderTraffic, orders: renderOrders, members: renderMembers, coupons: renderCouponAdmin, products: renderProductsAdmin };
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
      ${card("이번 달 매출", won(s.sales_month), "#sales", `누적 ${won(s.sales_total)}`)}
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
            <td>${esc(o.buyer_name || "-")}${o.user_id ? "" : ' <span class="muted">(탈퇴 회원)</span>'}</td>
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
        (o.items || []).map((i) => `${i.name || i.id} x${i.qty}`).join(" / "), o.subtotal, o.shipping_fee, o.discount, o.total, (o.coupons || []).map((c) => c.name).join(" / ") || o.coupon_code, o.carrier, o.tracking_no, o.admin_memo]),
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
          <dt>할인</dt><dd>${o.discount ? "−" + won(o.discount) : "0원"}${(o.coupons || []).length ? `<br>${o.coupons.map((c) => `<span class="muted">· ${esc(c.name)} −${won(c.discount)}</span>`).join("<br>")}` : o.coupon_code ? ` (쿠폰 ${esc(o.coupon_code)})` : ""}</dd>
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
          <dt>유입경로</dt><dd>${esc(channelLabel(o.source || "unknown"))}${o.source_detail ? ` <span class="muted">(${esc(o.source_detail)})</span>` : ""}</dd>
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
  const [members, gone] = await Promise.all([
    rpc("admin_list_members"),
    sb.from("withdrawals").select("created_at, reason, memo").order("created_at", { ascending: false }).limit(500)
      .then((r) => (r.error ? [] : r.data)),
  ]);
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
        <thead><tr><th>가입일</th><th>이름</th><th>이메일</th><th>최근 로그인</th><th class="r">주문</th><th class="r">구매 금액</th><th class="r">쿠폰 (보유/사용)</th><th class="r">초대</th></tr></thead>
        <tbody>${list.map((m) => `<tr class="click" data-id="${m.id}">
          <td>${dt(m.created_at)}</td><td>${esc(m.name || "-")}${m.is_admin ? ' <span class="st st-admin">관리자</span>' : ""}</td><td>${esc(m.email)}</td>
          <td>${dt(m.last_sign_in_at)}</td><td class="r">${num(m.orders_count)}</td><td class="r">${won(m.orders_total)}</td><td class="r">${m.coupons_owned} / ${m.coupons_used}</td><td class="r">${m.invites || ""}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="adm-empty">${members.length ? "검색 결과가 없어요." : "아직 회원이 없어요."}</p>`}
      ${withdrawHtml(gone)}
      <p class="adm-note">회원은 마이페이지 → 회원 탈퇴에서 직접 탈퇴할 수 있어요. 탈퇴한 회원의 주문 기록은 남고 '(탈퇴 회원)'으로 표시돼요.
        비밀번호 초기화 같은 계정 처리는 Supabase 대시보드 → Authentication → Users에서 할 수 있어요.</p>`;
    const qi = adm().querySelector("#mq");
    qi.oninput = () => { memberView.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { draw(); const n = adm().querySelector("#mq"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    adm().querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => openMember(members.find((m) => m.id === tr.dataset.id))));
    adm().querySelector("#mcsv").onclick = () => downloadCsv(`members-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["가입일", "이름", "이메일", "최근 로그인", "주문 수", "구매 금액", "보유 쿠폰", "사용 쿠폰", "소개한 사람", "초대한 친구"],
      ...list.map((m) => [dt(m.created_at), m.name, m.email, dt(m.last_sign_in_at), m.orders_count, m.orders_total, m.coupons_owned, m.coupons_used, m.referred_by, m.invites]),
    ]);
  };
  draw();
}

// 탈퇴 통계: 누가 탈퇴했는지는 남기지 않고 날짜·사유만 있어요.
function withdrawHtml(gone) {
  if (!gone.length) return "";
  const since = Date.now() - 30 * 864e5;
  const recent = gone.filter((g) => new Date(g.created_at) >= since).length;
  const counts = {};
  gone.forEach((g) => { const k = g.reason || "선택 안 함"; counts[k] = (counts[k] || 0) + 1; });
  const memos = gone.filter((g) => g.memo).slice(0, 10);
  return `<section class="adm-box mt">
    <div class="adm-box-head"><h2>탈퇴 회원</h2><span class="muted">전체 ${num(gone.length)}명 · 최근 30일 ${num(recent)}명</span></div>
    <div class="adm-scroll"><table class="adm-table compact">
      <thead><tr><th>탈퇴 사유</th><th class="r">인원</th></tr></thead>
      <tbody>${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="r">${num(n)}</td></tr>`).join("")}</tbody>
    </table></div>
    ${memos.length ? `<table class="adm-table compact mt">
      <thead><tr><th>날짜</th><th>남긴 말</th></tr></thead>
      <tbody>${memos.map((g) => `<tr><td>${dt(g.created_at)}</td><td class="wrap">${esc(g.memo)}</td></tr>`).join("")}</tbody>
    </table>` : ""}
  </section>`;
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
  const giveable = defs.filter((c) => c.active);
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
          <dt>가입 경로</dt><dd>${esc(channelLabel(m.signup_source || "unknown"))}</dd>
          <dt>지인 소개</dt><dd>${m.referred_by ? `${esc(m.referred_by)} 님 소개로 가입` : "-"}${m.invites ? ` · 초대한 친구 ${m.invites}명` : ""}</dd>
        </dl>
      </section>
      <section>
        <h3>주문 내역</h3>
        ${orders.length ? `<table class="adm-table compact">${orders.map((o) => `<tr><td>${dt(o.created_at)}</td><td class="mono">${esc(o.order_no)}</td><td>${itemsSummary(o.items)}</td><td class="r">${won(o.total)}</td><td>${statusTag(o.status)}</td></tr>`).join("")}</table>`
          : `<p class="muted">주문 내역이 없어요.</p>`}
      </section>
      <section>
        <h3>쿠폰</h3>
        ${coupons.length ? `<table class="adm-table compact">${coupons.map((c) => `<tr><td>${esc(c.name)}</td><td class="muted">${SOURCE[c.source] || ""} · ${dOnly(c.claimed_at)}</td><td class="r">${state(c)}</td></tr>`).join("")}</table>`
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
  const [{ data: coupons, error }, stats, { data: cfg, error: e2 }] = await Promise.all([
    sb.from("coupons").select("*").order("sort").order("created_at"), rpc("admin_coupon_stats"), sb.from("shop_settings").select("*").maybeSingle()]);
  if (error) throw error;
  if (e2) throw e2;
  const st = Object.fromEntries(stats.map((s) => [s.coupon_code, s]));
  const period = (c) => {
    if (!c.starts_at && !c.ends_at) return "상시";
    return `${c.starts_at ? dOnly(c.starts_at) : ""} ~ ${c.ends_at ? dOnly(c.ends_at) : ""}`;
  };
  const live = (c) => {
    if (!c.active) return `<span class="st st-off">중지</span>`;
    if (c.code === cfg?.referral_coupon) return `<span class="st st-ref">지인 소개용</span>`;
    if (!c.claimable) return `<span class="st st-wait">지급 전용</span>`;
    if (c.starts_at && new Date(c.starts_at) > new Date()) return `<span class="st st-wait">예정</span>`;
    if (c.ends_at && new Date(c.ends_at) <= new Date()) return `<span class="st st-off">종료</span>`;
    return `<span class="st st-on">받기 가능</span>`;
  };
  adm().innerHTML = `
    <h1 class="adm-h1">쿠폰 관리 <small>${coupons.length}종</small></h1>
    <section class="adm-settings">
      <div class="adm-set">
        <div><strong>쿠폰 중복 사용</strong><p>켜면 손님이 주문 한 번에 서로 다른 쿠폰을 여러 장 함께 쓸 수 있어요. (같은 쿠폰은 한 장씩, 무료배송은 한 장)</p></div>
        <label class="adm-switch"><input type="checkbox" id="stacking" ${cfg?.coupon_stacking ? "checked" : ""}><span></span><em>${cfg?.coupon_stacking ? "허용" : "한 장만"}</em></label>
      </div>
      <div class="adm-set">
        <div><strong>지인 소개 쿠폰</strong><p>추천 코드로 가입한 친구에게 이 쿠폰을 주고, 그 친구의 첫 주문 입금이 확인되면 소개한 회원에게도 줘요.</p></div>
        <select id="refcoupon"><option value="">사용 안 함</option>${coupons.map((c) => `<option value="${esc(c.code)}" ${cfg?.referral_coupon === c.code ? "selected" : ""}>${esc(c.name)} (${couponValue(c)})${c.active ? "" : " - 중지됨"}</option>`).join("")}</select>
      </div>
    </section>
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
    <p class="adm-note">지인 소개용으로 고른 쿠폰은 쿠폰 페이지에 보이지 않게 '직접 받기'를 꺼 두는 것을 권해요.<br>이미 손님이 받은 쿠폰은 지울 수 없어요. 더 이상 주지 않으려면 '중지'를 누르세요. 중지하면 손님이 새로 받을 수 없고, 이미 받은 쿠폰도 장바구니에서 쓸 수 없어요.</p>`;
  adm().querySelector("#cnew").onclick = () => couponForm(null, coupons);
  const saveSetting = async (patch, msg) => {
    const { error: err } = await sb.from("shop_settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", true);
    if (err) { alert(admError(err)); return renderCouponAdmin(); }
    _settings = null;
    toast(msg);
    renderCouponAdmin();
  };
  adm().querySelector("#stacking").onchange = (e) => saveSetting({ coupon_stacking: e.target.checked }, e.target.checked ? "쿠폰 중복 사용을 허용했어요" : "쿠폰은 한 장만 쓸 수 있어요");
  adm().querySelector("#refcoupon").onchange = (e) => saveSetting({ referral_coupon: e.target.value || null }, e.target.value ? "지인 소개 쿠폰을 바꿨어요" : "지인 소개 쿠폰을 껐어요");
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
  c = c || { claimable: true, code: randomCode(), name: "", description: "", type: "amount", value: 3000, min_order: 0, max_discount: null, valid_days: 30, starts_at: null, ends_at: null, active: true, sort: (all.reduce((m, x) => Math.max(m, x.sort), 0) || 0) + 1 };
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
      <label class="adm-check"><input type="checkbox" name="claimable" ${c.claimable !== false ? "checked" : ""}> 손님이 쿠폰 페이지에서 직접 받을 수 있어요 (풀면 관리자 지급·지인 소개 전용)</label>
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
    claimable: f.claimable.checked,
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

// ---------- 매출 ----------
// 기준: 입금이 확인된 주문(입금 확인·배송 준비·배송중·배송 완료)을 입금일(paid_at) 날짜로 집계해요.
// 환불·주문 취소는 매출에서 빼고 따로 보여줘요. 날짜는 한국 시간 기준.
const SALE_STATUS = ["paid", "preparing", "shipping", "delivered"];
const kstDay = (v) => new Date(v).toLocaleDateString("sv-SE", KST); // 2026-12-19
const kstStart = (ymd) => new Date(`${ymd}T00:00:00+09:00`);
const addDays = (ymd, n) => { const d = kstStart(ymd); d.setUTCDate(d.getUTCDate() + n); return kstDay(d); };
const salesView = { preset: "30d", from: "", to: "" };

function salesRange() {
  const today = kstDay(new Date());
  const [y, m] = today.split("-").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const lastDay = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  switch (salesView.preset) {
    case "7d": return [addDays(today, -6), today];
    case "30d": return [addDays(today, -29), today];
    case "month": return [`${y}-${pad(m)}-01`, today];
    case "lastmonth": { const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1; return [`${yy}-${pad(mm)}-01`, `${yy}-${pad(mm)}-${lastDay(yy, mm)}`]; }
    case "year": return [`${y}-01-01`, today];
    case "custom": return [salesView.from || addDays(today, -29), salesView.to || today];
    default: return [addDays(today, -29), today];
  }
}

async function renderSales() {
  loading();
  let [from, to] = salesRange();
  if (from > to) [from, to] = [to, from];
  const start = kstStart(from).toISOString(), end = kstStart(addDays(to, 1)).toISOString();
  const [paid, created] = await Promise.all([
    sb.from("orders").select("*").gte("paid_at", start).lt("paid_at", end).limit(5000),
    sb.from("orders").select("id, status, total, created_at").gte("created_at", start).lt("created_at", end).limit(5000),
  ]);
  if (paid.error) throw paid.error;
  if (created.error) throw created.error;
  const sales = paid.data.filter((o) => SALE_STATUS.includes(o.status));
  const refunded = paid.data.filter((o) => o.status === "refunded");
  const pending = created.data.filter((o) => o.status === "pending");
  const cancelled = created.data.filter((o) => o.status === "cancelled");

  const sum = (list, k) => list.reduce((a, o) => a + (o[k] || 0), 0);
  const revenue = sum(sales, "total");
  const qty = sales.reduce((a, o) => a + (o.items || []).reduce((b, i) => b + i.qty, 0), 0);

  // 기간별 (62일 이하면 일별, 넘으면 월별)
  const days = Math.round((kstStart(to) - kstStart(from)) / 864e5) + 1;
  const monthly = days > 62;
  const keyOf = (v) => (monthly ? kstDay(v).slice(0, 7) : kstDay(v));
  const buckets = [];
  if (monthly) { for (let d = from.slice(0, 7); d <= to.slice(0, 7);) { buckets.push(d); const [yy, mm] = d.split("-").map(Number); d = mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, "0")}`; } }
  else for (let d = from; d <= to; d = addDays(d, 1)) buckets.push(d);
  const rows = Object.fromEntries(buckets.map((k) => [k, { key: k, orders: 0, subtotal: 0, shipping: 0, discount: 0, total: 0 }]));
  sales.forEach((o) => { const r = rows[keyOf(o.paid_at)]; if (!r) return; r.orders++; r.subtotal += o.subtotal; r.shipping += o.shipping_fee; r.discount += o.discount; r.total += o.total; });
  const series = buckets.map((k) => rows[k]);

  // 상품별 · 카테고리별 · 쿠폰별
  const prod = {};
  sales.forEach((o) => (o.items || []).forEach((i) => { const p = (prod[i.id] ||= { id: i.id, name: i.name, qty: 0, amount: 0 }); p.qty += i.qty; p.amount += i.price * i.qty; }));
  const prodList = Object.values(prod).sort((a, b) => b.amount - a.amount || b.qty - a.qty);
  const cat = {};
  prodList.forEach((p) => { const c = byId(p.id)?.category || "etc"; const r = (cat[c] ||= { label: CATEGORIES.find((x) => x.id === c)?.label || "기타", qty: 0, amount: 0 }); r.qty += p.qty; r.amount += p.amount; });
  const catList = Object.values(cat).sort((a, b) => b.amount - a.amount);
  const cps = {};
  sales.forEach((o) => (o.coupons || []).forEach((c) => { const r = (cps[c.code] ||= { name: c.name, count: 0, amount: 0 }); r.count++; r.amount += c.discount; }));
  const cpList = Object.values(cps).sort((a, b) => b.amount - a.amount);
  const prodTotal = prodList.reduce((a, p) => a + p.amount, 0) || 1;
  const label = (k) => (monthly ? `${k.slice(0, 4)}년 ${+k.slice(5)}월` : `${+k.slice(5, 7)}/${+k.slice(8)}`);
  const presets = { "7d": "최근 7일", "30d": "최근 30일", month: "이번 달", lastmonth: "지난 달", year: "올해", custom: "직접 선택" };
  const tile = (t, v, note = "") => `<div class="adm-card static"><span>${t}</span><strong>${v}</strong>${note ? `<em>${note}</em>` : ""}</div>`;
  const shareBar = (part) => `<span class="share"><i style="width:${Math.max(1, Math.round((part / prodTotal) * 100))}%"></i></span>`;

  adm().innerHTML = `
    <h1 class="adm-h1">매출 <small>${from.replaceAll("-", ".")} ~ ${to.replaceAll("-", ".")} · 입금 확인일 기준</small></h1>
    <div class="adm-filters">
      ${Object.entries(presets).map(([k, v]) => `<button data-p="${k}" class="${salesView.preset === k ? "on" : ""}">${v}</button>`).join("")}
      <span class="adm-range" ${salesView.preset === "custom" ? "" : "hidden"}>
        <input type="date" id="sfrom" value="${from}" max="${kstDay(new Date())}"> ~ <input type="date" id="sto" value="${to}" max="${kstDay(new Date())}">
        <button class="adm-btn sm dark" id="sapply">조회</button>
      </span>
    </div>
    <section class="adm-cards">
      ${tile("매출", won(revenue), `상품 ${won(sum(sales, "subtotal"))} + 배송비 ${won(sum(sales, "shipping_fee"))} − 할인 ${won(sum(sales, "discount"))}`)}
      ${tile("주문 수", `${num(sales.length)}건`, `판매 수량 ${num(qty)}개`)}
      ${tile("객단가", sales.length ? won(Math.round(revenue / sales.length)) : "-", "주문 1건 평균 결제 금액")}
      ${tile("쿠폰 할인", won(sum(sales, "discount")), `쿠폰 사용 ${num(sales.filter((o) => o.discount).length)}건`)}
    </section>
    <section class="adm-cards">
      ${tile("입금 대기", `${num(pending.length)}건`, `${won(sum(pending, "total"))} · 이 기간 주문 중`)}
      ${tile("주문 취소", `${num(cancelled.length)}건`, "입금 전 취소 · 이 기간 주문 중")}
      ${tile("환불", `${num(refunded.length)}건`, won(sum(refunded, "total")))}
      ${tile("배송비 수입", won(sum(sales, "shipping_fee")))}
    </section>

    <section class="adm-box">
      <div class="adm-box-head"><h2>${monthly ? "월별" : "일별"} 매출</h2><span class="muted">막대에 마우스를 올리면 금액이 보여요</span></div>
      ${revenue ? salesChart(series, label, monthly) : `<p class="adm-empty small">이 기간에 입금 확인된 주문이 없어요.</p>`}
    </section>

    <div class="adm-two">
      <section class="adm-box">
        <div class="adm-box-head"><h2>상품별 매출</h2><button class="adm-btn sm" id="pcsv" ${prodList.length ? "" : "disabled"}>CSV</button></div>
        ${prodList.length ? `<table class="adm-table compact"><thead><tr><th>#</th><th>상품</th><th class="r">수량</th><th class="r">매출</th><th>비중</th></tr></thead><tbody>
          ${prodList.map((p, i) => `<tr><td class="muted">${i + 1}</td><td>${esc(p.name)}</td><td class="r">${num(p.qty)}</td><td class="r">${won(p.amount)}</td><td>${shareBar(p.amount)} <span class="muted">${Math.round((p.amount / prodTotal) * 100)}%</span></td></tr>`).join("")}
        </tbody></table>` : `<p class="adm-empty small">판매된 상품이 없어요.</p>`}
      </section>
      <div>
        <section class="adm-box">
          <div class="adm-box-head"><h2>카테고리별</h2></div>
          ${catList.length ? `<table class="adm-table compact"><tbody>${catList.map((c) => `<tr><td>${esc(c.label)}</td><td class="r">${num(c.qty)}개</td><td class="r">${won(c.amount)}</td><td>${shareBar(c.amount)}</td></tr>`).join("")}</tbody></table>` : `<p class="adm-empty small">-</p>`}
        </section>
        <section class="adm-box mt">
          <div class="adm-box-head"><h2>쿠폰별 할인</h2></div>
          ${cpList.length ? `<table class="adm-table compact"><tbody>${cpList.map((c) => `<tr><td>${esc(c.name)}</td><td class="r">${num(c.count)}회</td><td class="r">−${won(c.amount)}</td></tr>`).join("")}</tbody></table>` : `<p class="adm-empty small">쿠폰을 쓴 주문이 없어요.</p>`}
        </section>
      </div>
    </div>

    <section class="adm-box mt">
      <div class="adm-box-head"><h2>${monthly ? "월별" : "일별"} 매출표</h2><button class="adm-btn sm" id="scsv">CSV</button></div>
      <div class="adm-scroll flat"><table class="adm-table compact">
        <thead><tr><th>${monthly ? "월" : "날짜"}</th><th class="r">주문</th><th class="r">상품 금액</th><th class="r">배송비</th><th class="r">할인</th><th class="r">매출</th></tr></thead>
        <tbody>${series.slice().reverse().map((r) => `<tr class="${r.orders ? "" : "zero"}"><td>${monthly ? label(r.key) : r.key.replaceAll("-", ".")}</td><td class="r">${num(r.orders)}</td><td class="r">${won(r.subtotal)}</td><td class="r">${won(r.shipping)}</td><td class="r">${r.discount ? "−" + won(r.discount) : "0원"}</td><td class="r"><strong>${won(r.total)}</strong></td></tr>`).join("")}</tbody>
        <tfoot><tr><td>합계</td><td class="r">${num(sales.length)}</td><td class="r">${won(sum(sales, "subtotal"))}</td><td class="r">${won(sum(sales, "shipping_fee"))}</td><td class="r">−${won(sum(sales, "discount"))}</td><td class="r"><strong>${won(revenue)}</strong></td></tr></tfoot>
      </table></div>
    </section>`;

  adm().querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
    salesView.preset = b.dataset.p;
    if (b.dataset.p === "custom") { salesView.from = from; salesView.to = to; }
    renderSales();
  }));
  const apply = adm().querySelector("#sapply");
  if (apply) apply.onclick = () => { salesView.from = adm().querySelector("#sfrom").value; salesView.to = adm().querySelector("#sto").value; renderSales(); };
  bindChart();
  const stamp = `${from}_${to}`;
  adm().querySelector("#scsv").onclick = () => downloadCsv(`sales-${stamp}.csv`, [
    [monthly ? "월" : "날짜", "주문 수", "상품 금액", "배송비", "할인", "매출"],
    ...series.map((r) => [r.key, r.orders, r.subtotal, r.shipping, r.discount, r.total]),
    ["합계", sales.length, sum(sales, "subtotal"), sum(sales, "shipping_fee"), sum(sales, "discount"), revenue],
  ]);
  adm().querySelector("#pcsv").onclick = () => downloadCsv(`sales-products-${stamp}.csv`, [
    ["순위", "상품", "상품 코드", "카테고리", "수량", "매출", "비중(%)"],
    ...prodList.map((p, i) => [i + 1, p.name, p.id, CATEGORIES.find((c) => c.id === byId(p.id)?.category)?.label || "", p.qty, p.amount, Math.round((p.amount / prodTotal) * 1000) / 10]),
  ]);
}

// 막대그래프 (SVG). 한 가지 값(매출)만 그려서 단색, 마우스를 올리면 값 표시
function salesChart(series, label, monthly) {
  // 화면 폭에 맞춰 그려서 모바일에서도 글자가 작아지지 않게
  const W = Math.round(Math.min(960, Math.max(320, (adm().clientWidth || 960) - 44))), H = W < 600 ? 200 : 240, L = 48, R = 8, T = 12, B = 28;
  const max = Math.max(...series.map((r) => r.total), 1);
  // 눈금 4칸을 1·2·2.5·5 × 10ⁿ 단위로 맞춰요
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const tick = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= raw);
  const top = tick * 4;
  const pw = W - L - R, ph = H - T - B;
  const bw = pw / series.length;
  const barW = Math.max(2, Math.min(36, bw - 2));
  const y = (v) => T + ph - (v / top) * ph;
  const short = (v) => (v >= 10000 ? `${(v / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만` : num(v));
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${L}" x2="${W - R}" y1="${y(top * f)}" y2="${y(top * f)}" class="g${f ? "" : " base"}"/><text x="${L - 8}" y="${y(top * f) + 4}" class="ax" text-anchor="end">${short(top * f)}</text>`).join("");
  const every = Math.ceil(series.length / Math.max(3, Math.floor(W / (monthly ? 80 : 90))));
  const bars = series.map((r, i) => {
    const x = L + i * bw + (bw - barW) / 2, h = Math.max(0, T + ph - y(r.total));
    const rad = Math.min(4, barW / 2, h);
    const path = h ? `M${x},${T + ph} V${T + ph - h + rad} Q${x},${T + ph - h} ${x + rad},${T + ph - h} H${x + barW - rad} Q${x + barW},${T + ph - h} ${x + barW},${T + ph - h + rad} V${T + ph} Z` : "";
    return `<g class="bar" data-i="${i}">
      <rect x="${L + i * bw}" y="${T}" width="${bw}" height="${ph}" class="hit"/>
      ${path ? `<path d="${path}" class="b"/>` : ""}
      ${i % every === 0 ? `<text x="${x + barW / 2}" y="${H - 8}" class="ax" text-anchor="middle">${label(r.key)}</text>` : ""}
    </g>`;
  }).join("");
  return `<div class="chart" data-series='${esc(JSON.stringify(series.map((r) => [label(r.key), r.total, r.orders])))}'>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${monthly ? "월별" : "일별"} 매출 막대그래프. 자세한 값은 아래 매출표에 있어요.">${grid}${bars}</svg>
    <div class="chart-tip" hidden></div>
  </div>`;
}
function bindChart() {
  const c = adm().querySelector(".chart");
  if (!c) return;
  const data = JSON.parse(c.dataset.series);
  const tip = c.querySelector(".chart-tip");
  c.querySelectorAll(".bar").forEach((g) => {
    g.addEventListener("pointerenter", () => {
      const [l, v, n] = data[+g.dataset.i];
      c.querySelectorAll(".bar.on").forEach((x) => x.classList.remove("on"));
      g.classList.add("on");
      tip.innerHTML = `<strong>${esc(l)}</strong><br>매출 ${won(v)}<br>주문 ${n}건`;
      tip.hidden = false;
      const box = c.getBoundingClientRect(), r = g.querySelector(".hit").getBoundingClientRect();
      const left = Math.min(Math.max(r.left - box.left + r.width / 2, 60), box.width - 60);
      tip.style.left = left + "px";
    });
  });
  c.addEventListener("pointerleave", () => { tip.hidden = true; c.querySelectorAll(".bar.on").forEach((x) => x.classList.remove("on")); });
}

// ---------- 유입경로 ----------
// 기간은 매출 메뉴와 같이 써요 (salesView).
const LINK_PRESETS = [
  ["instagram", "bio", "인스타그램 프로필 링크"],
  ["instagram", "post", "인스타그램 게시물·스토리"],
  ["naver", "blog", "네이버 블로그"],
  ["naver", "smartstore", "네이버 기타"],
  ["kakao", "chat", "카카오톡 공유·채팅"],
  ["kakao", "channel", "카카오톡 채널"],
  ["facebook", "post", "페이스북"],
  ["youtube", "video", "유튜브"],
  ["offline", "card", "명함·택배 카드 (QR)"],
];
async function renderTraffic() {
  loading();
  let [from, to] = salesRange();
  if (from > to) [from, to] = [to, from];
  const t = await rpc("admin_traffic", { p_from: kstStart(from).toISOString(), p_to: kstStart(addDays(to, 1)).toISOString() });
  const ch = {};
  const row = (k) => (ch[k] ||= { key: k, visits: 0, signups: 0, orders: 0, amount: 0 });
  t.visits.forEach((v) => (row(v.channel).visits += v.n));
  t.signups.forEach((v) => (row(v.channel).signups += v.n));
  t.orders.forEach((v) => { row(v.channel).orders += v.n; row(v.channel).amount += v.amount; });
  const list = Object.values(ch).sort((a, b) => b.visits - a.visits || b.amount - a.amount);
  const tot = list.reduce((a, r) => ({ visits: a.visits + r.visits, signups: a.signups + r.signups, orders: a.orders + r.orders, amount: a.amount + r.amount }), { visits: 0, signups: 0, orders: 0, amount: 0 });
  const pct = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "-");
  const bar = (n, max) => `<span class="share"><i style="width:${Math.max(1, Math.round((n / (max || 1)) * 100))}%"></i></span>`;
  const detail = {};
  t.visits.forEach((v) => { const k = `${v.channel}|${v.campaign || v.detail}`; const r = (detail[k] ||= { channel: v.channel, what: v.campaign || v.detail, n: 0 }); r.n += v.n; });
  const detailList = Object.values(detail).filter((r) => r.what).sort((a, b) => b.n - a.n).slice(0, 15);
  const dev = { pc: 0, mobile: 0 };
  t.visits.forEach((v) => (dev[v.device] = (dev[v.device] || 0) + v.n));
  const presets = { "7d": "최근 7일", "30d": "최근 30일", month: "이번 달", lastmonth: "지난 달", year: "올해", custom: "직접 선택" };
  const tile = (a, v, note = "") => `<div class="adm-card static"><span>${a}</span><strong>${v}</strong>${note ? `<em>${note}</em>` : ""}</div>`;
  const base = new URL("./", location.href).href;

  adm().innerHTML = `
    <h1 class="adm-h1">유입경로 <small>${from.replaceAll("-", ".")} ~ ${to.replaceAll("-", ".")}</small></h1>
    <div class="adm-filters">
      ${Object.entries(presets).map(([k, v]) => `<button data-p="${k}" class="${salesView.preset === k ? "on" : ""}">${v}</button>`).join("")}
      <span class="adm-range" ${salesView.preset === "custom" ? "" : "hidden"}>
        <input type="date" id="sfrom" value="${from}"> ~ <input type="date" id="sto" value="${to}">
        <button class="adm-btn sm dark" id="sapply">조회</button>
      </span>
    </div>
    <section class="adm-cards">
      ${tile("방문", `${num(tot.visits)}회`, `PC ${num(dev.pc || 0)} · 모바일 ${num(dev.mobile || 0)}`)}
      ${tile("회원가입", `${num(tot.signups)}명`, `방문 대비 ${pct(tot.signups, tot.visits)}`)}
      ${tile("주문 (입금 확인)", `${num(tot.orders)}건`, `방문 대비 ${pct(tot.orders, tot.visits)}`)}
      ${tile("매출", won(tot.amount))}
    </section>

    <section class="adm-box">
      <div class="adm-box-head"><h2>경로별 성과</h2><button class="adm-btn sm" id="tcsv" ${list.length ? "" : "disabled"}>CSV</button></div>
      ${list.length ? `<div class="adm-scroll flat"><table class="adm-table compact">
        <thead><tr><th>경로</th><th class="r">방문</th><th>비중</th><th class="r">가입</th><th class="r">주문</th><th class="r">매출</th><th class="r">방문→주문</th></tr></thead>
        <tbody>${list.map((r) => `<tr><td><strong>${esc(channelLabel(r.key))}</strong></td><td class="r">${num(r.visits)}</td><td>${bar(r.visits, tot.visits)} <span class="muted">${pct(r.visits, tot.visits)}</span></td>
          <td class="r">${num(r.signups)}</td><td class="r">${num(r.orders)}</td><td class="r">${won(r.amount)}</td><td class="r">${r.visits ? pct(r.orders, r.visits) : "-"}</td></tr>`).join("")}</tbody>
      </table></div>` : `<p class="adm-empty small">이 기간에 기록된 방문이 없어요.</p>`}
      <p class="adm-note">· <strong>직접 방문</strong>: 주소를 직접 치거나 즐겨찾기, 또는 출처를 알려주지 않는 앱(인스타그램 앱 안의 브라우저, 카카오톡 등)에서 들어온 경우예요. 아래 '추적 링크'를 쓰면 정확히 나눠져요.<br>
      · <strong>기록 없음</strong>: 이 기능을 넣기 전에 가입·주문한 경우예요. 가입·주문은 손님이 마지막으로 들어온 경로(30일 이내)로 집계돼요.</p>
    </section>

    <div class="adm-two">
      <section class="adm-box">
        <div class="adm-box-head"><h2>들어온 사이트 · 캠페인</h2></div>
        ${detailList.length ? `<table class="adm-table compact"><tbody>${detailList.map((r) => `<tr><td>${esc(channelLabel(r.channel))}</td><td>${esc(r.what)}</td><td class="r">${num(r.n)}</td></tr>`).join("")}</tbody></table>` : `<p class="adm-empty small">-</p>`}
      </section>
      <section class="adm-box">
        <div class="adm-box-head"><h2>처음 들어온 페이지</h2></div>
        ${t.landing.length ? `<table class="adm-table compact"><tbody>${t.landing.map((r) => `<tr><td class="mono">${esc(r.landing)}</td><td class="r">${num(r.n)}</td></tr>`).join("")}</tbody></table>` : `<p class="adm-empty small">-</p>`}
      </section>
    </div>

    <section class="adm-box mt">
      <div class="adm-box-head"><h2>추적 링크 만들기</h2></div>
      <p class="adm-note top">인스타그램 프로필·게시물, 블로그, 카카오톡에 이 링크를 올리면 그 경로로 들어온 손님이 정확히 집계돼요.</p>
      <form class="adm-linkgen" id="lgen">
        <select name="preset">${LINK_PRESETS.map(([s, m, l], i) => `<option value="${i}">${l}</option>`).join("")}</select>
        <input name="campaign" maxlength="40" placeholder="캠페인 이름 (선택) 예: christmas">
        <select name="page"><option value="">첫 화면</option><option value="coupon.html">쿠폰 받기</option>${PRODUCTS.map((p) => `<option value="product.html?id=${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select>
      </form>
      <div class="invite-link adm-linkout"><input id="lout" readonly aria-label="만든 링크"><button type="button" class="adm-btn dark" id="lcopy">복사</button></div>
    </section>`;

  adm().querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
    salesView.preset = b.dataset.p;
    if (b.dataset.p === "custom") { salesView.from = from; salesView.to = to; }
    renderTraffic();
  }));
  const apply = adm().querySelector("#sapply");
  if (apply) apply.onclick = () => { salesView.from = adm().querySelector("#sfrom").value; salesView.to = adm().querySelector("#sto").value; renderTraffic(); };
  const f = adm().querySelector("#lgen"), out = adm().querySelector("#lout");
  const make = () => {
    const [src, med] = LINK_PRESETS[+f.preset.value];
    const u = new URL(f.page.value || "", base);
    u.searchParams.set("utm_source", src);
    u.searchParams.set("utm_medium", med);
    const camp = f.campaign.value.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9가-힣_-]/g, "");
    if (camp) u.searchParams.set("utm_campaign", camp);
    out.value = u.href;
  };
  f.addEventListener("input", make);
  f.addEventListener("change", make);
  make();
  adm().querySelector("#lcopy").onclick = async () => {
    try { await navigator.clipboard.writeText(out.value); } catch { out.select(); document.execCommand("copy"); }
    toast("링크를 복사했어요");
  };
  adm().querySelector("#tcsv").onclick = () => downloadCsv(`traffic-${from}_${to}.csv`, [
    ["경로", "방문", "가입", "주문(입금 확인)", "매출", "방문→주문(%)"],
    ...list.map((r) => [channelLabel(r.key), r.visits, r.signups, r.orders, r.amount, r.visits ? Math.round((r.orders / r.visits) * 1000) / 10 : ""]),
  ]);
}
