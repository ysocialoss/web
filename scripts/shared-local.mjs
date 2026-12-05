// Toggles web's @ysocialoss/shared dependency between the published release
// and a local build of the shared repo. The shared repo's location comes from
// SHARED_LOCAL_DIR in web/.env (see .env.example), so every dev can point at
// their own checkout:
//
//   pnpm shared:local     depend on the local shared repo's JS build
//   pnpm shared:watch     rebuild it continuously while you edit Kotlin sources
//   pnpm shared:release   back to the published version

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = "@ysocialoss/shared";
const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const flag = process.argv[2];

function readConfiguredDir() {
  if (process.env.SHARED_LOCAL_DIR) return process.env.SHARED_LOCAL_DIR;
  const envFile = path.join(webRoot, ".env");
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
      const match = line.match(/^\s*SHARED_LOCAL_DIR\s*=\s*(.+?)\s*$/);
      if (match && !line.trim().startsWith("#"))
        return match[1].replace(/^["']|["']$/g, "");
    }
  }
  console.error(
    "Set SHARED_LOCAL_DIR in web/.env (see .env.example) to your shared repo checkout.",
  );
  process.exit(1);
}

function sharedDir() {
  const dir = path.resolve(
    webRoot,
    readConfiguredDir().replace(/^~(?=$|\/|\\)/, os.homedir()),
  );
  if (!fs.existsSync(path.join(dir, "sharedLogic", "build.gradle.kts"))) {
    console.error(
      `${dir} does not look like the shared repo (missing sharedLogic/build.gradle.kts).`,
    );
    process.exit(1);
  }
  return dir;
}

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    cwd: webRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...opts,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const dir = sharedDir();
if (flag === "--watch") {
  const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
  run(
    gradlew,
    [":sharedLogic:jsBrowserProductionLibraryDistribution", "--continuous"],
    { cwd: dir },
  );
} else if (flag === "--release") {
  run("pnpm", ["add", `${PACKAGE}@^0.0.1`]);
} else {
  const dist = path.join(
    dir,
    "sharedLogic",
    "build",
    "dist",
    "js",
    "productionLibrary",
  );
  if (!fs.existsSync(path.join(dist, "package.json"))) {
    console.error(
      `No JS build found at ${dist}.\nBuild it once in the shared repo with:\n  ./gradlew :sharedLogic:jsBrowserProductionLibraryDistribution`,
    );
    process.exit(1);
  }
  const spec = path.relative(webRoot, dist);
  run("pnpm", ["add", `${PACKAGE}@link:${spec}`]);
}
