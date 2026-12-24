import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPool } from "./db/pool.js";

const config = loadConfig();
const pool = createPool(config.DATABASE_URL);
const { app, sessionStore } = createApp(pool, config);

const server = app.listen(config.PORT, "0.0.0.0", (error) => {
  if (error) throw error;
  console.log(`AADEL API listening on port ${config.PORT} (${config.NODE_ENV})`);
});

function shutdown() {
  server.close(async () => {
    await sessionStore.close();
    await pool.end();
    process.exit(0);
  });
  server.closeIdleConnections();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
