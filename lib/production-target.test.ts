import { describe, expect, it, vi } from "vitest";

import {
  buildProductionEnv,
  collectSecrets,
  createRedactingWriter,
  MASK,
  PRODUCTION_ENV_EXAMPLE,
  PRODUCTION_ENV_FILE,
  runProductionCommand,
  type EnvSource,
  type ProductionRunDeps,
} from "./production-target";
import { CONFIRM_PRODUCTION_FLAG, TARGET_VARIABLE } from "./target-guard";

// Valeurs factices uniquement (aucun fichier lu, aucun processus lancé).
const PROD_PASSWORD = "mdp-prod-factice";
const PROD_HOST = "pooler.prod.exemple.invalid";
const PROD_DB = `postgresql://utilisateur:${PROD_PASSWORD}@${PROD_HOST}:6543/postgres`;
const PROD_DIRECT = `postgresql://utilisateur:${PROD_PASSWORD}@direct.prod.exemple.invalid:5432/postgres`;
const TERMINAL_DB = "postgresql://local:terminal@localhost:5432/portfolio";

type Call = { args: string[]; env: Record<string, string> };

function harness(options: { fileExists?: boolean; file?: EnvSource; inherited?: EnvSource; childOutput?: string[] } = {}) {
  const calls: Call[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const loadEnvFile = vi.fn(() => options.file ?? { DATABASE_URL: PROD_DB, DIRECT_URL: PROD_DIRECT });
  const deps: ProductionRunDeps = {
    fileExists: (path) => path === PRODUCTION_ENV_FILE && (options.fileExists ?? true),
    loadEnvFile,
    inheritedEnv: options.inherited ?? { PATH: "/usr/bin" },
    prismaCli: "/chemin/prisma/build/index.js",
    spawnNode: async (args, env, onStdout) => {
      calls.push({ args, env });
      for (const chunk of options.childOutput ?? []) onStdout(chunk);
      return 0;
    },
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
  };
  return { deps, calls, loadEnvFile, out: () => out.join(""), err: () => err.join("") };
}

describe("commandes de production : fichier et confirmation", () => {
  it("s'arrête si .env.production est absent, sans rien lancer", async () => {
    const h = harness({ fileExists: false });
    const code = await runProductionCommand(["db:deploy", CONFIRM_PRODUCTION_FLAG], h.deps);
    expect(code).toBe(1);
    expect(h.err()).toContain(`${PRODUCTION_ENV_FILE} introuvable`);
    expect(h.err()).toContain(PRODUCTION_ENV_EXAMPLE);
    expect(h.calls).toHaveLength(0);
    expect(h.loadEnvFile).not.toHaveBeenCalled();
  });

  it("affiche la cible et refuse sans --confirm-production", async () => {
    for (const name of ["db:deploy", "db:status", "db:seed", "storage:setup"]) {
      const h = harness();
      const code = await runProductionCommand([name], h.deps);
      expect(code).toBe(1);
      expect(h.out()).toContain("cible : production");
      expect(h.err()).toContain(CONFIRM_PRODUCTION_FLAG);
      expect(h.calls).toHaveLength(0);
      expect(h.loadEnvFile).not.toHaveBeenCalled();
    }
  });

  it("refuse une option inconnue et une commande inconnue", async () => {
    const h = harness();
    expect(await runProductionCommand(["db:deploy", CONFIRM_PRODUCTION_FLAG, "--force"], h.deps)).toBe(1);
    expect(await runProductionCommand(["db:reset", CONFIRM_PRODUCTION_FLAG], h.deps)).toBe(1);
    expect(await runProductionCommand([], h.deps)).toBe(1);
    expect(h.calls).toHaveLength(0);
  });

  it("lance la commande prévue avec la confirmation", async () => {
    const h = harness();
    expect(await runProductionCommand(["db:deploy", CONFIRM_PRODUCTION_FLAG], h.deps)).toBe(0);
    expect(await runProductionCommand(["db:seed", CONFIRM_PRODUCTION_FLAG], h.deps)).toBe(0);
    expect(await runProductionCommand(["storage:setup", CONFIRM_PRODUCTION_FLAG], h.deps)).toBe(0);
    expect(h.calls[0].args).toEqual(["/chemin/prisma/build/index.js", "migrate", "deploy"]);
    // Le seed reçoit la confirmation pour son propre garde-fou (E68).
    expect(h.calls[1].args).toEqual(["/chemin/prisma/build/index.js", "db", "seed", "--", CONFIRM_PRODUCTION_FLAG]);
    expect(h.calls[2].args.at(-1)).toBe("scripts/setup-storage.ts");
    expect(h.calls[2].args).not.toContain("--env-file=.env");
  });

  it("renvoie le code de sortie de la commande", async () => {
    const h = harness();
    h.deps.spawnNode = async () => 3;
    expect(await runProductionCommand(["db:status", CONFIRM_PRODUCTION_FLAG], h.deps)).toBe(3);
  });
});

describe("commandes de production : variables", () => {
  it("retire DATABASE_URL, DIRECT_URL et APP_ENV hérités du terminal", async () => {
    const h = harness({
      inherited: {
        PATH: "/usr/bin",
        DATABASE_URL: TERMINAL_DB,
        DIRECT_URL: TERMINAL_DB,
        APP_ENV: "development",
        [TARGET_VARIABLE]: "autre",
      },
      // Le fichier ne définit que DATABASE_URL : DIRECT_URL ne doit pas revenir du terminal.
      file: { DATABASE_URL: PROD_DB, APP_ENV: "development" },
    });
    await runProductionCommand(["db:deploy", CONFIRM_PRODUCTION_FLAG], h.deps);
    const env = h.calls[0].env;
    expect(env.DATABASE_URL).toBe(PROD_DB);
    expect(env).not.toHaveProperty("DIRECT_URL");
    expect(env.APP_ENV).toBe("production");
    expect(env[TARGET_VARIABLE]).toBe("production");
    expect(env.PATH).toBe("/usr/bin");
  });

  it("le fichier l'emporte sur toute variable du terminal", () => {
    const env = buildProductionEnv(
      { ADMIN_EMAIL: "terminal@example.com", HOME: "/home/test", VIDE: undefined },
      { ADMIN_EMAIL: "fichier@example.com" },
    );
    expect(env.ADMIN_EMAIL).toBe("fichier@example.com");
    expect(env.HOME).toBe("/home/test");
    expect(env).not.toHaveProperty("VIDE");
  });
});

describe("commandes de production : aucune valeur affichée", () => {
  it("masque l'URL, l'hôte et le mot de passe dans la sortie de la commande", async () => {
    const h = harness({
      childOutput: [
        `Datasource "db": PostgreSQL database "postgres" at "${PROD_HOST}:6543"\n`,
        `Erreur : ${PROD_DB.slice(0, 20)}`,
        `${PROD_DB.slice(20)}\nmot de passe ${PROD_PASSWORD.slice(0, 5)}`,
        `${PROD_PASSWORD.slice(5)} fin`,
      ],
    });
    await runProductionCommand(["db:deploy", CONFIRM_PRODUCTION_FLAG], h.deps);
    const output = h.out() + h.err();
    expect(output).toContain("cible : production");
    expect(output).toContain(MASK);
    expect(output).not.toContain(PROD_HOST);
    expect(output).not.toContain(PROD_PASSWORD);
    expect(output).not.toContain("direct.prod.exemple.invalid");
    expect(h.out()).toContain(" fin");
  });

  it("masque aussi les secrets connus (clé Supabase, mot de passe administrateur)", () => {
    const secrets = collectSecrets({ SUPABASE_SERVICE_ROLE_KEY: "cle-secrete-factice", ADMIN_PASSWORD: "admin-factice-12" });
    expect(secrets).toContain("admin-factice-12");
    const written: string[] = [];
    const writer = createRedactingWriter(secrets, (text) => written.push(text));
    writer.write("clé : cle-secr");
    writer.write("ete-factice\n");
    writer.end();
    expect(written.join("")).toBe(`clé : ${MASK}\n`);
  });

  it("les messages de refus ne citent aucune valeur", async () => {
    const h = harness({ inherited: { DATABASE_URL: TERMINAL_DB } });
    await runProductionCommand(["db:seed"], h.deps);
    expect(h.out() + h.err()).not.toContain("terminal@");
    expect(h.out() + h.err()).not.toContain("localhost");
  });
});
