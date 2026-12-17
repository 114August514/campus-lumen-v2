import { createApp } from "./app";
import { exaSearchProviderFromEnv } from "../search/exa-provider";

const searchProvider = process.env.EXA_API_KEY?.trim()
  ? exaSearchProviderFromEnv()
  : undefined;

const app = createApp(searchProvider ? { searchProvider } : {});
const port = Number(process.env.PORT ?? 3001);
const hostname = process.env.HOST ?? "127.0.0.1";

Bun.serve({
  hostname,
  port,
  fetch: app.fetch,
});

console.info("Campus Lumen API listening on " + hostname + ":" + port);
console.info("Search provider: " + (searchProvider?.name ?? "not configured"));
