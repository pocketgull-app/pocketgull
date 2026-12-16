// SPDX-License-Identifier: Apache-2.0
/**
 * Pocket-Gull Outbound Register & Backstage Vocabulary Guard
 *
 * Prevents informal/private backstage vocabulary from leaking into public source
 * files, documentation, branch names, or commit messages using domain-separated
 * SHA-256 stem digests (zero plaintext blocked terms stored in repository).
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DOMAIN_PREFIX = 'pg-reg-v1:';
const BLOCKED_STEM_SHA256 = new Set([
  '3d47c0eb88c522d3bed14d77354855d37a6e5cf87f8c912ca8a94a4afd09de51',
  'c68099ac76f8236c98e2417f49e869e258b043567dacb8354e8016d9b1af3d0f',
]);

const SKIP_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.avif',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.wasm', '.pdf', '.zip', '.tar', '.gz', '.br',
  '.mp3', '.mp4', '.wav', '.ogg', '.webm',
  '.sqlite', '.db', '.onnx', '.bin', '.lock',
]);

const WORD_RE = /\p{L}+/gu;
const stemDecisionCache = new Map();

export function isBlockedStem(normalizedStem) {
  const cached = stemDecisionCache.get(normalizedStem);
  if (cached !== undefined) return cached;
  const digest = crypto
    .createHash('sha256')
    .update(DOMAIN_PREFIX + normalizedStem)
    .digest('hex');
  const blocked = BLOCKED_STEM_SHA256.has(digest);
  stemDecisionCache.set(normalizedStem, blocked);
  return blocked;
}

export function normalizeWord(rawWord) {
  return rawWord
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function maskWord(rawWord) {
  if (!rawWord) return '***';
  const first = Array.from(rawWord)[0] || '*';
  return `${first}*** (${Array.from(rawWord).length} chars)`;
}

export function scanTextForBlockedRegister(text, label = '<input>') {
  const findings = [];
  if (typeof text !== 'string' || text.length === 0) return findings;

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    WORD_RE.lastIndex = 0;
    let match;
    while ((match = WORD_RE.exec(line)) !== null) {
      const rawWord = match[0];
      if (rawWord.length < 6) continue;
      const norm = normalizeWord(rawWord);
      if (norm.length < 6) continue;

      const stem6 = norm.slice(0, 6);
      const stem8 = norm.length >= 8 ? norm.slice(0, 8) : null;
      if (isBlockedStem(stem6) || (stem8 !== null && isBlockedStem(stem8))) {
        findings.push({
          file: label,
          line: i + 1,
          column: match.index + 1,
          masked: maskWord(rawWord),
        });
      }
    }
  }
  return findings;
}

function runGit(args) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

export function parseUnifiedDiffAddedLines(diffText) {
  const findings = [];
  if (!diffText) return findings;

  let currentFile = '<diff>';
  let currentLine = 0;
  const lines = diffText.split(/\r?\n/);

  for (const line of lines) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice(6).trim();
      findings.push(...scanTextForBlockedRegister(currentFile, `${currentFile} (filepath)`));
      continue;
    }
    if (line.startsWith('@@ ')) {
      const m = line.match(/\+(\d+)/);
      currentLine = m ? Number(m[1]) : 1;
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      const addedContent = line.slice(1);
      const lineHits = scanTextForBlockedRegister(addedContent, currentFile);
      for (const hit of lineHits) {
        findings.push({
          ...hit,
          line: currentLine,
        });
      }
      currentLine++;
      continue;
    }
    if (!line.startsWith('-') && !line.startsWith('\\')) {
      currentLine++;
    }
  }
  return findings;
}

function scanTrackedWorkspaceFiles() {
  const findings = [];
  const trackedRaw = runGit(['ls-files']);
  const relPaths = trackedRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

  for (const relPath of relPaths) {
    findings.push(...scanTextForBlockedRegister(relPath, `${relPath} (filepath)`));
    const ext = path.extname(relPath).toLowerCase();
    if (SKIP_EXTENSIONS.has(ext)) continue;
    if (relPath === 'package-lock.json' || relPath.endsWith('/package-lock.json')) continue;

    const absPath = path.join(ROOT_DIR, relPath);
    let stat;
    try {
      stat = fs.statSync(absPath);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;

    let content;
    try {
      content = fs.readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }
    if (content.includes('\u0000')) continue;
    findings.push(...scanTextForBlockedRegister(content, relPath));
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const findings = [];

  const textIdx = args.indexOf('--text');
  if (textIdx !== -1) {
    const sample = args[textIdx + 1] || '';
    findings.push(...scanTextForBlockedRegister(sample, '--text'));
  } else if (args.includes('--commit-msg')) {
    const msgFile = args[args.indexOf('--commit-msg') + 1];
    if (msgFile && fs.existsSync(msgFile)) {
      const msg = fs.readFileSync(msgFile, 'utf8');
      findings.push(...scanTextForBlockedRegister(msg, 'COMMIT_EDITMSG'));
    }
  } else if (args.includes('--staged')) {
    const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    if (branch) {
      findings.push(...scanTextForBlockedRegister(branch, 'git:branch'));
    }
    const stagedDiff = runGit(['diff', '--cached', '--unified=0', '--no-color']);
    findings.push(...parseUnifiedDiffAddedLines(stagedDiff));
  } else {
    const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    if (branch) {
      findings.push(...scanTextForBlockedRegister(branch, 'git:branch'));
    }
    const recentLog = runGit(['log', '-n', '5', '--pretty=%B']);
    if (recentLog) {
      findings.push(...scanTextForBlockedRegister(recentLog, 'git:recent-commits'));
    }
    const stagedDiff = runGit(['diff', '--cached', '--unified=0', '--no-color']);
    findings.push(...parseUnifiedDiffAddedLines(stagedDiff));
    findings.push(...scanTrackedWorkspaceFiles());
  }

  if (findings.length > 0) {
    console.error('\n❌ [REGISTER GUARD] Private/backstage vocabulary detected in public repository scope:');
    for (const f of findings) {
      console.error(`   - ${f.file}:${f.line}:${f.column} -> blocked token ${f.masked}`);
    }
    console.error('   Keep private backstage codewords out of tracked files, commit messages, and branch names.\n');
    process.exit(1);
  }

  console.log('✅ [REGISTER GUARD] Public outbound register clean (zero backstage token leaks).');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main();
}
