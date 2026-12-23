// Commandes de production (`pnpm db:deploy:prod`, `db:status:prod`,
// `db:seed:prod`, `storage:setup:prod`), lancées par `scripts/production.ts`.
//
// Chaque commande :
// 1. exige `.env.production` (sinon arrêt, rien n'est lancé) ;
// 2. affiche « cible : production » et refuse de tourner sans
//    `--confirm-production` ;
// 3. retire de l'environnement hérité du terminal DATABASE_URL, DIRECT_URL,
//    APP_ENV (et le marqueur PORTFOLIO_TARGET), puis applique les variables de
//    `.env.production` et force APP_ENV=production. Une variable du terminal ne
//    peut donc jamais l'emporter sur le fichier pour la base ;
// 4. lance la commande dans un processus enfant ; `.env` n'est jamais chargé
//    (marqueur PORTFOLIO_TARGET=production, lu par prisma.config.ts) ;
// 5. masque dans la sortie de l'enfant les URL de base (complètes, hôte, mot de
//    passe) et les secrets connus : aucune valeur n'est affichée.
//
// Module pur, sans `server-only` et sans accès direct au système : le fichier,
// le processus enfant et la console sont fournis par l'appelant (doublures
// dans les tests). Contraintes d'exécution directe par Node (E33) : imports
// relatifs sans extension, pas d'`enum` ni de propriétés de paramètre.

import { CONFIRM_PRODUCTION_FLAG, TARGET_VARIABLE } from "./target-guard";

export const PRODUCTION_ENV_FILE = ".env.production";
export const PRODUCTION_ENV_EXAMPLE = ".env.production.example";

/** Variables héritées du terminal retirées avant d'appliquer `.env.production`. */
export const DROPPED_INHERITED_VARIABLES: readonly string[] = [
  "DATABASE_URL",
  "DIRECT_URL",
  "APP_ENV",
  TARGET_VARIABLE,
];

/** Variables dont la valeur entière est masquée dans la sortie. */
const SECRET_VARIABLES: readonly string[] = [
  "SESSION_SECRET",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SMTP_PASS",
  "ADMIN_PASSWORD",
  "GITHUB_TOKEN",
];

/** Variables contenant une URL : valeur, hôte et mot de passe masqués. */
const URL_VARIABLES: readonly string[] = ["DATABASE_URL", "DIRECT_URL", "NEXT_PUBLIC_SUPABASE_URL"];

export const MASK = "[masqué]";

/** Plus court fragment masqué : en dessous, on risquerait de hacher la sortie. */
const MIN_SECRET_LENGTH = 4;

const NODE_SCRIPT_FLAGS = [
  "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
  "--import",
  "./scripts/ts-resolve-hook.mjs",
];

type ProductionCommand = {
  /** Arguments de `node` (le premier est le script lancé). */
  nodeArgs: (prismaCli: string) => string[];
};

export const PRODUCTION_COMMANDS: Record<string, ProductionCommand> = {
  "db:deploy": { nodeArgs: (prisma) => [prisma, "migrate", "deploy"] },
  "db:status": { nodeArgs: (prisma) => [prisma, "migrate", "status"] },
  // Le seed garde son propre garde-fou (E68) : la confirmation lui est transmise.
  "db:seed": { nodeArgs: (prisma) => [prisma, "db", "seed", "--", CONFIRM_PRODUCTION_FLAG] },
  "storage:setup": {
    nodeArgs: () => ["--conditions=react-server", ...NODE_SCRIPT_FLAGS, "scripts/setup-storage.ts"],
  },
};

export type EnvSource = Record<string, string | undefined>;

/**
 * Environnement du processus enfant : celui du terminal sans les variables
 * de base, puis toutes celles de `.env.production`, puis APP_ENV=production.
 */
export function buildProductionEnv(inherited: EnvSource, fromFile: EnvSource): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(inherited)) {
    if (value !== undefined && !DROPPED_INHERITED_VARIABLES.includes(key)) env[key] = value;
  }
  for (const [key, value] of Object.entries(fromFile)) {
    if (value !== undefined) env[key] = value;
  }
  env.APP_ENV = "production";
  env[TARGET_VARIABLE] = "production";
  return env;
}

function urlFragments(value: string): string[] {
  const fragments = [value];
  try {
    const url = new URL(value);
    fragments.push(url.host, url.hostname);
    if (url.password) fragments.push(url.password, decodeURIComponent(url.password));
  } catch {
    // Valeur non analysable : seule la valeur entière est masquée.
  }
  return fragments;
}

/** Fragments à masquer dans la sortie, du plus long au plus court. */
export function collectSecrets(env: EnvSource): string[] {
  const fragments: string[] = [];
  for (const key of URL_VARIABLES) {
    const value = env[key]?.trim();
    if (value) fragments.push(...urlFragments(value));
  }
  for (const key of SECRET_VARIABLES) {
    const value = env[key];
    if (value) fragments.push(value, value.trim());
  }
  return [...new Set(fragments)]
    .filter((fragment) => fragment.length >= MIN_SECRET_LENGTH)
    .sort((a, b) => b.length - a.length);
}

export function redact(text: string, secrets: readonly string[]): string {
  let result = text;
  for (const secret of secrets) result = result.split(secret).join(MASK);
  return result;
}

/**
 * Écriture masquée, ligne par ligne : un secret coupé entre deux morceaux de
 * la sortie est quand même masqué. `end()` vide le reste.
 */
export function createRedactingWriter(secrets: readonly string[], write: (text: string) => void) {
  let pending = "";
  return {
    write(chunk: string) {
      pending += chunk;
      const cut = Math.max(pending.lastIndexOf("\n"), pending.lastIndexOf("\r"));
      if (cut === -1) return;
      write(redact(pending.slice(0, cut + 1), secrets));
      pending = pending.slice(cut + 1);
    },
    end() {
      if (pending !== "") write(redact(pending, secrets));
      pending = "";
    },
  };
}

export type ProductionRunDeps = {
  fileExists: (path: string) => boolean;
  /** Variables de `.env.production` (lues par l'appelant, jamais affichées). */
  loadEnvFile: (path: string) => EnvSource;
  inheritedEnv: EnvSource;
  prismaCli: string;
  /** Lance `node <args>` ; renvoie le code de sortie. */
  spawnNode: (
    args: string[],
    env: Record<string, string>,
    onStdout: (chunk: string) => void,
    onStderr: (chunk: string) => void,
  ) => Promise<number>;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

/** `argv` : nom de la commande puis options. Renvoie le code de sortie. */
export async function runProductionCommand(argv: readonly string[], deps: ProductionRunDeps): Promise<number> {
  const [name, ...options] = argv;
  const command = name === undefined ? undefined : PRODUCTION_COMMANDS[name];
  if (!command) {
    deps.stderr(
      `Commande de production inconnue. Commandes : ${Object.keys(PRODUCTION_COMMANDS).join(", ")}.\n`,
    );
    return 1;
  }

  if (!deps.fileExists(PRODUCTION_ENV_FILE)) {
    deps.stderr(
      `Fichier ${PRODUCTION_ENV_FILE} introuvable : copiez ${PRODUCTION_ENV_EXAMPLE} en ` +
        `${PRODUCTION_ENV_FILE}, puis remplacez chaque valeur factice. Rien n'a été lancé.\n`,
    );
    return 1;
  }

  deps.stdout(`cible : production (variables de ${PRODUCTION_ENV_FILE})\n`);

  const unknown = options.filter((option) => option !== CONFIRM_PRODUCTION_FLAG);
  if (unknown.length > 0) {
    deps.stderr(`Refusé : option non prise en charge (seule ${CONFIRM_PRODUCTION_FLAG} est acceptée). Rien n'a été lancé.\n`);
    return 1;
  }
  if (!options.includes(CONFIRM_PRODUCTION_FLAG)) {
    deps.stderr(
      `Refusé : ajoutez l'option ${CONFIRM_PRODUCTION_FLAG} pour viser la production ` +
        `(pnpm ${name}:prod ${CONFIRM_PRODUCTION_FLAG}). Rien n'a été lancé.\n`,
    );
    return 1;
  }

  const env = buildProductionEnv(deps.inheritedEnv, deps.loadEnvFile(PRODUCTION_ENV_FILE));
  const secrets = collectSecrets(env);
  const out = createRedactingWriter(secrets, deps.stdout);
  const err = createRedactingWriter(secrets, deps.stderr);
  try {
    return await deps.spawnNode(command.nodeArgs(deps.prismaCli), env, out.write, err.write);
  } finally {
    out.end();
    err.end();
  }
}
