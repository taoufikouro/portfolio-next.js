import { describe, expect, it } from "vitest";

import {
  CONFIRM_PRODUCTION_FLAG,
  localEnvFileToLoad,
  prismaTargetRefusal,
  productionTargetRefusal,
  TARGET_VARIABLE,
} from "./target-guard";

const LOCAL = "postgresql://utilisateur:motdepasse@localhost:5432/portfolio";
const REMOTE = "postgresql://utilisateur:motdepasse@base.exemple.invalid:5432/postgres";

describe("garde-fou production des scripts (E68)", () => {
  it("laisse passer la base locale en développement", () => {
    expect(productionTargetRefusal({ appEnv: "development", databaseUrl: LOCAL, confirmProduction: false })).toBeNull();
  });

  it("refuse APP_ENV=production sans l'option, même sur une base locale", () => {
    const refusal = productionTargetRefusal({ appEnv: "production", databaseUrl: LOCAL, confirmProduction: false });
    expect(refusal).toContain(CONFIRM_PRODUCTION_FLAG);
  });

  it("refuse une base distante sans l'option, quel que soit APP_ENV", () => {
    for (const appEnv of ["development", "test", undefined]) {
      expect(productionTargetRefusal({ appEnv, databaseUrl: REMOTE, confirmProduction: false })).toContain(
        CONFIRM_PRODUCTION_FLAG,
      );
    }
    expect(productionTargetRefusal({ appEnv: "development", databaseUrl: "", confirmProduction: false })).not.toBeNull();
  });

  it("accepte la production avec l'option explicite", () => {
    expect(productionTargetRefusal({ appEnv: "production", databaseUrl: REMOTE, confirmProduction: true })).toBeNull();
  });

  it("n'affiche jamais l'URL ni le mot de passe", () => {
    const refusal = productionTargetRefusal({ appEnv: "development", databaseUrl: REMOTE, confirmProduction: false }) ?? "";
    expect(refusal).not.toContain("exemple.invalid");
    expect(refusal).not.toContain("motdepasse");
  });
});

describe("garde-fou de la CLI Prisma (prisma.config.ts)", () => {
  it("charge .env en local, jamais sous une commande de production", () => {
    expect(localEnvFileToLoad({})).toBe(".env");
    expect(localEnvFileToLoad({ APP_ENV: "production" })).toBe(".env");
    expect(localEnvFileToLoad({ [TARGET_VARIABLE]: "production" })).toBeNull();
  });

  it("laisse passer une base locale ou absente", () => {
    expect(prismaTargetRefusal({ appEnv: "development", directUrl: LOCAL })).toBeNull();
    expect(prismaTargetRefusal({ appEnv: undefined, directUrl: undefined })).toBeNull();
  });

  it("refuse une base distante tant que APP_ENV ne vaut pas production", () => {
    for (const appEnv of ["development", "test", undefined]) {
      expect(prismaTargetRefusal({ appEnv, directUrl: REMOTE })).toContain("DIRECT_URL");
    }
  });

  it("accepte une base distante avec APP_ENV=production", () => {
    expect(prismaTargetRefusal({ appEnv: "production", directUrl: REMOTE })).toBeNull();
  });

  it("n'affiche jamais l'URL ni le mot de passe", () => {
    const refusal = prismaTargetRefusal({ appEnv: "development", directUrl: REMOTE }) ?? "";
    expect(refusal).not.toContain("exemple.invalid");
    expect(refusal).not.toContain("motdepasse");
  });
});
