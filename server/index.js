require("dotenv").config();

const { createApp } = require("./app");
const { initDb } = require("./db");
const { getSecret } = require("./middleware/auth");

const PORT = Number(process.env.PORT) || 5050;

async function main() {
  getSecret(); // fail fast if JWT_SECRET is missing in production
  await initDb();
  createApp().listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

main().catch((err) => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
