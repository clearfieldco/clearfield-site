// Product Access Terms gate for every demo and paid product page.
// Product HTML lives in Supabase (never in this public repo). This function serves the
// acceptance screen until the visitor accepts, records the acceptance server-side, then
// serves the product with a personal watermark. Nothing is unlocked by the browser alone.
import { readFile } from "node:fs/promises";
import path from "node:path";

const SB_URL = process.env.GATE_SUPABASE_URL || "https://canprkppbduepqddcikj.supabase.co";
const SB_ANON = process.env.GATE_SUPABASE_ANON_KEY || "sb_publishable_cKxL-PGmynlmiAFIyhy94A_dhDAQQI8";
const GATE_KEY = process.env.GATE_KEY;
const PUBLISH_KEY = process.env.GATE_PUBLISH_KEY;
const CODE_RE = /^[a-z0-9-]{6,64}$/;

export const config = { path: ["/demo/:code", "/demo/:code/", "/p/:code", "/p/:code/"] };

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function rpc(fn, body) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SB_ANON, Authorization: `Bearer ${SB_ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return r.json();
}

// One-time load of a demo page that still ships in netlify/gate-seed/ into Supabase.
// Demo pages only; paid products are never seeded from the repo.
async function seedDemo(code) {
  if (!PUBLISH_KEY) return false;
  for (const p of [path.join(process.cwd(), "netlify/gate-seed", `${code}.html`), new URL(`../gate-seed/${code}.html`, import.meta.url)]) {
    try {
      const html = await readFile(p, "utf8");
      const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || "Clearfield Comps demo";
      await rpc("gate_publish", { p_publish_key: PUBLISH_KEY, p_code: code, p_kind: "demo", p_title: title, p_email: null, p_html: html });
      return true;
    } catch { /* try next path */ }
  }
  return false;
}

const baseHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Type": "text/html; charset=utf-8",
};

function getCookie(req, name) {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

const ERRORS = {
  name: "Please enter your full legal name (first and last).",
  email: "Please enter a valid email address.",
  email_mismatch: "That email doesn't match the purchase email for this order. Use the email you checked out with, or reply to your delivery email for help.",
  agree: "Please check the box to agree to the Product Access Terms.",
  terms_changed: "The terms were just updated. Please review and accept them again.",
  origin: "Please submit the form from this page.",
  server: "Something went wrong on our side. Please try again in a moment.",
};

function gatePage({ action, termsHtml, termsVersion, kind, name = "", email = "", error = "", agreed = false }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Product Access Terms | Clearfield &amp; Co.</title><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#011543">
<link rel="icon" href="/favicon.ico"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Libre+Caslon+Text:wght@400;700&family=Libre+Franklin:wght@400;500;600;700&display=swap">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:#F5F7FA;color:#17243A;font-family:'Libre Franklin',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.card{width:100%;max-width:640px;background:#fff;border:1px solid #DCE4EF;border-radius:16px;padding:28px 32px 22px;box-shadow:0 1px 2px rgba(1,21,67,.04),0 8px 28px rgba(1,21,67,.06)}
.brand{text-align:center;padding-bottom:18px;border-bottom:1px solid #DCE4EF;margin-bottom:22px}
.brand b{display:block;font-family:'Libre Caslon Text',Georgia,serif;font-weight:700;font-size:24px;color:#011543}
.brand span{display:block;margin-top:6px;font-size:11px;letter-spacing:.14em;color:#536985}
h1{font-family:'Libre Caslon Text',Georgia,serif;font-weight:700;font-size:20px;color:#011543;margin:0 0 10px}
.intro{font-size:14px;line-height:22px;margin:0 0 14px}
details{margin:0 0 18px}summary{cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:14px;color:#011543;text-decoration:underline;text-underline-offset:3px}
summary::-webkit-details-marker{display:none}summary::after{content:"";width:7px;height:7px;border-right:1.5px solid #011543;border-bottom:1.5px solid #011543;transform:rotate(45deg) translateY(-3px);transition:transform .15s}
details[open] summary::after{transform:rotate(-135deg) translateY(-1px)}
.terms{margin-top:12px;max-height:300px;overflow:auto;border:1px solid #DCE4EF;border-radius:10px;padding:4px 16px 12px;background:#F5F7FA;font-size:13px;line-height:20px}
.terms h3{font-size:13px;margin:14px 0 4px;color:#011543}.terms p,.terms li{margin:0 0 6px}.terms ol{padding-left:20px;margin:0 0 6px}
.terms .v{color:#536985;font-size:12px;margin-top:12px}
label.f{display:block;font-size:13px;font-weight:600;margin:0 0 6px;color:#17243A}
input[type=text],input[type=email]{width:100%;height:46px;border:1px solid #DCE4EF;border-radius:999px;padding:0 18px;font:inherit;font-size:15px;color:#17243A;background:#fff;margin-bottom:14px}
input:focus{outline:2px solid #011543;outline-offset:1px;border-color:#011543}
.help{font-size:12px;color:#536985;margin:-8px 0 16px}
.agree{display:flex;gap:12px;align-items:flex-start;font-size:13px;line-height:20px;margin:4px 0 18px;cursor:pointer}
.agree input{width:20px;height:20px;margin:0;flex:none;accent-color:#011543;cursor:pointer}
button{width:100%;height:48px;border:0;border-radius:999px;background:#011543;color:#fff;font:inherit;font-weight:600;font-size:15px;cursor:pointer}
button:hover{background:#18345C}button:disabled{background:#F5F7FA;color:#9AA8BC;cursor:not-allowed}
.err{background:#FBEFEE;color:#9B3B32;border-radius:10px;padding:10px 14px;font-size:13px;margin:0 0 14px}
.foot{text-align:center;font-size:12px;color:#536985;margin-top:14px}
@media (max-width:520px){.card{padding:22px 18px 18px;border-radius:12px}}
</style></head><body><main class="card">
<div class="brand"><b>Clearfield &amp; Co.</b><span>PRIVATE FINANCIAL INTELLIGENCE</span></div>
<h1>Product Access Terms</h1>
<p class="intro">Clearfield &amp; Co.&rsquo;s licensed and proprietary financial intelligence is confidential and provided exclusively for your authorized use. By continuing, you agree not to copy, capture, share, disclose, reproduce or redistribute these materials in any form.</p>
<details><summary>View Full Product Access Terms</summary><div class="terms">${termsHtml}<p class="v">Version ${esc(termsVersion)}</p></div></details>
${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="${esc(action)}" id="g" novalidate>
<input type="hidden" name="v" value="${esc(termsVersion)}">
<label class="f" for="n">Full legal name</label><input type="text" id="n" name="name" autocomplete="name" required maxlength="200" placeholder="Enter your full name" value="${esc(name)}">
<label class="f" for="e">Email address</label><input type="email" id="e" name="email" autocomplete="email" required maxlength="254" placeholder="Enter your email address" value="${esc(email)}">
<p class="help">${kind === "paid" ? "Use the email you used for your purchase." : "Use the email associated with your purchase, if applicable."}</p>
<label class="agree"><input type="checkbox" id="a" name="agree" value="yes"${agreed ? " checked" : ""}><span>I have read and agree to the Clearfield &amp; Co. Product Access Terms and acknowledge that my acceptance constitutes a legally binding electronic signature.</span></label>
<button type="submit" id="b">Agree &amp; Continue &rarr;</button>
</form>
<p class="foot">&#128274; Secure and confidential access</p>
</main><script>
(function(){var f=document.getElementById('g'),n=document.getElementById('n'),e=document.getElementById('e'),a=document.getElementById('a'),b=document.getElementById('b');
function ok(){b.disabled=!(n.value.trim().split(/\\s+/).length>1&&/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(e.value.trim())&&a.checked)}
[n,e].forEach(function(x){x.addEventListener('input',ok)});a.addEventListener('change',ok);ok();
f.addEventListener('submit',function(){setTimeout(function(){b.disabled=true;b.textContent='Opening\\u2026'},0)});})();
</script></body></html>`;
}

function protect(html, acc, code) {
  const shortId = String(acc.id).slice(0, 8).toUpperCase();
  const label = `${acc.name} · ${acc.email} · ${shortId}`;
  const svgText = label.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='520' height='260'><text x='20' y='150' transform='rotate(-24 260 130)' font-family='Arial,sans-serif' font-size='13' fill='#011543' fill-opacity='0.07'>${svgText}</text></svg>`;
  const bg = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  const inject = `
<style id="cf-protect">
#cf-wm{position:fixed;inset:0;pointer-events:none;z-index:2147483000;background-image:${bg};background-repeat:repeat}
#cf-lic{position:fixed;right:10px;bottom:8px;z-index:2147483001;pointer-events:none;font:11px/1.3 'Libre Franklin',Arial,sans-serif;color:rgba(83,105,133,.75);background:rgba(255,255,255,.7);padding:3px 8px;border-radius:999px}
body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
input,textarea,select,[contenteditable]{-webkit-user-select:text;user-select:text}
@media print{body>*{display:none!important}body::before{content:"Printing is disabled for confidential Clearfield & Co. materials.";display:block;padding:40px;font:16px Arial,sans-serif;color:#011543}}
</style>
<div id="cf-wm" aria-hidden="true" data-access="${esc(acc.id)}"></div>
<div id="cf-lic" aria-hidden="true">Licensed to ${esc(acc.name)} &middot; Access ID ${esc(shortId)}</div>
<script>
(function(){var ed=function(t){return t&&t.closest&&t.closest('input,textarea,select,[contenteditable]')};
['copy','cut','contextmenu','dragstart'].forEach(function(ev){document.addEventListener(ev,function(e){if(!ed(e.target))e.preventDefault()},true)});
document.addEventListener('keydown',function(e){var k=(e.key||'').toLowerCase();if((e.ctrlKey||e.metaKey)&&(k==='s'||k==='p'||(k==='c'&&!ed(e.target)))){e.preventDefault()}},true);
var wm=document.getElementById('cf-wm'),lic=document.getElementById('cf-lic');
new MutationObserver(function(){if(!document.body.contains(wm))document.body.appendChild(wm);if(!document.body.contains(lic))document.body.appendChild(lic);wm.style.display='';lic.style.display=''}).observe(document.body,{childList:true,subtree:false,attributes:false});
})();
</script>`;
  const meta = `<meta name="robots" content="noindex,nofollow,noarchive"><meta name="cf-access-id" content="${esc(acc.id)}">`;
  let out = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + meta) : meta + html;
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, inject + "</body>") : out + inject;
  return out;
}

export default async (req, context) => {
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const prefix = parts[0];
  const code = (parts[1] || "").toLowerCase();
  if (!CODE_RE.test(code) || parts.length > 2) return new Response("Not found", { status: 404, headers: baseHeaders });
  const base = `/${prefix}/${code}/`;
  if (!url.pathname.endsWith("/")) return Response.redirect(new URL(base + url.search, url), 301);
  if (!GATE_KEY) return new Response("Temporarily unavailable", { status: 503, headers: baseHeaders });

  const cookieName = `cfa_${code.replace(/-/g, "_")}`;
  let view;
  try {
    const accId = getCookie(req, cookieName);
    const validId = accId && /^[0-9a-f-]{36}$/i.test(accId) ? accId : null;
    view = await rpc("gate_view", { p_key: GATE_KEY, p_code: code, p_acceptance: validId });
    if (!view.found && prefix === "demo" && (await seedDemo(code))) {
      view = await rpc("gate_view", { p_key: GATE_KEY, p_code: code, p_acceptance: validId });
    }
  } catch (e) {
    console.error("gate_view failed", e.message);
    return new Response("Temporarily unavailable", { status: 503, headers: baseHeaders });
  }
  if (!view.found) return new Response("Not found", { status: 404, headers: baseHeaders });
  // A demo code is only served under /demo/, a paid one only under /p/.
  if ((view.kind === "demo") !== (prefix === "demo")) return new Response("Not found", { status: 404, headers: baseHeaders });

  if (req.method === "POST") {
    const form = await req.formData().catch(() => null);
    const name = String(form?.get("name") || "").slice(0, 200);
    const email = String(form?.get("email") || "").slice(0, 254);
    const render = (err, status = 400) =>
      new Response(gatePage({ action: base, termsHtml: view.terms_html, termsVersion: view.terms_version, kind: view.kind, name, email, agreed: form?.get("agree") === "yes", error: ERRORS[err] || ERRORS.server }), { status, headers: baseHeaders });
    if (view.unlocked) return Response.redirect(new URL(base, url), 303);
    // Cross-site form posts are refused. Same-site posts can arrive with Origin "null"
    // (privacy settings), so trust Sec-Fetch-Site first, then compare the host.
    const site = req.headers.get("sec-fetch-site");
    const origin = req.headers.get("origin");
    let originHost = null;
    try { originHost = origin && origin !== "null" ? new URL(origin).host : null; } catch {}
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || url.host;
    if (site === "cross-site" || (site !== "same-origin" && originHost && originHost !== host && originHost !== url.host)) return render("origin", 403);
    if (form?.get("agree") !== "yes") return render("agree");
    let res;
    try {
      res = await rpc("gate_accept", {
        p_key: GATE_KEY, p_code: code, p_name: name, p_email: email,
        p_ip: context.ip || req.headers.get("x-nf-client-connection-ip") || "",
        p_ua: req.headers.get("user-agent") || "", p_terms_version: String(form?.get("v") || ""),
      });
    } catch (e) {
      console.error("gate_accept failed", e.message);
      return render("server", 503);
    }
    if (!res.ok) return render(res.error, res.error === "email_mismatch" ? 403 : 400);
    return new Response(null, {
      status: 303,
      headers: {
        Location: base,
        "Cache-Control": "no-store",
        "Set-Cookie": `${cookieName}=${res.acceptance_id}; Path=${base}; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }

  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { ...baseHeaders, Allow: "GET, POST" } });

  if (view.unlocked) return new Response(protect(view.html, view.acceptance, code), { status: 200, headers: baseHeaders });

  const prefill = (url.searchParams.get("e") || "").slice(0, 254);
  return new Response(gatePage({ action: base, termsHtml: view.terms_html, termsVersion: view.terms_version, kind: view.kind, email: prefill }), { status: 200, headers: baseHeaders });
};
