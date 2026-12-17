import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { CandidateComparison, ComparisonRequest, ComparisonSources, type CandidateSource } from "./comparison";
import type { ComparisonCheckpoint, ComparisonResult } from "./workspace-checkpoint";
import type { Requirement } from "./domain";

type Result = ComparisonResult;
const statusLabels = { met: "可能符合", violated: "可能不符合", unknown: "待核验", conflicting: "存在冲突" } as const;

export function useComparison() {
  const [sources, setSources] = useState<CandidateSource[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [evaluatedRequirements, setEvaluatedRequirements] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); listRequest.current?.abort(); }, []);
  function cancel() {
    active.current?.abort();
    setLoading(false);
    setResults(old => old.map(r => r.state === "pending" ? { ...r, state: "cancelled" } : r));
  }
  function reset() {
    cancel(); listRequest.current?.abort(); setRefreshing(false); setSources([]); setSelected([]); setResults([]);
    setEvaluatedRequirements([]); setError(""); setOpen(false);
  }
  async function refresh() {
    listRequest.current?.abort();
    const controller = new AbortController(); listRequest.current = controller;
    setRefreshing(true); setError("");
    try {
      const response = await fetch("/api/comparison/sources", {signal: controller.signal});
      if (!response.ok) throw new Error();
      const data = ComparisonSources.parse(await response.json());
      if (!controller.signal.aborted) {
        setSources(data.sources);
        setSelected(old => old.filter(id => data.sources.some(s => s.versionId === id)));
      }
    } catch { if (!controller.signal.aborted) setError("无法读取候选资料。"); }
    finally { if (!controller.signal.aborted) setRefreshing(false); }
  }
  function toggle(id: string) {
    setSelected(old => old.includes(id) ? old.filter(x => x !== id) : old.length < 4 ? [...old, id] : old);
  }
  async function run(requirements: Requirement[]) {
    const chosen = sources.filter(s => selected.includes(s.versionId));
    if (!chosen.length || !ComparisonRequest.safeParse({versionId: chosen[0]!.versionId, requirements}).success) {
      setError("请选择资料，并确认 1–12 项条件。"); return;
    }
    await execute(chosen.map(source => ({source, state:"pending"})), requirements);
  }
  async function resume(requirements: Requirement[]) {
    if (loading || JSON.stringify(requirements) !== JSON.stringify(evaluatedRequirements)) {
      setError("条件已变化，请重新比较。"); return;
    }
    if (!results.some(r => r.state !== "done")) return;
    await execute(results.map(r => r.state === "done" ? r : {source:r.source,state:"pending"}), evaluatedRequirements);
  }
  async function execute(initial: Result[], requirements: Requirement[]) {
    cancel();
    const controller = new AbortController(); active.current = controller;
    setError(""); setLoading(true); setEvaluatedRequirements(requirements.map(r => ({...r})));
    setResults(initial); setOpen(true);
    const queue = initial.filter(r => r.state === "pending").map(r => r.source);
    async function worker() {
      while (!controller.signal.aborted && queue.length) {
        const source = queue.shift()!;
        try {
          const response = await fetch("/api/comparison/assess", {
            method: "POST", headers: {"content-type":"application/json"}, signal: controller.signal,
            body: JSON.stringify({ versionId: source.versionId, requirements }),
          });
          if (!response.ok) throw new Error();
          const comparison = CandidateComparison.parse(await response.json());
          if (comparison.source.versionId !== source.versionId ||
            JSON.stringify(comparison.assessments.map(r => r.requirement)) !== JSON.stringify(requirements))
            throw new Error("Mismatched evaluation");
          if (!controller.signal.aborted) setResults(old => old.map(r => r.source.versionId === source.versionId ? {...r, state:"done", comparison} : r));
        } catch {
          if (!controller.signal.aborted) setResults(old => old.map(r => r.source.versionId === source.versionId ? {...r, state:"failed"} : r));
        }
      }
    }
    await Promise.all([worker(), worker()]);
    if (!controller.signal.aborted) setLoading(false);
  }
  function exportResult() {
    const blob = new Blob([JSON.stringify({ format: "campus-lumen-comparison-v1", generatedAt: new Date().toISOString(),
      note: "Provisional source-based assessments, not verified eligibility decisions. No candidates excluded.",
      requirements: evaluatedRequirements, results }, null, 2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "campus-lumen-comparison.json"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function checkpoint(): ComparisonCheckpoint { return {sources,selected,results,evaluatedRequirements}; }
  function restore(value: ComparisonCheckpoint) {
    cancel(); listRequest.current?.abort(); setRefreshing(false); setError(""); setOpen(false);
    setSources(value.sources); setSelected(value.selected); setEvaluatedRequirements(value.evaluatedRequirements);
    setResults(value.results.map(r => r.state === "pending" ? {...r,state:"cancelled"} : r));
  }
  return { checkpoint, restore, resume, sources, selected, results, evaluatedRequirements, loading, refreshing, error, open, setOpen, refresh, toggle, run, cancel, reset, exportResult };
}
export type ComparisonWorkspace = ReturnType<typeof useComparison>;

export function ComparisonPanel({ workspace: w, requirements }: {workspace: ComparisonWorkspace; requirements: Requirement[]}) {
  return <Stack spacing={1.4}>
    <Typography variant="subtitle2">候选比较</Typography>
    <Typography variant="body2">从已保存的公开资料中选取最多 4 份。当前以单份资料为候选，不代表完整机会集合。</Typography>
    <Typography variant="caption" color="text.secondary">已确认条件：{requirements.length} 项。评估时将这些条件与资料正文发送给配置的模型。</Typography>
    {!w.loading && w.results.some(r => r.state !== "done") && <Button disabled={JSON.stringify(requirements) !== JSON.stringify(w.evaluatedRequirements)} onClick={() => w.resume(requirements)}>继续未完成评估</Button>}
    <Button variant="outlined" size="small" disabled={w.refreshing || w.loading} onClick={w.refresh}>加载候选资料</Button>
    {w.error && <Alert severity="warning">{w.error}</Alert>}
    {w.sources.map(s => <Paper key={s.versionId} variant="outlined" sx={{p:1}}>
      <FormControlLabel control={<Checkbox checked={w.selected.includes(s.versionId)} disabled={w.loading || (!w.selected.includes(s.versionId) && w.selected.length >= 4)} onChange={() => w.toggle(s.versionId)} />}
        label={<Box><Typography variant="body2">{s.title}</Typography><Typography variant="caption" color="text.secondary">{s.acquiredAt.slice(0,10)} 获取</Typography></Box>}/>
    </Paper>)}
    <Button variant="contained" disabled={w.loading || !w.selected.length || !requirements.length || requirements.length > 12} onClick={() => w.run(requirements)}>开始候选比较</Button>
    {w.results.length > 0 && <Button onClick={() => w.setOpen(true)}>查看最近比较</Button>}
    {w.loading && <Button onClick={w.cancel}>取消比较</Button>}
    {requirements.length > 12 && <Typography variant="caption">本次最多评估 12 项条件，请先精简。</Typography>}
    <Typography variant="caption" color="text.secondary">所有结果均保留，无自动排除。修改条件后可重新评估。</Typography>
  </Stack>;
}

export function ComparisonDialog({workspace:w, requirements}: {workspace: ComparisonWorkspace; requirements: Requirement[]}) {
  const stale = JSON.stringify(requirements) !== JSON.stringify(w.evaluatedRequirements);
  return <Dialog open={w.open} onClose={() => w.setOpen(false)} fullWidth maxWidth="lg">
    <DialogTitle>候选资料对比</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="body2">以下是模型提出的匹配判断；精确引用只验证文字位置，不证明语义、时效或最终资格。所有候选保留，缺失信息不视为不符合。</Typography>
        {stale && <Alert severity="warning">条件已变化：此处展示上次评估时的条件。请重新比较。</Alert>}
        <Box sx={{overflowX:"auto"}}>
          <Table size="small" aria-label="候选资料对比表">
            <TableHead><TableRow><TableCell>条件</TableCell>{w.results.map(r => <TableCell key={r.source.versionId} sx={{minWidth:200,verticalAlign:"top"}}>
              <Typography variant="subtitle2">{r.source.title}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{display:"block"}}>{r.source.acquiredAt.slice(0,10)} 获取</Typography>
              <Typography variant="caption" sx={{overflowWrap:"anywhere"}}>{r.source.url}</Typography>
              {r.comparison?.textCoverage === "partial" && <Typography variant="caption" sx={{display:"block"}}>仅评估部分正文</Typography>}
            </TableCell>)}</TableRow></TableHead>
            <TableBody>{w.evaluatedRequirements.map(req => <TableRow key={req.id}>
              <TableCell sx={{verticalAlign:"top",minWidth:140}}>{req.description}<Typography variant="caption" color="text.secondary" sx={{display:"block"}}>{req.importance === "hard" ? "硬性条件" : req.importance === "soft" ? "软性偏好" : "未确定"}</Typography></TableCell>
              {w.results.map(r => {
                const row = r.comparison?.assessments.find(a => a.requirement.id === req.id);
                return <TableCell key={r.source.versionId} sx={{verticalAlign:"top",overflowWrap:"anywhere"}}>
                  {row ? <Stack spacing={0.7}>
                    <Typography variant="subtitle2">{statusLabels[row.status]}</Typography>
                    <Typography variant="body2">{row.reason}</Typography>
                    {row.evidence.map(e => <Box key={e.start + ":" + e.end} sx={{borderLeft:"2px solid",borderColor:"divider",pl:1}}>
                      <Typography variant="body2" sx={{whiteSpace:"pre-wrap"}}>{e.quote}</Typography>
                      <Typography variant="caption" color="text.secondary">原文位置 {e.start}–{e.end}</Typography>
                    </Box>)}
                    <Typography variant="caption" color="text.secondary" sx={{overflowWrap:"anywhere"}}>版本 {r.source.versionId}</Typography>
                  </Stack> : <Typography variant="body2" color="text.secondary">{r.state === "pending" ? "评估中…" : r.state === "cancelled" ? "已取消 · 未评估" : "评估失败 · 可重试"}</Typography>}
                </TableCell>;
              })}
            </TableRow>)}</TableBody>
          </Table>
        </Box>
        <Typography variant="caption" color="text.secondary">导出包含评估时的条件、资料版本、原文位置及未完成状态；不会自动上传或保存到服务器。</Typography>
      </Stack>
    </DialogContent>
    <DialogActions>
      {w.loading && <Button onClick={w.cancel}>取消比较</Button>}
      <Button disabled={w.loading || !w.results.some(r => r.state === "done")} onClick={w.exportResult}>导出对比 JSON</Button>
      <Button onClick={() => w.setOpen(false)}>关闭</Button>
    </DialogActions>
  </Dialog>;
}
