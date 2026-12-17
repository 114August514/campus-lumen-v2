import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from "@mui/material";
import type { SourceAnalysisResponse } from "./server/source-analysis";
import type { SearchProviderResult } from "./search/types";

type LocalSource = { versionId: string; title: string; url: string; kind: string; acquiredAt: string; characters: number };
export type SelectedSource =
  | { kind: "local"; source: LocalSource }
  | { kind: "search"; source: SearchProviderResult };

export function LocalSources({ onSelect }: { onSelect: (source: SelectedSource) => void }) {
  const [sources, setSources] = useState<LocalSource[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function load() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/sources/local", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const payload = await response.json() as { sources: LocalSource[] };
      if (!Array.isArray(payload.sources)) throw new Error();
      if (!controller.signal.aborted) setSources(payload.sources);
    } catch { if (!controller.signal.aborted) setError("无法读取本地资料，请检查 API 服务。"); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  return <Box sx={{ mt: 2 }}>
    <Button fullWidth variant="outlined" size="small" onClick={load} disabled={loading}>浏览本地公开资料</Button>
    {error && <Alert severity="warning" sx={{ mt: 1 }}>{error}</Alert>}
    {sources !== null && <Stack spacing={1} sx={{ mt: 1 }}>
      <Typography variant="caption" color="text.secondary">已保存的公开快照 · 并非实时搜索</Typography>
      {sources.length === 0 && <Typography variant="body2">尚未配置公开资料目录，或目录为空。</Typography>}
      {sources.map(source => <Paper key={source.versionId} variant="outlined" sx={{ p: 1.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{source.title}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>{source.acquiredAt.slice(0,10)} 获取 · {source.characters} 字符</Typography>
        <Button size="small" onClick={() => onSelect({ kind: "local", source })}>分析此资料</Button>
      </Paper>)}
    </Stack>}
  </Box>;
}

export function SourceAnalysisDialog({ selected, onClose }: { selected: SelectedSource | null; onClose: () => void }) {
  const [result, setResult] = useState<SourceAnalysisResponse | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [snapshotError, setSnapshotError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setResult(null); setError(""); setLoading(false); setSnapshot(null); setSnapshotError("");
    const controller = new AbortController();
    if (selected?.kind === "local") {
      void fetch("/api/sources/local/" + encodeURIComponent(selected.source.versionId), { signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error();
          const data = await response.json() as { content: string };
          if (typeof data.content !== "string") throw new Error();
          if (!controller.signal.aborted) setSnapshot(data.content);
        }).catch(() => { if (!controller.signal.aborted) setSnapshotError("快照读取失败。"); });
    }
    return () => { controller.abort(); active.current?.abort(); };
  }, [selected]);
  async function analyze() {
    if (!selected) return;
    const controller = new AbortController();
    active.current?.abort();
    active.current = controller;
    setLoading(true); setError("");
    try {
      const url = selected.kind === "local"
        ? "/api/sources/local/" + encodeURIComponent(selected.source.versionId) + "/analyze"
        : "/api/sources/analyze";
      const response = await fetch(url, {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json" },
        ...(selected.kind === "search" ? { body: JSON.stringify({
          url: selected.source.url, title: (selected.source.title || selected.source.url).slice(0,200),
        }) } : {}),
      });
      if (!response.ok) throw new Error(response.status === 503
        ? "模型或资料服务尚未配置。"
        : "分析未完成，可以重试。已保存的快照不会因此删除。");
      const data = await response.json() as SourceAnalysisResponse;
      if (!data.source || !Array.isArray(data.extraction?.proposals)) throw new Error("分析结果格式异常。");
      if (!controller.signal.aborted) setResult(data);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "分析未完成。");
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function cancel() { active.current?.abort(); setLoading(false); }
  return <Dialog open={selected !== null} onClose={onClose} maxWidth="md" fullWidth>
    <DialogTitle>来源分析</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Typography variant="h6">{selected?.source.title || selected?.source.url}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{selected?.source.url}</Typography>
        <Typography variant="body2">开始后，将选定公开资料的正文发送给已配置的模型，提取候选事实和原文引用。</Typography>
        {snapshotError && <Alert severity="warning">{snapshotError}</Alert>}
        {snapshot !== null && <Box component="details">
          <Typography component="summary" sx={{ cursor: "pointer", color: "primary.main" }}>查看保存的原文快照</Typography>
          <Box sx={{ maxHeight: 260, overflow: "auto", p: 1.5, bgcolor: "background.default", borderRadius: 2, mt: 1 }}>
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{snapshot}</Typography>
          </Box>
        </Box>}
        {loading && <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><CircularProgress size={18}/><Typography>正在分析资料……</Typography></Stack>}
        {error && <Alert severity="warning">{error}</Alert>}
        {result && <>
          <Typography variant="caption" color="text.secondary">快照获取时间：{result.source.acquiredAt} · {result.source.contentCharacters} 字符 · {result.extraction.textCoverage === "full" ? "已处理快照全文" : "仅处理部分文本"}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>版本：{result.source.sourceVersionId}</Typography>
          <Typography variant="subtitle1">候选事实（{result.extraction.proposals.length}）</Typography>
          <Typography variant="body2" color="text.secondary">原文定位只表示文字存在，模型解释仍待核验。</Typography>
          {result.extraction.proposals.length === 0 && <Typography>没有提取到候选事实，不代表该资料没有相关信息。</Typography>}
          {result.extraction.proposals.map(proposal => <Paper key={proposal.id} variant="outlined" sx={{ p: 2 }}>
            <Typography variant="body1">{proposal.statement}</Typography>
            <Typography variant="caption" color="text.secondary">{proposal.categoryHint} · {proposal.temporalHint ?? "时间未知"}</Typography>
            {proposal.evidence.length ? proposal.evidence.map(e => <Box key={e.start + ":" + e.end} sx={{ borderLeft: "3px solid", borderColor: "primary.light", pl: 1.5, mt: 1 }}>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{e.quote}</Typography>
              <Typography variant="caption" color="text.secondary">快照原文位置 {e.start}–{e.end}</Typography>
            </Box>) : <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>未定位到精确原文</Typography>}
          </Paper>)}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose}>关闭</Button>
      {loading ? <Button onClick={cancel}>取消分析</Button> : <Button variant="contained" onClick={analyze}>{result ? "重新分析" : "开始分析"}</Button>}
    </DialogActions>
  </Dialog>;
}
