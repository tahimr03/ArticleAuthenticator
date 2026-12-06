const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { createUser, findUserByEmail, findUserById } = require("../db");
const { setSessionCookie, clearSessionCookie } = require("../middleware/auth");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function readCredentials(body) {
  const email = String(body?.email || "").trim().toLowerCase();
  const password = String(body?.password || "");
  return { email, password };
}

function validate({ email, password }) {
  if (!EMAIL_RE.test(email) || email.length > 254) return "Please enter a valid email address.";
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (password.length > 128) return "Password is too long.";
  return null;
}

const publicUser = (u) => ({ id: u.id, email: u.email, created_at: u.created_at });

router.post("/register", authLimiter, async (req, res) => {
  const creds = readCredentials(req.body);
  const problem = validate(creds);
  if (problem) return res.status(400).json({ error: problem });

  if (await findUserByEmail(creds.email)) {
    return res.status(409).json({ error: "An account with that email already exists. Try signing in." });
  }
  const hash = await bcrypt.hash(creds.password, 12);
  const user = await createUser(creds.email, hash);
  setSessionCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
});

router.post("/login", authLimiter, async (req, res) => {
  const { email, password } = readCredentials(req.body);
  const user = email ? await findUserByEmail(email) : null;
  // Same message either way so the endpoint does not reveal which emails are registered.
  const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!ok) return res.status(401).json({ error: "Email or password is incorrect." });
  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

router.post("/logout", (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get("/me", async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const user = await findUserById(req.user.id);
  if (!user) {
    clearSessionCookie(res);
    return res.json({ user: null });
  }
  res.json({ user: publicUser(user) });
});

module.exports = router;
