// SPDX-License-Identifier: Apache-2.0
/**
 * Deterministic Source-to-WASM Build Pipeline for `packages/gull-render-rs`
 *
 * Compiles `gull_render_rs_bg.wasm` directly from checked-in Rust/WGSL source
 * (`packages/gull-render-rs`) at build time so zero pre-compiled binary
 * executables are stored in Git (OSSF Scorecard Binary-Artifacts 10/10).
 */

import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CRATE_DIR = path.join(ROOT_DIR, 'packages', 'gull-render-rs');
const CARGO_TOML = path.join(CRATE_DIR, 'Cargo.toml');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'wasm', 'gull-render-rs');
const OUT_WASM = path.join(OUT_DIR, 'gull_render_rs_bg.wasm');
const SRC_WASM_DIR = path.join(ROOT_DIR, 'src', 'wasm', 'gull-render-rs');
const SRC_WASM_JS = path.join(SRC_WASM_DIR, 'gull_render_rs.js');
const SRC_WASM_DTS = path.join(SRC_WASM_DIR, 'gull_render_rs.d.ts');

const WASM_BINDGEN_VERSION = '0.2.100';
const WASM_BINDGEN_SHA256 = {
  'aarch64-apple-darwin': '69f25cb910de7e19777b3f93347f5e62a64c8f81709b41ba7242d00a9543573c',
  'x86_64-apple-darwin': '72289c54f63d2a2723aacfb38e7b22044d6aebc849ddee40172cda0e74be4107',
  'x86_64-unknown-linux-musl': '63d6a38deb65bd7023c02bdf382ab66b0d2c0241c8582fd3413b5a808b8aeb5b',
  'aarch64-unknown-linux-gnu': '52552984965fbd125efc6be052b3cb8872fb3c69559e4ec7775cbff64ed440cf',
  'x86_64-pc-windows-msvc': '54a3fb947464388a468ade86d65ffa334d6d2c74b7982723b34ecf6ec8c213d8'
};

function latestMtimeMs(dirOrFile) {
  const st = fs.statSync(dirOrFile);
  if (st.isFile()) return st.mtimeMs;
  let max = st.mtimeMs;
  for (const entry of fs.readdirSync(dirOrFile, { withFileTypes: true })) {
    if (entry.name === 'target') continue;
    const m = latestMtimeMs(path.join(dirOrFile, entry.name));
    if (m > max) max = m;
  }
  return max;
}

function isWasmUpToDate() {
  if (!fs.existsSync(OUT_WASM) || !fs.existsSync(SRC_WASM_JS)) return false;
  const wasmStat = fs.statSync(OUT_WASM);
  if (wasmStat.size < 1024) return false;
  const srcMtime = Math.max(
    latestMtimeMs(CARGO_TOML),
    latestMtimeMs(path.join(CRATE_DIR, 'src'))
  );
  if (wasmStat.mtimeMs < srcMtime) return false;

  // Verify every `wbg` import in the compiled .wasm binary exists in src/wasm/gull-render-rs/gull_render_rs.js
  try {
    const wasmBytes = fs.readFileSync(OUT_WASM);
    const jsGlue = fs.readFileSync(SRC_WASM_JS, 'utf8');
    const mod = new WebAssembly.Module(wasmBytes);
    for (const imp of WebAssembly.Module.imports(mod)) {
      if (imp.module === 'wbg' && !jsGlue.includes(imp.name)) {
        return false;
      }
    }
  } catch {
    return false;
  }
  return true;
}

function resolveHostTriple() {
  const plat = process.platform;
  const arch = process.arch;
  if (plat === 'darwin' && arch === 'arm64') return 'aarch64-apple-darwin';
  if (plat === 'darwin' && arch === 'x64') return 'x86_64-apple-darwin';
  if (plat === 'linux' && arch === 'x64') return 'x86_64-unknown-linux-musl';
  if (plat === 'linux' && arch === 'arm64') return 'aarch64-unknown-linux-gnu';
  if (plat === 'win32' && arch === 'x64') return 'x86_64-pc-windows-msvc';
  throw new Error(`Unsupported host platform for prebuilt wasm-bindgen: ${plat}/${arch}`);
}

function downloadBufferOnce(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    if (redirectsLeft < 0) return reject(new Error('Too many HTTP redirects'));
    const req = https.get(
      url,
      { headers: { 'User-Agent': 'PocketGull-Build/1.0' }, timeout: 30000 },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(downloadBufferOnce(nextUrl, redirectsLeft - 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          const err = new Error(`HTTP ${res.statusCode} fetching ${url}`);
          err.statusCode = res.statusCode;
          return reject(err);
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout fetching ${url}`));
    });
    req.on('error', reject);
  });
}

async function downloadBuffer(url, maxAttempts = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await downloadBufferOnce(url);
    } catch (err) {
      lastErr = err;
      const code = err && err.statusCode;
      const permanent4xx = typeof code === 'number' && code >= 400 && code < 500 && code !== 429;
      if (permanent4xx || attempt === maxAttempts) break;
      const delayMs = 600 * Math.pow(2, attempt - 1);
      console.warn(`⚠️  wasm-bindgen download attempt ${attempt}/${maxAttempts} failed (${err.message}); retrying in ${delayMs}ms...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

async function ensureWasmBindgen(cargoEnv) {
  const exeSuffix = process.platform === 'win32' ? '.exe' : '';
  const cacheDir = path.join(ROOT_DIR, '.cache', 'wasm-bindgen', WASM_BINDGEN_VERSION);
  const cachedBin = path.join(cacheDir, `wasm-bindgen${exeSuffix}`);

  if (fs.existsSync(cachedBin)) {
    return cachedBin;
  }

  // Check if matching wasm-bindgen 0.2.100 is already on PATH
  const probe = spawnSync(`wasm-bindgen${exeSuffix}`, ['--version'], {
    env: cargoEnv,
    encoding: 'utf8'
  });
  if (probe.status === 0 && (probe.stdout || '').trim().includes(WASM_BINDGEN_VERSION)) {
    return `wasm-bindgen${exeSuffix}`;
  }

  const triple = resolveHostTriple();
  const expectedSha = WASM_BINDGEN_SHA256[triple];
  const stem = `wasm-bindgen-${WASM_BINDGEN_VERSION}-${triple}`;
  const archiveUrl = `https://github.com/wasm-bindgen/wasm-bindgen/releases/download/${WASM_BINDGEN_VERSION}/${stem}.tar.gz`;

  console.log(`📦 Fetching verified wasm-bindgen ${WASM_BINDGEN_VERSION} (${triple})...`);
  const archiveBuf = await downloadBuffer(archiveUrl);
  const actualSha = crypto.createHash('sha256').update(archiveBuf).digest('hex');
  if (actualSha !== expectedSha) {
    throw new Error(
      `SHA-256 mismatch for ${stem}.tar.gz: expected ${expectedSha}, got ${actualSha}`
    );
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const archivePath = path.join(cacheDir, `${stem}.tar.gz`);
  fs.writeFileSync(archivePath, archiveBuf);

  execFileSync('tar', ['-xzf', archivePath, '-C', cacheDir, '--strip-components=1'], {
    stdio: 'inherit'
  });
  fs.unlinkSync(archivePath);

  if (process.platform !== 'win32') {
    fs.chmodSync(cachedBin, 0o755);
  }
  return cachedBin;
}

function parseRustMinor(env) {
  const res = spawnSync('rustc', ['--version'], { env, encoding: 'utf8' });
  if (res.status !== 0) return null;
  const m = (res.stdout || '').match(/rustc\s+(\d+)\.(\d+)/);
  if (!m) return null;
  return Number(m[1]) * 1000 + Number(m[2]);
}

async function main() {
  if (isWasmUpToDate()) {
    console.log('🦀 [Rust wgpu WASM] gull_render_rs_bg.wasm is up to date.');
    return;
  }

  const cargoBinDir = path.join(os.homedir(), '.cargo', 'bin');
  const cargoEnv = {
    ...process.env,
    PATH: fs.existsSync(cargoBinDir)
      ? `${cargoBinDir}${path.delimiter}${process.env.PATH || ''}`
      : process.env.PATH || ''
  };

  let useRustupStable = false;
  const rustVer = parseRustMinor(cargoEnv);

  // wgpu 24 requires rustc >= 1.82; also recover if rustup exists without an active default toolchain
  if (rustVer === null || rustVer < 1082) {
    const hasRustup = spawnSync('rustup', ['--version'], { env: cargoEnv, encoding: 'utf8' }).status === 0;
    if (!hasRustup) {
      throw new Error('Rust toolchain (`rustc` / `cargo` / `rustup`) not found on PATH.');
    }
    console.log('🦀 Ensuring Rust stable toolchain (>= 1.82) with wasm32-unknown-unknown...');
    execFileSync(
      'rustup',
      ['toolchain', 'install', 'stable', '--profile', 'minimal', '--target', 'wasm32-unknown-unknown'],
      { env: cargoEnv, stdio: 'inherit' }
    );
    useRustupStable = true;
  } else {
    const targets = spawnSync('rustup', ['target', 'list', '--installed'], {
      env: cargoEnv,
      encoding: 'utf8'
    });
    if (targets.status !== 0) {
      execFileSync(
        'rustup',
        ['toolchain', 'install', 'stable', '--profile', 'minimal', '--target', 'wasm32-unknown-unknown'],
        { env: cargoEnv, stdio: 'inherit' }
      );
      useRustupStable = true;
    } else if (!(targets.stdout || '').includes('wasm32-unknown-unknown')) {
      execFileSync('rustup', ['target', 'add', 'wasm32-unknown-unknown'], {
        env: cargoEnv,
        stdio: 'inherit'
      });
    }
  }

  console.log('🦀 [Rust wgpu WASM] Compiling packages/gull-render-rs -> wasm32-unknown-unknown...');
  const targetDir = path.join(CRATE_DIR, 'target');
  const cargoArgs = [
    'build',
    '--manifest-path',
    CARGO_TOML,
    '--target',
    'wasm32-unknown-unknown',
    '--release',
    '--target-dir',
    targetDir
  ];

  if (useRustupStable) {
    execFileSync('rustup', ['run', 'stable', 'cargo', ...cargoArgs], {
      cwd: ROOT_DIR,
      env: cargoEnv,
      stdio: 'inherit'
    });
  } else {
    execFileSync('cargo', cargoArgs, {
      cwd: ROOT_DIR,
      env: cargoEnv,
      stdio: 'inherit'
    });
  }

  const rawWasm = path.join(targetDir, 'wasm32-unknown-unknown', 'release', 'gull_render_rs.wasm');
  const wasmBindgenBin = await ensureWasmBindgen(cargoEnv);
  const tmpBindgenOut = fs.mkdtempSync(path.join(os.tmpdir(), 'gull-render-bindgen-'));

  try {
    execFileSync(
      wasmBindgenBin,
      ['--target', 'web', '--out-dir', tmpBindgenOut, rawWasm],
      { cwd: ROOT_DIR, env: cargoEnv, stdio: 'inherit' }
    );
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.copyFileSync(path.join(tmpBindgenOut, 'gull_render_rs_bg.wasm'), OUT_WASM);

    // Keep Angular's JS/TS wasm-bindgen glue strictly synchronized with the compiled WASM binary
    fs.mkdirSync(SRC_WASM_DIR, { recursive: true });
    const rawJs = fs.readFileSync(path.join(tmpBindgenOut, 'gull_render_rs.js'), 'utf8');
    const patchedJs = rawJs.replace(
      /new URL\(['"]gull_render_rs_bg\.wasm['"],\s*import\.meta\.url\)/g,
      "'/wasm/gull-render-rs/gull_render_rs_bg.wasm'"
    );
    fs.writeFileSync(SRC_WASM_JS, patchedJs, 'utf8');
    const genDts = path.join(tmpBindgenOut, 'gull_render_rs.d.ts');
    if (fs.existsSync(genDts)) {
      fs.copyFileSync(genDts, SRC_WASM_DTS);
    }

    const sizeKb = (fs.statSync(OUT_WASM).size / 1024).toFixed(1);
    console.log(`✅ [Rust wgpu WASM] Built gull_render_rs_bg.wasm (${sizeKb} KB) and synced JS/TS bindings.\n`);
  } finally {
    fs.rmSync(tmpBindgenOut, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ [Rust wgpu WASM] Source build failed:', err.message || err);
  process.exit(1);
});
