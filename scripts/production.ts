// Lanceur des commandes de production : `pnpm db:deploy:prod`,
// `pnpm db:status:prod`, `pnpm db:seed:prod`, `pnpm storage:setup:prod`,
// toujours suivies de `--confirm-production`.
//
// Variables lues dans `.env.production` seulement (jamais `.env`) ; les règles
// sont dans `lib/production-target.ts`. Aucune URL ni aucun mot de passe n'est
// affiché : la sortie de la commande est masquée.
//
// Lancement : node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//   --import ./scripts/ts-resolve-hook.mjs scripts/production.ts <commande> [--confirm-production]

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";

import { runProductionCommand } from "../lib/production-target";

const require = createRequire(import.meta.url);
const prismaCli = join(dirname(require.resolve("prisma/package.json")), "build", "index.js");

process.exitCode = await runProductionCommand(process.argv.slice(2), {
  fileExists: (path) => existsSync(path),
  loadEnvFile: (path) => parseEnv(readFileSync(path, "utf8")),
  inheritedEnv: process.env,
  prismaCli,
  spawnNode: (args, env, onStdout, onStderr) =>
    new Promise((resolve) => {
      const child: ChildProcess = spawn(process.execPath, args, {
        env: env as NodeJS.ProcessEnv,
        stdio: ["inherit", "pipe", "pipe"],
      });
      child.stdout?.setEncoding("utf8").on("data", onStdout);
      child.stderr?.setEncoding("utf8").on("data", onStderr);
      child.on("error", () => {
        onStderr("Impossible de lancer la commande.\n");
        resolve(1);
      });
      child.on("close", (code: number | null) => resolve(code ?? 1));
    }),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
