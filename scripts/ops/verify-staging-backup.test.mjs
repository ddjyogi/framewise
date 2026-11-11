import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, appendFile, rm, symlink, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyStagingBackup } from "./verify-staging-backup.mjs";

const backupName = "framewise-stage-20261108-230907.dump";
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "framewise-stage-verification-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  const folder = join(root, "backups", "staging");
  await mkdir(folder, { recursive: true });
  const file = join(folder, backupName);
  const body = Buffer.alloc(512, 73);
  await writeFile(file, body);
  await writeFile(`${file}.sha256`, `${createHash("sha256").update(body).digest("hex")}\n`);
  return { root, folder, file };
}

test("M4.9 verifies a staging backup and its SHA-256 without changing the data", async (t) => {
  const { folder, file } = await fixture(t);
  assert.deepEqual(await verifyStagingBackup(file, folder), { verified: true, bytes: 512 });
  assert.deepEqual(await verifyStagingBackup(file, folder), { verified: true, bytes: 512 });
});

test("M4.9 refuses an archive that changed after its checksum was recorded", async (t) => {
  const { folder, file } = await fixture(t);
  await appendFile(file, "tampered");
  await assert.rejects(verifyStagingBackup(file, folder), /SHA-256 integrity verification failed/);
});

test("M4.9 refuses missing, malformed or multi-line checksum sidecars", async (t) => {
  const { folder, file } = await fixture(t);
  await writeFile(`${file}.sha256`, "not-a-digest\n");
  await assert.rejects(verifyStagingBackup(file, folder), /not exactly one digest/);
  await writeFile(`${file}.sha256`, `${"a".repeat(64)}\n${"b".repeat(64)}\n`);
  await assert.rejects(verifyStagingBackup(file, folder), /not exactly one digest/);
  await rm(`${file}.sha256`);
  await assert.rejects(verifyStagingBackup(file, folder), /ENOENT/);
});

test("M4.9 rejects archives outside the isolated staging directory", async (t) => {
  const { root, folder, file } = await fixture(t);
  await assert.rejects(verifyStagingBackup(join(root, backupName), folder), /isolated staging backup directory/);
  await assert.rejects(verifyStagingBackup(join(folder, "..", backupName), folder), /isolated staging backup directory/);
  await assert.rejects(verifyStagingBackup(join(folder, "some-other-backup.dump"), folder), /correctly named/);
  assert.ok(file);
});

test("M4.9 refuses truncated backups", async (t) => {
  const { folder, file } = await fixture(t);
  const tiny = Buffer.from("small");
  await writeFile(file, tiny);
  await writeFile(`${file}.sha256`, createHash("sha256").update(tiny).digest("hex"));
  await assert.rejects(verifyStagingBackup(file, folder), /non-empty regular file/);
});

test("M4.9 rejects symlinked backup files", async (t) => {
  const { folder, file } = await fixture(t);
  const original = join(folder, "original.data");
  await writeFile(original, Buffer.alloc(512, 73));
  await rm(file);
  try {
    await symlink(original, file, "file");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) { t.skip("Host does not permit file symlinks"); return; }
    throw error;
  }
  await assert.rejects(verifyStagingBackup(file, folder), /regular file/);
});


test("M4.9 staging backup command verifies the archive before it reports success", async () => {
  const source = await readFile(new URL("./backup-staging.ps1", import.meta.url), "utf8");
  const hashIndex = source.indexOf('Set-Content -LiteralPath "$path.sha256"');
  const checkIndex = source.indexOf('node scripts/ops/verify-staging-backup.mjs $path');
  const confirmationIndex = source.indexOf('Write-Host "STAGING backup created:');
  assert.ok(hashIndex >= 0 && hashIndex < checkIndex && checkIndex < confirmationIndex);
  assert.match(source, /if \(\$LASTEXITCODE -ne 0\) \{ throw "Backup SHA-256 verification failed/);
});
