import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const IGNORE_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'vercel-ignore-build.sh');
const VERCEL_JSON_PATH = path.join(REPO_ROOT, 'vercel.json');

function runGit(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  }).trim();
}

function writeAndCommit(cwd, files, message) {
  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(cwd, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, 'utf8');
  }
  runGit(cwd, ['add', '-A']);
  runGit(cwd, ['commit', '-m', message]);
  return runGit(cwd, ['rev-parse', 'HEAD']);
}

function createTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garaz-vercel-ignore-'));
  runGit(dir, ['init', '-b', 'main']);
  const baseSha = writeAndCommit(
    dir,
    {
      'src/App.jsx': 'export default function App() { return null; }\n',
      'AGENTS.md': '# Agents\n',
      'DESIGN.md': '# Design\n',
      'docs/BACKLOG.md': '# Backlog\n',
      'vercel.json': '{}\n',
    },
    'initial'
  );
  return { dir, baseSha };
}

function runIgnoreScript(cwd, previousSha) {
  const env = { ...process.env };
  if (previousSha === undefined) {
    delete env.VERCEL_GIT_PREVIOUS_SHA;
  } else {
    env.VERCEL_GIT_PREVIOUS_SHA = previousSha;
  }
  return spawnSync('sh', [IGNORE_SCRIPT_PATH], {
    cwd,
    env,
    encoding: 'utf8',
  });
}

test('vercel.json declares ignoreCommand and preserves existing config', () => {
  const config = JSON.parse(fs.readFileSync(VERCEL_JSON_PATH, 'utf8'));
  assert.equal(config.ignoreCommand, 'sh scripts/vercel-ignore-build.sh');
  assert.equal(config.functions?.['api/identify.js']?.maxDuration, 60);
  assert.equal(
    config.functions?.['api/identify.js']?.includeFiles,
    'api/_data/lego-catalog.json'
  );
  assert.ok(Array.isArray(config.headers) && config.headers.length >= 3);
  assert.ok(Array.isArray(config.rewrites) && config.rewrites.length >= 2);
});

test('vercel-ignore-build.sh skips build (exit 0) for docs-only changes including diacritics', () => {
  const { dir, baseSha } = createTempRepo();
  try {
    writeAndCommit(
      dir,
      {
        'AGENTS.md': '# Agents v2\n',
        'DESIGN.md': '# Design v2\n',
        'docs/BACKLOG.md': '# Backlog v2\n',
        'docs/DECISIONS.md': '# Decisions\n',
        'docs/poznámky k chatom.md': '# Poznámky\n',
      },
      'docs only'
    );
    const res = runIgnoreScript(dir, baseSha);
    assert.equal(res.status, 0, res.stdout + res.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel-ignore-build.sh builds (exit 1) when VERCEL_GIT_PREVIOUS_SHA is missing, unknown, or equal to HEAD', () => {
  const { dir, baseSha } = createTempRepo();
  try {
    const missing = runIgnoreScript(dir, undefined);
    assert.equal(missing.status, 1, 'missing base SHA must build');

    const unknown = runIgnoreScript(dir, 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef');
    assert.equal(unknown.status, 1, 'unknown base SHA must build');

    const sameSha = runIgnoreScript(dir, baseSha);
    assert.equal(sameSha.status, 1, 'manual redeploy (BASE == HEAD) must build');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel-ignore-build.sh builds (exit 1) when code changes alongside or before a docs commit', () => {
  const { dir, baseSha } = createTempRepo();
  try {
    writeAndCommit(
      dir,
      { 'src/App.jsx': 'export default function App() { return "v2"; }\n' },
      'code change'
    );
    writeAndCommit(
      dir,
      { 'docs/BACKLOG.md': '# Backlog updated after code\n' },
      'docs follow-up'
    );
    const res = runIgnoreScript(dir, baseSha);
    assert.equal(res.status, 1, 'push containing code + docs commits must build');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel-ignore-build.sh builds (exit 1) when a code file is renamed into docs/', () => {
  const { dir, baseSha } = createTempRepo();
  try {
    runGit(dir, ['mv', 'src/App.jsx', 'docs/App.jsx']);
    runGit(dir, ['commit', '-m', 'move code file into docs']);
    const res = runIgnoreScript(dir, baseSha);
    assert.equal(res.status, 1, 'renaming code file into docs/ must build');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vercel-ignore-build.sh builds (exit 1) when vercel.json changes', () => {
  const { dir, baseSha } = createTempRepo();
  try {
    writeAndCommit(dir, { 'vercel.json': '{"cleanUrls":true}\n' }, 'update vercel config');
    const res = runIgnoreScript(dir, baseSha);
    assert.equal(res.status, 1, 'vercel.json change must build');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
