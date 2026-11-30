// ハヤトへ暮らしの記録を渡す小さな部品（2026-10-15）
// ATLAS・計量KEIRYO・賃管特訓は、ハヤトの入口と同じ場所(toshi5128.github.io)にあるので、記録と合言葉が同じ箱に入っている。
// これまでは「ハヤトの入口を開いた時」しか送れず、ほぼ届いていなかった → 各アプリを開いた時・閉じる時に、変わっていれば送る。
// 合言葉が無い端末（ハヤトを一度も開いていない）では何もしない。記録はPCのハヤトにだけ送る（ntfyにはURLを読みに行くだけ）。
(() => {
  const TOPIC = "hayato-url-3218359548";
  const KEYS = ["gym_logs_v2", "gym_exercises_v2", "gym_bw_v1", "gym_meas_v1", "gym_dayinfo_v1", "gym_meals_v1", "gym_drinks_v1",
    "gym_supps_v1", "gym_program_v1", "gym_settings_v1", "keiryo.v1", "chinkan.v1"];
  const get = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let busy = false, last = 0;

  async function hayatoUrl() {
    const c = get("hayato_url_cache"), at = +get("hayato_url_at") || 0;
    if (c && Date.now() - at < 30 * 60 * 1000) return c;
    const t = await (await fetch(`https://ntfy.sh/${TOPIC}/json?poll=1&since=24h`)).text();
    const urls = t.trim().split("\n").map(l => { try { return JSON.parse(l).message; } catch { return ""; } })
      .filter(u => /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(u || ""));
    const u = urls[urls.length - 1] || "";
    if (u) { set("hayato_url_cache", u); set("hayato_url_at", String(Date.now())); }
    return u;
  }

  async function send(why) {
    // 全角まじりで保存された古い合言葉もそのまま使えるように半角へ（2026-11-16 スマホから「合言葉ちがい」で暮らしの記録が届かなかった）
    const key = String(get("hayato_key") || "").normalize("NFKC").replace(/\s+/g, "");
    if (!key || !/^[\x21-\x7e]+$/.test(key) || busy || (why !== "close" && Date.now() - last < 60 * 1000)) return;
    const body = {};
    for (const k of KEYS) { const v = get(k); if (v) body[k] = v; }
    if (!Object.keys(body).length) return;
    const json = JSON.stringify(body);
    const sig = json.length + ":" + json.slice(-200);
    if (get("hayato_life_sig") === sig) return;  // 前回から変わっていなければ送らない
    busy = true; last = Date.now();
    try {
      let url = await hayatoUrl();
      for (let i = 0; i < 2 && url; i++) {
        try {
          const r = await fetch(url + "/api/life?from=" + encodeURIComponent(location.pathname.split("/")[1] || "") + "&why=" + why,
            { method: "POST", headers: { "X-Key": key, "Content-Type": "application/json" }, body: json });
          if (r.ok) { set("hayato_life_sig", sig); set("hayato_key_bad", ""); break; }
          if (r.status === 401) { set("hayato_key_bad", "1"); askKey(); break; }   // 2026-12-01 古い合言葉のまま11/16から届いていなかった
        } catch {}
        set("hayato_url_at", "0"); url = await hayatoUrl();  // URLが変わっていたかもしれない → 読み直して1回だけやり直す
      }
    } catch {} finally { busy = false; }
  }

  // 2026-12-01 合言葉ちがい（入口が momo-hisho.pages.dev に移って、ここの古い合言葉が直らなかった）→ 小さな帯で1回だけ入れ直してもらう。閉じたら7日出さない
  function askKey() {
    if (document.getElementById("hsKeyBar") || Date.now() < (+get("hayato_key_snooze") || 0)) return;
    const b = document.createElement("div"); b.id = "hsKeyBar";
    b.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#fff;color:#222;border:2px solid #333;border-radius:12px;padding:10px 12px;font:14px/1.5 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;gap:8px;align-items:center;flex-wrap:wrap";
    b.innerHTML = '<span style="flex:1 1 180px">ももへ記録を渡す合言葉が古くなっています（もものと同じ合言葉）</span>' +
      '<button id="hsKeyOk" style="min-height:40px;padding:0 14px;border-radius:8px;border:0;background:#e0705a;color:#fff;font-weight:700">入れ直す</button>' +
      '<button id="hsKeyNo" style="min-height:40px;padding:0 10px;border-radius:8px;border:1px solid #999;background:#fff">今はいい</button>';
    document.body.appendChild(b);
    b.querySelector("#hsKeyNo").onclick = () => { set("hayato_key_snooze", String(Date.now() + 7 * 864e5)); b.remove(); };
    b.querySelector("#hsKeyOk").onclick = () => {
      const v = String(prompt("ももの合言葉を入れてください（半角英数字）") || "").normalize("NFKC").replace(/\s+/g, "");
      if (!v || !/^[\x21-\x7e]+$/.test(v)) return;
      set("hayato_key", v); set("hayato_life_sig", ""); b.remove(); last = 0; send("key");
    };
  }
  window.addEventListener("load", () => setTimeout(() => { if (get("hayato_key_bad")) askKey(); send("open"); }, 4000));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send("close"); });
  setInterval(() => { if (document.visibilityState === "visible") send("tick"); }, 10 * 60 * 1000);
})();
