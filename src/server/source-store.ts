import { mkdir, readFile, writeFile, readdir, link, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { Capture } from "../acquisition";
import { verifiesCapture } from "../acquisition";

export interface SourceStore {
  save(capture: Capture): Promise<{ created: boolean }>;
  get(versionId: string): Promise<Capture | null>;
}

/** Local-development store for immutable public-source snapshots.
 * Not multi-user storage or an authorization boundary; keep the directory private.
 */
export class FileSourceStore implements SourceStore {
  constructor(private readonly directory = "data/captures/selected") {}

  private filePath(versionId: string): string {
    if (!/^[a-f0-9]{64}$/u.test(versionId)) throw new Error("Invalid source version id");
    return join(this.directory, versionId + ".json");
  }

  async list(): Promise<Capture[]> {
    let names: string[];
    try { names = await readdir(this.directory); }
    catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
      throw error;
    }
    const captures = await Promise.all(names.filter(name => /^[a-f0-9]{64}\.json$/u.test(name))
      .sort().map(name => this.get(name.slice(0, -5))));
    return captures.filter((capture): capture is Capture => capture !== null);
  }

  async save(capture: Capture): Promise<{ created: boolean }> {
    if (!verifiesCapture(capture)) throw new Error("Source snapshot integrity check failed");
    const path = this.filePath(capture.version.id);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const temporary = path + "." + randomUUID() + ".tmp";
    try {
      await writeFile(temporary, JSON.stringify(capture), { encoding: "utf8", flag: "wx", mode: 0o600 });
      await link(temporary, path);
      return { created: true };
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "EEXIST") throw error;
      const existing = await this.get(capture.version.id);
      if (!existing || existing.contentHash !== capture.contentHash) {
        throw new Error("Existing source snapshot failed integrity check");
      }
      return { created: false };
    } finally {
      await unlink(temporary).catch(() => {});
    }
  }

  async get(versionId: string): Promise<Capture | null> {
    const path = this.filePath(versionId);
    try {
      const capture = JSON.parse(await readFile(path, "utf8")) as Capture;
      if (!verifiesCapture(capture) || capture.version.id !== versionId) throw new Error("Stored source snapshot failed integrity check");
      return capture;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  }
}
