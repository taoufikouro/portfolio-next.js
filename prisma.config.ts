// Configuration de la CLI Prisma 7 (migrations, generate, studio).
//
// Prisma 7 ne lit plus `.env` tout seul : on le charge ici avec l'API native
// de Node. Les variables déjà définies dans l'environnement (Vercel, CI) ne
// sont pas écrasées, et l'absence de `.env` n'est pas une erreur.
//
// Exception : sous une commande de production (`pnpm db:deploy:prod`…,
// `scripts/production.ts`), les variables viennent déjà de `.env.production`
// et `.env` n'est pas chargé du tout (aucune variable locale ne s'y mêle).
//
// Garde-fou : hors production, la CLI refuse toute base qui n'est pas locale,
// pour qu'une migration ou un reset ne puisse jamais viser Supabase par erreur
// (`prismaTargetRefusal`, `lib/target-guard.ts`).

import { defineConfig } from "prisma/config";

import { localEnvFileToLoad, prismaTargetRefusal } from "./lib/target-guard";

const envFile = localEnvFileToLoad(process.env);
if (envFile) {
  try {
    process.loadEnvFile(envFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

// Migrations : connexion directe (en production, DATABASE_URL passe par le pooler).
const directUrl = process.env.DIRECT_URL?.trim() || undefined;

const refusal = prismaTargetRefusal({ appEnv: process.env.APP_ENV, directUrl });
if (refusal) throw new Error(refusal);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // `pnpm db:seed` (`prisma db seed`). Node 24 exécute le TypeScript sans
    // transpileur ; le hook résout les imports sans extension du client généré
    // (`generated/prisma/`) et de `lib/` (E33). Les variables chargées ci-dessus
    // (`.env`, ou `.env.production` sous `pnpm db:seed:prod`) sont transmises
    // au processus du seed.
    seed:
      "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON " +
      "--import ./scripts/ts-resolve-hook.mjs prisma/seed.ts",
  },
  datasource: {
    url: directUrl,
  },
});
