import { createWriteStream, existsSync } from "fs";
import { mkdir, rm } from "fs/promises";
import { createRequire } from "module";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { ZipArchive } = require("archiver");
const rootDir = join(__dirname, "..");
const distPath = join(rootDir, "dist");
const outputPath = join(rootDir, "claude-blocker.zip");

if (!existsSync(distPath)) {
  console.error("Error: dist/ folder not found. Run pnpm build first.");
  process.exit(1);
}

await mkdir(rootDir, { recursive: true });
await rm(outputPath, { force: true });

const output = createWriteStream(outputPath);
const archive = new ZipArchive({ zlib: { level: 9 } });

const finished = new Promise((resolve, reject) => {
  output.on("close", resolve);
  output.on("error", reject);
  archive.on("error", reject);
});

archive.pipe(output);
archive.directory(distPath, false);
await archive.finalize();
await finished;

console.log(`Created: ${outputPath}`);
