/**
 * The reader and the schema check of the models file.
 *
 * The models file is one YAML file that names the model of each task role. A tool asks for a
 * role and gets the model, the context length and the host. Every failure is a
 * {@link ModelsFileError} that names the path of the file and the reason. No function in this
 * module holds a model name. The only default path is the file that ships with the package.
 */
/** The environment variable that holds the path of the models file. A blank value counts as absent. */
export declare const MODELS_FILE_ENV = "EPISODIC_MEMORY_MODELS_FILE";
/** The version of the file format that this module reads. */
export declare const SCHEMA_VERSION = 1;
/** The providers that a host can have. Only an `ollama` host has a URL and a context length. */
export declare const PROVIDERS: readonly ["ollama", "anthropic", "openai", "google"];
/** One of {@link PROVIDERS}. */
export type Provider = (typeof PROVIDERS)[number];
/** The largest context length that the check accepts. */
export declare const MAX_NUM_CTX = 2147483647;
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
export declare const GPU_KINDS: readonly ["shared", "own"];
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
    host: Host & {
        name: string;
    };
}
/** Values that the environment variables of a tool give for one role. A blank value counts as absent. */
export interface RoleOverride {
    model?: string | undefined;
    num_ctx?: string | undefined;
}
/** The one error of this module. `path` is the models file and `reason` says what is wrong. */
export declare class ModelsFileError extends Error {
    readonly path: string;
    readonly reason: string;
    constructor(path: string, reason: string);
}
/**
 * The models file that ships with the package: `models.yaml` in the package root.
 * The module sits in `src/` or in `dist/`, one folder below the root, in both cases.
 */
export declare function shippedModelsPath(): string;
/** The path of the models file: {@link MODELS_FILE_ENV}, else the shipped file. A blank value counts as absent. */
export declare function resolveModelsPath(env?: NodeJS.ProcessEnv): string;
/**
 * Read and check the models file at `path`.
 *
 * @throws ModelsFileError when the file cannot be read or fails the check.
 */
export declare function readModelsFile(path: string): ModelsFile;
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
export declare function parseModelsFile(text: string, path: string): ModelsFile;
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
export declare function resolveRole(file: ModelsFile, role: string, override?: RoleOverride): ResolvedRole;
