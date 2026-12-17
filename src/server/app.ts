import { Hono } from "hono";
import { SearchRequestSchema, type SearchProvider } from "../search/types";

export type AppDependencies = {
  searchProvider?: SearchProvider;
};

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono();

  app.get("/api/health", (context) => context.json({
    status: "ok" as const,
    searchProvider: dependencies.searchProvider?.name ?? null,
  }));

  app.post("/api/search", async (context) => {
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return context.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = SearchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({
        error: "Invalid search request",
        issues: parsed.error.issues.map(issue => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      }, 400);
    }

    const provider = dependencies.searchProvider;
    if (!provider) {
      return context.json({ error: "Search provider is not configured" }, 503);
    }

    try {
      const result = await provider.search({
        ...parsed.data,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      // Do not leak provider URLs, credentials, request headers or upstream error bodies.
      return context.json({ error: "Search provider request failed" }, 502);
    }
  });

  return app;
}
