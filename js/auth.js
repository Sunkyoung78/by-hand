// ===== 로그인 · 회원가입 · 마이페이지 (Supabase Auth) =====
// 설정은 js/products.js 의 AUTH 에 있어요.

const authReady = () => !!(AUTH.supabaseUrl && AUTH.anonKey);
const pagePath = (file) => new URL(file, location.href).href.split(/[?#]/)[0];

// Supabase 라이브러리는 설정이 있을 때만 불러와요.
let _client;
function getClient() {
  if (!authReady()) return Promise.resolve(null);
  if (_client) return _client;
  _client = new Promise((resolve, reject) => {
    const make = () => resolve(supabase.createClient(AUTH.supabaseUrl, AUTH.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    }));
    if (window.supabase && window.supabase.createClient) return make();
    const s = document.createElement("script");
    s.src = "assets/vendor/supabase-2.120.1.js";
    s.onload = make;
    s.onerror = () => reject(new Error("로그인 기능을 불러오지 못했어요."));
    document.head.appendChild(s);
  });
  return _client;
}

async function currentUser() {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}

const displayName = (u) => (u && (u.user_metadata?.name || u.email?.split("@")[0])) || "";

// Supabase 오류 메시지를 한국어로
function authError(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  const map = [
    [/invalid login credentials/i, "이메일 또는 비밀번호가 맞지 않아요."],
    [/email not confirmed/i, "이메일 인증이 아직 안 됐어요. 메일함에서 인증 링크를 눌러 주세요."],
    [/user already registered|already been registered/i, "이미 가입된 이메일이에요. 로그인해 주세요."],
    [/password should be at least|weak password/i, "비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요."],
    [/rate limit|too many requests|for security purposes/i, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요."],
    [/invalid email|unable to validate email/i, "이메일 주소 형식을 확인해 주세요."],
    [/same.*password|different from the old/i, "새 비밀번호가 지금 비밀번호와 같아요."],
    [/not authorized|error sending|sending (confirmation|recovery)/i, "지금은 인증 메일을 보낼 수 없어요. 잠시 후 다시 시도하시거나 판매자에게 문의해 주세요."],
    [/failed to fetch|network/i, "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요."],
  ];
  const hit = map.find(([re]) => re.test(m));
  return hit ? hit[1] : `문제가 생겼어요. (${m})`;
}

// ---------- 헤더: 로그인 상태에 따라 메뉴 바꾸기 ----------
async function updateAccountLinks() {
  let user = null;
  try { user = await currentUser(); } catch { /* 불러오기 실패 시 로그아웃 상태로 표시 */ }
  document.querySelectorAll(".acc-login").forEach((a) => {
    if (user) {
      a.textContent = "LOGOUT";
      a.href = "#";
      a.onclick = async (e) => {
        e.preventDefault();
        const sb = await getClient();
        await sb.auth.signOut();
        toast("로그아웃했어요");
        setTimeout(() => (location.href = "index.html"), 500);
      };
    } else {
      a.textContent = "LOGIN";
      a.href = "login.html";
      a.onclick = null;
    }
  });
  document.querySelectorAll(".acc-join").forEach((a) => {
    const li = a.closest("li");
    if (li) li.style.display = user ? "none" : "";
  });
  // 관리자 계정이면 ADMIN 링크 보이기
  if (user && !document.body.classList.contains("admin-body")) {
    try {
      const { data: isAdmin } = await (await getClient()).rpc("is_admin");
      if (isAdmin) document.querySelectorAll(".acc-my").forEach((a) => {
        const li = document.createElement("li");
        li.className = a.closest("li").className;
        li.innerHTML = `<a href="admin.html" class="acc-admin">ADMIN</a>`;
        a.closest("li").after(li);
      });
    } catch { /* 링크만 생략 */ }
  }
}

// ---------- 공통: 폼 도우미 ----------
function formMsg(form, text, ok = false) {
  let el = form.querySelector(".form-msg");
  if (!el) { el = document.createElement("p"); el.className = "form-msg"; form.querySelector(".form-actions").before(el); }
  el.textContent = text || "";
  el.classList.toggle("ok", ok);
  el.hidden = !text;
}
function busy(form, on, label) {
  const b = form.querySelector("button[type=submit]");
  if (!b._label) b._label = b.textContent;
  b.disabled = on;
  b.textContent = on ? label || "잠시만요…" : b._label;
}
function notReady(el) {
  el.innerHTML = `
    <div class="auth-notice">
      <p><strong>회원 기능은 준비 중이에요.</strong></p>
      <p>곧 로그인과 회원가입을 이용하실 수 있어요.</p>
      <a href="index.html" class="btn-line">HOME</a>
    </div>`;
}
const nextUrl = () => {
  const n = new URLSearchParams(location.search).get("next");
  return n && /^[\w-]+\.html([?#].*)?$/.test(n) ? n : "mypage.html";
};
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// ---------- 로그인 ----------
async function renderLogin() {
  const box = document.getElementById("auth");
  if (!authReady()) return notReady(box);
  if (await currentUser()) { location.replace(nextUrl()); return; }
  const q = new URLSearchParams(location.search);
  box.innerHTML = `
    <form class="auth-form" id="login-form" novalidate>
      ${q.get("joined") ? `<p class="form-msg ok">가입 인증 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.</p>` : ""}
      ${q.get("reset") ? `<p class="form-msg ok">비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.</p>` : ""}
      <label>EMAIL<input name="email" type="email" autocomplete="email" required></label>
      <label>PASSWORD<input name="password" type="password" autocomplete="current-password" required></label>
      <div class="form-actions">
        <button type="submit" class="btn-dark">LOGIN</button>
      </div>
      <p class="auth-links"><a href="join.html">회원가입</a><a href="reset.html">비밀번호 찾기</a></p>
    </form>`;
  const form = box.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = form.email.value.trim(), password = form.password.value;
    if (!emailOk(email) || !password) return formMsg(form, "이메일과 비밀번호를 입력해 주세요.");
    formMsg(form, ""); busy(form, true, "로그인 중…");
    try {
      const sb = await getClient();
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      location.href = nextUrl();
    } catch (err) { formMsg(form, authError(err)); busy(form, false); }
  };
}

// ---------- 회원가입 ----------
async function renderJoin() {
  const box = document.getElementById("auth");
  if (!authReady()) return notReady(box);
  if (await currentUser()) { location.replace("mypage.html"); return; }
  box.innerHTML = `
    <form class="auth-form" id="join-form" novalidate>
      <label><span>NAME <span class="req">*</span></span><input name="name" autocomplete="name" required></label>
      <label><span>EMAIL <span class="req">*</span></span><input name="email" type="email" autocomplete="email" required></label>
      <label><span>PASSWORD <span class="req">*</span></span><input name="password" type="password" autocomplete="new-password" placeholder="8자 이상" required></label>
      <label><span>PASSWORD CONFIRM <span class="req">*</span></span><input name="password2" type="password" autocomplete="new-password" required></label>
      <label><span>추천인 코드 <span class="muted">(선택) 지인에게 받은 코드가 있으면 넣어 주세요</span></span><input name="ref" maxlength="12" autocomplete="off" value="${esc((new URLSearchParams(location.search).get("ref") || "").toUpperCase().replace(/[^A-Z0-9]/g, ""))}" placeholder="예: AB12CD"></label>

      <div class="agree">
        <label class="check"><input type="checkbox" id="agree-all"> <strong>전체 동의</strong></label>
        <label class="check"><input type="checkbox" name="terms" class="agree-item"> [필수] 이용약관에 동의해요</label>
        <label class="check"><input type="checkbox" name="privacy" class="agree-item"> [필수] 개인정보 수집·이용에 동의해요</label>
        <dl class="agree-detail">
          <dt>수집 항목</dt><dd>이름, 이메일, 비밀번호(암호화되어 저장)</dd>
          <dt>이용 목적</dt><dd>회원 식별, 로그인, 주문·문의 안내</dd>
          <dt>보유 기간</dt><dd>회원 탈퇴 시까지 (관련 법령에 따라 보관이 필요한 경우 그 기간)</dd>
        </dl>
        <label class="check"><input type="checkbox" name="age" class="agree-item"> [필수] 만 14세 이상이에요</label>
      </div>

      <div class="form-actions">
        <button type="submit" class="btn-dark">JOIN</button>
      </div>
      <p class="auth-links"><span>이미 회원이신가요?</span><a href="login.html">로그인</a></p>
    </form>`;
  const form = box.querySelector("form");
  const all = form.querySelector("#agree-all");
  const items = [...form.querySelectorAll(".agree-item")];
  all.onchange = () => items.forEach((i) => (i.checked = all.checked));
  items.forEach((i) => (i.onchange = () => (all.checked = items.every((x) => x.checked))));

  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = form.name.value.trim(), email = form.email.value.trim();
    const password = form.password.value, password2 = form.password2.value;
    if (!name) return formMsg(form, "이름을 입력해 주세요.");
    if (!emailOk(email)) return formMsg(form, "이메일 주소를 확인해 주세요.");
    if (password.length < 8) return formMsg(form, "비밀번호는 8자 이상으로 정해 주세요.");
    if (password !== password2) return formMsg(form, "비밀번호 확인이 맞지 않아요.");
    if (!items.every((i) => i.checked)) return formMsg(form, "필수 항목에 모두 동의해 주세요.");
    const ref = form.ref.value.trim().toUpperCase();
    formMsg(form, ""); busy(form, true, "가입 중…");
    try {
      const sb = await getClient();
      if (ref) {
        const { data: okRef } = await sb.rpc("check_referral_code", { p_code: ref });
        if (!okRef) { busy(form, false); return formMsg(form, "추천인 코드를 찾을 수 없어요. 코드를 확인하거나 비워 두세요."); }
      }
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { data: { name, agreed_at: new Date().toISOString(), signup_source: currentSource().channel, ...(ref ? { ref_code: ref } : {}) }, emailRedirectTo: pagePath("login.html") },
      });
      if (error) throw error;
      // 이미 가입된 이메일이면 Supabase가 빈 identities 를 돌려줘요
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error("User already registered");
      }
      if (data.session) location.href = "mypage.html?welcome=1";      // 이메일 인증을 끈 경우
      else location.href = "login.html?joined=1";                       // 이메일 인증 메일 발송
    } catch (err) { formMsg(form, authError(err)); busy(form, false); }
  };
}

// ---------- 비밀번호 찾기 / 재설정 ----------
async function renderReset() {
  // 메일의 링크로 들어오면 주소에 type=recovery 가 붙어 있어요.
  // Supabase가 주소를 정리하기 전에 먼저 읽어 둬요. (PASSWORD_RECOVERY 이벤트로도 한 번 더 확인해요)
  const isRecovery = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search);
  const box = document.getElementById("auth");
  if (!authReady()) return notReady(box);
  const sb = await getClient();

  const showNewPassword = () => {
    box.innerHTML = `
      <form class="auth-form" novalidate>
        <p class="auth-help">새 비밀번호를 정해 주세요.</p>
        <label>NEW PASSWORD<input name="password" type="password" autocomplete="new-password" placeholder="8자 이상" required></label>
        <label>PASSWORD CONFIRM<input name="password2" type="password" autocomplete="new-password" required></label>
        <div class="form-actions"><button type="submit" class="btn-dark">CHANGE PASSWORD</button></div>
      </form>`;
    const form = box.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const password = form.password.value;
      if (password.length < 8) return formMsg(form, "비밀번호는 8자 이상으로 정해 주세요.");
      if (password !== form.password2.value) return formMsg(form, "비밀번호 확인이 맞지 않아요.");
      busy(form, true);
      try {
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw error;
        await sb.auth.signOut();
        location.href = "login.html?reset=1";
      } catch (err) { formMsg(form, authError(err)); busy(form, false); }
    };
  };

  const showRequest = () => {
    box.innerHTML = `
      <form class="auth-form" novalidate>
        <p class="auth-help">가입한 이메일을 입력하시면 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
        <label>EMAIL<input name="email" type="email" autocomplete="email" required></label>
        <div class="form-actions"><button type="submit" class="btn-dark">SEND LINK</button></div>
        <p class="auth-links"><a href="login.html">로그인으로 돌아가기</a></p>
      </form>`;
    const form = box.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = form.email.value.trim();
      if (!emailOk(email)) return formMsg(form, "이메일 주소를 확인해 주세요.");
      busy(form, true, "보내는 중…");
      try {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: pagePath("reset.html") });
        if (error) throw error;
        formMsg(form, "메일을 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.", true);
        busy(form, false);
      } catch (err) { formMsg(form, authError(err)); busy(form, false); }
    };
  };

  let shown = isRecovery;
  sb.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY" && !shown) { shown = true; showNewPassword(); } });
  isRecovery ? showNewPassword() : showRequest();
}

// ---------- 마이페이지 ----------
async function renderMypage() {
  const box = document.getElementById("auth");
  if (!authReady()) return notReady(box);
  const user = await currentUser();
  if (!user) { location.replace("login.html?next=mypage.html"); return; }
  const joined = new Date(user.created_at).toLocaleDateString("ko-KR");
  const welcome = new URLSearchParams(location.search).get("welcome");
  box.innerHTML = `
    ${welcome ? `<p class="form-msg ok center">가입을 환영해요, ${esc(displayName(user))}님!</p>` : ""}
    <p class="my-hello"><strong>${esc(displayName(user))}</strong>님, 안녕하세요.</p>
    <table class="detail-table my-table">
      <tr><th>이메일</th><td>${esc(user.email)}</td></tr>
      <tr><th>가입일</th><td>${joined}</td></tr>
    </table>

    <h3 class="my-sub" id="my-orders">ORDER</h3>
    <div id="my-order-list"><p class="empty-note small">주문 내역을 불러오는 중…</p></div>

    <h3 class="my-sub" id="my-coupons">COUPON</h3>
    <div id="my-coupon-list"><p class="empty-note small">쿠폰을 불러오는 중…</p></div>

    <h3 class="my-sub" id="my-invite">INVITE FRIENDS</h3>
    <div id="my-invite-box"><p class="empty-note small">불러오는 중…</p></div>

    <h3 class="my-sub">MODIFY</h3>
    <form class="auth-form" id="name-form" novalidate>
      <label>NAME<input name="name" value="${esc(user.user_metadata?.name || "")}" required></label>
      <div class="form-actions"><button type="submit" class="btn-line">SAVE</button></div>
    </form>
    <form class="auth-form" id="pw-form" novalidate>
      <label>NEW PASSWORD<input name="password" type="password" autocomplete="new-password" placeholder="8자 이상"></label>
      <label>PASSWORD CONFIRM<input name="password2" type="password" autocomplete="new-password"></label>
      <div class="form-actions"><button type="submit" class="btn-line">CHANGE PASSWORD</button></div>
    </form>

    <div class="my-bottom"><button class="btn-dark" id="logout">LOGOUT</button></div>
    <p class="my-withdraw"><a href="withdraw.html">회원 탈퇴</a></p>`;
  if (typeof renderMyCoupons === "function") renderMyCoupons(box.querySelector("#my-coupon-list"));
  if (typeof renderMyOrders === "function") renderMyOrders(box.querySelector("#my-order-list"));
  if (typeof renderInvite === "function") renderInvite(box.querySelector("#my-invite-box"));
  if (/^#my-(coupons|orders|invite)$/.test(location.hash)) box.querySelector(location.hash).scrollIntoView();
  const sb = await getClient();
  const nameForm = box.querySelector("#name-form");
  nameForm.onsubmit = async (e) => {
    e.preventDefault();
    const name = nameForm.name.value.trim();
    if (!name) return formMsg(nameForm, "이름을 입력해 주세요.");
    busy(nameForm, true);
    try {
      const { error } = await sb.auth.updateUser({ data: { name } });
      if (error) throw error;
      box.querySelector(".my-hello strong").textContent = name;
      formMsg(nameForm, "저장했어요.", true);
    } catch (err) { formMsg(nameForm, authError(err)); }
    busy(nameForm, false);
  };
  const pwForm = box.querySelector("#pw-form");
  pwForm.onsubmit = async (e) => {
    e.preventDefault();
    const password = pwForm.password.value;
    if (password.length < 8) return formMsg(pwForm, "비밀번호는 8자 이상으로 정해 주세요.");
    if (password !== pwForm.password2.value) return formMsg(pwForm, "비밀번호 확인이 맞지 않아요.");
    busy(pwForm, true);
    try {
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
      pwForm.reset();
      formMsg(pwForm, "비밀번호를 바꿨어요.", true);
    } catch (err) { formMsg(pwForm, authError(err)); }
    busy(pwForm, false);
  };
  box.querySelector("#logout").onclick = async () => {
    await sb.auth.signOut();
    location.href = "index.html";
  };
}

// ---------- 회원 탈퇴 ----------
const WITHDRAW_REASONS = ["원하는 상품이 없어요", "가격이 부담돼요", "배송·서비스가 아쉬워요", "자주 이용하지 않아요", "개인정보가 걱정돼요", "기타"];
const ACTIVE_ORDER = ["pending", "paid", "preparing", "shipping"];

function withdrawError(e) {
  const m = (e && (e.message || e.msg)) || String(e);
  if (/wrong password/i.test(m)) return "비밀번호가 맞지 않아요.";
  if (/order in progress/i.test(m)) return "진행 중인 주문이 있어요. 배송이 끝나거나 주문을 취소한 뒤 탈퇴할 수 있어요.";
  if (/admin cannot/i.test(m)) return "관리자 계정은 탈퇴할 수 없어요.";
  return authError(e);
}

async function renderWithdraw() {
  const box = document.getElementById("auth");
  if (!authReady()) return notReady(box);
  const user = await currentUser();
  if (!user) { location.replace("login.html?next=withdraw.html"); return; }
  const sb = await getClient();
  box.innerHTML = `<p class="empty-note small">불러오는 중…</p>`;

  // 탈퇴 전에 알려 드릴 것: 진행 중인 주문, 남은 쿠폰, 관리자 여부
  let active = [], coupons = 0, admin = false;
  try {
    const [o, c, a] = await Promise.all([
      sb.from("orders").select("order_no, status").eq("user_id", user.id).in("status", ACTIVE_ORDER),
      sb.from("user_coupons").select("id", { count: "exact", head: true }).is("used_at", null),
      sb.rpc("is_admin"),
    ]);
    if (o.error) throw o.error;
    active = o.data || []; coupons = c.count || 0; admin = !!a.data;
  } catch (err) {
    box.innerHTML = `<div class="auth-notice"><p>${esc(authError(err))}</p><a href="mypage.html" class="btn-line">MY PAGE</a></div>`;
    return;
  }

  if (admin || active.length) {
    box.innerHTML = `
      <div class="auth-notice">
        <p><strong>${admin ? "관리자 계정은 탈퇴할 수 없어요." : "진행 중인 주문이 있어 지금은 탈퇴할 수 없어요."}</strong></p>
        ${admin ? "<p>관리자 권한을 다른 계정으로 옮긴 뒤 탈퇴해 주세요.</p>" : `
        <p>입금 대기·배송 중인 주문 ${active.length}건이 있어요.<br>배송이 끝나거나 주문을 취소한 뒤 탈퇴해 주세요.</p>`}
        <a href="${admin ? "mypage.html" : "mypage.html#my-orders"}" class="btn-line">${admin ? "MY PAGE" : "주문 내역 보기"}</a>
      </div>`;
    return;
  }

  box.innerHTML = `
    <form class="auth-form" id="withdraw-form" novalidate>
      <div class="withdraw-info">
        <p><strong>탈퇴 전에 꼭 확인해 주세요.</strong></p>
        <ul>
          <li>계정(${esc(user.email)})과 이름 등 회원 정보가 바로 삭제되고, 되돌릴 수 없어요.</li>
          <li>가지고 계신 쿠폰${coupons ? ` <strong>${coupons}장</strong>` : ""}과 친구 초대 코드가 함께 사라져요. 다시 가입해도 돌려드리지 않아요.</li>
          <li>지난 주문 기록은 전자상거래법에 따라 5년 동안 보관한 뒤 삭제해요. 탈퇴 후에는 마이페이지에서 볼 수 없어요.</li>
          <li>같은 이메일로 다시 가입할 수 있지만, 새 회원으로 시작해요.</li>
        </ul>
      </div>
      <label>탈퇴 사유 (선택)
        <select name="reason">
          <option value="">선택해 주세요</option>
          ${WITHDRAW_REASONS.map((r) => `<option>${r}</option>`).join("")}
        </select>
      </label>
      <label>하고 싶은 말씀 (선택)<input name="memo" maxlength="200" placeholder="더 나은 By Hand가 될게요"></label>
      <label>PASSWORD<input name="password" type="password" autocomplete="current-password" required placeholder="본인 확인을 위해 입력해 주세요"></label>
      <label class="check"><input type="checkbox" name="agree"> 위 내용을 확인했고, 탈퇴에 동의해요.</label>
      <div class="form-actions"><button type="submit" class="btn-dark">탈퇴하기</button></div>
      <p class="auth-links"><a href="mypage.html">마이페이지로 돌아가기</a></p>
    </form>`;
  const form = box.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!form.password.value) return formMsg(form, "비밀번호를 입력해 주세요.");
    if (!form.agree.checked) return formMsg(form, "안내를 확인하고 동의에 체크해 주세요.");
    if (!confirm("정말 탈퇴할까요? 되돌릴 수 없어요.")) return;
    formMsg(form, ""); busy(form, true, "탈퇴 처리 중…");
    try {
      const { error } = await sb.rpc("delete_my_account", {
        p_password: form.password.value, p_reason: form.reason.value || null, p_memo: form.memo.value.trim() || null,
      });
      if (error) throw error;
    } catch (err) { formMsg(form, withdrawError(err)); busy(form, false); return; }
    // 계정은 지워졌어요. 이 브라우저에 남은 로그인·배송지 정보도 지워요.
    try { await sb.auth.signOut({ scope: "local" }); } catch { /* 이미 없는 세션 */ }
    ["lastShip"].forEach((k) => localStorage.removeItem(k));
    ["checkout", "cartCoupons"].forEach((k) => sessionStorage.removeItem(k));
    box.innerHTML = `
      <div class="auth-notice">
        <p><strong>탈퇴가 완료됐어요.</strong></p>
        <p>그동안 By Hand를 이용해 주셔서 감사합니다.</p>
        <a href="index.html" class="btn-line">HOME</a>
      </div>`;
    updateAccountLinks();
  };
}

updateAccountLinks();
