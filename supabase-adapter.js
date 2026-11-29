/* Financial Wallet <-> Supabase adapter.
   Fill in the two values below from Supabase: Project Settings > API. */
(function(){
  const SUPABASE_URL = "https://hmminggymkpqsxryfvlt.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_akyv5IZNdzkxwU_tJALIOw_lkvzZtw4";

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let uid = null;
  const subs = new Map();                       // collection -> Set of refresh functions
  const refreshAll = () => subs.forEach(set => set.forEach(fn => fn()));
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
      const { data, error } = await sb.from("docs").select("id,data").eq("coll", coll);
      if(error) throw error;
      return data;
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

  function loginScreen(){
    return new Promise(resolve => {
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:fixed;inset:0;background:#FFF8F0;display:flex;align-items:center;justify-content:center;padding:24px;z-index:99999;font-family:system-ui,sans-serif";
      wrap.innerHTML = '<form id="dw-login" style="width:100%;max-width:340px;display:flex;flex-direction:column;gap:12px">'
        + '<h2 style="margin:0">Sign in to Financial Wallet</h2>'
        + '<p style="margin:0;color:#555;font-size:14px">Enter your email and we will send you a sign-in link.</p>'
        + '<input id="dw-email" type="email" required placeholder="you@email.com" style="padding:12px;font-size:16px;border:1px solid #ccc;border-radius:10px">'
        + '<button type="submit" style="padding:12px;font-size:16px;border:0;border-radius:10px;background:#0B3A35;color:#fff">Send link</button>'
        + '<div id="dw-msg" style="font-size:14px;color:#555"></div></form>';
      const attach = () => document.body.appendChild(wrap);
      if(document.body) attach(); else document.addEventListener("DOMContentLoaded", attach);
      wrap.addEventListener("submit", async e => {
        e.preventDefault();
        const email = wrap.querySelector("#dw-email").value.trim();
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
        wrap.querySelector("#dw-msg").textContent = error ? error.message : "Check your email and tap the link to open the app.";
      });
      sb.auth.onAuthStateChange((event, session) => { if(session){ wrap.remove(); resolve(session) } });
    });
  }

  window.DW_READY = (async () => {
    if(document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r));
    const { data } = await sb.auth.getSession();
    const session = data.session || await loginScreen();
    uid = session.user.id;
    window.DW_USER = session.user.email;
    window.DW_SIGNOUT = async () => { await sb.auth.signOut(); location.reload(); };
    sb.channel("docs-live").on("postgres_changes", { event: "*", schema: "public", table: "docs" }, () => refreshAll()).subscribe();
    return { collection, doc };
  })();
})();
