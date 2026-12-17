import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createLanguageModel, modelConfigFromEnv } from "../../src/ai/provider";
import { extractClaimProposals } from "../../src/ai/extraction";
import { SourceVersion, verifiesEvidence } from "../../src/domain";

type Fixture = { id: string; task: string; content: string; goldQuotes: string[] };

const fixtures: Fixture[] = [
  {
    id: "summer-research", task: "本科生暑期科研招募",
    content: [
      "中国科学技术大学2027年暑期科研项目面向在读本科生开放申请。",
      "申请截止日期为2027年5月20日。",
      "项目周期为2027年7月1日至8月15日。",
      "申请人需提交个人简历和成绩单。",
      "项目不收取报名费用。",
    ].join("\n"),
    goldQuotes: ["面向在读本科生开放申请","申请截止日期为2027年5月20日","项目周期为2027年7月1日至8月15日","需提交个人简历和成绩单","不收取报名费用"],
  },
  {
    id: "internship", task: "暑期实习招聘",
    content: [
      "星河科技2027年暑期实习计划现开放申请，岗位包括前端开发、数据分析和产品运营。",
      "申请对象为2027年毕业的本科生及硕士研究生。",
      "申请人需具备每周至少四天、连续实习十二周的时间。",
      "工作地点为合肥市高新区，实习补贴为每月人民币3000元。",
      "简历投递截止时间为2027年4月30日18:00。",
    ].join("\n"),
    goldQuotes: ["岗位包括前端开发、数据分析和产品运营","2027年毕业的本科生及硕士研究生","每周至少四天、连续实习十二周","合肥市高新区","每月人民币3000元","2027年4月30日18:00"],
  },
  {
    id: "competition", task: "大学生创新竞赛",
    content: [
      "2027年全国大学生创新实践竞赛接受全日制本科生报名。",
      "每支队伍由2至5名学生组成，须指定1名指导教师。",
      "报名系统于2027年3月1日开放，并于2027年4月15日23:59关闭。",
      "参赛作品须为团队原创，已公开发表的完整作品不得重复申报。",
      "决赛计划于2027年6月在合肥举行，具体场地以后续通知为准。",
    ].join("\n"),
    goldQuotes: ["接受全日制本科生报名","由2至5名学生组成","须指定1名指导教师","2027年3月1日开放","2027年4月15日23:59关闭","团队原创","不得重复申报","计划于2027年6月在合肥举行","具体场地以后续通知为准"],
  },
  {
    id: "course", task: "暑期课程报名",
    content: [
      "人工智能系统实践暑期课程面向中国科学技术大学本科生开放。",
      "课程时间为2027年7月10日至7月24日，每周一至周五上午授课。",
      "课程限额40人，按照报名提交时间顺序录取。",
      "报名不收取课程费用，学生需自行承担住宿及交通费用。",
      "课程要求具备Python基础，但不要求机器学习先修课程。",
    ].join("\n"),
    goldQuotes: ["面向中国科学技术大学本科生开放","2027年7月10日至7月24日","每周一至周五上午授课","限额40人","按照报名提交时间顺序录取","不收取课程费用","自行承担住宿及交通费用","具备Python基础","不要求机器学习先修课程"],
  },
  {
    id: "housing", task: "校园周边租房信息",
    content: [
      "科大东区附近单间转租，步行至东区南门约8分钟。",
      "房租约为人民币1800元/月，最终价格以房东确认为准。",
      "预计可入住日期为2027年2月下旬，具体日期尚待确认。",
      "租期优先考虑六个月以上，押金为一个月租金。",
      "水费、电费和网络费用由租客另行承担。",
      "房源信息由发布者提供，平台未实地核验。",
    ].join("\n"),
    goldQuotes: ["步行至东区南门约8分钟","约为人民币1800元/月","最终价格以房东确认为准","预计可入住日期为2027年2月下旬","具体日期尚待确认","六个月以上","押金为一个月租金","水费、电费和网络费用由租客另行承担","平台未实地核验"],
  },
  {
    id: "scholarship", task: "奖学金申请通知",
    content: [
      "2026至2027学年卓越学生奖学金面向全日制本科二年级及以上学生开放。",
      "申请人上一学年平均学分绩点须达到3.5及以上。",
      "每人奖励人民币8000元，获奖名额不超过20人。",
      "申请材料包括成绩单、个人陈述和两封教师推荐信。",
      "材料提交截止日期为2027年9月12日17:00，逾期不予受理。",
      "最终评审结果预计于2027年10月公布。",
    ].join("\n"),
    goldQuotes: ["面向全日制本科二年级及以上学生开放","平均学分绩点须达到3.5及以上","奖励人民币8000元","不超过20人","成绩单、个人陈述和两封教师推荐信","2027年9月12日17:00","逾期不予受理","预计于2027年10月公布"],
  },
];

const config = modelConfigFromEnv();
const models = (process.env.CAMPUS_LUMEN_BENCHMARK_MODELS ?? "Qwen4-Max,DeepSeek-V4-Pro,Qwen3.8-Flash")
  .split(",").map((value) => value.trim()).filter(Boolean);
const selectedScenarioIds = process.env.CAMPUS_LUMEN_BENCHMARK_SCENARIOS?.split(",").map((value) => value.trim()).filter(Boolean);
const selectedFixtures = selectedScenarioIds?.length ? fixtures.filter((fixture) => selectedScenarioIds.includes(fixture.id)) : fixtures;
if (!selectedFixtures.length) throw new Error("No matching benchmark scenarios");
const outputPath = resolve(process.env.CAMPUS_LUMEN_BENCHMARK_OUTPUT ?? "/tmp/campus-lumen-model-comparison-2026-12-17.json");
const results: Array<Record<string, unknown>> = [];

for (const modelId of models) {
  const model = createLanguageModel({ ...config, modelId });
  for (const fixture of selectedFixtures) {
    const source = SourceVersion.parse({
      id: `synthetic-model-benchmark-${fixture.id}-v1`,
      sourceId: `synthetic-model-benchmark-${fixture.id}`,
      scope: { kind: "public" },
      origin: `https://example.invalid/campus-lumen-benchmark/${fixture.id}`,
      acquiredAt: new Date().toISOString(),
      publishedAt: null,
      content: fixture.content,
    });
    const started = performance.now();
    try {
      const extraction = await extractClaimProposals({ model, source, subjectId: `benchmark-${fixture.id}` });
      const elapsedMs = Math.round(performance.now() - started);
      const exactOffsets = extraction.proposals.length > 0 && extraction.proposals.every((proposal) =>
        proposal.evidence.length > 0 && proposal.evidence.every((evidence) => verifiesEvidence(evidence, source)));
      const covered = fixture.goldQuotes.filter((goldQuote) =>
        extraction.proposals.some((proposal) => proposal.quote.includes(goldQuote)));
      const normalized = extraction.proposals.map((proposal) =>
        proposal.statement.toLocaleLowerCase().replace(/[\\s，。；：、,.!?！？]/g, ""));
      const duplicateCount = normalized.length - new Set(normalized).size;
      const row = {
        model: modelId, scenario: fixture.id, task: fixture.task, elapsedMs,
        proposalCount: extraction.proposals.length, exactOffsets,
        quoteAttached: extraction.proposals.filter((p) => p.grounding === "quote-attached").length,
        unanchored: extraction.proposals.filter((p) => p.grounding === "unanchored").length,
        goldQuoteCoverage: covered.length / fixture.goldQuotes.length,
        goldQuotesCovered: covered,
        goldQuotesMissed: fixture.goldQuotes.filter((q) => !covered.includes(q)),
        duplicateCount,
        proposals: extraction.proposals.map((p) => ({
          statement: p.statement, quote: p.quote, category: p.categoryHint,
          temporalHint: p.temporalHint, grounding: p.grounding,
        })),
      };
      results.push(row);
      console.log(JSON.stringify({
        model: modelId, scenario: fixture.id, elapsedMs,
        proposals: extraction.proposals.length, goldCoverage: `${covered.length}/${fixture.goldQuotes.length}`,
        exactOffsets, unanchored: row.unanchored,
      }));
    } catch (error) {
      const row = {
        model: modelId, scenario: fixture.id,
        elapsedMs: Math.round(performance.now() - started),
        error: error instanceof Error ? error.message : String(error),
      };
      results.push(row);
      console.log(JSON.stringify(row));
    }
  }
}

const report = {
  format: "campus-lumen-model-comparison-v1",
  generatedAt: new Date().toISOString(),
  provider: "OpenAI-compatible VLab gateway",
  models, scenarioCount: selectedFixtures.length, results,
  notes: [
    "All scenarios are synthetic fixtures, not real USTC notices.",
    "Gold quote coverage is a deterministic exact-substring recall proxy, not semantic entailment or human relevance scoring.",
    "Exact source offsets verify quotation provenance, not whether each statement is semantically entailed.",
    "Provider billing/credits are not exposed by the gateway and are not included.",
    "Sequential single-run latency is indicative only; no concurrency or repeated-run variance was measured.",
  ],
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(report, null, 2), "utf8");
console.log(`Benchmark report written to ${outputPath}`);
