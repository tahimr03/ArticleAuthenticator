const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const COOKIE_NAME = "aa_session";
const SESSION_DAYS = 7;

let secret;

function getSecret() {
  if (secret) return secret;
  if (process.env.JWT_SECRET) {
    secret = process.env.JWT_SECRET;
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set in production");
  } else {
    // Dev convenience: sessions reset whenever the server restarts.
    secret = crypto.randomBytes(32).toString("hex");
    console.warn("JWT_SECRET not set; using a random dev secret (logins reset on restart).");
  }
  return secret;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: String(user.id), email: user.email }, getSecret(), {
    expiresIn: `${SESSION_DAYS}d`,
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
function readSession(req, _res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, getSecret());
      req.user = { id: Number(payload.sub), email: payload.email };
    } catch {
      req.user = null;
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Please sign in to continue." });
  next();
}

module.exports = {
  COOKIE_NAME,
  getSecret,
  setSessionCookie,
  clearSessionCookie,
  readSession,
  requireAuth,
};
