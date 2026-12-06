// Runs the API against an in-memory Postgres (pg-mem): no Docker or database install needed.
// Data is lost when the process stops. For development and demos only.
require("dotenv").config();

const { newDb } = require("pg-mem");
const { initDb } = require("../db");
const { createApp } = require("../app");

const PORT = Number(process.env.PORT) || 5050;

(async () => {
  const { Pool } = newDb().adapters.createPg();
  await initDb(new Pool());
  createApp().listen(PORT, () => console.log(`API (in-memory database) on http://localhost:${PORT}`));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
