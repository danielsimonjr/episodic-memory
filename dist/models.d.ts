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
import { type ModelsFile, type ResolvedRole } from './models-file.js';
/** The ollama role: summaries, the digest, the topic documents and the learn calls of the ollama backend. */
export declare const ROLE_SUMMARIZE = "summarize";
/** The hosted role of the first attempt of the Claude backend. */
export declare const ROLE_SUMMARIZE_API = "summarize-api";
/** The hosted role of the retry of the Claude backend. */
export declare const ROLE_SUMMARIZE_API_FALLBACK = "summarize-api-fallback";
/** The hosted role of the learn calls of the Claude backend. */
export declare const ROLE_LEARN_API = "learn-api";
/** The hosted role of the Codex model of the manual Codex end-to-end script. */
export declare const ROLE_CODEX_E2E = "codex-e2e";
/** The context length of the summarize role. A blank value counts as absent. */
export declare const OLLAMA_NUM_CTX_ENV = "EPISODIC_MEMORY_OLLAMA_NUM_CTX";
/** The variables that one function reads. `process.env` has this shape. */
type Env = Record<string, string | undefined>;
/** Forget the models file that the process read. The next call reads the file again. */
export declare function resetModelsCache(): void;
/**
 * The checked content of the models file.
 *
 * @param env The variables to read. The default is `process.env`.
 * @throws ModelsFileError when the file cannot be read or fails the check. The error names the path.
 */
export declare function loadModels(env?: Env): ModelsFile;
/**
 * The summarize role: the model, the context length and the host of the ollama backend.
 *
 * `EPISODIC_MEMORY_OLLAMA_MODEL` replaces the model. `EPISODIC_MEMORY_OLLAMA_NUM_CTX` replaces the
 * context length. The context length of the file belongs to the model of the file. When the variable
 * names another model, the role has no context length unless `EPISODIC_MEMORY_OLLAMA_NUM_CTX` is set.
 *
 * @param env The variables to read. The default is `process.env`.
 * @throws ModelsFileError when the file fails, the role is missing, or the context length variable is not a whole number.
 */
export declare function summarizeRole(env?: Env): ResolvedRole;
/**
 * The base URL of the ollama server: `EPISODIC_MEMORY_OLLAMA_URL`, else the URL of the host of the role.
 *
 * @param role The role from {@link summarizeRole}.
 * @param env The variables to read. The default is `process.env`.
 */
export declare function ollamaHostUrl(role: ResolvedRole, env?: Env): string;
/**
 * The model of one hosted role.
 *
 * @param role One of the `ROLE_*_API` names.
 * @param override The value of the environment variable of the role. A blank value counts as absent.
 * @param env The variables that name the models file. The default is `process.env`.
 * @throws ModelsFileError when no override is set and the file fails or does not hold the role.
 */
export declare function apiModel(role: string, override?: string, env?: Env): string;
/**
 * The model of the learn agent calls of the Claude backend: the value of `EPISODIC_MEMORY_LEARN_MODEL` (`override`), else the `learn-api` role.
 *
 * @param override The value of the variable. A blank value counts as absent.
 * @param env The variables that name the models file. The default is `process.env`.
 */
export declare function learnApiModel(override?: string, env?: Env): string;
/**
 * The model of the learn calls of the ollama backend: `EPISODIC_MEMORY_LEARN_OLLAMA_MODEL`, else
 * `EPISODIC_MEMORY_OLLAMA_MODEL`, else the model of the summarize role.
 *
 * @param env The variables to read. The default is `process.env`.
 * @throws ModelsFileError when no variable is set and the file fails or does not hold the role.
 */
export declare function learnOllamaModel(env?: Env): string;
export {};
