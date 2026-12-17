import { Alert, Button, Stack, Typography } from "@mui/material";
import type { RequirementWorkspace } from "./RequirementWorkspace";
import type { ComparisonWorkspace } from "./ComparisonWorkspace";
import { CHECKPOINT_KEY, createCheckpoint, restoreCheckpoint } from "./workspace-checkpoint";
import { useState } from "react";

export function WorkspaceControls({requirements, comparison, onRestore}: {
  requirements: RequirementWorkspace;
  comparison: ComparisonWorkspace;
  onRestore: (goal: string) => void;
}) {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  function save() {
    try {
      const value = createCheckpoint(requirements.checkpoint(), comparison.checkpoint());
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(value));
      setError(false); setNotice("已保存此工作区。下次可在同一浏览器恢复；未完成的请求不会自动继续。");
    } catch {setError(true);setNotice("保存失败。浏览器存储可能不可用或已满。");}
  }
  function restore() {
    try {
      const raw = localStorage.getItem(CHECKPOINT_KEY);
      if (!raw) {setError(false);setNotice("没有已保存的工作区。");return;}
      const value = restoreCheckpoint(JSON.parse(raw));
      requirements.restore(value.requirement);
      comparison.restore(value.comparison);
      onRestore(value.requirement.text);
      setError(false);setNotice("已恢复保存的工作区。未完成的候选可以继续评估。");
    } catch {setError(true);setNotice("无法读取保存的工作区，当前状态未被替换。");}
  }
  function clear() {
    try {localStorage.removeItem(CHECKPOINT_KEY);setError(false);setNotice("已删除本浏览器保存的副本，当前工作区仍保留。");}
    catch {setError(true);setNotice("无法删除浏览器保存的副本。");}
  }
  return <Stack spacing={1} sx={{my:1.5}}>
    <Typography variant="caption" color="text.secondary">本地工作区 · 仅显式保存到当前浏览器，会覆盖上一份副本。不保存密钥；不要在共享设备保存敏感需求。</Typography>
    <Stack direction="row" useFlexGap sx={{flexWrap:"wrap"}}>
      <Button size="small" onClick={save}>保存工作区</Button>
      <Button size="small" onClick={restore}>恢复工作区</Button>
      <Button size="small" onClick={clear}>删除保存副本</Button>
    </Stack>
    {notice && <Alert severity={error?"warning":"info"}>{notice}</Alert>}
  </Stack>;
}
