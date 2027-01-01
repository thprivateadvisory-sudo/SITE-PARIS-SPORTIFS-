// Abonnements Flair : paiement, connexion et données selon la formule. Aucune dépendance, aucune base de données :
// Stripe dit qui est abonné, un cookie signé dit qui est là.
// Variables à créer dans Vercel : STRIPE_SECRET_KEY, ODDS_KEY (la même que sur GitHub), RESEND_KEY, MAIL_FROM.
import crypto from "node:crypto";
import { OUVERT, PLANS, complet, euros } from "../offre.mjs";

const RAW = "https://raw.githubusercontent.com/thprivateadvisory-sudo/SITE-PARIS-SPORTIFS-/data/";
const env = k => (process.env[k] || "").trim(), JOUR = 864e5, AN = 365 * JOUR;
const ouvert = () => OUVERT && complet() && ["STRIPE_SECRET_KEY", "ODDS_KEY", "RESEND_KEY", "MAIL_FROM"].every(env);
class Err extends Error { constructor(s, m) { super(m); this.s = s; } }
const json = (o, h = {}, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...h } });

/* ---------- Signature et cookie ---------- */
const mac = t => { const k = env("STRIPE_SECRET_KEY"); if (!k) throw new Err(503, "Les abonnements ne sont pas encore ouverts."); return crypto.createHmac("sha256", "flair:" + k).update(t).digest(); };
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const sign = o => { const b = Buffer.from(JSON.stringify(o)).toString("base64url"); return b + "." + mac("session|" + b).toString("base64url"); };
function client(req) {
  const t = /(?:^|;\s*)flair=([^;]+)/.exec(req.headers.get("cookie") || "")?.[1]; if (!t || !env("STRIPE_SECRET_KEY")) return null;
  const [b, s] = t.split("."); if (!b || !s || !same(Buffer.from(s, "base64url"), mac("session|" + b))) return null;
  try { const o = JSON.parse(Buffer.from(b, "base64url")); return o.x > Date.now() ? o.c : null; } catch { return null; }
}
const cookie = (v, age) => ({ "set-cookie": `flair=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax` });
const connecte = c => cookie(sign({ c, x: Date.now() + AN }), AN / 1000);
// Code de connexion envoyé par e-mail : 8 caractères (40 bits), valable 10 à 20 minutes, rien à stocker
const A32 = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const code = (mail, d = 0) => [...mac(`code|${mail}|${Math.floor(Date.now() / 6e5) - d}`).subarray(0, 8)].map(x => A32[x & 31]).join("");

/* ---------- Stripe ---------- */
function form(o, p = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) { if (v === undefined) continue; const n = p ? `${p}[${k}]` : k; v !== null && typeof v === "object" ? form(v, n, out) : out.append(n, v); }
  return out;
}
async function stripe(path, body, idem, method = body ? "POST" : "GET") {
  const r = await fetch("https://api.stripe.com/v1/" + path, { method, headers: { authorization: "Bearer " + env("STRIPE_SECRET_KEY"), "stripe-version": "2024-06-20", ...(idem ? { "idempotency-key": idem } : {}), ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, body: body ? form(body).toString() : undefined, signal: AbortSignal.timeout(15e3) });
  const j = await r.json(); if (!r.ok) { const e = new Err(502, "Le service de paiement ne répond pas. Réessaie dans un instant."); e.code = j.error?.code; console.error("stripe", path.split("?")[0], j.error?.code, j.error?.message); throw e; }
  return j;
}
const q = encodeURIComponent, payants = PLANS.filter(p => p.prix), cle = p => `flair_${p.id}_${p.prix}`;
// Les tarifs se créent tout seuls dans Stripe au premier achat. Changer un prix dans offre.mjs en crée un nouveau :
// les abonnés en cours gardent le leur.
let PR = null;
async function tarifs() {
  const sig = payants.map(cle).join(); if (PR?.sig === sig) return PR.m;
  const lit = async () => Object.fromEntries((await stripe(`prices?active=true&limit=100&${payants.map(p => "lookup_keys[]=" + cle(p)).join("&")}`)).data.map(x => [x.lookup_key, x]));
  let m = await lit();
  for (const p of payants) if (!m[cle(p)]) { try { await stripe("prices", { currency: "eur", unit_amount: p.prix, lookup_key: cle(p), recurring: { interval: "month" }, metadata: { app: "flair", plan: p.id }, product_data: { name: "Flair " + p.nom, metadata: { app: "flair" } } }); } catch (e) { if (!(await lit())[cle(p)]) throw e; } }
  m = await lit(); PR = { sig, m }; return m;
}
// Abonnement Flair en cours le plus complet d'un client. Les autres produits du compte Stripe sont ignorés.
const planDe = s => { const x = s.items?.data?.[0]?.price?.metadata; return x?.app === "flair" ? PLANS.find(p => p.id === x.plan) : null; };
const MEM = new Map();
async function abo(c, frais) {
  if (!c) return null; const h = MEM.get(c); if (!frais && h && Date.now() - h.at < 6e4) return h.s;
  try {
    const l = (await stripe(`subscriptions?customer=${q(c)}&limit=20`)).data.filter(s => ["active", "trialing", "past_due"].includes(s.status) && planDe(s)).sort((a, b) => planDe(b).n - planDe(a).n);
    if (MEM.size > 5000) MEM.clear(); MEM.set(c, { at: Date.now(), s: l[0] || null }); return l[0] || null;
  } catch (e) { if (h && !frais) return h.s; throw e; }
}
async function aboParMail(mail) {
  let w = null; for (const c of (await stripe(`customers?email=${q(mail)}&limit=20`)).data) { const s = await abo(c.id, true); if (s && (!w || planDe(s).n > planDe(w).n)) w = s; }
  return w;
}

/* ---------- E-mails ---------- */
async function mail(to, subject, text) {
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + env("RESEND_KEY"), "content-type": "application/json" }, body: JSON.stringify({ from: env("MAIL_FROM"), to: [to], subject, text }), signal: AbortSignal.timeout(1e4) });
  if (!r.ok) { console.error("mail", r.status, await r.text()); throw new Err(502, "L'e-mail n'est pas parti. Réessaie dans un instant."); }
}
// Confirmation du contrat, envoyée une seule fois
async function bienvenue(s, to, origin) {
  if (s.metadata?.bienvenue || !to) return; const p = planDe(s), prix = euros(s.items.data[0].price.unit_amount);
  try {
    await mail(to, `Flair ${p.nom} : ton abonnement est actif`, `Bonjour,\n\nTon abonnement Flair ${p.nom} est actif : ${prix} par mois, sans engagement.\n\nPour te connecter sur un autre appareil, ouvre ${origin}/#offres et entre cette adresse e-mail.\n\nTu peux résilier quand tu veux, au même endroit. Pendant 14 jours, tu peux aussi te rétracter et être remboursé en entier.\n\nConditions de vente : ${origin}/legal#cgv\n\nFlair donne des analyses et des estimations, jamais de gains garantis. Réservé aux majeurs.\nJoueurs Info Service : 09 74 75 13 13 (appel non surtaxé).\n`);
    await stripe("subscriptions/" + s.id, { metadata: { bienvenue: 1 } });
  } catch (e) { console.error("bienvenue", e.message); }
}

/* ---------- Données ---------- */
const DC = {};
async function fichier(n) {
  const h = DC[n]; if (h && Date.now() - h.at < 6e4) return h.o;
  try {
    const r = await fetch(RAW + n, { signal: AbortSignal.timeout(12e3) }); if (!r.ok) throw Error("HTTP " + r.status); let o = await r.json();
    if (o.iv) { const b = Buffer.from(o.d, "base64"), d = crypto.createDecipheriv("aes-256-gcm", crypto.createHash("sha256").update(env("ODDS_KEY")).digest(), Buffer.from(o.iv, "base64")); d.setAuthTag(b.subarray(-16)); o = JSON.parse(Buffer.concat([d.update(b.subarray(0, -16)), d.final()])); }
    DC[n] = { at: Date.now(), o }; return o;
  } catch (e) { console.error("données", n, e.message); return h?.o || null; }
}
// Ce que chaque formule reçoit : le tri est fait ici, pas dans le téléphone
export function trier(Z, lv, now = Date.now()) {
  const up = (Z.list || []).filter(m => m.t > now), fini = j => typeof j.r === "number";
  return {
    at: Z.at, list: lv ? up : up.filter(m => m.id === Z.fr?.id),
    more: lv ? [] : up.filter(m => m.id !== Z.fr?.id).sort((a, b) => a.t - b.t).map(m => ({ lg: m.lg, g: m.g, t: m.t, home: m.home, away: m.away })),
    J: (Z.J || []).filter(j => fini(j) || (/^c\d$/.test(j.k) ? lv >= 2 : lv >= 1)),
  };
}

/* ---------- Actions ---------- */
const email = v => { const m = String(v || "").trim().toLowerCase(); if (m.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(m)) throw new Err(400, "Vérifie ton adresse e-mail."); return m; };
const exige = async req => { const c = client(req), s = c && await abo(c, true); if (!s) throw new Err(401, "Connecte-toi d'abord."); return s; };
const RETRACT = 15 * JOUR, envois = new Map();
const moi = s => s ? { lv: planDe(s).n, plan: planDe(s).id, prix: s.items.data[0].price.unit_amount, fin: s.current_period_end * 1e3, stop: !!s.cancel_at_period_end, souci: s.status === "past_due", retract: Date.now() < s.start_date * 1e3 + RETRACT } : { lv: 0 };

const GETS = {
  async data(req) {
    const s = await abo(client(req)), lv = s ? planDe(s).n : 0, Z = await fichier("sports.json"); if (!Z || Z.iv) throw new Err(503, "Les analyses arrivent bientôt. Réessaie dans quelques minutes.");
    const o = { lv, ...trier(Z, lv) }; if (lv >= 3) { const [h, m] = await Promise.all([fichier("hip.json"), fichier("model.json")]); o.hip = h; o.model = m; }
    return json(o);
  },
  async moi(req) { return json({ ouvert: ouvert(), ...moi(await abo(client(req), true)) }); },
};
const POSTS = {
  async payer(req, b, origin) {
    if (!ouvert()) throw new Err(503, "Les abonnements ouvrent bientôt.");
    const p = payants.find(p => p.id === b.plan); if (!p) throw new Err(400, "Formule inconnue."); const m = email(b.email);
    if (b.majeur !== true || b.debut !== true) throw new Err(400, "Coche les deux cases pour continuer.");
    if (await abo(client(req), true) || await aboParMail(m)) throw new Err(409, "Tu as déjà un abonnement. Connecte-toi pour changer de formule.");
    const meta = { app: "flair", plan: p.id, majeur: "oui", debut_immediat: "oui", accepte_le: new Date().toISOString() };
    const s = await stripe("checkout/sessions", { mode: "subscription", locale: "fr", customer_email: m, line_items: [{ price: (await tarifs())[cle(p)].id, quantity: 1 }], metadata: meta, subscription_data: { metadata: meta, description: "Flair " + p.nom }, success_url: origin + "/?retour={CHECKOUT_SESSION_ID}", cancel_url: origin + "/#offres" });
    return json({ url: s.url });
  },
  async retour(req, b, origin) {
    if (!/^cs_[A-Za-z0-9_]+$/.test(b.id || "")) throw new Err(400, "Lien de retour invalide.");
    const s = await stripe("checkout/sessions/" + b.id);
    if (s.metadata?.app !== "flair" || s.status !== "complete" || Date.now() - s.created * 1e3 > JOUR) throw new Err(400, "Connecte-toi avec ton adresse e-mail.");
    const a = await abo(s.customer, true); if (!a) throw new Err(409, "Le paiement est en cours de validation. Reviens dans une minute, puis connecte-toi.");
    await bienvenue(a, s.customer_details?.email, origin); return json(moi(a), connecte(s.customer));
  },
  async code(req, b) {
    if (!env("RESEND_KEY") || !env("MAIL_FROM")) throw new Err(503, "La connexion n'est pas encore ouverte."); const m = email(b.email);
    // Même réponse que l'adresse soit abonnée ou non
    if (Date.now() - (envois.get(m) || 0) > 45e3) { if (envois.size > 5000) envois.clear(); envois.set(m, Date.now()); if (await aboParMail(m)) { const c = code(m); await mail(m, `${c.slice(0, 4)}-${c.slice(4)} : ton code Flair`, `Ton code de connexion Flair : ${c.slice(0, 4)}-${c.slice(4)}\n\nIl est valable 10 minutes. Si tu n'as rien demandé, ignore ce message.\n`); } }
    return json({ ok: 1 });
  },
  async entrer(req, b, origin) {
    const m = email(b.email), c = Buffer.from(String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
    if (![0, 1].some(d => same(c, Buffer.from(code(m, d))))) throw new Err(400, "Code incorrect ou expiré.");
    const a = await aboParMail(m); if (!a) throw new Err(404, "Aucun abonnement en cours avec cette adresse."); await bienvenue(a, m, origin); return json(moi(a), connecte(a.customer));
  },
  async gerer(req, b, origin) {
    const s = await exige(req), T = await tarifs(), sig = crypto.createHash("sha256").update(payants.map(p => T[cle(p)].id).join() + origin).digest("hex").slice(0, 32);
    let c = (await stripe("billing_portal/configurations?active=true&limit=100")).data.find(x => x.metadata?.flair === sig);
    c ||= await stripe("billing_portal/configurations", { metadata: { flair: sig }, business_profile: { headline: "Ton abonnement Flair", privacy_policy_url: origin + "/legal", terms_of_service_url: origin + "/legal" },
      features: { invoice_history: { enabled: true }, payment_method_update: { enabled: true }, subscription_cancel: { enabled: true, mode: "at_period_end" }, subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "always_invoice", products: payants.map(p => ({ product: T[cle(p)].product, prices: [T[cle(p)].id] })) } } });
    return json({ url: (await stripe("billing_portal/sessions", { customer: s.customer, configuration: c.id, return_url: origin + "/#offres" })).url });
  },
  // Rétractation : tout ce qui a été payé est remboursé, puis l'abonnement s'arrête
  async retracter(req) {
    const s = await exige(req); if (!moi(s).retract) throw new Err(409, "Le délai de 14 jours est passé. Tu peux résilier à tout moment."); let total = 0;
    for (const i of (await stripe(`invoices?subscription=${q(s.id)}&status=paid&limit=100`)).data) if (i.amount_paid > 0 && i.payment_intent) { try { await stripe("refunds", { payment_intent: i.payment_intent, metadata: { app: "flair", motif: "retractation" } }, "flair-retract-" + i.id); } catch (e) { if (e.code !== "charge_already_refunded") throw e; } total += i.amount_paid; }
    await stripe("subscriptions/" + s.id, null, null, "DELETE"); MEM.delete(s.customer);
    try { const c = await stripe("customers/" + s.customer); if (c.email) await mail(c.email, "Flair : ta rétractation est enregistrée", `Ta rétractation est enregistrée le ${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}. Ton abonnement est arrêté et ${euros(total)} te sont remboursés sur ton moyen de paiement, en général sous 5 à 10 jours.\n`); } catch (e) { console.error("retractation", e.message); }
    return json({ lv: 0, rembourse: total }, cookie("", 0));
  },
  async sortir() { return json({ lv: 0 }, cookie("", 0)); },
};

async function traiter(req) {
  try {
    const u = new URL(req.url), proto = req.headers.get("x-forwarded-proto") || u.protocol.slice(0, -1), origin = `${proto}://${req.headers.get("host") || u.host}`, a = u.searchParams.get("a") || "";
    if (req.method === "GET") { if (!Object.hasOwn(GETS, a)) throw new Err(404, "Action inconnue."); return await GETS[a](req); }
    if (!Object.hasOwn(POSTS, a)) throw new Err(404, "Action inconnue.");
    if (req.headers.get("origin") !== origin) throw new Err(403, "Demande refusée.");
    let b; try { b = await req.json(); } catch { b = null; } return await POSTS[a](req, b && typeof b === "object" ? b : {}, origin);
  } catch (e) { if (!e.s) console.error(e); return json({ erreur: e.s ? e.message : "Un problème est survenu. Réessaie dans un instant." }, {}, e.s || 500); }
}
export const GET = traiter, POST = traiter;
