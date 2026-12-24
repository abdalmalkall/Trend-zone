import { env } from "./config.js";

import { app } from "./app.js";
import { db } from "./db.js";

const port = env.PORT;
await db.$connect();
const server = app.listen(port, () =>
  console.log("http://localhost:" + port + "/api/products"),
);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => db.$disconnect()));
}
