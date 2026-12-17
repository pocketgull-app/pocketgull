// SPDX-License-Identifier: Apache-2.0
/**
 * Host-Path & Founder-Identity Hygiene Guard
 *
 * Prevents local workstation paths (e.g. C:\Users\<name>, /Users/<name>) and
 * legacy personal references from entering tracked source, docs, or scripts.
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE = process.cwd();
const SCAN_ROOTS = [
  'src', 'docs', 'scripts', 'packages', 'adapters',
  'README.md', 'package.json', '.zenodo.json'
];
const TEXT_EXTS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.txt',
  '.html', '.css', '.scss', '.ps1', '.py', '.dart', '.yml', '.yaml', '.sh',
  '.toml', '.rs', '.go', '.swift'
]);

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', '.angular', 'coverage', '.lighthouseci', 'target', '.cache'
]);

// Generic placeholder usernames allowed in documentation/examples/CI runners
const ALLOWED_PLACEHOLDER_USERS = new Set([
  'user', 'username', 'yourname', 'your-user', 'your_user',
  'runner', 'node', 'app', 'admin', 'developer', 'dev', 'example',
  'postgres', 'ubuntu', 'vscode', 'codespace', '<user>', '<username>'
]);

const HOST_PATH_REGEX =
  /(?:[A-Za-z]:[/\\]Users[/\\]|\/mnt\/[a-z]\/Users\/|(?<![A-Za-z0-9_/-])\/Users\/|(?<![A-Za-z0-9_/-])\/home\/)([A-Za-z0-9._<>-]+)/g;

const GLOBAL_PERSONAL_PATTERNS = [
  {
    regex: /\bPhil(?:lip)?\s+(?:Arthur\s+)?Gear\b/i,
    reason: 'Personal founder name detected (use institutional "The PocketGull Project Authors" or "PocketGull LLC")'
  },
  {
    regex: /\bGear,\s*Phil(?:lip)?\b/i,
    reason: 'Personal founder citation detected (use "{The PocketGull Project Authors}")'
  },
  {
    regex: /\b0009-0008-1372-5381\b/,
    reason: 'Personal ORCID detected (omit "orcid" for institutional authors or use test fixture "0000-0002-1825-0097")'
  }
];

const LEGACY_PERSONAL_SRC_PATTERNS = [
  {
    regex: /github\.com\/philgear\/InsightSpark/i,
    reason: 'Legacy personal repository URL (use https://github.com/pocketgull-app/pocketgull)'
  },
  {
    regex: /[A-Za-z0-9._%+-]+@gmail\.com\b/i,
    reason: 'Personal @gmail.com address in src/ (use @example.org for mocks or @pocketgull.app for org aliases)'
  }
];

function collectFiles(targetPath, out = []) {
  const full = path.resolve(WORKSPACE, targetPath);
  if (!fs.existsSync(full)) return out;
  const stat = fs.statSync(full);
  if (stat.isFile()) {
    out.push(full);
    return out;
  }
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const child = path.join(full, entry.name);
    if (entry.isDirectory()) {
      collectFiles(child, out);
    } else if (TEXT_EXTS.has(path.extname(entry.name).toLowerCase()) || entry.name === 'OWNERS') {
      out.push(child);
    }
  }
  return out;
}

const violations = [];
const files = [];
for (const root of SCAN_ROOTS) {
  collectFiles(root, files);
}

for (const file of files) {
  const rel = path.relative(WORKSPACE, file).replace(/\\/g, '/');
  // Skip this guard script itself (contains regex documentation patterns)
  if (rel === 'scripts/host_path_hygiene_guard.mjs') continue;

  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Check absolute host workstation paths everywhere
    HOST_PATH_REGEX.lastIndex = 0;
    let match;
    while ((match = HOST_PATH_REGEX.exec(line)) !== null) {
      const userSegment = (match[1] || '').toLowerCase();
      if (!ALLOWED_PLACEHOLDER_USERS.has(userSegment)) {
        violations.push({
          file: rel,
          line: i + 1,
          reason: `Hardcoded host workstation path (${match[0]}). Use repo-relative paths or env vars ($env:USERPROFILE, os.path.expanduser).`
        });
      }
    }

    // 2. Check global personal founder attribution everywhere
    for (const rule of GLOBAL_PERSONAL_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push({
          file: rel,
          line: i + 1,
          reason: rule.reason
        });
      }
    }

    // 3. Check legacy personal references in runtime src/
    if (rel.startsWith('src/')) {
      for (const rule of LEGACY_PERSONAL_SRC_PATTERNS) {
        if (rule.regex.test(line)) {
          violations.push({
            file: rel,
            line: i + 1,
            reason: rule.reason
          });
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`\n❌ Host-Path & Founder-Identity Hygiene Guard FAILED (${violations.length} violation(s)):\n`);
  for (const v of violations.slice(0, 30)) {
    console.error(`  - ${v.file}:${v.line} — ${v.reason}`);
  }
  if (violations.length > 30) {
    console.error(`  ... and ${violations.length - 30} more.`);
  }
  process.exit(1);
}

console.log(`✅ Host-Path & Founder-Identity Hygiene Guard passed (${files.length} files scanned, 0 violations).`);
process.exit(0);
