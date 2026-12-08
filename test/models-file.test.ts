import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";

import {
  MODELS_FILE_ENV,
  ModelsFileError,
  parseModelsFile,
  readModelsFile,
  resolveModelsPath,
  resolveRole,
  shippedModelsPath,
} from "../src/models-file.js";

const GOOD = `
schema: 1
hosts:
  local: { provider: ollama, url: "http://ollama.example:11434" }
  cloud: { provider: anthropic }
roles:
  chat:   { model: "qwen3.8:27b", num_ctx: 131072, host: local }
  vision: { model: "qwen35-4b-mix:latest", num_ctx: 8192, host: local }
  review: { model: "claude-opus-5-5", host: cloud }
`;

/** The reason of the error that `text` gives, or fail when it gives none. */
function reasonOf(text: string): string {
  try {
    parseModelsFile(text, "X:/models.yaml");
  } catch (err) {
    assert.ok(err instanceof ModelsFileError, `not a ModelsFileError: ${String(err)}`);
    assert.equal(err.path, "X:/models.yaml");
    assert.ok(err.message.includes("X:/models.yaml"), "the message names the path");
    return err.reason;
  }
  assert.fail("the text was accepted");
}

test("a valid file gives its hosts and roles", () => {
  const f = parseModelsFile(GOOD, "X:/models.yaml");
  assert.equal(f.schema, 1);
  assert.deepEqual(f.hosts["local"], { provider: "ollama", url: "http://ollama.example:11434" });
  assert.deepEqual(f.hosts["cloud"], { provider: "anthropic" });
  assert.deepEqual(f.roles["chat"], { model: "qwen3.8:27b", num_ctx: 131072, host: "local" });
  assert.deepEqual(f.roles["review"], { model: "claude-opus-5-5", host: "cloud" });
});

test("text that is not YAML is refused", () => {
  assert.match(reasonOf("roles: [unclosed"), /YAML/);
});

test("a top level that is not a mapping is refused", () => {
  assert.match(reasonOf("- a\n- b\n"), /top level/);
  assert.match(reasonOf(""), /top level/);
});

test("an unknown schema version is refused", () => {
  assert.match(reasonOf(GOOD.replace("schema: 1", "schema: 2")), /schema/);
  assert.match(reasonOf(GOOD.replace("schema: 1\n", "")), /schema/);
});

test("an unknown key is refused at each level", () => {
  assert.match(reasonOf(GOOD + "extra: 1\n"), /unknown key "extra"/);
  assert.match(reasonOf(GOOD.replace("host: cloud }", "host: cloud, temp: 1 }")), /unknown key "temp"/);
  assert.match(reasonOf(GOOD.replace("provider: anthropic }", "provider: anthropic, key: x }")), /unknown key "key"/);
});

test("a role needs a model and a host", () => {
  assert.match(reasonOf(GOOD.replace('model: "claude-opus-5-5", ', "")), /role "review".*model/);
  assert.match(reasonOf(GOOD.replace(", host: cloud", "")), /role "review".*host/);
  assert.match(reasonOf(GOOD.replace('"claude-opus-5-5"', '"  "')), /role "review".*model/);
});

test("a role names a host that the file holds", () => {
  assert.match(reasonOf(GOOD.replace("host: cloud", "host: mars")), /host "mars"/);
});

test("a host name that is a property of every object is not a host", () => {
  for (const name of ["constructor", "valueof", "hasownproperty"]) {
    assert.match(reasonOf(GOOD.replace("host: cloud", `host: ${name}`)), new RegExp(`host "${name}" is not in hosts`), name);
  }
  assert.match(reasonOf(GOOD.replace("host: cloud", "host: toString")), /host "toString" is not in hosts/);
});

test("a host or a role with the name constructor is an ordinary entry", () => {
  const text = GOOD.replace("  cloud: {", "  constructor: {").replace("host: cloud", "host: constructor").replace("  review:", "  constructor:");
  const f = parseModelsFile(text, "X:/models.yaml");
  assert.deepEqual(resolveRole(f, "constructor"), {
    role: "constructor",
    model: "claude-opus-5-5",
    host: { name: "constructor", provider: "anthropic" },
  });
});

test("resolveRole does not find a role that is a property of every object", () => {
  const f = parseModelsFile(GOOD, "X:/models.yaml");
  for (const name of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
    assert.throws(
      () => resolveRole(f, name),
      (err: unknown) =>
        err instanceof ModelsFileError &&
        err.reason.includes(`role "${name}" is not in the file`) &&
        /chat, review, vision/.test(err.reason),
      name,
    );
  }
});

test("a role of an Ollama host needs a context length", () => {
  assert.match(reasonOf(GOOD.replace("num_ctx: 8192, ", "")), /role "vision".*num_ctx/);
});

test("a context length is a whole number from 1 to 2147483647", () => {
  for (const bad of ["0", "-1", "1.5", "2147483648", '"8192"', "true"]) {
    assert.match(reasonOf(GOOD.replace("num_ctx: 8192", `num_ctx: ${bad}`)), /num_ctx/, bad);
  }
});

test("an Ollama host needs an http or https URL", () => {
  assert.match(reasonOf(GOOD.replace(', url: "http://ollama.example:11434"', "")), /host "local".*url/);
  assert.match(reasonOf(GOOD.replace("http://ollama.example:11434", "ftp://ollama.example")), /host "local".*url/);
  assert.match(reasonOf(GOOD.replace("http://ollama.example:11434", "ollama.example:11434")), /host "local".*url/);
});

test("an unknown provider is refused", () => {
  assert.match(reasonOf(GOOD.replace("provider: anthropic", "provider: acme")), /provider/);
});

test("a role name or a host name with a wrong form is refused", () => {
  assert.match(reasonOf(GOOD.replace("  chat:", "  Chat Model:")), /name/);
  assert.match(reasonOf(GOOD.replace("  local:", "  LOCAL 1:").replace(/host: local/g, "host: LOCAL 1")), /name/);
});

test("an anchor, an alias, a tag and a second document are refused", () => {
  assert.match(reasonOf(GOOD.replace("chat:   {", "chat: &c {")), /anchor/);
  assert.match(
    reasonOf(GOOD.replace("chat:   {", "chat: &c {").replace(/vision: \{[^}]*\}/, "vision: *c")),
    /anchor|alias/,
  );
  assert.match(reasonOf(GOOD.replace('"qwen3.8:27b"', '!!str "qwen3.8:27b"')), /tag/);
  assert.match(reasonOf(GOOD + "---\nschema: 1\n"), /one document/);
});

test("a duplicate key is refused", () => {
  assert.match(reasonOf(GOOD + "schema: 1\n"), /YAML/);
});

test("resolveRole gives the model, the context length and the host of a role", () => {
  const f = parseModelsFile(GOOD, "X:/models.yaml");
  assert.deepEqual(resolveRole(f, "vision"), {
    role: "vision",
    model: "qwen35-4b-mix:latest",
    num_ctx: 8192,
    host: { name: "local", provider: "ollama", url: "http://ollama.example:11434" },
  });
  assert.deepEqual(resolveRole(f, "review"), {
    role: "review",
    model: "claude-opus-5-5",
    host: { name: "cloud", provider: "anthropic" },
  });
});

test("resolveRole lets the variable of the tool replace the model and the context length", () => {
  const f = parseModelsFile(GOOD, "X:/models.yaml");
  const r = resolveRole(f, "vision", { model: " other:1 ", num_ctx: "4096" });
  assert.equal(r.model, "other:1");
  assert.equal(r.num_ctx, 4096);
  assert.equal(resolveRole(f, "vision", { model: "  ", num_ctx: "" }).model, "qwen35-4b-mix:latest");
  assert.throws(() => resolveRole(f, "vision", { num_ctx: "many" }), /num_ctx/);
});

test("resolveRole fails on a role that the file does not hold, and names the roles it holds", () => {
  const f = parseModelsFile(GOOD, "X:/models.yaml");
  assert.throws(
    () => resolveRole(f, "sort"),
    (err: unknown) =>
      err instanceof ModelsFileError &&
      err.path === "X:/models.yaml" &&
      /role "sort"/.test(err.reason) &&
      /chat, review, vision/.test(err.reason),
  );
});

test("resolveModelsPath reads the variable, and a missing or blank value gives the shipped file", () => {
  assert.equal(MODELS_FILE_ENV, "EPISODIC_MEMORY_MODELS_FILE");
  assert.equal(resolveModelsPath({ [MODELS_FILE_ENV]: " X:/m.yaml " }), "X:/m.yaml");
  assert.equal(resolveModelsPath({}), shippedModelsPath());
  assert.equal(resolveModelsPath({ [MODELS_FILE_ENV]: "  " }), shippedModelsPath());
});

test("the shipped file is models.yaml in the package root, and it passes the check", () => {
  assert.match(shippedModelsPath().replace(/\\/g, "/"), /\/models\.yaml$/);
  const f = readModelsFile(shippedModelsPath());
  assert.ok(Object.keys(f.roles).length > 0);
});

test("readModelsFile reads a file, and a missing file is an error with the path", () => {
  const dir = mkdtempSync(join(tmpdir(), "fleet-models-"));
  const path = join(dir, "models.yaml");
  writeFileSync(path, GOOD);
  assert.equal(readModelsFile(path).roles["chat"]?.model, "qwen3.8:27b");
  const missing = join(dir, "none.yaml");
  assert.throws(
    () => readModelsFile(missing),
    (err: unknown) => err instanceof ModelsFileError && err.path === missing && /read/.test(err.reason),
  );
});

test("a host reads gpu and timeout_ms, and resolveRole carries them", () => {
  const text = GOOD.replace(`local: { provider: ollama, url: "http://ollama.example:11434" }`,
    `local: { provider: ollama, url: "http://ollama.example:11434", gpu: own, timeout_ms: 180000 }`);
  const role = resolveRole(parseModelsFile(text, "X:/models.yaml"), "chat");
  assert.equal(role.host.gpu, "own");
  assert.equal(role.host.timeout_ms, 180000);
  assert.equal(resolveRole(parseModelsFile(GOOD, "X:/models.yaml"), "chat").host.gpu, undefined);
});

test("a bad gpu or timeout_ms value is refused", () => {
  const swap = (extra: string) => GOOD.replace(`url: "http://ollama.example:11434" }`, `url: "http://ollama.example:11434", ${extra} }`);
  assert.match(reasonOf(swap("gpu: mine")), /gpu must be one of shared, own/);
  assert.match(reasonOf(swap("timeout_ms: 0")), /timeout_ms must be a whole number/);
  assert.match(reasonOf(swap('timeout_ms: "60s"')), /timeout_ms must be a whole number/);
});
