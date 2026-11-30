/* Financial Wallet <-> Supabase adapter.
   Fill in the two values below from Supabase: Project Settings > API.
   Handles sign in / create account with email + password, "Remember me",
   password reset, and data sync. */
(function(){
  const SUPABASE_URL = "https://hmminggymkpqsxryfvlt.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_akyv5IZNdzkxwU_tJALIOw_lkvzZtw4";

  /* ---------- "Remember me" ----------
     Checked   -> the session is kept in localStorage: you stay signed in after closing the browser.
     Unchecked -> the session is kept in sessionStorage: you're signed out when the tab/browser closes. */
  const REMEMBER_KEY = "fw-remember";
  const safe = fn => { try { return fn() } catch(e) { return null } };
  const remembered = () => safe(() => localStorage.getItem(REMEMBER_KEY)) !== "0";
  const setRemember = on => safe(() => localStorage.setItem(REMEMBER_KEY, on ? "1" : "0"));
  const authStorage = {
    getItem: k => safe(() => (remembered() ? localStorage : sessionStorage).getItem(k)),
    setItem: (k, v) => safe(() => {
      const keep = remembered() ? localStorage : sessionStorage, drop = remembered() ? sessionStorage : localStorage;
      keep.setItem(k, v); drop.removeItem(k);
    }),
    removeItem: k => safe(() => { localStorage.removeItem(k); sessionStorage.removeItem(k) })
  };

  // Did we arrive from a "reset password" email link?
  const cameForRecovery = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search);
  if(cameForRecovery) setRemember(true);

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage }
  });
  let uid = null;
  const subs = new Map();                       // collection -> Set of refresh functions
  const refreshAll = () => subs.forEach(set => set.forEach(fn => fn()));
  // Live updates: refresh only the collection that changed, and batch bursts (e.g. a restore) into one refresh.
  const pendingColls = new Set(); let refreshTimer = null;
  const queueRefresh = coll => {
    pendingColls.add(coll || "*"); clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      const list = Array.from(pendingColls); pendingColls.clear();
      if(list.includes("*")) return refreshAll();
      list.forEach(c => { const set = subs.get(c); if(set) set.forEach(fn => fn()) });
    }, 250);
  };
  const PAGE = 1000;                            // Supabase returns at most 1000 rows per request
  const watch = (coll, fn) => { if(!subs.has(coll)) subs.set(coll, new Set()); subs.get(coll).add(fn); return () => subs.get(coll).delete(fn); };

  const store = {
    async write(coll, id, data){
      const { error } = await sb.from("docs").upsert(
        { user_id: uid, coll, id, data, updated_at: new Date().toISOString() },
        { onConflict: "user_id,coll,id" });
      if(error) throw error;
    },
    async remove(coll, id){
      const { error } = await sb.from("docs").delete().eq("coll", coll).eq("id", id);
      if(error) throw error;
    },
    async list(coll){
      // read every row, page by page, so nothing is cut off after 1000 rows
      const out = [];
      for(let from = 0; ; from += PAGE){
        const { data, error } = await sb.from("docs").select("id,data").eq("coll", coll).order("id").range(from, from + PAGE - 1);
        if(error) throw error;
        out.push(...data);
        if(data.length < PAGE) break;
      }
      return out;
    },
    async one(coll, id){
      const { data, error } = await sb.from("docs").select("data").eq("coll", coll).eq("id", id).maybeSingle();
      if(error) throw error;
      return data;
    }
  };

  function collection(coll){
    let order = null, lim = null;
    const q = {
      doc(id){
        return {
          async set(data){ await store.write(coll, id, data); return true },
          async delete(){ await store.remove(coll, id) }
        };
      },
      orderBy(field, dir){ order = { field, dir: dir === "desc" ? -1 : 1 }; return q },
      limit(n){ lim = n; return q },
      onSnapshot(cb, err){
        const run = async () => { try {
          let rows = await store.list(coll);
          if(order) rows.sort((a, b) => String(a.data[order.field] ?? "").localeCompare(String(b.data[order.field] ?? "")) * order.dir);
          if(lim) rows = rows.slice(0, lim);
          cb({ docs: rows.map(r => ({ id: r.id, data: () => r.data })) });
        } catch(e){ if(err) err(e) } };
        run();
        return watch(coll, run);
      }
    };
    return q;
  }

  function doc(path){
    const [coll, id] = path.split("/");
    return {
      async set(data){ await store.write(coll, id, data); return true },
      onSnapshot(cb, err){
        const run = async () => { try {
          const r = await store.one(coll, id);
          cb({ exists: !!r, data: () => r ? r.data : undefined });
        } catch(e){ if(err) err(e) } };
        run();
        return watch(coll, run);
      }
    };
  }

  /* ---------- sign-in screen ---------- */
  const LOGO = '<svg viewBox="0 0 512 512" aria-hidden="true"><defs><linearGradient id="fwaBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17836A"/><stop offset="1" stop-color="#093631"/></linearGradient><linearGradient id="fwaWal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8C55C"/><stop offset="1" stop-color="#DE921C"/></linearGradient><linearGradient id="fwaNote" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C4F5D6"/><stop offset="1" stop-color="#7EDCA8"/></linearGradient></defs><rect width="512" height="512" rx="116" fill="url(#fwaBg)"/><g transform="rotate(-13 230 210)"><rect x="104" y="112" width="246" height="150" rx="20" fill="#4DB582"/><circle cx="227" cy="180" r="30" fill="none" stroke="#2B7F57" stroke-width="10"/></g><g transform="rotate(9 300 200)"><rect x="164" y="104" width="246" height="150" rx="20" fill="url(#fwaNote)"/><rect x="182" y="122" width="210" height="114" rx="12" fill="none" stroke="#2B7F57" stroke-width="7" opacity=".5"/><circle cx="287" cy="179" r="29" fill="#2B7F57"/><circle cx="287" cy="179" r="14" fill="#C4F5D6"/></g><rect x="70" y="214" width="372" height="232" rx="46" fill="url(#fwaWal)"/><path d="M108 252h296" stroke="#FFE29A" stroke-width="8" stroke-linecap="round" stroke-dasharray="2 18" opacity=".8"/><path d="M316 292h134a22 22 0 0 1 22 22v58a22 22 0 0 1-22 22H316a51 51 0 0 1 0-102z" fill="#B66F0C"/><circle cx="324" cy="343" r="21" fill="#FFE7A8"/><circle cx="324" cy="343" r="9" fill="#DE921C"/></svg>';
  const EYE = '<svg viewBox="0 0 24 24" class="fwa-eye-on"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg><svg viewBox="0 0 24 24" class="fwa-eye-off"><path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.6 6.7C4 8.4 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9 9 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

  const CSS = `
  .fwa{position:fixed;inset:0;z-index:99999;overflow-y:auto;background:
    radial-gradient(900px 500px at 10% -10%,color-mix(in srgb,var(--brand,#0D6B5B) 18%,transparent),transparent 60%),
    radial-gradient(700px 500px at 110% 110%,color-mix(in srgb,var(--accent,#F2B13B) 16%,transparent),transparent 60%),
    var(--bg,#F2F5F4);color:var(--ink,#0F1F1C);font-family:var(--f-body,system-ui,sans-serif);
    display:flex;align-items:center;justify-content:center;padding:28px 18px calc(28px + env(safe-area-inset-bottom,0px))}
  .fwa *{box-sizing:border-box}
  .fwa-card{width:100%;max-width:410px;display:flex;flex-direction:column;gap:18px;animation:fwaIn .35s cubic-bezier(.2,.8,.2,1)}
  @keyframes fwaIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  .fwa-brand{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
  .fwa-logo{width:76px;height:76px;border-radius:22px;overflow:hidden;box-shadow:0 12px 30px rgba(10,56,51,.3)}
  .fwa-logo svg{width:100%;height:100%;display:block}
  .fwa h1{font-family:var(--f-display,system-ui);font-size:28px;line-height:1.1;letter-spacing:-.02em;margin:0}
  .fwa-sub{margin:0;color:var(--muted,#4F625D);font-size:15px}
  .fwa-panel{background:var(--surface,#fff);border:1px solid var(--line,#DEE6E3);border-radius:24px;padding:20px;box-shadow:var(--shadow-lg,0 18px 40px rgba(0,0,0,.1));display:flex;flex-direction:column;gap:14px}
  .fwa-tabs{display:grid;grid-template-columns:1fr 1fr;background:var(--surface-2,#F0F4F2);border:1px solid var(--line,#DEE6E3);border-radius:14px;padding:4px;gap:4px}
  .fwa-tabs button{border:0;background:none;padding:10px;border-radius:10px;font:inherit;font-weight:700;font-size:14.5px;color:var(--muted,#4F625D);cursor:pointer}
  .fwa-tabs button[aria-selected="true"]{background:var(--surface,#fff);color:var(--ink,#0F1F1C);box-shadow:0 1px 3px rgba(0,0,0,.12)}
  :root[data-theme="dark"] .fwa-tabs button[aria-selected="true"]{background:var(--brand-soft);color:var(--brand)}
  @media (prefers-color-scheme: dark){:root:not([data-theme="light"]) .fwa-tabs button[aria-selected="true"]{background:var(--brand-soft);color:var(--brand)}}
  .fwa form{display:flex;flex-direction:column;gap:13px}
  .fwa-field{display:flex;flex-direction:column;gap:6px}
  .fwa-field label{font-size:13px;font-weight:700;color:var(--muted,#4F625D)}
  .fwa-input{position:relative;display:flex;align-items:center}
  .fwa-input input{width:100%;font:inherit;font-size:16px;color:var(--ink,#0F1F1C);background:var(--surface-2,#F0F4F2);border:1.5px solid var(--line,#DEE6E3);border-radius:13px;padding:13px 14px;transition:border-color .15s,background-color .15s}
  .fwa-input input:focus{outline:none;border-color:var(--brand,#0D6B5B);background:var(--surface,#fff)}
  .fwa-input input[aria-invalid="true"]{border-color:var(--bad,#BE3530)}
  .fwa-input.pw input{padding-right:50px}
  .fwa-peek{position:absolute;right:6px;width:40px;height:40px;border:0;background:none;border-radius:10px;color:var(--muted,#4F625D);display:grid;place-items:center;cursor:pointer}
  .fwa-peek svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  .fwa-peek .fwa-eye-off{display:none}
  .fwa-peek[aria-pressed="true"] .fwa-eye-on{display:none}
  .fwa-peek[aria-pressed="true"] .fwa-eye-off{display:block}
  .fwa-hint{font-size:12.5px;color:var(--muted,#4F625D)}
  .fwa-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .fwa-check{display:flex;align-items:center;gap:9px;font-size:14.5px;font-weight:600;cursor:pointer;user-select:none}
  .fwa-check input{width:20px;height:20px;margin:0;accent-color:var(--brand,#0D6B5B);cursor:pointer}
  .fwa-link{border:0;background:none;padding:4px 2px;font:inherit;font-size:14px;font-weight:700;color:var(--brand,#0D6B5B);cursor:pointer;border-radius:6px}
  .fwa-link:hover{text-decoration:underline;text-underline-offset:3px}
  .fwa-btn{border:0;border-radius:14px;padding:14px 16px;font:inherit;font-size:16px;font-weight:800;cursor:pointer;background:var(--brand,#0D6B5B);color:var(--brand-ink,#fff);display:flex;align-items:center;justify-content:center;gap:10px;transition:transform .12s,filter .15s}
  .fwa-btn:hover{filter:brightness(1.06)}
  .fwa-btn:active{transform:scale(.985)}
  .fwa-btn[disabled]{opacity:.65;cursor:default;transform:none}
  .fwa-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;animation:fwaSpin .7s linear infinite}
  @keyframes fwaSpin{to{transform:rotate(360deg)}}
  .fwa-msg{font-size:14px;line-height:1.45;border-radius:12px;padding:11px 13px}
  .fwa-msg:empty{display:none}
  .fwa-msg.err{background:var(--bad-soft,#FBE3E1);color:var(--bad,#BE3530)}
  .fwa-msg.ok{background:var(--good-soft,#DDF3E6);color:var(--good,#137A4C)}
  .fwa-msg.info{background:var(--brand-soft,#DFF1EB);color:var(--ink,#0F1F1C)}
  .fwa-msg button{display:inline;margin-left:4px}
  .fwa-foot{text-align:center;font-size:13px;color:var(--muted,#4F625D);margin:0}
  .fwa-back{align-self:flex-start}
  .fwa h2{font-size:19px;margin:0;font-family:var(--f-display,system-ui);letter-spacing:-.01em}
  .fwa :focus-visible{outline:2.5px solid var(--brand,#0D6B5B);outline-offset:2px}
  @media (prefers-reduced-motion: reduce){.fwa-card,.fwa-spin{animation:none}}
  `;

  const FRIENDLY = [
    [/invalid login credentials/i, "Wrong email or password. Check them and try again."],
    [/email not confirmed/i, "Please confirm your email first. Open the link we sent you, then sign in."],
    [/user already registered|already been registered/i, "An account with this email already exists. Sign in instead."],
    [/password should be at least|password is too short/i, "Your password needs at least 6 characters."],
    [/rate limit|too many requests|security purposes/i, "Too many tries. Wait a minute, then try again."],
    [/unable to validate email|invalid email|email address .* is invalid/i, "That email address doesn't look right."],
    [/failed to fetch|network/i, "Can't reach the server. Check your internet connection."],
    [/signups not allowed|signup is disabled/i, "New sign-ups are turned off for this app."]
  ];
  const friendly = e => { const m = (e && e.message) || String(e || "Something went wrong."); for(const [re, txt] of FRIENDLY) if(re.test(m)) return txt; return m; };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const redirectTo = () => location.origin + location.pathname;

  function authScreen(startMode){
    return new Promise(resolve => {
      if(!document.getElementById("fwa-style")){
        const st = document.createElement("style"); st.id = "fwa-style"; st.textContent = CSS; document.head.appendChild(st);
      }
      const wrap = document.createElement("div");
      wrap.className = "fwa";
      wrap.setAttribute("role", "main");
      let mode = startMode || "signin";      // signin | signup | forgot | reset
      let lastEmail = safe(() => localStorage.getItem("fw-last-email")) || "";
      let done = false;
      const finish = session => { if(done) return; done = true; wrap.remove(); resolve(session); };

      const pwField = (id, label, auto, hint) =>
        '<div class="fwa-field"><label for="'+id+'">'+label+'</label><div class="fwa-input pw">'
        + '<input id="'+id+'" type="password" autocomplete="'+auto+'" required minlength="6">'
        + '<button type="button" class="fwa-peek" data-peek="'+id+'" aria-label="Show password" aria-pressed="false">'+EYE+'</button></div>'
        + (hint ? '<div class="fwa-hint">'+hint+'</div>' : '') + '</div>';
      const emailField = () =>
        '<div class="fwa-field"><label for="fwa-email">Email</label><div class="fwa-input">'
        + '<input id="fwa-email" type="email" autocomplete="email" inputmode="email" required placeholder="you@email.com" value="'+esc(lastEmail)+'"></div></div>';
      const rememberRow = (withForgot) =>
        '<div class="fwa-row"><label class="fwa-check"><input type="checkbox" id="fwa-remember"'+(remembered() ? ' checked' : '')+'> Remember me</label>'
        + (withForgot ? '<button type="button" class="fwa-link" data-go="forgot">Forgot password?</button>' : '') + '</div>';
      const submitBtn = text => '<button class="fwa-btn" type="submit"><span>'+text+'</span></button>';

      function view(){
        const tabs = (mode === "signin" || mode === "signup")
          ? '<div class="fwa-tabs" role="tablist" aria-label="Account">'
            + '<button type="button" role="tab" data-go="signin" aria-selected="'+(mode === "signin")+'">Sign in</button>'
            + '<button type="button" role="tab" data-go="signup" aria-selected="'+(mode === "signup")+'">Create account</button></div>'
          : '';
        let body = "";
        if(mode === "signin") body =
          '<form id="fwa-form" novalidate>' + emailField() + pwField("fwa-pw", "Password", "current-password")
          + rememberRow(true) + '<div class="fwa-msg" id="fwa-msg" role="alert" aria-live="polite"></div>' + submitBtn("Sign in") + '</form>';
        else if(mode === "signup") body =
          '<form id="fwa-form" novalidate>' + emailField() + pwField("fwa-pw", "Password", "new-password", "At least 6 characters.")
          + pwField("fwa-pw2", "Confirm password", "new-password")
          + rememberRow(false) + '<div class="fwa-msg" id="fwa-msg" role="alert" aria-live="polite"></div>' + submitBtn("Create account") + '</form>';
        else if(mode === "forgot") body =
          '<button type="button" class="fwa-link fwa-back" data-go="signin">← Back to sign in</button>'
          + '<h2>Reset your password</h2><p class="fwa-sub" style="margin-top:-6px">We\'ll email you a link to set a new password.</p>'
          + '<form id="fwa-form" novalidate>' + emailField() + '<div class="fwa-msg" id="fwa-msg" role="alert" aria-live="polite"></div>' + submitBtn("Send reset link") + '</form>';
        else if(mode === "reset") body =
          '<h2>Set a new password</h2><p class="fwa-sub" style="margin-top:-6px">Choose a password you\'ll use to sign in from now on.</p>'
          + '<form id="fwa-form" novalidate>' + pwField("fwa-pw", "New password", "new-password", "At least 6 characters.") + pwField("fwa-pw2", "Confirm new password", "new-password")
          + '<div class="fwa-msg" id="fwa-msg" role="alert" aria-live="polite"></div>' + submitBtn("Save password") + '</form>';

        wrap.innerHTML = '<div class="fwa-card">'
          + '<div class="fwa-brand"><div class="fwa-logo">'+LOGO+'</div><div><h1>Financial Wallet</h1>'
          + '<p class="fwa-sub">'+(mode === "signup" ? "Create your account to start tracking." : mode === "signin" ? "Welcome back. Sign in to your wallet." : "Your debts, expenses and accounts in one place.")+'</p></div></div>'
          + '<div class="fwa-panel">' + tabs + body + '</div>'
          + '<p class="fwa-foot">Your data is private to your account.</p></div>';

        const first = mode === "reset" ? wrap.querySelector("#fwa-pw") : (wrap.querySelector("#fwa-email") && !wrap.querySelector("#fwa-email").value ? wrap.querySelector("#fwa-email") : wrap.querySelector("#fwa-pw") || wrap.querySelector("#fwa-email"));
        if(first && window.matchMedia && matchMedia("(pointer:fine)").matches) first.focus();
      }

      const msg = (text, kind, extraHtml) => {
        const el = wrap.querySelector("#fwa-msg"); if(!el) return;
        el.className = "fwa-msg " + (kind || "err");
        el.innerHTML = text ? esc(text) + (extraHtml || "") : "";
      };
      const busy = (on, label) => {
        const b = wrap.querySelector(".fwa-btn"); if(!b) return;
        if(on){ b.dataset.label = b.textContent; b.disabled = true; b.innerHTML = '<span class="fwa-spin" aria-hidden="true"></span><span>'+esc(label || "Please wait…")+'</span>' }
        else { b.disabled = false; b.innerHTML = '<span>'+esc(b.dataset.label || "Continue")+'</span>' }
      };
      const val = id => { const el = wrap.querySelector(id); return el ? el.value : "" };
      const invalid = (id, bad) => { const el = wrap.querySelector(id); if(el) el.setAttribute("aria-invalid", bad ? "true" : "false") };
      const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

      wrap.addEventListener("click", e => {
        const go = e.target.closest("[data-go]");
        if(go){ const em = wrap.querySelector("#fwa-email"); if(em) lastEmail = em.value.trim(); mode = go.dataset.go; view(); return }
        const pk = e.target.closest("[data-peek]");
        if(pk){ const inp = wrap.querySelector("#" + pk.dataset.peek); const show = inp.type === "password";
          inp.type = show ? "text" : "password"; pk.setAttribute("aria-pressed", String(show)); pk.setAttribute("aria-label", show ? "Hide password" : "Show password"); return }
        const rs = e.target.closest("[data-resend]");
        if(rs){ (async () => { const { error } = await sb.auth.resend({ type: "signup", email: rs.dataset.resend, options: { emailRedirectTo: redirectTo() } });
          msg(error ? friendly(error) : "Confirmation email sent again. Check your inbox (and spam folder).", error ? "err" : "ok") })() }
      });

      wrap.addEventListener("submit", async e => {
        e.preventDefault();
        const email = val("#fwa-email").trim(), pw = val("#fwa-pw"), pw2 = val("#fwa-pw2");
        const rememberEl = wrap.querySelector("#fwa-remember");
        if(mode !== "reset"){ invalid("#fwa-email", !validEmail(email)); if(!validEmail(email)) return msg("Enter a valid email address.") }
        if(mode !== "forgot"){
          invalid("#fwa-pw", pw.length < 6);
          if(pw.length < 6) return msg(mode === "signin" ? "Enter your password." : "Your password needs at least 6 characters.");
        }
        if((mode === "signup" || mode === "reset") && pw !== pw2){ invalid("#fwa-pw2", true); return msg("The two passwords don't match.") }
        invalid("#fwa-pw2", false);
        if(email) safe(() => localStorage.setItem("fw-last-email", email));
        if(rememberEl) setRemember(rememberEl.checked);
        msg("");

        if(mode === "signin"){
          busy(true, "Signing in…");
          const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
          if(error){
            busy(false);
            if(/email not confirmed/i.test(error.message)) return msg(friendly(error), "err", ' <button type="button" class="fwa-link" data-resend="'+esc(email)+'">Resend email</button>');
            return msg(friendly(error));
          }
          return finish(data.session);
        }
        if(mode === "signup"){
          busy(true, "Creating account…");
          const { data, error } = await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: redirectTo() } });
          busy(false);
          if(error) return msg(friendly(error));
          if(data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
            return msg("An account with this email already exists. Sign in instead, or use “Forgot password?” if you've never set one.");
          if(data.session) return finish(data.session);
          return msg("Almost done! We sent a confirmation link to " + email + ". Open it on this device and you'll be signed in.", "ok",
            ' <button type="button" class="fwa-link" data-resend="'+esc(email)+'">Resend</button>');
        }
        if(mode === "forgot"){
          busy(true, "Sending…");
          const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
          busy(false);
          return msg(error ? friendly(error) : "If an account exists for " + email + ", a reset link is on its way. Open it on this device.", error ? "err" : "ok");
        }
        if(mode === "reset"){
          busy(true, "Saving…");
          const { data, error } = await sb.auth.updateUser({ password: pw });
          if(error){ busy(false); return msg(friendly(error)) }
          const s = (await sb.auth.getSession()).data.session;
          return finish(s || (data && data.session));
        }
      });

      // A confirmation link opened in another tab, or a magic link, also signs us in here.
      sb.auth.onAuthStateChange((event, session) => {
        if(event === "PASSWORD_RECOVERY"){ mode = "reset"; view(); return }
        if(session && mode !== "reset" && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) finish(session);
      });

      view();
      const attach = () => document.body.appendChild(wrap);
      if(document.body) attach(); else document.addEventListener("DOMContentLoaded", attach);
    });
  }

  /* atomic balance change (needs supabase-upgrade-v2.sql). Throws {fallback:true} if the function isn't installed. */
  let rpcReady = true;
  async function adjust(coll, id, field, delta, floor){
    if(!rpcReady) throw { fallback: true };
    const { data, error } = await sb.rpc("fw_adjust", { p_coll: coll, p_id: id, p_field: field, p_delta: delta, p_floor: floor == null ? null : floor });
    if(error){
      if(/PGRST202|42883|404|could not find the function/i.test((error.code || "") + " " + (error.message || ""))) rpcReady = false;
      throw Object.assign(new Error(error.message), { fallback: true });
    }
    return data;
  }
  async function bulkSet(coll, rows){
    const now = new Date().toISOString();
    for(let i = 0; i < rows.length; i += 500){
      const chunk = rows.slice(i, i + 500).map(r => ({ user_id: uid, coll, id: String(r.id), data: r.data, updated_at: now }));
      const { error } = await sb.from("docs").upsert(chunk, { onConflict: "user_id,coll,id" });
      if(error) throw error;
    }
  }
  async function clear(coll){
    const { error } = await sb.from("docs").delete().eq("coll", coll);
    if(error) throw error;
  }

  window.DW_READY = (async () => {
    if(document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r));
    const { data } = await sb.auth.getSession();
    let session = data.session;
    if(cameForRecovery && session) session = await authScreen("reset");   // came from a reset-password email
    if(!session) session = await authScreen("signin");
    if(location.hash && /access_token|type=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    uid = session.user.id;
    window.DW_USER = session.user.email;
    window.DW_SIGNOUT = async () => {
      await sb.auth.signOut();
      location.reload();
    };
    sb.auth.onAuthStateChange(event => { if(event === "SIGNED_OUT") location.reload() });
    sb.channel("docs-live").on("postgres_changes", { event: "*", schema: "public", table: "docs" },
      p => queueRefresh((p.new && p.new.coll) || (p.old && p.old.coll))).subscribe();
    return { collection, doc, adjust, bulkSet, clear, refresh: refreshAll };
  })();
})();
