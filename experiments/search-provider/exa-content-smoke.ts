import { exaContentProviderFromEnv } from "../../src/search/exa-content-provider";
import { catalog } from "../public-sources/catalog";

const provider = exaContentProviderFromEnv();
const selected = catalog.slice(0, 4);
const result = await provider.getContents({
  urls: selected.map(source => source.url),
  maxCharacters: 16_000,
  timeoutMs: 20_000,
});
console.log(JSON.stringify({
  provider: result.provider,
  requestId: result.requestId,
  costUsd: result.costUsd,
  documents: result.documents.map(document => ({
    title: document.title,
    url: document.url,
    reportedPublishedAt: document.reportedPublishedAt,
    characterCount: document.characterCount,
    hasText: Boolean(document.text),
  })),
  unreturnedUrls: result.unreturnedUrls,
}, null, 2));
