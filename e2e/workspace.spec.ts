import { expect, test } from "@playwright/test";

test("desktop workspace clearly identifies the independent prototype", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "让信息主动找到你。" })).toBeVisible();
  await expect(page.getByText("当前工作区", { exact: true })).toBeVisible();
  await expect(page.getByText("Campus Lumen 是独立开发中的信息工作台原型，并非学校官方服务。")).toBeVisible();
});

test("suggested prompt enters the chat and local demo response is explicit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /寻找暑期科研机会/ }).click();
  const prompt = "帮我寻找适合本科生的暑期科研机会，先从官方实验室和学院来源开始。";
  await expect(page.getByPlaceholder(/例如：我想找/)).toHaveValue(prompt);
  await page.getByRole("button", { name: "发送消息" }).click();
  await expect(page.getByText(prompt)).toBeVisible();
  await expect(page.getByText(/真实搜索、来源读取、需求评估和模型任务尚未接入此界面/)).toBeVisible();
});

test("desktop source context panel can be hidden and restored", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("当前工作区", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "切换信息源面板" }).click();
  await expect(page.getByText("当前工作区", { exact: true })).toBeHidden();
  await page.getByRole("button", { name: "切换信息源面板" }).click();
  await expect(page.getByText("当前工作区", { exact: true })).toBeVisible();
});

test("source connection dialog explains authorization and prototype limits", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "连接信息源" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/不会在此处请求或保存你的账号凭据/)).toBeVisible();
  await dialog.getByRole("button", { name: "知道了" }).click();
  await expect(dialog).toBeHidden();
});

test("mobile navigation opens and routes to the recent-conversation placeholder", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开导航" }).click();
  await expect(page.getByRole("button", { name: "最近对话" })).toBeVisible();
  await page.getByRole("button", { name: "最近对话" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "最近对话" })).toBeVisible();
});

test("mobile source context opens in a drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "切换信息源面板" }).click();
  await expect(page.getByText("当前工作区", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "连接信息源" })).toBeVisible();
});

test("workspace context switches between sources, requirements and artifacts", async ({ page }) => {
  await page.goto("/");
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await expect(panel.getByText("硬性条件", { exact: true })).toBeVisible();
  await expect(panel.getByText("未知与冲突", { exact: true })).toBeVisible();
  await panel.getByRole("tab", { name: "产物" }).click();
  await expect(panel.getByText("机会对比表", { exact: true })).toBeVisible();
  await expect(panel.getByText("申请清单", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "创建机会对比表" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "创建：机会对比表" })).toBeVisible();
});

test("search results are displayed as unverified discovery snippets", async ({ page }) => {
  await page.route("**/api/search", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      provider: "exa",
      requestId: "e2e-request",
      searchTimeMs: 48,
      resolvedSearchType: "neural",
      costUsd: 0.007,
      warnings: [],
      notices: [],
      results: [{
        rank: 1,
        providerResultId: "exa-e2e-1",
        url: "https://env.ustc.edu.cn/notice",
        title: "USTC official research notice",
        publishedAt: "2026-12-01",
        author: "USTC",
        providerScore: 0.87,
        highlights: ["Undergraduate students may apply for the summer research program."],
      }],
    }),
  }));
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("2027 USTC undergraduate summer research");
  await page.getByRole("button", { name: "搜索公开来源" }).click();
  await expect(page.getByText(/搜索完成，找到 1 条候选来源/)).toBeVisible();
  await expect(page.getByRole("link", { name: "USTC official research notice" })).toBeVisible();
  await expect(page.getByText("搜索摘要 · 尚未获取并核验原文")).toBeVisible();
});

test("search provider configuration failure is visible and does not invent results", async ({ page }) => {
  await page.route("**/api/search", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ error: "Search provider is not configured" }),
  }));
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("2027 USTC undergraduate summer research");
  await page.getByRole("button", { name: "搜索公开来源" }).click();
  await expect(page.getByText(/搜索服务尚未配置/).first()).toBeVisible();
  await expect(page.locator(".search-result-card")).toHaveCount(0);
});

test("live local API exposes missing provider configuration instead of fabricated results", async ({ page }) => {
  const healthResponse = await page.request.get("/api/health");
  expect(healthResponse.ok()).toBeTruthy();
  const health = await healthResponse.json() as { searchProvider: string | null };
  test.skip(health.searchProvider !== null, "A live search provider is configured; mocked provider tests cover this UI state.");
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("2027 USTC undergraduate summer research");
  await page.getByRole("button", { name: "搜索公开来源" }).click();
  await expect(page.getByText(/搜索服务尚未配置/).first()).toBeVisible();
  await expect(page.locator(".search-result-card")).toHaveCount(0);
});

test("local public snapshot can be inspected and analyzed without a search provider", async ({ page }) => {
  const versionId = "a".repeat(64);
  const url = "https://example.org/public";
  const quote = "Undergraduates may apply.";
  await page.route("**/api/sources/local", route => route.fulfill({ json: { sources: [{
    versionId, title: "Public snapshot fixture", url, kind: "research", acquiredAt: "2026-12-17T00:00:00Z", characters: quote.length,
  }] } }));
  await page.route("**/api/sources/local/" + versionId, route => route.fulfill({ json: { versionId, content: quote } }));
  await page.route("**/api/sources/local/" + versionId + "/analyze", route => route.fulfill({ json: {
    source: { sourceVersionId: versionId, sourceId: "fixture", title: "Public snapshot fixture", url, contentCharacters: quote.length, acquiredAt: "2026-12-17T00:00:00Z", reportedPublishedAt: null, captureMethod: "direct-http", stored: false },
    extraction: { sourceVersionId: versionId, textCoverage: "full", sourceCharacters: quote.length, processedCharacters: quote.length,
      proposals: [{ id: "proposal-1", subjectId: "fixture", statement: "Undergraduates may apply.", quote, categoryHint: "eligibility", temporalHint: null, grounding: "quote-attached", evidence: [{ sourceVersionId: versionId, start: 0, end: quote.length, quote }] }],
    },
  } }));
  await page.goto("/");
  await page.getByRole("button", { name: "浏览本地公开资料" }).click();
  await page.getByRole("button", { name: "分析此资料" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("查看保存的原文快照").click();
  await expect(dialog.getByText(quote, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "开始分析" }).click();
  await expect(dialog.getByText("候选事实（1）")).toBeVisible();
  await expect(dialog.getByText(/模型解释仍待核验/)).toBeVisible();
  await expect(dialog.getByText(/快照原文位置/)).toBeVisible();
});

test("local snapshot model failure can be retried and does not invent facts", async ({ page }) => {
  const versionId = "b".repeat(64);
  await page.route("**/api/sources/local", route => route.fulfill({ json: { sources: [{
    versionId, title: "Failure fixture", url: "https://example.org/public", kind: "research", acquiredAt: "2026-12-17T00:00:00Z", characters: 30,
  }] } }));
  await page.route("**/api/sources/local/" + versionId, route => route.fulfill({ json: { content: "Original snapshot" } }));
  await page.route("**/api/sources/local/" + versionId + "/analyze", route => route.fulfill({ status: 502, json: { error: "failed" } }));
  await page.goto("/");
  await page.getByRole("button", { name: "浏览本地公开资料" }).click();
  await page.getByRole("button", { name: "分析此资料" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "开始分析" }).click();
  await expect(dialog.getByText(/分析未完成，可以重试/)).toBeVisible();
  await expect(dialog.getByText(/候选事实（/)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "开始分析" })).toBeEnabled();
});

test("source context remains reachable at intermediate widths", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "切换信息源面板" }).click();
  await expect(page.getByRole("button", { name: "浏览本地公开资料" })).toBeVisible();
});
