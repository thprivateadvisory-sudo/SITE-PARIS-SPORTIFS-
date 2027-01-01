// node --test test/ : parcours complet avec un faux Stripe, sans réseau ni argent
import test from "node:test"; import assert from "node:assert/strict"; import crypto from "node:crypto"; import fs from "node:fs";
Object.assign(process.env, { STRIPE_SECRET_KEY: "sk_test_x", ODDS_KEY: "cle", RESEND_KEY: "re_x", MAIL_FROM: "Flair <a@b.fr>" });
const src = fs.readFileSync("offre.mjs", "utf8"), dir = fs.mkdtempSync("/tmp/flair-"); fs.mkdirSync(dir + "/api"); fs.copyFileSync("api/flair.mjs", dir + "/api/flair.mjs");
fs.writeFileSync(dir + "/offre.mjs", src.replace("OUVERT = false", "OUVERT = true").replace(/: ""/g, ': "x"'));
const now = Date.now(), T = Math.floor(now / 1e3), DB = { cust: {}, subs: [], prices: [], conf: [], refunds: [], mails: [], cs: {} }; let n = 0;
const seal = o => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", crypto.createHash("sha256").update("cle").digest(), iv), d = Buffer.concat([c.update(JSON.stringify(o)), c.final(), c.getAuthTag()]); return { iv: iv.toString("base64"), d: d.toString("base64") }; };
const FILES = { "sports.json": seal({ at: now, fr: { id: "a" }, list: [{ id: "a", t: now + 9e6, home: "A", away: "B", p: [.6, .4] }, { id: "b", t: now + 9e6, home: "C", away: "D", p: [.7, .3], bet: [1.5, 2] }], J: [{ id: "1", k: "fav", r: -1 }, { id: "2", k: "fav", pick: "secret" }, { id: "3", k: "c1", pick: "combi" }] }), "hip.json": seal({ J: [] }), "model.json": { ty: {} } };
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u), ok = j => new Response(JSON.stringify(j)), b = Object.fromEntries(new URLSearchParams(o.body || "")), p = url.pathname.replace("/v1/", ""), m = o.method || "GET";
  if (url.host.includes("github")) return ok(FILES[p.split("/").pop()]);
  if (url.host.includes("resend")) { DB.mails.push(JSON.parse(o.body)); return ok({}); }
  if (p === "prices" && m === "GET") return ok({ data: DB.prices.filter(x => url.searchParams.getAll("lookup_keys[]").includes(x.lookup_key)) });
  if (p === "prices") { const x = { id: "price_" + ++n, product: "prod_" + n, lookup_key: b.lookup_key, unit_amount: +b.unit_amount, metadata: { app: b["metadata[app]"], plan: b["metadata[plan]"] } }; DB.prices.push(x); return ok(x); }
  if (p === "checkout/sessions") { const id = "cs_" + ++n, c = "cus_" + n; DB.cust[c] = b.customer_email; DB.cs[id] = { id, url: "https://pay/" + id, created: T, status: "complete", customer: c, customer_details: { email: b.customer_email }, metadata: { app: b["metadata[app]"] }, b };
    DB.subs.push({ id: "sub_" + n, customer: c, status: "active", start_date: T, current_period_end: T + 2.6e6, metadata: {}, items: { data: [{ price: DB.prices.find(x => x.id === b["line_items[0][price]"]) }] } }); return ok(DB.cs[id]); }
  if (p.startsWith("checkout/sessions/")) return ok(DB.cs[p.split("/")[2]]);
  if (p === "subscriptions") return ok({ data: DB.subs.filter(s => s.customer === url.searchParams.get("customer")) });
  if (p.startsWith("subscriptions/")) { const s = DB.subs.find(s => s.id === p.split("/")[1]); if (m === "DELETE") s.status = "canceled"; else s.metadata.bienvenue = b["metadata[bienvenue]"]; return ok(s); }
  if (p === "customers") return ok({ data: Object.entries(DB.cust).filter(([, e]) => e === url.searchParams.get("email")).map(([id]) => ({ id })) });
  if (p.startsWith("customers/")) return ok({ email: DB.cust[p.split("/")[1]] });
  if (p === "invoices") return ok({ data: [{ id: "in_1", amount_paid: 999, payment_intent: "pi_1" }] });
  if (p === "refunds") { DB.refunds.push(b.payment_intent); return ok({}); }
  if (p === "billing_portal/configurations") { if (m === "GET") return ok({ data: DB.conf }); const c = { id: "bpc_1", metadata: { flair: b["metadata[flair]"] }, b }; DB.conf.push(c); return ok(c); }
  if (p === "billing_portal/sessions") return ok({ url: "https://portal/" + b.customer });
  throw Error("non simulé " + m + " " + p);
};
const { GET, POST } = await import(dir + "/api/flair.mjs"), H = "https://flair.test"; let ck = "";
const call = async (a, b, h = {}) => { const r = await (b ? POST : GET)(new Request(H + "/api/flair?a=" + a, { method: b ? "POST" : "GET", headers: { cookie: ck, ...(b ? { origin: H } : {}), ...h }, body: b && JSON.stringify(b) })); const c = r.headers.get("set-cookie"); if (c) ck = c.split(";")[0]; return { s: r.status, ...(await r.json()) }; };
const bon = { plan: "plus", email: "Moi@Test.fr", majeur: true, debut: true };

test("visiteur : un seul match, rien de secret", async () => { const d = await call("data"); assert.equal(d.lv, 0); assert.deepEqual(d.list.map(m => m.id), ["a"]); assert.deepEqual(Object.keys(d.more[0]).sort(), ["away", "home", "t"]); assert.deepEqual(d.J.map(j => j.id), ["1"]); assert.equal(d.model, undefined); });
test("refus : mineur, formule inconnue, mauvais site, e-mail invalide", async () => { assert.equal((await call("payer", { ...bon, majeur: false })).s, 400); assert.equal((await call("payer", { ...bon, plan: "decouverte" })).s, 400); assert.equal((await call("payer", bon, { origin: "https://autre" })).s, 403); assert.equal((await call("payer", { ...bon, email: "x" })).s, 400); assert.equal((await call("gerer", {})).s, 401); assert.equal((await call("constructor")).s, 404); });
test("paiement, retour, accès et confirmation par e-mail", async () => { const p = await call("payer", bon), id = p.url.split("/").pop(); assert.equal(DB.cs[id].b.success_url, H + "/?retour={CHECKOUT_SESSION_ID}"); const r = await call("retour", { id }); assert.equal(r.lv, 2); assert.equal(DB.mails.length, 1); await call("retour", { id }); assert.equal(DB.mails.length, 1);
  const d = await call("data"); assert.equal(d.list.length, 2); assert.equal(d.J.length, 3); assert.equal(d.model, undefined); assert.equal(DB.prices.length, 3); });
test("pas de double abonnement", async () => { assert.equal((await call("payer", bon)).s, 409); const k = ck; ck = ""; assert.equal((await call("payer", bon)).s, 409); ck = k; });
test("cookie falsifié refusé", async () => { const k = ck; ck = k.slice(0, -4) + "AAAA"; assert.equal((await call("data")).lv, 0); ck = "flair=" + Buffer.from('{"c":"cus_4","x":9e15}').toString("base64url") + ".AAAA"; assert.equal((await call("data")).lv, 0); ck = k; });
test("connexion par code", async () => { ck = ""; const m = DB.mails.length; await call("code", { email: "inconnu@test.fr" }); assert.equal(DB.mails.length, m); await call("code", { email: bon.email }); const c = DB.mails.at(-1).subject.slice(0, 9); assert.equal((await call("entrer", { email: bon.email, code: "AAAA-AAAA" })).s, 400); assert.equal((await call("entrer", { email: "autre@test.fr", code: c })).s, 400); assert.equal((await call("entrer", { email: bon.email, code: c.toLowerCase() })).lv, 2); });
test("gérer : une seule configuration", async () => { assert.match((await call("gerer", {})).url, /portal/); await call("gerer", {}); assert.equal(DB.conf.length, 1); assert.equal(DB.conf[0].b["features[subscription_update][products][2][prices][0]"], DB.prices[2].id); });
test("intégral reçoit les courses ; autre produit Stripe ignoré", async () => { const s = DB.subs[0], o = s.items.data[0].price; s.items.data[0].price = DB.prices[2]; assert.equal((await call("moi")).lv, 3); assert.ok((await call("data")).model); s.items.data[0].price = { metadata: { plan: "integral" } }; assert.equal((await call("moi")).lv, 0); s.items.data[0].price = o; await call("moi"); });
test("rétractation : refusée après le délai, sinon remboursée et fermée", async () => { const s = DB.subs[0]; s.start_date = T - 16 * 86400; assert.equal((await call("retracter", {})).s, 409); s.start_date = T; const r = await call("retracter", {}); assert.equal(r.rembourse, 999); assert.deepEqual(DB.refunds, ["pi_1"]); assert.equal((await call("data")).lv, 0); });
test("le dépôt est livré fermé", async () => { const m = await import(process.cwd() + "/offre.mjs"); if (!m.complet()) assert.equal(m.OUVERT, false); });
