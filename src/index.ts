import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { connectDB, initializeIndexes } from "./db.js";
import auth from "./routes/auth.js";

const app = new Hono()

app.get('/', (c) => {
  return c.text('Hello Hono!')
})
app.route("/api/auth", auth);

await connectDB();
await initializeIndexes();

app.onError((error, c) => {
  console.error("Unexpected error:", error.name);
  return c.json({ error: "Internal server error" }, 500);
});
serve({
  fetch: app.fetch,
  port: 3000
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
