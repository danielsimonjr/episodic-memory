/**
 * The model roles of episodic-memory, resolved from the models file.
 *
 * Each role gets its value from the environment variable of the tool first, then from the models
 * file (`models.yaml`), then fails with an error that names the role and the path. A blank
 * variable counts as absent. No module holds a model name or a model-server address.
 *
 * A process reads the file one time for each path. A sync run, a backfill and a learn run are
 * passes, so an edit of the file cannot change the model between two items of one pass.
 * `resetModelsCache` ends the pass for a test.
 */
import { validateApiBaseUrl } from './api-endpoint.js';
import {
  MAX_NUM_CTX,
  ModelsFileError,
  readModelsFile,
  resolveModelsPath,
  resolveRole,
  type ModelsFile,
  type ResolvedRole,
} from './models-file.js';

/** The ollama role: summaries, the digest, the topic documents and the learn calls of the ollama backend. */
export const ROLE_SUMMARIZE = 'summarize';
/** The hosted role of the first attempt of the Claude backend. */
export const ROLE_SUMMARIZE_API = 'summarize-api';
/** The hosted role of the retry of the Claude backend. */
export const ROLE_SUMMARIZE_API_FALLBACK = 'summarize-api-fallback';
/** The hosted role of the learn calls of the Claude backend. */
export const ROLE_LEARN_API = 'learn-api';
/** The hosted role of the Codex model of the manual Codex end-to-end script. */
export const ROLE_CODEX_E2E = 'codex-e2e';

/** The context length of the summarize role. A blank value counts as absent. */
export const OLLAMA_NUM_CTX_ENV = 'EPISODIC_MEMORY_OLLAMA_NUM_CTX';

/**
 * The install has not opted in to a model: neither `EPISODIC_MEMORY_SUMMARIZER_BACKEND` nor
 * `EPISODIC_MEMORY_OLLAMA_MODEL` is set. The shipped models file is an example, so the code does not
 * load a model from it for an install that did not ask for one. The error defers the work and counts no attempt.
 */
export class SummarizerNotConfiguredError extends Error {
  /** The one-line reason for the logs and the sync report. */
  readonly detail: string;

  constructor() {
    const detail =
      'no model is configured: set EPISODIC_MEMORY_SUMMARIZER_BACKEND (ollama, claude or off) or EPISODIC_MEMORY_OLLAMA_MODEL; the work stays queued';
    super(detail);
    this.name = 'SummarizerNotConfiguredError';
    this.detail = detail;
  }
}

/** The variables that one function reads. `process.env` has this shape. */
type Env = Record<string, string | undefined>;

let cache: { path: string; file: ModelsFile } | null = null;

/** Forget the models file that the process read. The next call reads the file again. */
export function resetModelsCache(): void {
  cache = null;
}

/**
 * The checked content of the models file.
 *
 * @param env The variables to read. The default is `process.env`.
 * @throws ModelsFileError when the file cannot be read or fails the check. The error names the path.
 */
export function loadModels(env: Env = process.env): ModelsFile {
  const path = resolveModelsPath(env);
  if (cache?.path !== path) cache = { path, file: readModelsFile(path) };
  return cache.file;
}

/**
 * The summarize role: the model, the context length and the host of the ollama backend.
 *
 * `EPISODIC_MEMORY_OLLAMA_MODEL` replaces the model. `EPISODIC_MEMORY_OLLAMA_NUM_CTX` replaces the
 * context length. The context length of the file belongs to the model of the file. When the variable
 * names another model, the role has no context length unless `EPISODIC_MEMORY_OLLAMA_NUM_CTX` is set.
 *
 * The role is available only to an install that opted in: `EPISODIC_MEMORY_SUMMARIZER_BACKEND` or
 * `EPISODIC_MEMORY_OLLAMA_MODEL` is set (a blank value counts as absent). The function also checks the host:
 * `EPISODIC_MEMORY_OLLAMA_URL` or the address of the file must pass the rule of the API base URL (https anywhere,
 * http on loopback only), and without the variable the host of the file must have the provider ollama.
 *
 * @param env The variables to read. The default is `process.env`.
 * @param opts `optIn: false` skips the opt-in check, for a caller that needs only the host and sends no model call.
 * @throws SummarizerNotConfiguredError when the install has not opted in.
 * @throws ModelsFileError when the file fails, the role is missing, the context length variable is not a whole number, or the host fails the check. The error says whether the value came from the file or from a variable.
 */
export function summarizeRole(env: Env = process.env, opts: { optIn?: boolean } = {}): ResolvedRole {
  if (opts.optIn !== false && !env.EPISODIC_MEMORY_SUMMARIZER_BACKEND?.trim() && !env.EPISODIC_MEMORY_OLLAMA_MODEL?.trim()) {
    throw new SummarizerNotConfiguredError();
  }
  const file = loadModels(env);
  const ctx = env[OLLAMA_NUM_CTX_ENV]?.trim();
  if (ctx && !(/^[0-9]{1,10}$/.test(ctx) && Number(ctx) >= 1 && Number(ctx) <= MAX_NUM_CTX)) {
    throw new ModelsFileError(file.path, `${OLLAMA_NUM_CTX_ENV} ("${ctx}") is not a whole number from 1 to ${MAX_NUM_CTX}`);
  }
  const role = resolveRole(file, ROLE_SUMMARIZE, { model: env.EPISODIC_MEMORY_OLLAMA_MODEL, num_ctx: ctx });
  if (!ctx && role.model !== resolveRole(file, ROLE_SUMMARIZE).model) delete role.num_ctx;
  checkHost(file.path, role, env);
  return role;
}

/** Check the host of the summarize role. Throw `ModelsFileError` that names where the bad value came from. */
function checkHost(path: string, role: ResolvedRole, env: Env): void {
  const fromVariable = env.EPISODIC_MEMORY_OLLAMA_URL?.trim();
  if (fromVariable) {
    const check = validateApiBaseUrl(fromVariable);
    if (!check.ok) throw new ModelsFileError(path, `EPISODIC_MEMORY_OLLAMA_URL rejected: ${check.reason}`);
    return;
  }
  const where = `role "${ROLE_SUMMARIZE}" host "${role.host.name}"`;
  if (role.host.provider !== 'ollama') {
    throw new ModelsFileError(path, `${where} has the provider "${role.host.provider}"; the summarize role needs a host with the provider ollama`);
  }
  const check = validateApiBaseUrl(role.host.url ?? '');
  if (!check.ok) throw new ModelsFileError(path, `${where}: the url in the file is rejected: ${check.reason}`);
}

/**
 * The base URL of the ollama server: `EPISODIC_MEMORY_OLLAMA_URL`, else the URL of the host of the role.
 *
 * @param role The role from {@link summarizeRole}.
 * @param env The variables to read. The default is `process.env`.
 */
export function ollamaHostUrl(role: ResolvedRole, env: Env = process.env): string {
  return env.EPISODIC_MEMORY_OLLAMA_URL?.trim() || role.host.url || '';
}

/**
 * The model of one hosted role.
 *
 * @param role One of the `ROLE_*_API` names.
 * @param override The value of the environment variable of the role. A blank value counts as absent.
 * @param env The variables that name the models file. The default is `process.env`.
 * @throws ModelsFileError when no override is set and the file fails or does not hold the role.
 */
export function apiModel(role: string, override?: string, env: Env = process.env): string {
  return override?.trim() || resolveRole(loadModels(env), role).model;
}

/**
 * The model of the learn agent calls of the Claude backend: the value of `EPISODIC_MEMORY_LEARN_MODEL` (`override`), else the `learn-api` role.
 *
 * @param override The value of the variable. A blank value counts as absent.
 * @param env The variables that name the models file. The default is `process.env`.
 */
export function learnApiModel(override?: string, env: Env = process.env): string {
  return apiModel(ROLE_LEARN_API, override, env);
}

/**
 * The model of the learn calls of the ollama backend: `EPISODIC_MEMORY_LEARN_OLLAMA_MODEL`, else
 * `EPISODIC_MEMORY_OLLAMA_MODEL`, else the model of the summarize role.
 *
 * @param env The variables to read. The default is `process.env`.
 * @throws ModelsFileError when no variable is set and the file fails or does not hold the role.
 */
export function learnOllamaModel(env: Env = process.env): string {
  const own = env.EPISODIC_MEMORY_LEARN_OLLAMA_MODEL?.trim();
  return own || summarizeRole(env).model;
}
