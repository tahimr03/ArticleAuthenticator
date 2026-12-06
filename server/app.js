const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { readSession } = require("./middleware/auth");
const authRoutes = require("./routes/auth");
const discoverRoutes = require("./routes/discover");

function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  // Only needed when the client is served from a different origin than the API.
  if (process.env.CLIENT_ORIGIN) {
    app.use(cors({ origin: process.env.CLIENT_ORIGIN.split(","), credentials: true }));
  }
  app.use(express.json({ limit: "20kb" }));
  app.use(cookieParser());
  app.use(readSession);

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api/auth", authRoutes);
  app.use("/api", discoverRoutes);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

  // In production, serve the built React app from the same origin.
  const dist = path.join(__dirname, "..", "client", "dist");
  if (process.env.NODE_ENV === "production" && fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: "1h", index: false }));
    app.get("/{*splat}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side. Please try again." });
  });

  return app;
}

module.exports = { createApp };
