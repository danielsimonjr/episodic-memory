import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { redactSecrets, resetRedactPatternsCache, loadRedactPatterns, REDACT_PATTERNS_FILE_ENV } from '../src/redact.js';

// Every fake secret is built at run time from parts, so no token-shaped literal sits in the repo.
const rep = (s: string, n: number) => s.repeat(n);
const pw = ['hunter', '2', 'Xy9'].join('');

interface Family {
  name: string;
  /** A realistic secret shape: the text, and the part that must not survive. */
  secret: { text: string; hidden: string };
  /** A benign near-miss that must stay unchanged. */
  benign: string;
}

const families: Family[] = [
  { name: 'github-pat', secret: { text: `use ${['github', '_pat_'].join('')}${rep('Ab1_', 20)} now`, hidden: rep('Ab1_', 20) }, benign: 'the github_pat_ prefix names a fine-grained token' },
  { name: 'github-token', secret: { text: `GH=${['gh', 'p_'].join('')}${rep('Qz4', 12)}`, hidden: rep('Qz4', 12) }, benign: 'ghp_short and ghost_town_name_that_is_long_enough_to_matter' },
  { name: 'gitlab-token', secret: { text: `token ${['glp', 'at-'].join('')}${rep('Wk5-', 6)}`, hidden: rep('Wk5-', 6) }, benign: 'the glpat- prefix is documented; glpat-short' },
  { name: 'huggingface-token', secret: { text: `HF ${['h', 'f_'].join('')}${rep('Lm3Pq', 7)}`, hidden: rep('Lm3Pq', 7) }, benign: 'load hf_model_name_with_underscores and hf_tokenizer_config_file_name_v2' },
  { name: 'anthropic-key', secret: { text: `key ${['s', 'k-ant-api03-'].join('')}${rep('Zy8-', 12)}`, hidden: rep('Zy8-', 12) }, benign: 'the sk-ant- prefix and sk-ant-short' },
  { name: 'openai-key', secret: { text: `OPENAI=${['s', 'k-proj-'].join('')}${rep('Rt6_', 12)}`, hidden: rep('Rt6_', 12) }, benign: 'sk-learn is a package and /tmp/' + ['s', 'k-'].join('') + 'abcdefghij1-klmnopqrstuvwx' },
  { name: 'google-api-key', secret: { text: `k=${['AI', 'za'].join('')}${rep('Nb2_', 9)}`, hidden: rep('Nb2_', 9) }, benign: 'AIzaShort and the AIza prefix' },
  { name: 'aws-access-key-id', secret: { text: `id ${['AK', 'IA'].join('')}${rep('M4', 8)} end`, hidden: rep('M4', 8) }, benign: 'AKIAshort and AKIA' + 'abcdefghijklmnop' },
  { name: 'slack-token', secret: { text: `${['xo', 'xb-'].join('')}123456789012-${rep('Dd7', 8)}`, hidden: rep('Dd7', 8) }, benign: 'xoxb- is the bot prefix; xoxb-short' },
  { name: 'npm-token', secret: { text: `//registry:_authToken=${['npm', '_'].join('')}${rep('Fg1', 12)}`, hidden: rep('Fg1', 12) }, benign: 'npm_config_cache and npm_package_name_version_field' },
  { name: 'stripe-key', secret: { text: `${['sk', '_live_'].join('')}${rep('Hj3', 8)}`, hidden: rep('Hj3', 8) }, benign: 'sk_live_ and sk_test_short' },
  { name: 'jwt', secret: { text: `jwt ${['ey', 'J'].join('')}hbGciOiJIUzI1NiJ9.${['ey', 'J'].join('')}zdWIiOiIxMjM0NSJ9.${rep('sIg9', 6)}`, hidden: rep('sIg9', 6) }, benign: 'the eyJ prefix and a.b.c version strings 1.2.3' },
  { name: 'private-key', secret: { text: `${['-----BEGIN ', 'OPENSSH PRIVATE KEY-----'].join('')}\n${rep('b3BlbnNzaC1rZXk', 8)}\n${['-----END ', 'OPENSSH PRIVATE KEY-----'].join('')}`, hidden: rep('b3BlbnNzaC1rZXk', 8) }, benign: 'the BEGIN PRIVATE KEY line marks a PEM file' },
  { name: 'basic-auth', secret: { text: `Authorization: Basic ${Buffer.from('svc:' + pw).toString('base64')}`, hidden: Buffer.from('svc:' + pw).toString('base64') }, benign: 'Basic authentication is documented; Authorization: Basic' },
  { name: 'bearer-token', secret: { text: `Authorization: Bearer ${rep('aB3dE', 6)}.${rep('xY7', 4)}`, hidden: rep('aB3dE', 6) }, benign: 'Bearer token is sent as a header. A Bearer tokens list. Bearer abc' },
  { name: 'url-credentials', secret: { text: `postgres://svcuser:${pw}@db.internal:5432/app`, hidden: pw }, benign: 'https://example.com/path and ssh://git@host/repo and http://host:8080/x@y' },
  { name: 'credential-assignment', secret: { text: `export API_KEY=${pw}`, hidden: pw }, benign: 'token = tokenizer.encode(text); password = getpass(); max_token=4096' },
];

describe('every default pattern: a realistic shape and a benign near-miss', () => {
  const prev = process.env[REDACT_PATTERNS_FILE_ENV];
  beforeEach(() => { delete process.env[REDACT_PATTERNS_FILE_ENV]; resetRedactPatternsCache(); });
  afterEach(() => {
    if (prev === undefined) delete process.env[REDACT_PATTERNS_FILE_ENV]; else process.env[REDACT_PATTERNS_FILE_ENV] = prev;
    resetRedactPatternsCache();
  });

  it('the shipped list names every family of the table, and the table names every shipped pattern', () => {
    const shipped = loadRedactPatterns().map(p => p.name).sort();
    expect(shipped).toEqual(families.map(f => f.name).sort());
  });

  for (const f of families) {
    it(`${f.name}: redacts a realistic secret and names it`, () => {
      const out = redactSecrets(f.secret.text);
      expect(out).toContain(`[REDACTED:${f.name}]`);
      expect(out).not.toContain(f.secret.hidden);
    });
    it(`${f.name}: leaves a benign near-miss alone`, () => {
      expect(redactSecrets(f.benign)).toBe(f.benign);
    });
  }

  it('the url-credentials and credential rules keep the surrounding text', () => {
    expect(redactSecrets(`postgres://svcuser:${pw}@db.internal:5432/app`)).toBe('postgres://svcuser:[REDACTED:url-credentials]@db.internal:5432/app');
    expect(redactSecrets(`password="${pw}" next`)).toBe('password="[REDACTED:credential-assignment]" next');
    expect(redactSecrets('Authorization: Basic ' + Buffer.from('svc:' + pw).toString('base64'))).toBe('Authorization: Basic [REDACTED:basic-auth]');
  });

  it('a private key block with no END line is redacted to the end of the text, whatever its length', () => {
    const head = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
    const out = redactSecrets(`before\n${head}\n${rep('MIIEvQIBADANBgkq', 5000)}`);
    expect(out).toBe('before\n[REDACTED:private-key]');
  });

  it('a path that holds an sk- name is not an OpenAI key', () => {
    const p = `/tmp/${['s', 'k-'].join('')}abcdefghij1-klmnopqrstuvwx/file`;
    expect(redactSecrets(p)).toBe(p);
  });
});

describe('credential-assignment details', () => {
  it('leaves a working-folder variable alone', () => {
    for (const t of ['PWD=/' + 'ho' + 'me/u/project2', 'pwd: /' + 'Us' + 'ers/u/Github/proj1', 'OLDPWD=/' + 'ho' + 'me/u/project2/sub']) expect(redactSecrets(t)).toBe(t);
  });
  it('a quoted value runs to the closing quote, also over an ampersand', () => {
    const v = ['Tr0ub4dor', '&', '3'].join('');
    expect(redactSecrets(`PASSWORD = "${v}" next`)).toBe('PASSWORD = "[REDACTED:credential-assignment]" next');
    expect(redactSecrets(`{"password":"${v}","user":"u"}`)).toBe('{"password":"[REDACTED:credential-assignment]","user":"u"}');
    expect(redactSecrets(`password='${v} two words'`)).toBe("password='[REDACTED:credential-assignment]'");
  });
  it('an unquoted value still stops at an ampersand', () => {
    expect(redactSecrets('https://h/p?token=abc12345xyz&page=2')).toBe('https://h/p?token=[REDACTED:credential-assignment]&page=2');
  });
});

describe('url-credentials and gitlab details', () => {
  it('redacts a password after an empty user and a password that holds an at sign', () => {
    expect(redactSecrets('redis://:pa55word@host:6379')).toBe('redis://:[REDACTED:url-credentials]@host:6379');
    expect(redactSecrets('postgres://u:p@ssword1@h/db')).toBe('postgres://u:[REDACTED:url-credentials]@h/db');
  });
  it('redacts the other GitLab token kinds', () => {
    for (const p of ['glptt-', 'gldt-']) {
      const t = `${p.slice(0, 2)}${p.slice(2)}${rep('Wk5-', 6)}`;
      expect(redactSecrets(t)).toBe('[REDACTED:gitlab-token]');
    }
  });
});

// One limit for every timing case. A pattern that backtracks without a bound fails it.
const TIME_LIMIT_MS = 2000;
const ONE_MB = 1024 * 1024;

/** Inputs built from the prefix of a pattern, repeated, so an unbounded lookahead or a nested quantifier shows. */
const attackUnits: Record<string, string[]> = {
  'github-pat': ['github_pat_'], 'github-token': ['ghp_'], 'gitlab-token': ['glpat-'], 'huggingface-token': ['hf_'],
  'anthropic-key': ['sk-ant-'], 'openai-key': ['sk-'], 'google-api-key': ['AIza'], 'aws-access-key-id': ['AKIA'],
  'slack-token': ['xoxb-'], 'npm-token': ['npm_'], 'stripe-key': ['sk_live_'], 'jwt': ['eyJ', 'eyJa.'],
  'private-key': [['-----BEGIN ', 'PRIVATE KEY-----'].join(''), '-----BEGIN '],
  'basic-auth': ['Authorization: Basic ', 'Authorization:Basic '], 'bearer-token': ['Bearer ', 'Bearer a'],
  'url-credentials': ['a://u:', 'ab://:', 'http://u:p@'],
  'credential-assignment': ['token=', 'password="', 'api_key:', 'secret=a', 'token=aaaaaaa'],
};

describe(`every default pattern finishes a 1 MB adversarial input in ${TIME_LIMIT_MS} ms`, () => {
  const shipped = loadRedactPatterns();
  it('the table names every shipped pattern', () => {
    expect(Object.keys(attackUnits).sort()).toEqual(shipped.map(p => p.name).sort());
  });
  for (const { name, re } of shipped) {
    for (const unit of attackUnits[name] ?? []) {
      it(`${name}: ${JSON.stringify(unit)} repeated`, () => {
        const text = unit.repeat(Math.ceil(ONE_MB / unit.length)).slice(0, ONE_MB);
        re.lastIndex = 0;
        const t0 = performance.now();
        text.replace(re, '[x]');
        const ms = performance.now() - t0;
        console.warn(`TIMING ${name} ${JSON.stringify(unit)} ${ms.toFixed(0)} ms`);
        expect(ms).toBeLessThan(TIME_LIMIT_MS);
      });
    }
  }
});

describe('the off switch warns once', () => {
  it('writeRedactedCopy with redaction off writes one warning for the process', async () => {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const { writeRedactedCopy, resetRedactOffWarning } = await import('../src/redact.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-off-'));
    const spy = (await import('vitest')).vi.spyOn(console, 'error').mockImplementation(() => {});
    const prevEnv = process.env.EPISODIC_MEMORY_REDACT_SECRETS;
    process.env.EPISODIC_MEMORY_REDACT_SECRETS = '0';
    try {
      resetRedactOffWarning();
      fs.writeFileSync(path.join(dir, 'a'), 'x\n');
      writeRedactedCopy(path.join(dir, 'a'), path.join(dir, 'b'));
      writeRedactedCopy(path.join(dir, 'a'), path.join(dir, 'c'));
      const calls = spy.mock.calls.filter(c => String(c[0]).includes('EPISODIC_MEMORY_REDACT_SECRETS'));
      expect(calls.length).toBe(1);
    } finally {
      spy.mockRestore();
      if (prevEnv === undefined) delete process.env.EPISODIC_MEMORY_REDACT_SECRETS; else process.env.EPISODIC_MEMORY_REDACT_SECRETS = prevEnv;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
