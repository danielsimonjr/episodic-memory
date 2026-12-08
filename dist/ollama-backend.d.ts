/**
 * Local-model summarizer backend (Ollama): the default. EPISODIC_MEMORY_SUMMARIZER_BACKEND=claude selects the Claude
 * subscription backend instead.
 *
 * WHY. Thousands of archived conversations have no summary, and summarising them through the
 * Claude SDK is thousands of billed calls. A local model does the same job at no cost; the summary
 * only feeds search display, so a small quality gap is an acceptable trade.
 *
 * Env:
 * The model, the context length and the host URL of the `summarize` role come from the models
 * file (`models.yaml`, see src/models.ts). Each variable below replaces one value of the role.
 * - EPISODIC_MEMORY_OLLAMA_URL     base URL. Same rule as the API base URL: https anywhere, http
 *                                  ONLY on loopback. To use a model on another machine, tunnel it.
 * - EPISODIC_MEMORY_OLLAMA_MODEL   the model. A shared Ollama host holds few models, so name one
 *                                  that the host holds.
 * - EPISODIC_MEMORY_OLLAMA_NUM_CTX the context length that the request sends.
 * - EPISODIC_MEMORY_OLLAMA_MAX_PROMPT_CHARS  prompt character budget (default 24000).
 * - EPISODIC_MEMORY_API_TIMEOUT_MS  per-call timeout, shared with the Claude backend (default 120 s).
 */
/**
 * The Ollama server answers that it does not hold the model of the request (HTTP 404, `model '<name>' not found`).
 * The model of the models file or of the variable is wrong for this host, so every later call fails the same way.
 * The error defers the work and counts no attempt, so a wrong model name cannot use up the attempts of the queue.
 */
export declare class OllamaModelNotFoundError extends Error {
    /** The one-line reason for the logs and the sync report. */
    readonly detail: string;
    constructor(detail: string);
}
/**
 * Another agent reserves the shared GPU.
 * `callOllama` therefore does not load a model now.
 * A reservation is not a summary failure: callers leave the work queued and do not count an attempt.
 */
export declare class GpuReservedError extends Error {
    /** The reservation message: who holds the GPU. */
    readonly detail: string;
    constructor(detail: string);
}
/** The start of every `OllamaUnavailableError` message. `ollamaOutageHost` reads the host after it. */
export declare const OLLAMA_UNAVAILABLE_PREFIX = "Ollama endpoint ";
/**
 * Returns the endpoint of an outage deferral detail, or null when the detail is not an outage.
 *
 * @param detail - A deferral detail, for example `summariesDeferred` of a sync result.
 */
export declare function ollamaOutageHost(detail: string | null | undefined): string | null;
/**
 * The Ollama endpoint cannot be reached: the fetch rejects with a code in `OUTAGE_CODES`.
 * The endpoint is down for every call, so callers defer the work and count no attempt.
 * It also covers an HTTP 502, 503 or 504, and an HTTP 500 whose body reports a model start failure.
 * A timeout, any other HTTP error, an empty reply and any other fetch rejection are not this error: they count as failed attempts.
 */
export declare class OllamaUnavailableError extends Error {
    /** The one-line reason for the logs and the sync report. */
    readonly detail: string;
    constructor(detail: string);
}
/**
 * The summarizer backend is `off`: `EPISODIC_MEMORY_SUMMARIZER_BACKEND=off`.
 * Every model call of the summaries, the digest, the topic documents and the learn text calls defers and counts no attempt.
 * The queue waits until the variable names a backend.
 */
export declare class SummarizerOffError extends Error {
    /** The one-line reason for the logs and the sync report. */
    readonly detail: string;
    constructor();
}
/**
 * True when the ollama backend runs on a GPU that no other agent reserves: the host of the
 * summarize role has `gpu: own`. A models file that fails to load counts as the shared GPU.
 */
export declare function summarizeHostOwnsGpu(): boolean;
/**
 * The fleet GPU reservation message that defers a learn run, or `null`. The learn calls of the
 * ollama backend use the summarize host, so a host with its own GPU is never deferred.
 */
export declare function learnGpuReservationBlock(): string | null;
/**
 * The backend that `EPISODIC_MEMORY_SUMMARIZER_BACKEND` selects, ignoring letter case and surrounding spaces.
 *
 * `ollama` is the default for an unset or blank variable. `claude` selects the Claude subscription login.
 * `off` defers every model call (`SummarizerOffError`).
 * The claude backend runs on the Claude subscription login only; no backend bills an API key.
 *
 * @throws Error when the variable holds any other value. The message names the variable and the value.
 */
export declare function summarizerBackend(): 'claude' | 'ollama' | 'off';
/** Drop <think>...</think> blocks that a reasoning model may emit before its answer. */
export declare function stripThinking(text: string): string;
/**
 * Per-call overrides for `callOllama`.
 *
 * `maxPromptChars` and `timeoutMs` replace the environment defaults. `fetchImpl` replaces the global `fetch`, so a test can pass a fake.
 * `requireSummaryBlock` (default true) makes the call refuse a reply that has no `<summary>` block.
 * Set it to false for a prompt that does not ask for that block, such as a digest or learn prompt.
 */
export interface OllamaCallOptions {
    /** The context length that the request sends. It replaces the `num_ctx` of the summarize role. */
    numCtx?: number;
    fetchImpl?: typeof fetch;
    maxPromptChars?: number;
    timeoutMs?: number;
    requireSummaryBlock?: boolean;
}
/**
 * The prompt cap of the Ollama backend: `EPISODIC_MEMORY_OLLAMA_MAX_PROMPT_CHARS`, default 24000.
 *
 * `callOllama` cuts every prompt to this length, and `promptBudgetChars` builds prompts within it.
 */
export declare function ollamaMaxPromptChars(): number;
/**
 * Sends a summarizer prompt to an Ollama server and returns the reply text without `<think>` blocks.
 *
 * The call throws `GpuReservedError` while another agent holds the shared GPU.
 * The call throws `ModelsFileError` when the models file fails or has no `summarize` role. The call sends no request then.
 * The request carries `options.num_ctx`: `opts.numCtx`, else the context length of the `summarize` role.
 * The call throws `OllamaModelNotFoundError` for an HTTP 404 whose body says that the model is not found.
 * The call throws `OllamaUnavailableError` for an HTTP 502, 503 or 504, and for an HTTP 500 whose body matches `OLLAMA_START_FAILURE_TEXTS`.
 * The call throws a plain error for any other HTTP status that is not OK.
 * The call throws when the server URL fails validation.
 * The call throws when the reply is empty.
 * The call also throws when the reply has no `<summary>` block, unless `requireSummaryBlock` is false.
 * The call throws when the request runs longer than `timeoutMs`.
 * The call throws `OllamaUnavailableError` when the fetch rejects with a connection error code (`OUTAGE_CODES`).
 *
 * The function cuts the prompt to the character budget before the function sends the request.
 *
 * @param prompt The complete summarizer prompt.
 * @param opts Per-call overrides. See `OllamaCallOptions`.
 */
export declare function callOllama(prompt: string, opts?: OllamaCallOptions): Promise<string>;
