#!/usr/bin/env node
// Verify the exact, local staging pg_dump archive BEFORE staging migrations run.
// Reads files only: never connects to PostgreSQL, restores, or modifies a backup.
import { createHash, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const stagingBackupDirectory = path.join(root, "backups", "staging");
const backupName = /^framewise-stage-\d{8}-\d{6}\.dump$/;

export async function verifyStagingBackup(backupPath, directory = stagingBackupDirectory) {
  if (typeof backupPath !== "string" || !backupPath.trim()) throw new Error("A specific backup file is required");
  const allowedDirectory = path.resolve(directory);
  const file = path.resolve(backupPath);
  if (path.dirname(file) !== allowedDirectory || !backupName.test(path.basename(file))) {
    throw new Error("Backup must be a correctly named file in the isolated staging backup directory");
  }
  const checksumFile = `${file}.sha256`;
  const [directoryInfo, backupInfo, checksumInfo] = await Promise.all([
    lstat(allowedDirectory), lstat(file), lstat(checksumFile),
  ]);
  if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) throw new Error("Backup directory must be a regular directory");
  if (!backupInfo.isFile() || backupInfo.isSymbolicLink() || backupInfo.size < 100) {
    throw new Error("Backup must be a non-empty regular file");
  }
  if (!checksumInfo.isFile() || checksumInfo.isSymbolicLink() || checksumInfo.size > 256) {
    throw new Error("SHA-256 sidecar must be a regular, short file");
  }
  const expectedText = (await readFile(checksumFile, "ascii")).trim();
  if (!/^[a-fA-F0-9]{64}$/.test(expectedText)) throw new Error("SHA-256 sidecar is not exactly one digest");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (!timingSafeEqual(hash.digest(), Buffer.from(expectedText, "hex"))) {
    throw new Error("Backup SHA-256 integrity verification failed");
  }
  return { verified: true, bytes: backupInfo.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node scripts/ops/verify-staging-backup.mjs backups/staging/framewise-stage-YYYYMMDD-HHMMSS.dump");
    const result = await verifyStagingBackup(process.argv[2]);
    console.log(`PASS staging backup SHA-256 verified; ${result.bytes} bytes. No database operations performed.`);
  } catch (error) {
    console.error(`FAIL staging backup verification: ${error.message}`);
    process.exitCode = 1;
  }
}
