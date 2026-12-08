/**
 * The reader and the schema check of the models file.
 *
 * The models file is one YAML file that names the model of each task role. A tool asks for a
 * role and gets the model, the context length and the host. Every failure is a
 * {@link ModelsFileError} that names the path of the file and the reason. No function in this
 * module holds a model name. The only default path is the file that ships with the package.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { isAlias, isMap, isNode, parseAllDocuments, visit } from "yaml";

/** The environment variable that holds the path of the models file. A blank value counts as absent. */
export const MODELS_FILE_ENV = "EPISODIC_MEMORY_MODELS_FILE";

/** The version of the file format that this module reads. */
export const SCHEMA_VERSION = 1;

/** The providers that a host can have. Only an `ollama` host has a URL and a context length. */
export const PROVIDERS = ["ollama", "anthropic", "openai", "google"] as const;
/** One of {@link PROVIDERS}. */
export type Provider = (typeof PROVIDERS)[number];

/** The largest context length that the check accepts. */
export const MAX_NUM_CTX = 2147483647;

/** The form of a role name and of a host name: lower-case letters, digits and hyphens. */
const NAME = /^[a-z][a-z0-9-]*$/;

/** One model server or one model service. */
export interface Host {
  provider: Provider;
  /** The base URL. An `ollama` host must have one. */
  url?: string;
  /**
   * The GPU of an `ollama` host. `shared` (the default): the fleet GPU, so the model work waits
   * while another agent holds the GPU reservation. `own`: a GPU that no other agent reserves, so
   * the reservation does not apply.
   */
  gpu?: GpuKind;
  /** The time limit of one request to the host, in milliseconds. */
  timeout_ms?: number;
}

/** The GPU kinds of a host. */
export const GPU_KINDS = ["shared", "own"] as const;
/** One of {@link GPU_KINDS}. */
export type GpuKind = (typeof GPU_KINDS)[number];

/** The model of one task role. */
export interface Role {
  model: string;
  /** The name of an entry of `hosts`. */
  host: string;
  /** The context length in tokens. A role of an `ollama` host must have one. */
  num_ctx?: number;
}

/** The checked content of a models file. */
export interface ModelsFile {
  /** The path that the content came from. Error texts name it. */
  path: string;
  schema: number;
  hosts: Record<string, Host>;
  roles: Record<string, Role>;
}

/** A role with its host, ready for a request. */
export interface ResolvedRole {
  role: string;
  model: string;
  num_ctx?: number;
  host: Host & { name: string };
}

/** Values that the environment variables of a tool give for one role. A blank value counts as absent. */
export interface RoleOverride {
  model?: string | undefined;
  num_ctx?: string | undefined;
}

/** The one error of this module. `path` is the models file and `reason` says what is wrong. */
export class ModelsFileError extends Error {
  readonly path: string;
  readonly reason: string;

  constructor(path: string, reason: string) {
    super(`models file ${path}: ${reason}`);
    this.name = "ModelsFileError";
    this.path = path;
    this.reason = reason;
  }
}

/**
 * The models file that ships with the package: `models.yaml` in the package root.
 * The module sits in `src/` or in `dist/`, one folder below the root, in both cases.
 */
export function shippedModelsPath(): string {
  return fileURLToPath(new URL("../models.yaml", import.meta.url));
}

/** The path of the models file: {@link MODELS_FILE_ENV}, else the shipped file. A blank value counts as absent. */
export function resolveModelsPath(env: NodeJS.ProcessEnv = process.env): string {
  return env[MODELS_FILE_ENV]?.trim() || shippedModelsPath();
}

/**
 * Read and check the models file at `path`.
 *
 * @throws ModelsFileError when the file cannot be read or fails the check.
 */
export function readModelsFile(path: string): ModelsFile {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    throw new ModelsFileError(path, `cannot read the file (${errorCode(err)})`);
  }
  return parseModelsFile(text, path);
}

/**
 * Check the text of a models file and return its content.
 *
 * The check accepts plain mappings, text and whole numbers only. It refuses an anchor, an
 * alias, a tag and a second document, so that two YAML parsers cannot read one file in two
 * ways.
 *
 * @param path The path that error texts name. The function does not read it.
 * @throws ModelsFileError on the first rule that the text breaks.
 */
export function parseModelsFile(text: string, path: string): ModelsFile {
  const fail = (reason: string): never => {
    throw new ModelsFileError(path, reason);
  };

  const docs = parseAllDocuments(text, { uniqueKeys: true, version: "1.2" });
  if (docs.length > 1) fail("the file must hold one document");
  const doc = docs[0];
  if (!doc) return fail("the top level must be a mapping");
  const first = doc.errors[0];
  if (first) fail(`not valid YAML (${first.message.split("\n")[0]})`);

  visit(doc, {
    Alias: () => fail("an alias is not allowed"),
    Node: (_key, node) => {
      if (isNode(node) && !isAlias(node)) {
        if (node.anchor !== undefined) fail("an anchor is not allowed");
        if (node.tag !== undefined) fail(`a tag is not allowed (${node.tag})`);
      }
    },
  });
  if (!isMap(doc.contents)) fail("the top level must be a mapping");

  const top = asMapping(doc.toJS(), "the top level", fail);
  onlyKeys(top, ["schema", "hosts", "roles"], "the top level", fail);
  if (top["schema"] !== SCHEMA_VERSION) {
    fail(`schema must be ${SCHEMA_VERSION}, and the file has ${JSON.stringify(top["schema"])}`);
  }

  const hosts: Record<string, Host> = {};
  for (const [name, raw] of Object.entries(asMapping(top["hosts"], "hosts", fail))) {
    const where = `host "${name}"`;
    if (!NAME.test(name)) fail(`${where}: a name has lower-case letters, digits and hyphens only`);
    const h = asMapping(raw, where, fail);
    onlyKeys(h, ["provider", "url", "gpu", "timeout_ms"], where, fail);
    const provider = h["provider"];
    if (typeof provider !== "string" || !(PROVIDERS as readonly string[]).includes(provider)) {
      fail(`${where}: provider must be one of ${PROVIDERS.join(", ")}`);
    }
    const host: Host = { provider: provider as Provider };
    if (h["url"] !== undefined || provider === "ollama") {
      if (!isHttpUrl(h["url"])) fail(`${where}: url must be an http or https URL`);
      host.url = h["url"] as string;
    }
    if (h["gpu"] !== undefined) {
      if (!(GPU_KINDS as readonly unknown[]).includes(h["gpu"])) fail(`${where}: gpu must be one of ${GPU_KINDS.join(", ")}`);
      host.gpu = h["gpu"] as GpuKind;
    }
    if (h["timeout_ms"] !== undefined) {
      if (!isNumCtx(h["timeout_ms"])) fail(`${where}: timeout_ms must be a whole number from 1 to ${MAX_NUM_CTX}`);
      host.timeout_ms = h["timeout_ms"] as number;
    }
    hosts[name] = host;
  }

  const roles: Record<string, Role> = {};
  for (const [name, raw] of Object.entries(asMapping(top["roles"], "roles", fail))) {
    const where = `role "${name}"`;
    if (!NAME.test(name)) fail(`${where}: a name has lower-case letters, digits and hyphens only`);
    const r = asMapping(raw, where, fail);
    onlyKeys(r, ["model", "num_ctx", "host"], where, fail);
    const model = r["model"];
    if (typeof model !== "string" || model.trim() === "") fail(`${where}: model must be text that is not blank`);
    const hostName = r["host"];
    if (typeof hostName !== "string") fail(`${where}: host must be the name of a host`);
    const host = own(hosts, hostName as string);
    if (!host) return fail(`${where}: host "${String(hostName)}" is not in hosts`);
    const role: Role = { model: (model as string).trim(), host: hostName as string };
    if (r["num_ctx"] !== undefined || host.provider === "ollama") {
      if (!isNumCtx(r["num_ctx"])) fail(`${where}: num_ctx must be a whole number from 1 to ${MAX_NUM_CTX}`);
      role.num_ctx = r["num_ctx"] as number;
    }
    roles[name] = role;
  }

  return { path, schema: SCHEMA_VERSION, hosts, roles };
}

/**
 * The model, the context length and the host of one role.
 *
 * `override` holds the values of the environment variables of the tool. A value that is not
 * blank replaces the value of the file. This is the precedence of every consumer: the variable
 * of the tool, then the file, then an error.
 *
 * @throws ModelsFileError when the file does not hold the role, or when the override of the
 * context length is not a valid number. The error names the roles that the file holds.
 */
export function resolveRole(file: ModelsFile, role: string, override: RoleOverride = {}): ResolvedRole {
  const entry = own(file.roles, role);
  if (!entry) {
    const held = Object.keys(file.roles).sort().join(", ") || "none";
    throw new ModelsFileError(file.path, `role "${role}" is not in the file. The file holds: ${held}`);
  }
  const host = own(file.hosts, entry.host);
  if (!host) throw new ModelsFileError(file.path, `role "${role}": host "${entry.host}" is not in hosts`);

  const out: ResolvedRole = { role, model: entry.model, host: { name: entry.host, ...host } };
  if (entry.num_ctx !== undefined) out.num_ctx = entry.num_ctx;

  const model = override.model?.trim();
  if (model) out.model = model;
  const ctx = override.num_ctx?.trim();
  if (ctx) {
    const n = /^[0-9]{1,10}$/.test(ctx) ? Number(ctx) : NaN;
    if (!isNumCtx(n)) {
      throw new ModelsFileError(file.path, `role "${role}": the override of num_ctx ("${ctx}") is not a whole number from 1 to ${MAX_NUM_CTX}`);
    }
    out.num_ctx = n;
  }
  return out;
}

/** True for a whole number from 1 to {@link MAX_NUM_CTX}. Text and booleans are refused. */
function isNumCtx(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_NUM_CTX;
}

/**
 * The entry of `map` with the key `key`, or `undefined`. A plain object also answers for
 * inherited names such as `constructor` and `toString`. This lookup reads own keys only.
 */
function own<T>(map: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(map, key) ? map[key] : undefined;
}

/** True for text that parses as a URL with the scheme `http` or `https`. */
function isHttpUrl(v: unknown): boolean {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname !== "";
  } catch {
    return false;
  }
}

/** `v` as a plain mapping, or fail with the name of the place. */
function asMapping(v: unknown, where: string, fail: (reason: string) => never): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return fail(`${where} must be a mapping`);
  return v as Record<string, unknown>;
}

/** Fail on the first key of `m` that `allowed` does not list. */
function onlyKeys(m: Record<string, unknown>, allowed: string[], where: string, fail: (reason: string) => never): void {
  for (const key of Object.keys(m)) {
    if (!allowed.includes(key)) fail(`${where}: unknown key "${key}"`);
  }
}

/** The code of a file system error, or its text when it has no code. */
function errorCode(err: unknown): string {
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  return typeof code === "string" ? code : String(err);
}
