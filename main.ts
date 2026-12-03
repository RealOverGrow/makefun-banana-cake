import { gzipSync } from "node:zlib";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outRoot = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

function listFiles(dir: string, base: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    const full = join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(full, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

function copyTree(srcDir: string, destDir: string): void {
  for (const rel of listFiles(srcDir, "")) {
    const dest = join(destDir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(srcDir, rel), dest);
  }
}

function loadReport(appDir: string): string {
  const files = listFiles(appDir, "").sort();
  const parts = files.map((name) => {
    const bytes = readFileSync(join(appDir, name));
    const gz = gzipSync(bytes, { mtime: 0 });
    return `${name}: ${bytes.length} bytes raw, ${gz.length} bytes gzip`;
  });
  return `App files (${files.length}): ${parts.join("; ")}.`;
}
function main(): void {
  const appSrc = join(here, "app");
  const shotsSrc = join(here, "screenshots");
  const appDest = join(outRoot, "app");
  const shotsDest = join(outRoot, "screenshots");
  mkdirSync(appDest, { recursive: true });
  mkdirSync(shotsDest, { recursive: true });
  copyTree(appSrc, appDest);
  if (existsSync(shotsSrc)) copyTree(shotsSrc, shotsDest);

  const shotsPath = join(here, "shots.json");
  const shots = JSON.parse(readFileSync(shotsPath, "utf8")) as { name: string }[];
  const images = shots.map((shot) => {
    const file = join(shotsSrc, shot.name);
    const bytes = readFileSync(file);
    return { base64: bytes.toString("base64") };
  });

  const text = loadReport(appDest);
  const dossier = {
    schema: "makefun/dossier/v1",
    cover: 0,
    images,
    text,
  };
  writeFileSync(join(outRoot, "dossier.json"), JSON.stringify(dossier), "utf8");
  console.log(`Wrote ${join(outRoot, "dossier.json")} — ${images.length} images. ${text}`);
}

main();
