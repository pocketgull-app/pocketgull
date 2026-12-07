// SPDX-License-Identifier: Apache-2.0
/**
 * PocketGull HIPAA Zero-ePHI CI/CD Control Plane Guard (45 CFR §164.514 & §164.308)
 *
 * Enforces that the GitHub Actions CI/CD control plane remains strictly Zero-ePHI
 * and free of change-control bypasses:
 *  1. Scans test fixtures, demo data, and workflow definitions for unmasked SSNs
 *     and live secret patterns.
 *  2. Verifies CI workflows do not exclude `scripts/**` or `public/**` via paths-ignore.
 *  3. Verifies deploy workflow uses locked `npm ci` (never unlocked `npm install`).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const violations = [];

const SCAN_DIRS = ['e2e', 'tests', '.github/workflows'];
const SCAN_FILES = ['src/demo-data.ts'];
const ALLOWED_EXTENSIONS = new Set(['.ts', '.js', '.mjs', '.json', '.yml', '.yaml']);

// Matches real US SSNs excluding synthetic/test prefixes (000, 666, 9xx) and repeated-digit / sequential placeholders
const SSN_REGEX = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const REPEATED_DIGIT_SSN = /^(\d)\1\1-\1\1-\1\1\1\1$/;
const SEQUENTIAL_PLACEHOLDER_SSN = ['123', '45', '6789'].join('-');

function isSyntheticPlaceholderSsn(value) {
  return value === SEQUENTIAL_PLACEHOLDER_SSN || REPEATED_DIGIT_SSN.test(value);
}

const LIVE_SECRET_PATTERNS = [
  { name: 'Stripe Live Secret Key', regex: /\bsk_live_[0-9a-zA-Z]{16,}\b/g },
  { name: 'GitHub Classic PAT', regex: /\bghp_[0-9a-zA-Z]{36}\b/g },
  { name: 'Private Key PEM Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

function walkFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'tmp') continue;
      walkFiles(fullPath, out);
    } else if (ALLOWED_EXTENSIONS.has(path.extname(entry.name))) {
      out.push(fullPath);
    }
  }
  return out;
}

function scanFileForPhiAndSecrets(filePath) {
  const relPath = path.relative(ROOT, filePath).replaceAll('\\', '/');
  const content = fs.readFileSync(filePath, 'utf8');

  const ssnMatches = content.match(SSN_REGEX) || [];
  for (const match of ssnMatches) {
    if (!isSyntheticPlaceholderSsn(match)) {
      violations.push(`[§164.514 Zero-ePHI] Potential unmasked SSN pattern in ${relPath}`);
    }
  }

  for (const { name, regex } of LIVE_SECRET_PATTERNS) {
    regex.lastIndex = 0;
    if (regex.test(content)) {
      violations.push(`[§164.312(a) Secrets] Detected ${name} in ${relPath}`);
    }
  }
}

function auditWorkflowControls() {
  const ciPath = path.join(ROOT, '.github/workflows/ci.yml');
  const deployPath = path.join(ROOT, '.github/workflows/deploy.yml');

  if (fs.existsSync(ciPath)) {
    const ciText = fs.readFileSync(ciPath, 'utf8');
    if (/^\s*-\s*['"]?scripts\/\*\*['"]?/m.test(ciText)) {
      violations.push('[§164.308 Change Control] ci.yml must not ignore scripts/** in paths-ignore');
    }
    if (/^\s*-\s*['"]?public\/\*\*['"]?/m.test(ciText)) {
      violations.push('[§164.308 Change Control] ci.yml must not ignore public/** in paths-ignore');
    }
  }

  if (fs.existsSync(deployPath)) {
    const deployText = fs.readFileSync(deployPath, 'utf8');
    if (/\bnpm install\b/.test(deployText)) {
      violations.push('[§164.312(c) Integrity] deploy.yml must use deterministic `npm ci`, not `npm install`');
    }
  }
}

console.log('===============================================================');
console.log('🛡️  PocketGull HIPAA Zero-ePHI CI/CD Control Plane Guard');
console.log('===============================================================');

const filesToScan = [];
for (const dir of SCAN_DIRS) {
  walkFiles(path.join(ROOT, dir), filesToScan);
}
for (const f of SCAN_FILES) {
  const abs = path.join(ROOT, f);
  if (fs.existsSync(abs)) filesToScan.push(abs);
}

for (const file of filesToScan) {
  scanFileForPhiAndSecrets(file);
}
auditWorkflowControls();

if (violations.length > 0) {
  console.error(`\n❌ HIPAA CI/CD Guard FAILED (${violations.length} violation(s)):`);
  for (const v of violations) {
    console.error(`   - ${v}`);
  }
  process.exit(1);
}

console.log(`✅ Scanned ${filesToScan.length} CI/fixture/workflow files — 0 unmasked SSNs, 0 live secrets, 0 change-control bypasses.`);
process.exit(0);
