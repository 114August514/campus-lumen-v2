import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSourceVersionFromText } from "../src/acquisition";
import { FileSourceStore } from "../src/server/source-store";

const directories: string[] = [];
async function temporaryDirectory() {
  const directory = await mkdtemp(join(tmpdir(), "campus-lumen-source-store-"));
  directories.push(directory);
  return directory;
}
afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

describe("local immutable source store", () => {
  test("stores snapshots once and retrieves them with integrity verification", async () => {
    const store = new FileSourceStore(await temporaryDirectory());
    const capture = createSourceVersionFromText({
      url: "https://example.org/notice", title: "Public notice", kind: "research",
    }, "A sufficiently long public source text for a deterministic snapshot test.");
    expect(await store.save(capture)).toEqual({ created: true });
    expect(await store.save(capture)).toEqual({ created: false });
    expect(await store.get(capture.version.id)).toMatchObject({
      version: { id: capture.version.id, content: capture.version.content },
      contentHash: capture.contentHash,
    });
  });

  test("rejects corrupted stored snapshots and invalid ids", async () => {
    const directory = await temporaryDirectory();
    const store = new FileSourceStore(directory);
    const capture = createSourceVersionFromText({
      url: "https://example.org/notice", title: "Public notice", kind: "research",
    }, "A sufficiently long public source text for a deterministic snapshot test.");
    await store.save(capture);
    const path = join(directory, capture.version.id + ".json");
    const stored = JSON.parse(await readFile(path, "utf8"));
    stored.version.content = "tampered";
    await writeFile(path, JSON.stringify(stored));
    await expect(store.get(capture.version.id)).rejects.toThrow("integrity");
    await expect(store.get("../bad")).rejects.toThrow("Invalid source version id");
  });

  test("refuses to persist an invalid capture", async () => {
    const store = new FileSourceStore(await temporaryDirectory());
    const capture = createSourceVersionFromText({
      url: "https://example.org/notice", title: "Public notice", kind: "research",
    }, "A sufficiently long public source text for a deterministic snapshot test.");
    await expect(store.save({ ...capture, contentHash: "wrong" })).rejects.toThrow("integrity");
  });
});

test("concurrent writes publish a complete snapshot only once", async () => {
  const store = new FileSourceStore(await temporaryDirectory());
  const capture = createSourceVersionFromText({
    url: "https://example.org/concurrent", title: "Concurrent notice", kind: "research",
  }, "One immutable version for concurrent writers.");
  const writes = await Promise.all(Array.from({ length: 8 }, () => store.save(capture)));
  expect(writes.filter(result => result.created)).toHaveLength(1);
  expect((await store.list()).map(c => c.version.id)).toEqual([capture.version.id]);
  expect((await store.get(capture.version.id))?.version.content).toBe(capture.version.content);
});
