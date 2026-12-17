import fs from "node:fs";
import path from "node:path";

function resolveRoot() {
  const cwd = process.cwd();
  if (
    fs.existsSync(path.join(cwd, "pipeline.py")) ||
    fs.existsSync(path.join(cwd, "Database", "office.py"))
  ) {
    return cwd;
  }
  return path.resolve(cwd, "..");
}

export const ROOT = resolveRoot();

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function getEnv(name) {
  if (process.env[name] !== undefined && process.env[name] !== "") {
    return process.env[name];
  }
  const dashEnv = parseEnvFile(path.join(ROOT, "dashboard", ".env"));
  if (dashEnv[name] !== undefined && dashEnv[name] !== "") {
    return dashEnv[name];
  }
  const rootEnv = parseEnvFile(path.join(ROOT, ".env"));
  return rootEnv[name] ?? "";
}
