import type { PublicSource } from "../../src/acquisition";

// Operator-selected primary sources for a cross-domain feasibility pilot.
// Not an exhaustive search index, gold dataset, or guarantee that applications remain open.
export const catalog: PublicSource[] = [
  { kind: "research", title: "USTC winter research training camp", url: "https://env.ustc.edu.cn/2026/1208/c9571a762000/page.htm" },
  { kind: "internship", title: "CERN technical studentship IT", url: "https://careers.cern/jobs/tsc-co/" },
  { kind: "competition", title: "USTC 3D printing competition", url: "https://ipb.ustc.edu.cn/2026/1209/c27527a762133/page.htm" },
  { kind: "open-source", title: "Google Summer of Code FAQ", url: "https://developers.google.com/open-source/gsoc/faq?hl=zh-CN" },
];
export const probes = [
  { name: "research", terms: ["大三", "报名时间"] },
  { name: "internship", terms: ["full-time", "months"] },
  { name: "competition", terms: ["本科生", "报名"] },
  { name: "open-source", terms: ["18 周岁", "开源"] },
];
