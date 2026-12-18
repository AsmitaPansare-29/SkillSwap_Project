/**
 * server.js
 * Starts the HTTP server. Kept separate from app.js so app.js can be
 * imported directly in tests without opening a real network port.
 */
require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`SkillSwap API listening on http://localhost:${PORT}`);
});
