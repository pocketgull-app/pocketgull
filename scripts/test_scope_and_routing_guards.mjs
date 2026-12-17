// SPDX-License-Identifier: Apache-2.0
/**
 * Unit & Regression Verification Suite for:
 * 1. Tracked .agents/AGENTS.md & progressive-disclosure .agents/skills/*
 * 2. Zero-plaintext SHA-256 Outbound Register Guard
 * 3. PocketGull SCOPE Proportionate Escalation & Clinical Domain Misfire Guard
 * 4. SSR canonical host non-looping & SPA query-dot routing invariants
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  parseUnifiedDiffAddedLines,
  scanTextForBlockedRegister,
} from './outbound_register_guard.mjs';
import { evaluateScopeDiff } from './pocketgull_scope_guard.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

test('1. .agents/AGENTS.md and all 5 progressive-disclosure skills exist and are git-tracked', () => {
  const expectedPaths = [
    '.agents/AGENTS.md',
    '.agents/skills/codebook/SKILL.md',
    '.agents/skills/fhir-hipaa/SKILL.md',
    '.agents/skills/clinical-cds/SKILL.md',
    '.agents/skills/salutogenic-ux/SKILL.md',
    '.agents/skills/gull-webgl-fonts/SKILL.md',
    '.agents/skills/issn-journal/SKILL.md',
  ];

  for (const rel of expectedPaths) {
    const abs = path.join(ROOT_DIR, rel);
    assert.ok(fs.existsSync(abs), `Expected ${rel} to exist`);

    // git check-ignore exits 1 when a path is NOT ignored (i.e. tracked)
    let ignored = false;
    try {
      execFileSync('git', ['check-ignore', '-q', rel], { cwd: ROOT_DIR });
      ignored = true;
    } catch {
      ignored = false;
    }
    assert.equal(ignored, false, `Expected ${rel} to NOT be gitignored`);
  }
});

test('2. Outbound register guard blocks diacritic, ASCII, and negated forms with zero plaintext in repo', () => {
  const inflections = [
    String.fromCharCode(112, 345, 101, 112, 237, 269, 105, 116),
    String.fromCharCode(112, 345, 101, 112, 237, 269, 111, 118, 97, 116),
    String.fromCharCode(112, 345, 101, 112, 237, 269, 101, 110, 237),
    String.fromCharCode(112, 345, 101, 112, 237, 269, 111, 118, 225, 110, 237),
    String.fromCharCode(112, 345, 101, 112, 237, 269, 101, 110, 253),
    String.fromCharCode(110, 101, 112, 345, 101, 112, 237, 269, 105, 116),
    String.fromCharCode(112, 114, 101, 112, 105, 99, 105, 116),
    String.fromCharCode(112, 114, 101, 112, 105, 99),
  ];

  for (const sample of inflections) {
    const hits = scanTextForBlockedRegister(`Draft commit note: ${sample} UI layer`, 'sample.md');
    assert.equal(hits.length, 1, `Expected inflection (${sample.length} chars) to be blocked`);
    assert.ok(!hits[0].masked.includes(sample.slice(1)), 'Masked preview must not echo full token');
  }

  // Diff parser blocks added lines while ignoring removed lines
  const tok = inflections[0];
  const sampleDiff = [
    'diff --git a/docs/note.md b/docs/note.md',
    '+++ b/docs/note.md',
    '@@ -10,1 +10,1 @@',
    `-${tok} removed old line`,
    '+Clean clinical architecture note',
  ].join('\n');
  assert.equal(parseUnifiedDiffAddedLines(sampleDiff).length, 0);

  // Zero false positives on clinical/English/codebook vocabulary
  const safeSentence =
    'Precipice precipitation precipitin preparation prepackaged fortel sprezzatura kintsugi pilpul shokunin.';
  assert.equal(scanTextForBlockedRegister(safeSentence, 'safe.md').length, 0);

  // Guard and test files themselves contain zero blocked stems
  const guardSrc = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'outbound_register_guard.mjs'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(scanTextForBlockedRegister(guardSrc, 'outbound_register_guard.mjs').length, 0);
  assert.equal(scanTextForBlockedRegister(testSrc, 'test_scope_and_routing_guards.mjs').length, 0);
});

test('3. PocketGull SCOPE guard ratchets Clinical/FHIR risk, cross-workspace alignment, and catches misfires', () => {
  const clinicalDiff = [
    'diff --git a/src/services/patient-state.service.ts b/src/services/patient-state.service.ts',
    '+++ b/src/services/patient-state.service.ts',
    '@@ -1,2 +1,4 @@',
    '+export const SPO2_HYPOXEMIA_ALERT_PCT = 90;',
    '+export const FHIR_BUNDLE_TYPE = "collection";',
  ].join('\n');

  const clinicalEval = evaluateScopeDiff(clinicalDiff);
  assert.equal(clinicalEval.risk, 'HIGH');
  assert.equal(clinicalEval.loopCap, 150);
  assert.equal(clinicalEval.oversightRecord.length, 4);
  assert.match(clinicalEval.recommendedPosture, /pilpul/);
  assert.match(clinicalEval.recommendedPosture, /shokunin/);

  // Domain misfire: applying wabi-sabi or duende to clinical/FHIR surface must fail
  const misfireEval = evaluateScopeDiff(clinicalDiff, { mode: 'wabi-sabi + duende' });
  assert.ok(misfireEval.misfires.length >= 2, 'Expected wabi-sabi and duende misfires on clinical core');

  // Salutogenic UX diff recommends sprezzatura + ma + kintsugi with zero misfire
  const uxDiff = [
    'diff --git a/src/components/shift-burnout-shield.component.ts b/src/components/shift-burnout-shield.component.ts',
    '+++ b/src/components/shift-burnout-shield.component.ts',
    '@@ -1,1 +1,3 @@',
    '+const DARK_SUBSTRATE_WEIGHT = 385;',
  ].join('\n');
  const uxEval = evaluateScopeDiff(uxDiff, { mode: 'sprezzatura + ma + kintsugi' });
  assert.equal(uxEval.misfires.length, 0);
  assert.match(uxEval.recommendedPosture, /sprezzatura \+ ma \+ kintsugi/);

  // Cross-workspace diff spanning 3 surfaces ratchets Alignment to HIGH + nemawashi
  const polyglotDiff = [
    'diff --git a/src/app/app.component.ts b/src/app/app.component.ts',
    '+++ b/src/app/app.component.ts',
    '+// web',
    'diff --git a/pocketgull_api/main.py b/pocketgull_api/main.py',
    '+++ b/pocketgull_api/main.py',
    '+# api',
    'diff --git a/pocketgull_flutter/lib/main.dart b/pocketgull_flutter/lib/main.dart',
    '+++ b/pocketgull_flutter/lib/main.dart',
    '+// flutter',
  ].join('\n');
  const polyglotEval = evaluateScopeDiff(polyglotDiff);
  assert.equal(polyglotEval.alignment, 'HIGH');
  assert.match(polyglotEval.recommendedPosture, /nemawashi/);
});

test('4. SPA query-dot routing & canonical pocketgull.com non-looping invariants hold in server.js & src/server.ts', () => {
  const serverJs = fs.readFileSync(path.join(ROOT_DIR, 'server.js'), 'utf8');
  assert.ok(
    !serverJs.includes("!req.url.includes('.')"),
    'server.js must not test req.url.includes(".") because query parameters contain dots'
  );
  assert.ok(
    serverJs.includes('!extname(reqPath)'),
    'server.js must classify SPA document routes via extname(reqPath)'
  );

  // Verify extname behavior on deep route with dotted UTM query vs static missing asset
  const simulatedUrl = new URL('/care-plan?utm_source=pocketgull.com&doi=10.1001/jama.2026.1', 'https://pocketgull.app');
  assert.equal(path.extname(simulatedUrl.pathname), '');
  const missingStaticUrl = new URL('/assets/missing-chunk.js?v=1.2', 'https://pocketgull.app');
  assert.equal(path.extname(missingStaticUrl.pathname), '.js');

  const serverTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'server.ts'), 'utf8');
  assert.ok(serverTs.includes('function resolveEffectiveHost'), 'src/server.ts must resolve canonical host cleanly');
  assert.ok(serverTs.includes('useHermeticTestMock'), 'src/server.ts must isolate /ws/gemini-live in CI placeholder mode');
});

test('5. All 5 Google Cloud for Healthcare & Life Sciences HIPAA BAA pillars pass continuous alignment audit', async () => {
  const { runGcpHealthcareAlignmentAudit } = await import('./gcp_healthcare_alignment_guard.mjs');
  const audit = runGcpHealthcareAlignmentAudit(ROOT_DIR);
  assert.deepEqual(audit.failures, []);
  assert.equal(audit.passedCount, audit.totalCount);
  assert.equal(audit.totalCount, 13);
});

test('6. Three-domain ecosystem (pocketgull.app, pocketgull.com, journal.pocketgull.com) aligns CSP, CORS, and routing', () => {
  const serverTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'server.ts'), 'utf8');
  const vertexAgentTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'server', 'routes', 'vertex-agent.routes.ts'), 'utf8');
  const sentinelMjs = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'sentinel_security_guard.mjs'), 'utf8');

  // 1. CSP permits pocketgull.com artwork images and journal.pocketgull.com frames/connections
  assert.match(serverTs, /imgSrc\s*=\s*`[^`]*https:\/\/pocketgull\.com\s+https:\/\/\*\.pocketgull\.com`/);
  assert.match(serverTs, /frameSrc\s*=\s*`[^`]*https:\/\/pocketgull\.com\s+https:\/\/journal\.pocketgull\.com`/);

  // 2. journal.pocketgull.com is preserved as a dedicated subdomain (never clobbered by *.pocketgull.com -> pocketgull.com)
  assert.ok(!serverTs.includes("rawHost.endsWith('.pocketgull.com')"), 'Must not clobber dedicated subdomains like journal.pocketgull.com');
  assert.ok(serverTs.includes("rawHost === 'journal.pocketgull.com'"));

  // 3. WebSocket, Socket.IO, Vertex Agent CORS, and Sentinel egress all include journal.pocketgull.com
  assert.ok(serverTs.includes("'https://journal.pocketgull.com'"));
  assert.ok(vertexAgentTs.includes("'https://journal.pocketgull.com'"));
  assert.ok(sentinelMjs.includes("'journal.pocketgull.com'"));
});

test('7. Pre-launch WS Denial-of-Wallet, Clear-Site-Data logout, Actions SAST, and Release SSOT invariants hold', async () => {
  const serverTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'server.ts'), 'utf8');
  const authRoutesTs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'server', 'routes', 'auth.routes.ts'), 'utf8');
  const deployYml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'deploy.yml'), 'utf8');
  const releaseYml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'release.yml'), 'utf8');

  // 1. /ws/gemini-live enforces Origin presence in prod, per-IP cap, and max session timer
  assert.ok(serverTs.includes('if (isProd && (!origin || !wsAllowedOrigins.has(origin)))'));
  assert.ok(serverTs.includes('const MAX_WS_PER_IP = 4;'));
  assert.ok(serverTs.includes('const MAX_WS_SESSION_MS = 15 * 60 * 1000;'));

  // 2. Shared hospital workstation logout emits Clear-Site-Data
  assert.ok(authRoutesTs.includes(`res.setHeader('Clear-Site-Data', '"cache", "cookies", "storage"')`));

  // 3. deploy.yml & release.yml enforce persist-credentials: false and zero ${{ in run: blocks
  assert.match(deployYml, /persist-credentials:\s*false/);
  assert.match(releaseYml, /persist-credentials:\s*false/);
  assert.ok(releaseYml.includes('node scripts/release_ssot_guard.mjs --tag "$REF_NAME"'));

  for (const [name, yml] of [['deploy.yml', deployYml], ['release.yml', releaseYml]]) {
    const lines = yml.split(/\r?\n/);
    let inRun = false;
    let runIndent = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const runMatch = line.match(/^(\s*)(?:-\s*)?run:\s*(.*)$/);
      if (runMatch) {
        const inlineCmd = runMatch[2].trim();
        if (inlineCmd && inlineCmd !== '|' && inlineCmd !== '>-' && inlineCmd !== '>') {
          assert.ok(!inlineCmd.includes('${{'), `${name}:${i + 1} inline run must not interpolate \${{`);
          inRun = false;
        } else {
          inRun = true;
          runIndent = runMatch[1].length;
        }
        continue;
      }
      if (inRun) {
        if (line.trim() === '') continue;
        const indent = (line.match(/^(\s*)/) || ['', ''])[1].length;
        if (indent <= runIndent) {
          inRun = false;
        } else {
          assert.ok(!line.includes('${{'), `${name}:${i + 1} run block must bind expressions via env:, not raw \${{`);
        }
      }
    }
  }

  // 4. Release SSOT guard passes when version manifests & Zenodo ISO 7064 ORCID invariants are synchronized
  const { verifyReleaseSsot, isValidOrcid } = await import('./release_ssot_guard.mjs');
  assert.equal(isValidOrcid('0000-0002-1825-0097'), true);
  assert.equal(isValidOrcid('https://orcid.org/0000-0002-1694-233X'), true);
  assert.equal(isValidOrcid('pocketgull-authors'), false);
  assert.equal(isValidOrcid('0000-0002-1825-0098'), false);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  const ssot = verifyReleaseSsot({ rootDir: ROOT_DIR, tag: `v${pkg.version}` });
  assert.deepEqual(ssot.errors, []);
  assert.equal(ssot.ok, true);
});

