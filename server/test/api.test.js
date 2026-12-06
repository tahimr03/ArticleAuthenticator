const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { newDb } = require("pg-mem");

process.env.JWT_SECRET = "test-secret";
process.env.AUTH_RATE_LIMIT = "1000";
process.env.DISCOVER_RATE_LIMIT = "1000";

const { initDb, closeDb } = require("../db");
const { createApp } = require("../app");

const CROSSREF_ITEMS = [
  {
    DOI: "10.1000/sleep.1",
    title: ["Sleep improves memory consolidation in adults"],
    author: [{ given: "Ada", family: "Lovelace" }],
    "container-title": ["Journal of Sleep Research"],
    publisher: "Wiley",
    type: "journal-article",
    abstract:
      "<jats:p>Background on sleep. We found that a night of sleep significantly improves memory recall compared with wakefulness. Participants were adults.</jats:p>",
    "published-print": { "date-parts": [[2019]] },
  },
  {
    DOI: "10.1000/other.2",
    title: ["Unrelated agricultural yields"],
    "container-title": ["Some Bulletin"],
    publisher: "Small Press Co",
    type: "journal-article",
    "published-print": { "date-parts": [[2001]] },
  },
];

const S2_PAPERS = [
  {
    paperId: "abc",
    title: "Sleep improves memory consolidation in adults",
    abstract: "Our results show sleep is associated with better memory retention across several experiments.",
    year: 2019,
    authors: [{ name: "Ada Lovelace" }],
    externalIds: { DOI: "10.1000/sleep.1" },
    venue: "Journal of Sleep Research",
  },
  {
    paperId: "def",
    title: "Naps and memory in students",
    abstract:
      "Short daytime naps were linked to improved memory performance in university students. These results suggest napping may help learning.",
    year: 2021,
    authors: [{ name: "Grace Hopper" }],
    externalIds: {},
    venue: "Nature Human Behaviour",
  },
];

let app;
const realFetch = global.fetch;

before(async () => {
  global.fetch = async (url) => {
    const body = String(url).includes("crossref")
      ? { message: { items: CROSSREF_ITEMS } }
      : { data: S2_PAPERS };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  await initDb(new Pool());
  app = createApp();
});

after(async () => {
  global.fetch = realFetch;
  await closeDb();
});

let counter = 0;
function freshEmail() {
  counter += 1;
  return `user${counter}-${Date.now()}@example.com`;
}

async function signedInAgent() {
  const agent = request.agent(app);
  const email = freshEmail();
  const res = await agent.post("/api/auth/register").send({ email, password: "correct horse" });
  assert.equal(res.status, 201);
  return { agent, email };
}


test("register sets an httpOnly session cookie and /me returns the user", async () => {
  const agent = request.agent(app);
  const email = freshEmail();
  const res = await agent.post("/api/auth/register").send({ email: email.toUpperCase(), password: "longenough" });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, email.toLowerCase());
  assert.equal(res.body.user.password_hash, undefined);
  assert.match(res.headers["set-cookie"][0], /aa_session=.*HttpOnly/i);

  const me = await agent.get("/api/auth/me");
  assert.equal(me.body.user.email, email.toLowerCase());
});

test("register rejects weak passwords, bad emails and duplicates", async () => {
  const email = freshEmail();
  assert.equal((await request(app).post("/api/auth/register").send({ email, password: "short" })).status, 400);
  assert.equal((await request(app).post("/api/auth/register").send({ email: "nope", password: "longenough" })).status, 400);
  assert.equal((await request(app).post("/api/auth/register").send({ email, password: "longenough" })).status, 201);
  assert.equal((await request(app).post("/api/auth/register").send({ email, password: "longenough" })).status, 409);
});

test("login works with the right password and gives one generic error otherwise", async () => {
  const email = freshEmail();
  await request(app).post("/api/auth/register").send({ email, password: "longenough" });

  const good = await request(app).post("/api/auth/login").send({ email, password: "longenough" });
  assert.equal(good.status, 200);

  const wrongPw = await request(app).post("/api/auth/login").send({ email, password: "wrongpass" });
  const noUser = await request(app).post("/api/auth/login").send({ email: "ghost@example.com", password: "longenough" });
  assert.equal(wrongPw.status, 401);
  assert.equal(noUser.status, 401);
  assert.equal(wrongPw.body.error, noUser.body.error);
});

test("logout clears the session", async () => {
  const { agent } = await signedInAgent();
  await agent.post("/api/auth/logout");
  const me = await agent.get("/api/auth/me");
  assert.equal(me.body.user, null);
});

test("history requires sign-in", async () => {
  assert.equal((await request(app).get("/api/history")).status, 401);
});

test("guests can search but nothing is saved", async () => {
  const res = await request(app).post("/api/discover").send({ query: "Does sleep improve memory?" });
  assert.equal(res.status, 200);
  assert.equal(res.body.saved, false);
  assert.equal(res.body.studies.length, 3);
});

test("discover ranks relevant papers first, merges by DOI and summarises abstracts", async () => {
  const { agent } = await signedInAgent();
  const res = await agent.post("/api/discover").send({ query: "Does sleep improve memory?" });
  assert.equal(res.status, 200);
  assert.equal(res.body.saved, true);
  assert.equal(res.body.topic, "Sleep science");

  const [first] = res.body.studies;
  assert.equal(first.title, "Sleep improves memory consolidation in adults");
  assert.deepEqual(first.provenance.sort(), ["crossref", "semanticscholar"]);
  assert.equal(first.trustworthy, true);
  assert.equal(res.body.studies.at(-1).title, "Unrelated agricultural yields");

  assert.match(res.body.summary, /memory/i);
  assert.doesNotMatch(res.body.summary, /OPENAI|API key/i);
});

test("each user only sees and deletes their own history", async () => {
  const alice = await signedInAgent();
  const bob = await signedInAgent();

  await alice.agent.post("/api/discover").send({ query: "sleep and memory" });
  await alice.agent.post("/api/discover").send({ query: "naps for students" });

  const aliceHistory = await alice.agent.get("/api/history");
  assert.equal(aliceHistory.body.collections.length, 2);
  assert.equal(aliceHistory.body.collections[0].query, "naps for students");
  assert.equal(aliceHistory.body.collections[0].articles.length, 3);

  const bobHistory = await bob.agent.get("/api/history");
  assert.equal(bobHistory.body.collections.length, 0);

  const filtered = await alice.agent.get("/api/history").query({ q: "NAPS FOR" });
  assert.equal(filtered.body.collections.length, 1);

  const targetId = aliceHistory.body.collections[0].id;
  assert.equal((await bob.agent.delete(`/api/history/${targetId}`)).status, 404);
  assert.equal((await alice.agent.delete(`/api/history/${targetId}`)).status, 204);
  assert.equal((await alice.agent.get("/api/history")).body.collections.length, 1);
});

test("a tampered session cookie is ignored", async () => {
  const res = await request(app).get("/api/history").set("Cookie", "aa_session=not-a-real-token");
  assert.equal(res.status, 401);
});

test("discover validates input", async () => {
  assert.equal((await request(app).post("/api/discover").send({ query: "   " })).status, 400);
  assert.equal((await request(app).post("/api/discover").send({ query: "x".repeat(600) })).status, 400);
});
