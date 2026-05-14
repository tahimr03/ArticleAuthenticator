require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { initDb } = require("./db");
const discoverRoutes = require("./routes/discover");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "Article Authenticator API", docs: ["/api/discover POST", "/api/library GET"] });
});

app.use("/api", discoverRoutes);

const PORT = Number(process.env.PORT) || 5050;

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Database init failed:", err.message);
    process.exit(1);
  });
