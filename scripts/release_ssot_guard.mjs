// SPDX-License-Identifier: Apache-2.0
/**
 * PocketGull Release Tag & SemVer Single-Source-of-Truth (SSOT) Guard
 *
 * Ensures package.json, src/version.ts (APP_VERSION), CITATION.cff, .zenodo.json
 * (including Apache-2.0 license parity), CHANGELOG.md, and any release git tag
 * (--tag vX.Y.Z) are strictly synchronized before signing or publishing releases.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Validate an ORCID identifier against ISO 7064 Mod 11-2 syntax and check digit.
 * Zenodo / InvenioRDM rejects non-ORCID strings (such as group slugs) on creators[].orcid.
 */
export function isValidOrcid(raw) {
  if (typeof raw !== 'string') return false;
  const clean = raw.trim().replace(/^https?:\/\/orcid\.org\//, '');
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(clean)) return false;
  const digits = clean.replace(/-/g, '');
  let total = 0;
  for (let i = 0; i < 15; i++) {
    total = (total + Number(digits[i])) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expectedCheck = result === 10 ? 'X' : String(result);
  return digits[15] === expectedCheck;
}

export function verifyReleaseSsot(options = {}) {
  const rootDir = options.rootDir || ROOT_DIR;
  const errors = [];

  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ssotVersion = String(pkg.version || '').trim();

  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ssotVersion)) {
    errors.push(`package.json version "${ssotVersion}" is not valid SemVer`);
  }

  // 1. Optional --tag vX.Y.Z check (invoked in release.yml on refs/tags/v*)
  if (options.tag) {
    const cleanTag = String(options.tag).trim().replace(/^refs\/tags\//, '');
    const expectedTag = `v${ssotVersion}`;
    if (cleanTag !== expectedTag) {
      errors.push(`Git release tag "${cleanTag}" does not match package.json SSOT "${expectedTag}"`);
    }
  }

  // 2. src/version.ts APP_VERSION parity
  const versionTsPath = path.join(rootDir, 'src', 'version.ts');
  if (fs.existsSync(versionTsPath)) {
    const versionTs = fs.readFileSync(versionTsPath, 'utf8');
    const match = versionTs.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    const appVer = match ? match[1] : '';
    if (appVer !== ssotVersion) {
      errors.push(`src/version.ts APP_VERSION ("${appVer}") does not match package.json ("${ssotVersion}")`);
    }
  } else {
    errors.push('src/version.ts is missing');
  }

  // 3. CITATION.cff version parity
  const citationPath = path.join(rootDir, 'CITATION.cff');
  if (fs.existsSync(citationPath)) {
    const citation = fs.readFileSync(citationPath, 'utf8');
    const match = citation.match(/^version:\s*["']?([^"'\r\n]+)["']?/m);
    const cffVer = match ? match[1].trim() : '';
    if (cffVer !== ssotVersion) {
      errors.push(`CITATION.cff version ("${cffVer}") does not match package.json ("${ssotVersion}")`);
    }
  } else {
    errors.push('CITATION.cff is missing');
  }

  // 4. .zenodo.json version, Apache-2.0 license parity & ISO 7064 ORCID check
  const zenodoPath = path.join(rootDir, '.zenodo.json');
  if (fs.existsSync(zenodoPath)) {
    const zenodo = JSON.parse(fs.readFileSync(zenodoPath, 'utf8'));
    if (zenodo.version !== ssotVersion) {
      errors.push(`.zenodo.json version ("${zenodo.version}") does not match package.json ("${ssotVersion}")`);
    }
    if (zenodo.license !== 'Apache-2.0') {
      errors.push(`.zenodo.json license ("${zenodo.license}") must be "Apache-2.0" to match package.json & CITATION.cff`);
    }
    if (!Array.isArray(zenodo.creators) || zenodo.creators.length === 0) {
      errors.push('.zenodo.json creators must be a non-empty array');
    } else {
      zenodo.creators.forEach((creator, idx) => {
        if (creator && creator.orcid !== undefined && !isValidOrcid(creator.orcid)) {
          errors.push(
            `.zenodo.json creators[${idx}].orcid ("${creator.orcid}") is not a valid ISO 7064 Mod 11-2 ORCID (omit "orcid" for organizational/group authors)`
          );
        }
      });
    }
  } else {
    errors.push('.zenodo.json is missing');
  }

  // 5. CHANGELOG.md heading check
  const changelogPath = path.join(rootDir, 'CHANGELOG.md');
  if (fs.existsSync(changelogPath)) {
    const changelog = fs.readFileSync(changelogPath, 'utf8');
    const escaped = ssotVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const headingRe = new RegExp(`^##\\s+\\[${escaped}\\]`, 'm');
    if (!headingRe.test(changelog)) {
      errors.push(`CHANGELOG.md is missing release section "## [${ssotVersion}]"`);
    }
  } else {
    errors.push('CHANGELOG.md is missing');
  }

  return {
    ok: errors.length === 0,
    version: ssotVersion,
    errors,
  };
}

function main() {
  const args = process.argv.slice(2);
  const tagIdx = args.indexOf('--tag');
  const tag = tagIdx !== -1 ? args[tagIdx + 1] : '';

  const res = verifyReleaseSsot({ tag });
  if (!res.ok) {
    console.error(`\n❌ [RELEASE SSOT GUARD] Failed (${res.errors.length} mismatch(es)):`);
    for (const err of res.errors) {
      console.error(`   - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `✅ [RELEASE SSOT GUARD] SemVer v${res.version} synchronized across package.json, src/version.ts, CITATION.cff, .zenodo.json (Apache-2.0), and CHANGELOG.md${tag ? ` (tag ${tag})` : ''}.`
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main();
}
