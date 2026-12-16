// SPDX-License-Identifier: Apache-2.0
/**
 * Pocket-Gull SCOPE Proportionate Escalation & Clinical Domain Misfire Guard
 *
 * Implements Staged Change Oversight with Proportionate Escalation (SCOPE)
 * across Initial -> Agent -> Developer -> Independent review stages, ratcheting
 * Change Risk and Alignment Need across PocketGull's clinical, FHIR R4, HIPAA
 * Safe Harbor, SSR security, and Salutogenic UX surfaces, and emitting a 4-line
 * Clinical & Engineering Oversight Record (OSR).
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const LEVEL_RANK = { LOW: 1, MEDIUM: 2, HIGH: 3 };
const RANK_LEVEL = { 1: 'LOW', 2: 'MEDIUM', 3: 'HIGH' };

export const LOOP_LINE_CAPS = {
  HIGH: 150,
  MEDIUM: 350,
  LOW: 600,
};

export const CLINICAL_MISFIRE_MODES = new Set([
  'wabi-sabi',
  'wabi_sabi',
  'wabisabi',
  'duende',
  'ostranenie',
]);

const CLINICAL_CORE_PATTERNS = [
  { label: 'FHIR R4 schema/serialization', re: /(?:^|\/|[-_])fhir(?:[-_./]|$)/i },
  { label: 'PatientStateService clinical state', re: /patient[-_]state/i },
  { label: 'HIPAA Safe Harbor / Zero-ePHI boundary', re: /(?:hipaa|ephi|phi[-_]taint)/i },
  { label: 'Clinical CDS / triage / care-plan logic', re: /(?:clinical|triage|care[-_]plan|cds[-_]hooks|posology|poka[-_]yoke|medication|ismp)/i },
  { label: 'pocketgull_api clinical ML sidecar', re: /^pocketgull_api\//i },
];

const SECURITY_INFRA_PATTERNS = [
  { label: 'SSR / HTTP gateway & WebSocket proxy', re: /^(?:src\/server\.ts|server\.js|src\/server\/)/i },
  { label: 'Security / sanitization / Observatory / Sentinel guard', re: /(?:security[-_]helper|sentinel|observatory|taint[-_]analysis|billing[-_]portal)/i },
  { label: 'CI/CD workflow & Cloud Run enclave pipeline', re: /^(?:\.github\/workflows\/|Dockerfile|gcp\/|\.husky\/)/i },
];

const SHARED_CONTRACT_PATTERNS = [
  { label: 'OpenAPI / cross-language TIPPSS contracts', re: /(?:^contracts\/|openapi|tippss[-_]schema)/i },
  { label: 'Workspace governance & AGY skill definitions', re: /^(?:GEMINI\.md|\.agents\/)/i },
  { label: 'Root manifest / dependency contract', re: /^(?:package\.json|pubspec\.yaml|Cargo\.toml|pyproject\.toml|pocketgull_api\/requirements\.txt)$/i },
];

const SALUTOGENIC_UX_PATTERNS = [
  { label: 'Salutogenic clinician UI / Shift Burnout Shield', re: /^(?:src\/(?:app|components|pages|styles)|packages\/pocketgull-theme\/)/i },
  { label: 'GullRenderEngine WebGL/WebGPU & optotype typography', re: /(?:gull-render-rs|wasm|fonts|okn)/i },
  { label: 'Offline edge / Chrome Built-in AI resilience', re: /(?:built[-_]in[-_]ai|pocketgull[-_]edge|offline)/i },
];

function maxLevel(a, b) {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

function normalizeLevel(raw, fallback = 'LOW') {
  if (!raw) return fallback;
  const up = String(raw).trim().toUpperCase();
  if (up === 'MED') return 'MEDIUM';
  return LEVEL_RANK[up] ? up : fallback;
}

export function classifyWorkspaceBucket(filePath) {
  if (filePath.startsWith('pocketgull_api/')) return 'python-ml';
  if (filePath.startsWith('pocketgull_flutter/')) return 'flutter';
  if (filePath.startsWith('companion-apps/')) return 'companion-apps';
  if (filePath.startsWith('src-tauri/')) return 'tauri-rust';
  if (filePath.startsWith('packages/')) return 'packages';
  if (filePath.startsWith('src/') || filePath.startsWith('public/') || filePath === 'server.js') {
    return 'web-angular-ssr';
  }
  if (
    filePath.startsWith('.github/') ||
    filePath.startsWith('scripts/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.husky/') ||
    filePath === 'GEMINI.md' ||
    filePath === '.gitignore'
  ) {
    return 'governance-ci';
  }
  if (filePath.startsWith('docs/') || filePath.endsWith('.md')) return 'docs';
  return 'root-config';
}

export function parseDiffStats(diffText) {
  const files = new Map();
  if (!diffText) return [];

  let currentFile = null;
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      const m = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
      if (m) {
        currentFile = m[2].trim();
        if (!files.has(currentFile)) {
          files.set(currentFile, { path: currentFile, added: 0, deleted: 0 });
        }
      }
      continue;
    }
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice(6).trim();
      if (!files.has(currentFile)) {
        files.set(currentFile, { path: currentFile, added: 0, deleted: 0 });
      }
      continue;
    }
    if (!currentFile) continue;
    const entry = files.get(currentFile);
    if (line.startsWith('+') && !line.startsWith('+++')) {
      entry.added++;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      entry.deleted++;
    }
  }
  return Array.from(files.values());
}

export function parseRequestedModes(modeInput) {
  if (!modeInput) return [];
  return String(modeInput)
    .toLowerCase()
    .split(/[+,/|\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function evaluateScopeDiff(diffText, options = {}) {
  const fileStats = parseDiffStats(diffText);
  let risk = normalizeLevel(options.riskFloor, 'LOW');
  let alignment = normalizeLevel(options.alignmentFloor, 'LOW');

  const riskReasons = [];
  const alignmentReasons = [];
  const touchedSurfaces = new Set();
  const buckets = new Set();
  const clinicalOrSecurityFiles = [];
  const contractFiles = [];
  const uxFiles = [];

  let totalAdded = 0;
  let totalDeleted = 0;

  for (const f of fileStats) {
    const isLock = f.path.endsWith('package-lock.json') || f.path.endsWith('.lock');
    if (!isLock) {
      totalAdded += f.added;
      totalDeleted += f.deleted;
    }
    buckets.add(classifyWorkspaceBucket(f.path));

    let matchedHighRisk = false;
    for (const pat of CLINICAL_CORE_PATTERNS) {
      if (pat.re.test(f.path)) {
        risk = maxLevel(risk, 'HIGH');
        touchedSurfaces.add('clinical_core');
        riskReasons.push(`${pat.label} (${f.path})`);
        clinicalOrSecurityFiles.push(f.path);
        matchedHighRisk = true;
        break;
      }
    }
    for (const pat of SECURITY_INFRA_PATTERNS) {
      if (pat.re.test(f.path)) {
        risk = maxLevel(risk, 'HIGH');
        touchedSurfaces.add('security_infra');
        riskReasons.push(`${pat.label} (${f.path})`);
        if (!matchedHighRisk) clinicalOrSecurityFiles.push(f.path);
        break;
      }
    }
    for (const pat of SHARED_CONTRACT_PATTERNS) {
      if (pat.re.test(f.path)) {
        alignment = maxLevel(alignment, 'HIGH');
        touchedSurfaces.add('shared_contracts');
        alignmentReasons.push(`${pat.label} (${f.path})`);
        contractFiles.push(f.path);
        break;
      }
    }
    for (const pat of SALUTOGENIC_UX_PATTERNS) {
      if (pat.re.test(f.path)) {
        touchedSurfaces.add('salutogenic_ux');
        uxFiles.push(f.path);
        risk = maxLevel(risk, 'MEDIUM');
        break;
      }
    }
    if (f.path.startsWith('scripts/')) {
      risk = maxLevel(risk, 'MEDIUM');
    }
  }

  const totalChangedLines = totalAdded + totalDeleted;
  if (totalChangedLines > 350) {
    risk = maxLevel(risk, 'MEDIUM');
  }

  const nonDocBuckets = Array.from(buckets).filter((b) => b !== 'docs');
  if (nonDocBuckets.length >= 3) {
    alignment = maxLevel(alignment, 'HIGH');
    alignmentReasons.push(`Cross-workspace change spanning ${nonDocBuckets.length} surfaces (${nonDocBuckets.join(', ')})`);
  } else if (nonDocBuckets.length === 2) {
    alignment = maxLevel(alignment, 'MEDIUM');
    alignmentReasons.push(`Dual-surface change (${nonDocBuckets.join(', ')})`);
  }

  const loopCap = LOOP_LINE_CAPS[risk];
  const exceedsLoopCap = totalChangedLines > loopCap;

  // Domain Misfire Check: forbid wabi-sabi / duende / ostranenie on Clinical, FHIR, HIPAA, Security, or shared API contracts
  const requestedModes = parseRequestedModes(options.mode);
  const misfires = [];
  const hasHighRigorSurface =
    touchedSurfaces.has('clinical_core') ||
    touchedSurfaces.has('security_infra') ||
    touchedSurfaces.has('shared_contracts');

  if (hasHighRigorSurface && requestedModes.length > 0) {
    for (const m of requestedModes) {
      if (CLINICAL_MISFIRE_MODES.has(m)) {
        misfires.push(
          `Mode "${m}" is prohibited on Clinical CDS / FHIR R4 / HIPAA / Security / Contract surfaces (${clinicalOrSecurityFiles.concat(contractFiles).slice(0, 3).join(', ')}). Enforce "pilpul + shokunin + gemba" instead.`
        );
      }
    }
  }

  // Compute PocketGull Recommended Craft Chord
  const chord = [];
  if (touchedSurfaces.has('clinical_core') || touchedSurfaces.has('security_infra')) {
    chord.push('pilpul', 'shokunin', 'gemba');
  }
  if (alignment === 'HIGH') {
    chord.push('nemawashi');
  }
  if (touchedSurfaces.has('salutogenic_ux')) {
    chord.push('sprezzatura', 'ma', 'kintsugi');
  }
  if (chord.length === 0) {
    chord.push('fortel', 'shokunin');
  }
  chord.push('zanshin');
  const recommendedPosture = Array.from(new Set(chord)).join(' + ');

  // Tailored Automated Agent Stage Gates
  const requiredGates = ['npm run register:guard', 'npm run hygiene:audit', 'npm run sentinel:audit'];
  if (touchedSurfaces.has('clinical_core')) {
    requiredGates.push('npm run fhir:audit', 'npm run hipaa:ci-guard');
  }
  if (touchedSurfaces.has('security_infra')) {
    requiredGates.push('npm run observatory:audit', 'npm run hipaa:ci-guard');
  }
  if (fileStats.some((f) => f.path.startsWith('.agents/skills/'))) {
    requiredGates.push('npm run agy:verify');
  }
  if (fileStats.some((f) => f.path.startsWith('docs/') || f.path.endsWith('.md'))) {
    requiredGates.push('npm run docs:audit');
  }
  const uniqueGates = Array.from(new Set(requiredGates));

  // Four SCOPE Stages
  const stages = {
    initial:
      alignment === 'HIGH'
        ? 'HIGH Alignment: Upfront nemawashi contract & FDA 520(o) / HIPAA boundary alignment before implementation.'
        : alignment === 'MEDIUM'
          ? 'MEDIUM Alignment: Confirm cross-module interface expectations before editing.'
          : 'LOW Alignment: Well-specified local scope; proceed directly.',
    agent: `Automated PocketGull verifiers: ${uniqueGates.join(' && ')}`,
    developer:
      risk === 'HIGH'
        ? `HIGH Risk: Line-by-line human comprehension review (target <= ${loopCap} LOC per loop)${exceedsLoopCap ? ' [SLICE OR REVIEW HUNK-BY-HUNK: diff exceeds single-loop cap]' : ''}.`
        : risk === 'MEDIUM'
          ? `MEDIUM Risk: Behavioral & test-coverage review (target <= ${loopCap} LOC per loop).`
          : `LOW Risk: Rapid diff scan & automated gate confirmation (target <= ${loopCap} LOC per loop).`,
    independent:
      risk === 'HIGH' || alignment === 'HIGH'
        ? 'Independent clinical/security or architectural reviewer sign-off required with 4-line Oversight Record.'
        : risk === 'MEDIUM' || alignment === 'MEDIUM'
          ? 'Standard peer PR review with 4-line Oversight Record.'
          : 'Fast-lane async merge once automated CI checks pass.',
  };

  // Identify primary seam to challenge
  let seamToChallenge = 'Verify edge-case error paths and zero regressions across untouched workspaces.';
  if (clinicalOrSecurityFiles.some((p) => p.includes('server.ts') || p.includes('server.js'))) {
    seamToChallenge =
      'Inspect SSR/static host-redirect boundaries, deep SPA routes with query dots, and /ws/gemini-live mock isolation so test placeholders never leak into production paths.';
  } else if (touchedSurfaces.has('clinical_core')) {
    seamToChallenge =
      'Challenge FHIR R4 schema edge cases, physiological threshold boundaries, FDA 520(o) assistive-only framing, and HIPAA Safe Harbor Zero-ePHI scrubbing.';
  } else if (clinicalOrSecurityFiles.some((p) => p.startsWith('.github/workflows/'))) {
    seamToChallenge =
      'Verify workflow path-ignore filters and WASM cache paths do not skip mandatory security gates or leave stale wasm-bindgen glue.';
  } else if (touchedSurfaces.has('shared_contracts')) {
    seamToChallenge =
      'Verify downstream Angular, FastAPI, Flutter, and Tauri consumers remain synchronized with updated contracts and workspace skills.';
  } else if (touchedSurfaces.has('salutogenic_ux')) {
    seamToChallenge =
      'Verify RSNA mEDI < 10 lx dark-substrate contrast, 44px+ clinician hitboxes, tabular-nums vitals alignment, and zero-data-loss kintsugi offline fallback.';
  }

  const bucketList = Array.from(buckets);
  const surfaceSummary =
    bucketList.length > 0
      ? `${bucketList.join(', ')} (${[...new Set(riskReasons.concat(alignmentReasons))].slice(0, 3).join('; ') || 'local scoped edits'})`
      : 'clean working tree (0 changed files)';

  const oversightRecord = [
    `1. SCOPE Tier & Loop Cap: Risk=${risk} x Alignment=${alignment} | ${totalChangedLines} lines (+${totalAdded}/-${totalDeleted} across ${fileStats.length} files; loop cap <= ${loopCap} lines${exceedsLoopCap ? ', multi-hunk review required' : ''}) | Posture: ${recommendedPosture}`,
    `2. Decisions & Surface: ${surfaceSummary}`,
    `3. Established Assurance: ${uniqueGates.join(', ')}${misfires.length === 0 ? ' | Clinical/UX domain boundary verified (zero misfires)' : ' | DOMAIN MISFIRE DETECTED'}`,
    `4. Seam to Challenge: ${seamToChallenge}`,
  ];

  return {
    risk,
    alignment,
    totalAdded,
    totalDeleted,
    totalChangedLines,
    fileCount: fileStats.length,
    loopCap,
    exceedsLoopCap,
    buckets: bucketList,
    touchedSurfaces: Array.from(touchedSurfaces),
    recommendedPosture,
    requiredGates: uniqueGates,
    misfires,
    stages,
    oversightRecord,
  };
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

function readArgValue(args, flag) {
  const idx = args.indexOf(flag);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null;
}

function main() {
  const args = process.argv.slice(2);
  let diffText = '';
  let diffSource = 'working-tree';

  const diffFile = readArgValue(args, '--diff');
  if (diffFile) {
    diffText = diffFile === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(diffFile, 'utf8');
    diffSource = `file:${diffFile}`;
  } else if (args.includes('--staged')) {
    diffText = runGit(['diff', '--cached', '--no-color']);
    diffSource = 'git:staged';
  } else if (args.includes('--head')) {
    diffText = runGit(['diff', 'HEAD~1..HEAD', '--no-color']);
    diffSource = 'git:HEAD~1..HEAD';
  } else {
    diffText = runGit(['diff', '--cached', '--no-color']);
    if (diffText.trim()) {
      diffSource = 'git:staged';
    } else {
      diffText = runGit(['diff', 'HEAD', '--no-color']);
      if (diffText.trim()) {
        diffSource = 'git:HEAD';
      } else {
        diffText = runGit(['diff', 'HEAD~1..HEAD', '--no-color']);
        diffSource = 'git:HEAD~1..HEAD';
      }
    }
  }

  const result = evaluateScopeDiff(diffText, {
    riskFloor: readArgValue(args, '--risk'),
    alignmentFloor: readArgValue(args, '--alignment'),
    mode: readArgValue(args, '--mode'),
  });

  if (args.includes('--json')) {
    console.log(JSON.stringify({ diffSource, ...result }, null, 2));
  } else {
    console.log(`\n🧭 Pocket-Gull SCOPE Proportionate Escalation Triage (${diffSource})`);
    console.log('────────────────────────────────────────────────────────────────────');
    console.log(`  Initial Stage     : ${result.stages.initial}`);
    console.log(`  Agent Stage       : ${result.stages.agent}`);
    console.log(`  Developer Stage   : ${result.stages.developer}`);
    console.log(`  Independent Stage : ${result.stages.independent}`);
    console.log('\n📋 4-Line Clinical & Engineering Oversight Record (OSR)');
    console.log('────────────────────────────────────────────────────────────────────');
    for (const line of result.oversightRecord) {
      console.log(`  ${line}`);
    }
    console.log('');
  }

  if (result.misfires.length > 0) {
    for (const m of result.misfires) {
      console.error(`❌ [DOMAIN_MISFIRE] ${m}`);
    }
    process.exit(2);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main();
}
