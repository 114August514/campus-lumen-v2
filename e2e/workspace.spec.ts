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
  await page.route("**/api/search/discover", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      provider: "exa",
      requestIds: ["e2e-request"],
      strategy: "model-expanded",
      queries: [
        {query:"2027 USTC undergraduate summer research",purpose:"用户原始描述"},
        {query:"USTC official undergraduate research program laboratory",purpose:"补充官方实验室来源"},
      ],
      searchTimeMs: 48,
      resolvedSearchTypes: ["neural"],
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
        matchedQueries: ["2027 USTC undergraduate summer research","USTC official undergraduate research program laboratory"], providerRanks: [1,2],
      }],
    }),
  }));
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("2027 USTC undergraduate summer research");
  await page.getByRole("button", { name: "搜索公开来源" }).click();
  await expect(page.getByText(/搜索完成，找到 1 条候选来源/)).toBeVisible();
  await page.screenshot({path:"data/captures/ui-screenshots/multi-query-search.png"});
  await expect(page.getByRole("link", { name: "USTC official research notice" })).toBeVisible();
  await expect(page.getByText(/搜索摘要 · 尚未获取并核验原文/)).toBeVisible();
  await expect(page.getByText(/检索角度 2：USTC official undergraduate research program laboratory/)).toBeVisible();
  await expect(page.getByText(/2 条查询命中/)).toBeVisible();
});

test("search provider configuration failure is visible and does not invent results", async ({ page }) => {
  await page.route("**/api/search/discover", (route) => route.fulfill({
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

test("requirement suggestions remain unconfirmed until the user acts", async ({ page }) => {
  await page.route("**/api/requirements/propose", route => route.fulfill({ json: {
    goal: "比较科研机会",
    suggestions: [{ requirement: { id: "suggestion-0", description: "七月完成", origin: "inferred", importance: "unresolved" }, suggestedImportance: "hard", userQuote: "必须七月完成" }],
    questions: ["希望研究哪个方向？"],
  } }));
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("我想做科研，必须七月完成");
  await page.getByRole("button", { name: "帮我明确需求" }).click();
  const panel = page.locator(".source-panel");
  await expect(panel.getByRole("textbox", { name: "你的目标与条件" })).toHaveValue("我想做科研，必须七月完成");
  await panel.getByRole("button", { name: "生成需求建议" }).click();
  await expect(panel.getByText("待确认 · 建议硬性条件")).toBeVisible();
  await expect(panel.getByRole("button", { name: "移除 七月完成" })).toHaveCount(0);
  await panel.getByRole("button", { name: "确认为硬性" }).click();
  await expect(panel.getByRole("button", { name: "移除 七月完成" })).toBeVisible();
  await panel.getByRole("textbox", { name: "希望研究哪个方向？" }).fill("机器学习");
  await panel.getByRole("button", { name: "将回答补充到需求" }).click();
  await expect(panel.getByRole("textbox", { name: "你的目标与条件" })).toHaveValue(/机器学习/);
  await expect(panel.getByRole("button", { name: "移除 七月完成" })).toBeVisible();
  await page.getByRole("button", { name: "新建对话" }).click();
  await panel.getByRole("tab", { name: "需求" }).click();
  await expect(panel.getByRole("button", { name: "移除 七月完成" })).toHaveCount(0);
});

test("manual conditions work without a model", async ({ page }) => {
  await page.route("**/api/requirements/propose", route => route.fulfill({ status: 503, json: { error: "missing model" } }));
  await page.goto("/");
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await panel.getByRole("textbox", { name: "你的目标与条件" }).fill("比较实习");
  await panel.getByRole("button", { name: "生成需求建议" }).click();
  await expect(panel.getByText(/模型服务尚未配置/)).toBeVisible();
  await panel.getByRole("textbox", { name: "手动添加条件" }).fill("远程优先");
  await panel.getByRole("button", { name: "添加偏好" }).click();
  await expect(panel.getByRole("button", { name: "移除 远程优先" })).toBeVisible();
  await panel.getByRole("button", { name: "移除 远程优先" }).click();
  await expect(panel.getByRole("button", { name: "移除 远程优先" })).toHaveCount(0);
});

test("cancelling or starting a new conversation discards a pending requirement response", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const data = { goal: "迟到的模型结果", suggestions: [], questions: [] };
  await page.route("**/api/requirements/propose", async route => {
    await gate;
    await route.fulfill({ json: data }).catch(() => {});
  });
  await page.goto("/");
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", { name: "需求" }).click();
  await panel.getByRole("textbox", { name: "你的目标与条件" }).fill("比较竞赛");
  await panel.getByRole("button", { name: "生成需求建议" }).click();
  await panel.getByRole("button", { name: "取消需求理解" }).click();
  await expect(panel.getByRole("button", { name: "生成需求建议" })).toBeEnabled();
  await panel.getByRole("button", { name: "生成需求建议" }).click();
  await page.getByRole("button", { name: "新建对话" }).click();
  release();
  await panel.getByRole("tab", { name: "需求" }).click();
  await expect(panel.getByRole("textbox", { name: "你的目标与条件" })).toHaveValue("");
  await expect(panel.getByText(data.goal)).toHaveCount(0);
});

test("mobile requirement entry remains usable without a model", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("比较开源项目");
  await page.getByRole("button", { name: "帮我明确需求" }).click();
  const panel = page.locator(".source-panel");
  await expect(panel.getByRole("textbox", { name: "你的目标与条件" })).toHaveValue("比较开源项目");
  await panel.getByRole("textbox", { name: "手动添加条件" }).fill("允许初学者");
  await panel.getByRole("button", { name: "添加硬性条件" }).click();
  await expect(panel.getByRole("button", { name: "移除 允许初学者" })).toBeVisible();
});

test("long requirement results do not stretch the desktop workspace", async ({ page }) => {
  const question = "你能接受的开始时间、结束时间、项目总时长、每周投入范围以及其他时间安排是什么？";
  await page.route("**/api/requirements/propose", route => route.fulfill({ json: {
    goal: "比较科研机会",
    suggestions: Array.from({length: 12}, (_, i) => ({
      requirement: { id: "s-" + i, description: "待确认的条件 " + i, origin: "inferred", importance: "unresolved" },
      suggestedImportance: "unresolved", userQuote: null,
    })),
    questions: [question],
  }}));
  await page.goto("/");
  const panel = page.locator(".source-panel");
  await panel.getByRole("tab", {name: "需求"}).click();
  await panel.getByRole("textbox", {name: "你的目标与条件"}).fill("比较科研机会");
  await panel.getByRole("button", {name: "生成需求建议"}).click();
  await expect(panel.getByText(question, {exact: true})).toBeVisible();
  const geometry = await page.locator(".right-column").evaluate(el => ({
    visible: el.clientHeight, content: el.scrollHeight, pageHeight: document.documentElement.scrollHeight, viewport: window.innerHeight,
  }));
  expect(geometry.content).toBeGreaterThan(geometry.visible);
  expect(geometry.pageHeight).toBeLessThanOrEqual(geometry.viewport + 30);
  await panel.getByRole("textbox", {name: question}).fill("每周十小时");
  await expect(panel.getByRole("textbox", {name: question})).toHaveValue("每周十小时");
});

test("candidate comparison preserves failed candidates, evidence, and stale requirements; exports a partial artifact", async ({page}) => {
  const sources = [{versionId:"a".repeat(64),title:"科研资料 A",url:"https://example.org/a",acquiredAt:"2026-12-17T00:00:00Z"},{versionId:"b".repeat(64),title:"科研资料 B",url:"https://example.org/b",acquiredAt:"2026-12-17T00:00:00Z"}];
  await page.route("**/api/comparison/sources",r=>r.fulfill({json:{sources}}));
  await page.route("**/api/comparison/assess",async r=>{
    const body=r.request().postDataJSON();
    if(body.versionId===sources[1]!.versionId) return r.fulfill({status:502,json:{error:"failed"}});
    return r.fulfill({json:{source:sources[0],textCoverage:"full",assessments:body.requirements.map((requirement:any)=>({
      requirement,status:"met",reason:"资料明确允许",evidence:[{sourceVersionId:sources[0]!.versionId,start:0,end:25,quote:"Undergraduates may apply."}]
    }))}});
  });
  await page.goto("/");
  const panel=page.locator(".source-panel");
  await panel.getByRole("tab",{name:"需求"}).click();
  await panel.getByRole("textbox",{name:"手动添加条件"}).fill("本科生可以申请");
  await panel.getByRole("button",{name:"添加硬性条件"}).click();
  await panel.getByRole("button",{name:"进入候选比较"}).click();
  await panel.getByRole("button",{name:"加载候选资料"}).click();
  await panel.getByRole("checkbox",{name:/科研资料 A/}).check();
  await panel.getByRole("checkbox",{name:/科研资料 B/}).check();
  await panel.getByRole("button",{name:"开始候选比较"}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByText("可能符合")).toBeVisible();
  await expect(dialog.getByText("Undergraduates may apply.")).toBeVisible();
  await expect(dialog.getByText("评估失败 · 可重试")).toBeVisible();
  const download=page.waitForEvent("download");
  await dialog.getByRole("button",{name:"导出对比 JSON"}).click();
  expect((await download).suggestedFilename()).toBe("campus-lumen-comparison.json");
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
  await panel.getByRole("tab",{name:"需求"}).click();
  await panel.getByRole("button",{name:"移除 本科生可以申请"}).click();
  await panel.getByRole("tab",{name:"比较"}).click();
  await panel.getByRole("button",{name:"查看最近比较"}).click();
  await expect(dialog.getByText(/条件已变化/)).toBeVisible();
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.getByRole("button",{name:"新建对话"}).click();
  await panel.getByRole("tab",{name:"比较"}).click();
  await expect(panel.getByRole("button",{name:"查看最近比较"})).toHaveCount(0);
});

test("information task prepares requirements and sources concurrently, restores checkpoint, retries only incomplete candidates",async({page})=>{
  const sources=[{versionId:"a".repeat(64),title:"活动 A",url:"https://example.org/a",acquiredAt:"2026-12-17T00:00:00Z"},{versionId:"b".repeat(64),title:"活动 B",url:"https://example.org/b",acquiredAt:"2026-12-17T00:00:00Z"}];
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const calls:string[]=[];
  await page.route("**/api/requirements/propose",async r=>{
    await gate;
    return r.fulfill({json:{goal:"比较活动",suggestions:[{requirement:{id:"s",description:"允许个人参加",origin:"inferred",importance:"unresolved"},suggestedImportance:"hard",userQuote:"必须个人参加"}],questions:[]}});
  });
  await page.route("**/api/comparison/sources",r=>r.fulfill({json:{sources}}));
  await page.route("**/api/comparison/assess",r=>{
    const body=r.request().postDataJSON();
    const source=sources.find(s=>s.versionId===body.versionId)!;
    calls.push(source.versionId);
    if(source===sources[1] && calls.filter(id=>id===source.versionId).length===1) return r.fulfill({status:502,json:{error:"temporary failure"}});
    return r.fulfill({json:{source,textCoverage:"full",assessments:body.requirements.map((requirement:any)=>({requirement,status:"unknown",reason:"待核验",evidence:[]}))}});
  });
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("我想找活动，必须个人参加");
  await page.getByRole("button",{name:"启动信息任务"}).click();
  await expect(page.getByText(/公开资料：2 份/)).toBeVisible();
  await expect(page.getByText(/需求理解：进行中/)).toBeVisible();
  release();
  const panel=page.locator(".source-panel");
  await panel.getByRole("button",{name:"确认为硬性"}).click();
  await panel.getByRole("button",{name:"进入候选比较"}).click();
  await panel.getByRole("checkbox",{name:/活动 A/}).check();
  await panel.getByRole("checkbox",{name:/活动 B/}).check();
  await panel.getByRole("button",{name:"开始候选比较"}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByText("评估失败 · 可重试")).toBeVisible();
  await expect(dialog.getByRole("button",{name:"导出对比 JSON"})).toBeEnabled();
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.getByRole("button",{name:"保存工作区",exact:true}).click();
  await expect(page.getByText(/已保存此工作区/)).toBeVisible();
  await page.reload();
  await page.getByRole("button",{name:"恢复工作区",exact:true}).click();
  await expect(panel.getByRole("button",{name:"继续未完成评估"})).toBeEnabled();
  await panel.getByRole("button",{name:"继续未完成评估"}).click();
  await expect(dialog.getByText("评估失败 · 可重试")).toHaveCount(0);
  await expect(dialog.getByRole("button",{name:"导出对比 JSON"})).toBeEnabled();
  expect(calls.filter(id=>id===sources[0]!.versionId)).toHaveLength(1);
  expect(calls.filter(id=>id===sources[1]!.versionId)).toHaveLength(2);
  await dialog.getByRole("button",{name:"关闭",exact:true}).click();
  await page.getByRole("button",{name:"删除保存副本"}).click();
  await page.reload();
  await page.getByRole("button",{name:"恢复工作区",exact:true}).click();
  await expect(page.getByText("没有已保存的工作区。")).toBeVisible();
});

test("selected search results are batch-acquired into immutable snapshots with partial model failures preserved",async({page})=>{
  const urls=["https://env.ustc.edu.cn/research/notice","https://example.org/program"];
  const quote="Undergraduate students may apply.";
  const versions=urls.map((url,i)=>({versionId:(i===0?"c":"d").repeat(64),title:i===0?"USTC research notice":"Program details",url,kind:"public-discovery",acquiredAt:"2026-12-17T00:00:00Z",characters:120}));
  await page.route("**/api/search/discover",route=>route.fulfill({json:{
    provider:"exa",requestIds:["batch-search"],strategy:"direct",
    queries:[{query:"本科生科研项目",purpose:"用户原始描述"}],searchTimeMs:45,resolvedSearchTypes:["neural"],costUsd:.01,warnings:[],notices:[],
    results:urls.map((url,i)=>({rank:i+1,providerResultId:"result-"+i,url,title:versions[i]!.title,publishedAt:null,author:null,providerScore:null,highlights:[quote],matchedQueries:["本科生科研项目"],providerRanks:[i+1]})),
  }}));
  let calls=0;
  await page.route("**/api/sources/analyze-batch",async route=>{
    calls++;
    expect(route.request().postDataJSON().sources.map((s:any)=>s.url)).toEqual(urls);
    return route.fulfill({json:{provider:"exa",requestId:"batch-content",costUsd:.02,results:[
      {url:urls[0],title:versions[0]!.title,status:"done",source:{sourceVersionId:versions[0]!.versionId,sourceId:"source-a",title:versions[0]!.title,url:urls[0],contentCharacters:120,acquiredAt:"2026-12-17T00:00:00Z",reportedPublishedAt:null,captureMethod:"provider-extracted",stored:true},
       extraction:{sourceVersionId:versions[0]!.versionId,textCoverage:"full",sourceCharacters:120,processedCharacters:120,proposals:[{id:"p1",subjectId:"s1",statement:"Undergraduate students may apply.",quote,evidence:[{sourceVersionId:versions[0]!.versionId,start:0,end:quote.length,quote}],categoryHint:"eligibility",temporalHint:null,grounding:"quote-attached"}]}},
      {url:urls[1],title:versions[1]!.title,status:"extraction-failed",source:{sourceVersionId:versions[1]!.versionId,sourceId:"source-b",title:versions[1]!.title,url:urls[1],contentCharacters:80,acquiredAt:"2026-12-17T00:00:00Z",reportedPublishedAt:null,captureMethod:"provider-extracted",stored:true}},
    ]}});
  });
  await page.route("**/api/sources/local/" + versions[1]!.versionId,route=>route.fulfill({json:{versionId:versions[1]!.versionId,content:"Stored source text for retry."}}));
  await page.route("**/api/sources/local/" + versions[1]!.versionId + "/analyze",route=>route.fulfill({json:{
    source:{sourceVersionId:versions[1]!.versionId,sourceId:"source-b",title:versions[1]!.title,url:urls[1],contentCharacters:80,acquiredAt:"2026-12-17T00:00:00Z",reportedPublishedAt:null,captureMethod:"provider-extracted",stored:false},
    extraction:{sourceVersionId:versions[1]!.versionId,textCoverage:"full",sourceCharacters:80,processedCharacters:80,proposals:[]},
  }}));
  await page.route("**/api/comparison/sources",route=>route.fulfill({json:{sources:versions.map(v=>({versionId:v.versionId,title:v.title,url:v.url,acquiredAt:v.acquiredAt}))}}));
  await page.goto("/");
  await page.getByPlaceholder(/例如：我想找/).fill("本科生科研项目");
  await page.getByRole("button",{name:"搜索公开来源"}).click();
  const panel=page.locator(".source-panel");
  await expect(panel.locator(".search-result-card")).toHaveCount(2);
  await expect(page.getByRole("button",{name:/获取全文并分析/})).toBeDisabled();
  const checks=panel.getByRole("checkbox",{name:"加入全文获取"});
  await checks.nth(0).check();
  await checks.nth(1).check();
  await expect(page.getByRole("button",{name:"获取全文并分析（2/5）"})).toBeEnabled();
  await page.getByRole("button",{name:"获取全文并分析（2/5）"}).click();
  await expect(page.getByText("已获取全文并完成提取")).toBeVisible();
  await expect(page.getByText("快照已保存 · 模型提取失败")).toBeVisible();
  await page.screenshot({path:"data/captures/ui-screenshots/batch-acquisition.png"});
  await expect(panel.getByText("Undergraduate students may apply.",{exact:true}).last()).toBeVisible();
  expect(calls).toBe(1);
  await panel.getByRole("button",{name:"使用已保存快照重试提取"}).click();
  const retryDialog=page.getByRole("dialog");
  await retryDialog.getByText("查看保存的原文快照").click();
  await expect(retryDialog.getByText("Stored source text for retry.")).toBeVisible();
  await retryDialog.getByRole("button",{name:"开始分析"}).click();
  await expect(retryDialog.getByText("候选事实（0）")).toBeVisible();
  await retryDialog.getByRole("button",{name:"关闭"}).click();
  await page.getByRole("button",{name:"查看已保存候选并比较"}).click();
  await panel.getByRole("tab",{name:"比较"}).click();
  await expect(panel.getByText("USTC research notice")).toBeVisible();
  await expect(panel.getByText("Program details")).toBeVisible();
});
