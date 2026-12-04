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
/**
 * The install has not opted in to a model: neither `EPISODIC_MEMORY_SUMMARIZER_BACKEND` nor
 * `EPISODIC_MEMORY_OLLAMA_MODEL` is set. The shipped models file is an example, so the code does not
 * load a model from it for an install that did not ask for one. The error defers the work and counts no attempt.
 */
export declare class SummarizerNotConfiguredError extends Error {
    /** The one-line reason for the logs and the sync report. */
    readonly detail: string;
    constructor();
}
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
export declare function summarizeRole(env?: Env, opts?: {
    optIn?: boolean;
}): ResolvedRole;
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
