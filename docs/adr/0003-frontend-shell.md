# 0003 — Reference-driven frontend shell and independent identity

Status: accepted for the Phase 0 prototype.

## Context

Campus Lumen should have a low-friction chat entry point and a high-ceiling workspace that exposes project context, sources and evidence without making users learn a separate product. The UI should borrow interaction patterns from Google Workspace, NotebookLM and Material Design, not copy their branding or proprietary assets.

The local USTC VIS skill explicitly prohibits applying the official USTC logo or full VIS branding to independent products unless there is an explicit institutional affiliation. Campus Lumen v2 is currently described as an independent project and not an official university service.

## Decision

- Use React + Vite + MUI 9 + Emotion as the first UI stack; reuse MUI controls and theming rather than writing a component library.
- Use a three-part desktop workspace: project/history navigation, primary conversation/task area, and contextual sources/requirements panel. On mobile, navigation and context become drawers.
- Chat and workspace are one interaction model. Conversation state is the entry point; the right panel progressively exposes structured context.
- Use an independent slate-blue and neutral palette. Do not use USTC logo, wordmark, official lockup or claim official affiliation.
- Keep source, task and result states explicit. Do not present simulated data as live retrieval.
- Use Playwright for repeatable browser interaction and responsive smoke tests; inspect actual desktop and mobile screenshots before acceptance.

## Current prototype

- New conversation, prompt suggestions, message composition and local demo response.
- Explicit public-source search action calls the application API; search results are labeled as unverified snippets, and a missing provider is shown as a configuration error rather than fabricated data.
- Project/history navigation placeholders.
- Context tabs for sources, user requirements and work artifacts, with explicit empty states.
- Toggleable source/context panel on desktop and a drawer on mobile.
- Source connection dialog explains that no account credentials are requested or saved.
- Explicit prototype and independent-service disclaimers.

## Limitations

This is a frontend shell, not a connected product. It does not yet persist conversations, connect sources, run real searches, show verified evidence, compare candidates or save artifacts. Those states must be wired to application services before production use.

## Validation

Ten Playwright E2E tests cover desktop layout, prompt composition, local demo messaging, context-panel toggling, source-authorization explanation and mobile navigation/context drawers. Desktop and mobile screenshots were reviewed locally.

## References

- Google Labs, [NotebookLM gets a new look](https://blog.google/innovation-and-ai/models-and-research/google-labs/notebooklm-new-features-december-2024/): describes the unified Sources / Chat / Studio workspace pattern.
- Google, [Create a notebook in Gemini Notebook](https://support.google.com/gemininotebook/answer/16206563?hl=zh-Hans): documents source management, chat and Studio artifacts.
- MUI, [Theming](https://mui.com/material-ui/customization/theming/) and [components](https://mui.com/material-ui/all-components/): reusable implementation basis.
