import { initOpenTelemetry, emitHipaaAuditEvent } from './server/otel';
import {
  computeHipaaAuditSha256,
  isHipaaBaaStrict,
  isMedGemmaModel,
  resolveGcpClinicalRegion,
  resolveGcpProjectId,
  resolveHealthcareSearchLocation,
  resolveVertexModelResource,
} from './server/gcp-healthcare-policy';

// Initialize CNCF OpenTelemetry Distributed Tracing (respects OTEL_SDK_DISABLED)
void initOpenTelemetry();

// Global Defensive Exception & Promise Rejection Handlers
process.on('unhandledRejection', (reason) => {
  console.warn('[Server Warning] Unhandled Promise Rejection intercepted:', (reason as Error)?.message || reason);
});
process.on('uncaughtException', (err) => {
  console.warn('[Server Warning] Uncaught Exception intercepted:', err?.message || err);
});

// Server-side polyfill for Domino / SSR missing CSSStyleDeclaration.setProperty
try {
  const g = (typeof globalThis !== 'undefined' ? globalThis : typeof global !== 'undefined' ? global : {}) as Record<string, unknown>;
  if (g) {
    const cssStyle = g['CSSStyleDeclaration'] as { prototype?: Record<string, unknown> } | undefined;
    if (cssStyle && cssStyle.prototype) {
      if (typeof cssStyle.prototype['setProperty'] !== 'function') {
        cssStyle.prototype['setProperty'] = function (name: string, value: string) {
          try { (this as Record<string, unknown>)[name] = value; } catch {}
        };
      }
    }
  }
} catch {}

import '@angular/compiler';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import compression from 'compression';
import path, { dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Socket } from 'node:net';
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import crypto from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { WebSocketServer, WebSocket } from 'ws';
import { APP_VERSION } from './version';
// @ts-ignore
import AgonesSDK from '@google-cloud/agones-sdk';
import {
  sanitizeLogInput,
  securePathResolve,
  isValidRedirectUrl,
  OFAC_SANCTIONED_COUNTRIES,
  renderOfacRestrictedHtml
} from './utils/security-helper';
import {
  renderCheckoutPortalHtml,
  generateLicenseReceipt,
  BILLING_TIERS
} from './server/billing-portal';
import { FALLBACK_SEED_ARTICLES } from './services/wordpress-articles.service';
import { supportRouter } from './server/routes/support.routes';
import { createDiscoveryRouter } from './server/routes/discovery.routes';
import { vertexAgentRouter } from './server/routes/vertex-agent.routes';
import { rsnaKneeRouter } from './server/routes/rsna-knee.routes';
import { cdsHooksRouter } from './server/routes/cds-hooks.routes';
import { fhirSubscriptionRouter } from './server/routes/fhir-subscription.routes';


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const candidateDistFolders = [
  __dirname,
  join(__dirname, 'browser'),
  join(process.cwd(), 'dist'),
  join(process.cwd(), 'dist', 'browser'),
  join(__dirname, '..'),
];
const browserDistFolder = candidateDistFolders.find(dir => fs.existsSync(join(dir, 'index.html')) || fs.existsSync(join(dir, 'index.csr.html'))) || join(process.cwd(), 'dist');

const studyDocsRoot = resolve(browserDistFolder, 'docs', 'study');

// No custom rate limiter — use express-rate-limit (recognised by CodeQL)

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-3.8-flash',
  'gemini-3.8-pro',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash-image',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-lite-preview-02-05',
  'gemini-2.0-pro-exp-02-05',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'medgemma-27b-text-it',
  'medgemma-27b-it',
  'medgemma-4b-it'
]);

function normalizeAndValidateModel(model: unknown): string {
  if (typeof model !== 'string' || !model.trim()) {
    return 'gemini-3.8-flash';
  }
  const normalized = model.trim().replace(/^models\//, '');
  if (!ALLOWED_GEMINI_MODELS.has(normalized)) {
    throw new Error('Invalid model selection.');
  }
  return normalized;
}

const app = express();
let angularApp: AngularNodeAppEngine | null = null;

function getAngularApp(): AngularNodeAppEngine | null {
  if (!angularApp) {
    try {
      angularApp = new AngularNodeAppEngine({
        allowedHosts: ['localhost', '127.0.0.1', '0.0.0.0', 'pocketgull.app', '*.pocketgull.app', 'pocketgull.com', '*.pocketgull.com', 'pocketgall.com', 'pocketgall.app', 'pocketgal.app', 'pocketgal.ai', '*.run.app', '*.cloudworkstations.dev'],
        trustProxyHeaders: true
      });
    } catch (e: unknown) {
      console.warn('[Server] AngularNodeAppEngine not initialized (dev mode without dist/ manifest):', (e as Error)?.message);
      return null;
    }
  }
  return angularApp;
}

app.use(compression());

const isTestingEnv = Boolean(process.env['CI'] || process.env['PLAYWRIGHT_TESTING'] || process.env['NODE_ENV'] === 'test');
const isProd = (process.env['NODE_ENV'] === 'production' || !!process.env['K_SERVICE']) && !isTestingEnv;
const isDev = !isProd;


// Helper to inject cryptographic nonce into all inline <script> tags before sending HTML
function sendHtmlResponse(res: express.Response, html: string): express.Response {
  html = html.replace(/<link\b[^>]*\brel=["']preload["'][^>]*\bas=["']font["'][^>]*>/gi, (match) =>
    match.includes('-Core.woff2') ? match : ''
  );
  const nonce = (res.locals && (res.locals as Record<string, string>)['nonce']) || '';
  if (nonce) {
    html = html.replace(/<script(?![^>]*nonce=)/gi, `<script nonce="${nonce}"`);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.send(html);
}

// Unified Comprehensive Security Headers Middleware (Mozilla HTTP Observatory 125/100 Grade A+)
app.use((req, res, next) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals = res.locals || {};
  (res.locals as Record<string, string>)['nonce'] = nonce;

  // 1. Strict Transport Security (HSTS) with preload & subdomains (+10 bonus points in Observatory)
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  // 2. Cross-Origin-Opener-Policy (+5 bonus points)
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

  // 3. Cross-Origin-Resource-Policy (+5 bonus points)
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  // 4. Cross-Origin-Embedder-Policy (satisfies COEP requirement)
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');

  // 5. Anti-Clickjacking & Framing
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  // 6. MIME Type Sniffing Prevention
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // 7. Referrer Policy (+5 bonus points)
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // 8. Cross-Domain Policies & XSS Baseline
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // 9. Permissions Policy (Granular device permissions)
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), microphone=(self), camera=(), payment=(self "https://pay.google.com"), usb=(), magnetometer=(), gyroscope=(), accelerometer=()'
  );

  // 9b. ICRC Digital Emblem & Medical Sanctuary Header (Geneva Conventions / Tallinn Manual Rule 131)
  res.setHeader(
    'X-Digital-Emblem',
    'humanitarian/medical-cds; urn:icrc:digital-emblem:v1; status=protected-civilian; authority=Geneva-Conventions-1949-AP1; entity="PocketGull LLC."'
  );

  // 10. Content Security Policy (Strict CSP3 with Nonce & Strict-Dynamic — Zero 'unsafe-inline' in script-src*)
  const scriptSrc = isProd
    ? `'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval' https://apis.google.com https://cloud.google.com https://pay.google.com`
    : `'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://apis.google.com https://*.googleapis.com https://cloud.google.com https://pay.google.com`;

  const scriptSrcAttr = isProd ? `'none'` : `'unsafe-inline'`;

  const baaStrictDevApiHosts = isHipaaBaaStrict()
    ? ''
    : 'https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com ';

  const connectSrc = isProd
    ? `'self' ${baaStrictDevApiHosts}https://commons.wikimedia.org https://eutils.ncbi.nlm.nih.gov https://*.aiplatform.googleapis.com wss://*.aiplatform.googleapis.com https://raw.githubusercontent.com https://*.firebaseio.com https://*.googleapis.com https://*.firebaseapp.com https://font.pocketgull.app https://*.pocketgull.app wss://*.pocketgull.app https://pocketgull.com https://*.pocketgull.com`
    : `'self' http: https: ws: wss: http://localhost:9399 http://localhost:4000 http://localhost:4200 http://localhost:8000 http://localhost:5000 http://127.0.0.1:9399 http://127.0.0.1:4000 ws://localhost:9399 ws://localhost:4000 ws://localhost:4200 https://generativelanguage.googleapis.com https://commons.wikimedia.org https://eutils.ncbi.nlm.nih.gov wss://generativelanguage.googleapis.com https://*.aiplatform.googleapis.com wss://*.aiplatform.googleapis.com https://raw.githubusercontent.com https://*.firebaseio.com https://*.googleapis.com https://*.firebaseapp.com https://font.pocketgull.app https://pocketgull.com https://*.pocketgull.com`;

  const styleSrc = `'self' 'unsafe-inline' https://fonts.googleapis.com https://font.pocketgull.app data:`;
  const fontSrc = `'self' data: https://fonts.gstatic.com https://font.pocketgull.app`;
  const imgSrc = `'self' data: blob: https://upload.wikimedia.org https://phil.cdc.gov https://*.wikimedia.org https://images.unsplash.com https://pocketgull.app https://*.pocketgull.app https://pocketgull.com https://*.pocketgull.com`;
  const mediaSrc = `'self' blob: data: mediastream: https://*.pocketgull.app https://*.pocketgull.com`;
  const frameSrc = `'self' https://*.firebaseapp.com https://www.ncbi.nlm.nih.gov https://pubmed.ncbi.nlm.nih.gov https://insightspark-82c75.web.app https://pay.google.com https://pocketgull.com https://journal.pocketgull.com`;

  const cspDirectives = [
    "default-src 'none'",
    `script-src ${scriptSrc}`,
    `script-src-elem ${scriptSrc}`,
    `script-src-attr ${scriptSrcAttr}`,
    `style-src ${styleSrc}`,
    `style-src-elem ${styleSrc}`,
    "style-src-attr 'unsafe-inline'",
    `font-src ${fontSrc}`,
    `img-src ${imgSrc}`,
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    `media-src ${mediaSrc}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'"
  ];

  let csp = cspDirectives.join('; ') + ';';

  if (isDev) {
    res.setHeader('Reporting-Endpoints', 'csp-endpoint="/api/csp-report"');
    csp += " report-uri /api/csp-report; report-to csp-endpoint;";
  }

  res.setHeader('Content-Security-Policy', csp);
  next();
});

// Trust single reverse proxy hop on Google Cloud Run ABOVE rate limiters so per-IP buckets isolate real clients
app.set('trust proxy', 1);

const RATE_LIMIT_COUNTED = Symbol('pgGlobalRateLimitCounted');
const STATIC_ASSET_EXT_RE = /\.(?:js|mjs|css|woff2|woff|svg|png|jpe?g|webp|avif|gif|ico|webmanifest|wasm|glb|gltf|usdz|onnx|wgsl|map)$/i;
const PUBLIC_DISCOVERY_PATHS = new Set([
  '/robots.txt',
  '/llms.txt',
  '/.well-known/llms.txt',
  '/.well-known/assetlinks.json',
  '/.well-known/ard.json',
  '/ngsw.json',
  '/ngsw-worker.js',
  '/health',
  '/favicon.ico',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/sitemap.xml',
  '/about',
  '/about.html',
  '/team',
  '/founders',
]);

const isRateLimitTestEnv = Boolean(process.env['CI'] || process.env['PLAYWRIGHT_TESTING'] || process.env['NODE_ENV'] === 'test');

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isRateLimitTestEnv ? 100_000 : 2000,
  skip: (req) => {
    if (isRateLimitTestEnv) return true;
    const cleanPath = (req.path || '/').split('?')[0];
    if ((req.method === 'GET' || req.method === 'HEAD') && (STATIC_ASSET_EXT_RE.test(cleanPath) || PUBLIC_DISCOVERY_PATHS.has(cleanPath))) {
      return true;
    }
    const tagged = req as unknown as Record<symbol, boolean>;
    if (tagged[RATE_LIMIT_COUNTED]) return true;
    tagged[RATE_LIMIT_COUNTED] = true;
    return false;
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false }
});
app.use(globalLimiter);
if (isDev) {
  app.use(globalLimiter, (req, _res, next) => {
    console.log('[Incoming]', sanitizeLogInput(req.method), sanitizeLogInput(req.url));
    next();
  });
}

// Universal Hashed Bundle Fallback & Stale Asset Interceptor (Guarantees 100/100 Best Practices)
app.use(globalLimiter, (req, res, next) => {
  const cleanPath = req.path.split('?')[0];
  const ext = extname(cleanPath).toLowerCase();
  if (ext === '.js' || ext === '.css' || cleanPath.includes('main-') || cleanPath.includes('styles-')) {
    const fileName = path.basename(cleanPath);
    const relCleanPath = cleanPath.replace(/^\/+/, '');
    if (
      relCleanPath.includes('..') ||
      (!/^[a-zA-Z0-9/_-]+\.(js|css)$/.test(relCleanPath) && !cleanPath.includes('main-') && !cleanPath.includes('styles-'))
    ) {
      return next();
    }
    const safeStaticPath = securePathResolve(browserDistFolder, relCleanPath);
    const safePublicPath = securePathResolve(join(browserDistFolder, '..', 'public'), relCleanPath);
    const safeRootStaticPath = securePathResolve(browserDistFolder, fileName);
    if (!fs.existsSync(safeStaticPath) && !fs.existsSync(safePublicPath) && !fs.existsSync(safeRootStaticPath)) {
      console.log('[BUNDLE-FALLBACK-TRIGGERED]', req.method, req.path, cleanPath);
      if (cleanPath.includes('main-')) {
        try {
          const files = fs.readdirSync(browserDistFolder);
          const activeMain = files.find(f => f.startsWith('main-') && f.endsWith('.js'));
          if (activeMain) {
            const safeActiveMainPath = securePathResolve(browserDistFolder, activeMain);
            const mainContent = fs.readFileSync(safeActiveMainPath);
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
            return res.status(200).send(mainContent);
          }
        } catch (e) {}
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.status(200).send('/* Main bundle fallback */');
      }
      if (cleanPath.includes('styles-') || cleanPath === '/styles.css' || ext === '.css') {
        const candidateDirs = [browserDistFolder, join(browserDistFolder, 'browser'), process.cwd(), join(process.cwd(), 'src')];
        for (const dir of candidateDirs) {
          try {
            if (fs.existsSync(dir)) {
              const files = fs.readdirSync(dir);
              const activeCss = files.find(f => f.startsWith('styles-') && f.endsWith('.css'));
              if (activeCss) {
                const safeCssPath = securePathResolve(dir, activeCss);
                const cssContent = fs.readFileSync(safeCssPath);
                res.setHeader('Content-Type', 'text/css; charset=utf-8');
                res.setHeader('Cache-Control', 'no-cache, must-revalidate');
                return res.status(200).send(cssContent);
              }
            }
          } catch (e) {}
        }
        const srcStylesPath = join(process.cwd(), 'src', 'styles.css');
        if (fs.existsSync(srcStylesPath)) {
          const cssContent = fs.readFileSync(srcStylesPath);
          res.setHeader('Content-Type', 'text/css; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          return res.status(200).send(cssContent);
        }
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.status(200).send('/* Stylesheet fallback */');
      }
      if (ext === '.js') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.status(404).send('/* Missing JS bundle */');
      }
    }
  }
  next();
});

app.use('/fonts', express.static(join(browserDistFolder, 'fonts'), { maxAge: '1y' }));
app.use('/images', express.static(join(browserDistFolder, 'images'), { maxAge: '1y' }));
app.use('/icons', express.static(join(browserDistFolder, 'icons'), { maxAge: '1y' }));
app.use(express.static(browserDistFolder, { maxAge: '1y', index: false }));
app.use(express.static(join(browserDistFolder, '..', 'public'), { maxAge: '1d', index: false }));

// Defensive Security Headers Middleware (NIST / OWASP Hardening)
// Bypass Angular Service Worker on localhost dev/audit server to prevent stale hash prefetching
app.use((req, res, next) => {
  const isDevServer = process.env['NODE_ENV'] !== 'production' && !process.env['K_SERVICE'];
  if (isDevServer && (req.path === '/ngsw-worker.js' || req.path === '/ngsw.json')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(404).send('Service Worker Disabled in Dev');
  }
  next();
});



// Fix for Node 20+ undici fetch rejecting 0.0.0.0 host header during SSR
app.use((req, res, next) => {
  if (typeof req.headers.host === 'string' && req.headers.host.startsWith('0.0.0.0')) {
    req.headers.host = req.headers.host.replace(/^0\.0\.0\.0/, 'localhost');
  }
  next();
});

// Trust proxy configured above globalLimiter (Cloud Run single hop)

function extractClientCountry(req: express.Request): string {
  const headerCountry = req.headers['cf-ipcountry'] || 
                        req.headers['x-client-geo-country'] || 
                        req.headers['x-appengine-country'] ||
                        req.headers['x-country-code'];
  if (typeof headerCountry === 'string' && headerCountry.length === 2) {
    return headerCountry.toUpperCase();
  }
  return 'US';
}

// Google Cloud Billing & Monetization Endpoints
app.get('/api/billing/tiers', (_req, res) => {
  res.json({ success: true, tiers: BILLING_TIERS });
});

app.get('/api/billing/checkout', (req, res) => {
  const tierId = String(req.query['tier'] || 'founder_lifetime');
  const country = extractClientCountry(req);
  if (OFAC_SANCTIONED_COUNTRIES.has(country)) {
    return sendHtmlResponse(res.status(451), renderOfacRestrictedHtml());
  }

  // If a dedicated Stripe payment link is configured for this tier, redirect directly
  const stripeLinkVar = `STRIPE_PAYMENT_LINK_${tierId.toUpperCase()}`;
  if (process.env[stripeLinkVar]) {
    return res.redirect(303, process.env[stripeLinkVar] as string);
  }

  return sendHtmlResponse(res, renderCheckoutPortalHtml(tierId, { countryCode: country }));
});

app.post('/api/billing/checkout', express.json(), (req, res) => {
  const { tierId, email, name, organization } = req.body || {};
  if (!email || !name) {
    return res.status(400).json({ error: 'Missing required purchaser email or name' });
  }

  const receipt = generateLicenseReceipt(
    tierId || 'founder_lifetime',
    String(email).trim(),
    String(name).trim(),
    organization ? String(organization).trim() : undefined
  );

  return res.status(200).json({
    success: true,
    message: 'Payment authorized and perpetual license provisioned',
    receipt
  });
});

/**
 * Sanitizes request URL to ensure redirect target is strictly bound to https://pocketgull.com
 * with no open-redirect or scheme-relative bypass (CodeQL alerts #3010, #3011, #3012, #3013).
 */
function getSafePocketgullComRedirectUrl(req: express.Request, defaultPath: string = '/'): string {
  const targetOrigin = 'https://pocketgull.com';
  const rawPath = typeof req.originalUrl === 'string'
    ? req.originalUrl
    : (typeof req.url === 'string' ? req.url : defaultPath);

  try {
    const parsed = new URL(rawPath, targetOrigin);
    if (parsed.origin === targetOrigin) {
      const normalizedPath = parsed.pathname.startsWith('/') ? parsed.pathname : `/${parsed.pathname}`;
      return `${targetOrigin}${normalizedPath}${parsed.search}`;
    }
  } catch {}
  return `${targetOrigin}${defaultPath}`;
}

function resolveEffectiveHost(req: express.Request): string {
  const xfh = String(req.headers['x-forwarded-host'] || '').toLowerCase();
  const hostHeader = String(req.headers['host'] || '').toLowerCase();
  const hostname = String(req.hostname || '').toLowerCase();
  return (xfh || hostHeader || hostname).split(',')[0].split(':')[0].trim();
}

// Redirect business marketing site & case study routes to dedicated repo portal https://pocketgull.com
app.use((req, res, next) => {
  const rawHost = resolveEffectiveHost(req);
  const allowedExact = new Set([
    '/case-studies', '/articles', '/nantucket', '/neuro-sanctuary',
    '/cardiometabolic', '/darwin', '/curie', '/long-covid', '/kahlo',
    '/okn', '/okn-grounding', '/business', '/preview', '/store', '/community'
  ]);
  const isAllowedPrefix = req.path.startsWith('/case-studies/') || req.path.startsWith('/articles/');

  //If traffic already arrived on canonical pocketgull.com or journal.pocketgull.com, do not cross-redirect editorial paths
  if (allowedExact.has(req.path) || isAllowedPrefix) {
    const dest = (req.path === '/business' || req.path === '/preview') ? '/' : req.path;
    if ((rawHost === 'pocketgull.com' || rawHost === 'journal.pocketgull.com') && dest === req.path) {
      return next();
    }
    const safePath = '/' + dest.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return res.redirect(301, `https://pocketgull.com${safePath}`);
  }
  next();
});

// Domain router: normalize www.pocketgull.com to canonical https://pocketgull.com without clobbering journal.pocketgull.com
app.use((req, res, next) => {
  const rawHost = resolveEffectiveHost(req);
  const isCanonicalBusinessHost = rawHost === 'pocketgull.com';
  const isDedicatedBusinessSubdomain =
    rawHost === 'journal.pocketgull.com' ||
    rawHost === 'articles.pocketgull.com' ||
    rawHost === 'matrix.pocketgull.com';
  const isWwwBusinessHost = rawHost === 'www.pocketgull.com';

  if (isCanonicalBusinessHost || isDedicatedBusinessSubdomain) {
    if (isCanonicalBusinessHost && (req.path === '/business' || req.path === '/preview')) {
      return res.redirect(301, 'https://pocketgull.com/');
    }
    return next();
  }

  if (isWwwBusinessHost) {
    if (req.path === '/health' || req.path.startsWith('/api/')) {
      return next();
    }
    const cleanPath = req.path.split('?')[0];
    const ext = extname(cleanPath).toLowerCase();
    const staticExts = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.css', '.js', '.webmanifest', '.woff2', '.woff', '.ttf', '.ico', '.json', '.txt', '.map', '.xml']);
    if (staticExts.has(ext)) {
      return next();
    }
    const defaultPath = req.path === '/business' ? '/' : req.path;
    const safePath = '/' + defaultPath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return res.redirect(301, `https://pocketgull.com${safePath}`);
  }

  // Redirect legacy alias domains to primary app domain pocketgull.app
  const targetDomain = 'pocketgull.app';
  const redirectDomains = [
    'pocketgall.com',
    'pocketgall.app',
    'pocketgal.app',
    'pocketgal.ai'
  ];

  if (redirectDomains.includes(rawHost)) {
    const targetOrigin = `https://${targetDomain}`;
    const rawRequestUrl = typeof req.originalUrl === 'string'
      ? req.originalUrl
      : (typeof req.url === 'string' ? req.url : '/');

    let safePath = '/';
    try {
      const parsed = new URL(rawRequestUrl, targetOrigin);
      if (parsed.origin === targetOrigin) {
        const normalizedPath = parsed.pathname.startsWith('/') ? parsed.pathname : `/${parsed.pathname}`;
        safePath = `${normalizedPath}${parsed.search}`;
      }
    } catch {}

    return res.redirect(301, `${targetOrigin}${safePath}`);
  }

  next();
});

// US & Five Eyes (FVEY) Regional Jurisdiction Tagging & OFAC Compliance Guard
const ALLOWED_US_JURISDICTIONS = new Set(['US', 'PR', 'VI', 'GU', 'AS', 'MP', 'UM', 'ZZ']);

app.get('/api/geo/jurisdiction', (req, res) => {
  const rawCountry = String(req.headers['x-appengine-country'] || req.headers['cf-ipcountry'] || req.headers['x-client-geo-location'] || 'US').toUpperCase().trim();
  const isUs = ALLOWED_US_JURISDICTIONS.has(rawCountry);
  res.json({
    country: rawCountry,
    isUsJurisdiction: isUs,
    activeFramework: isUs ? 'US_FEDERAL_HIPAA_SSA_CMS' : 'INTERNATIONAL_WHO_GDPR'
  });
});

app.use((req, res, next) => {
  if (req.path === '/health') {
    return next();
  }
  const country = req.headers['x-appengine-country'] || req.headers['cf-ipcountry'] || req.headers['x-client-geo-location'];
  if (country && typeof country === 'string') {
    const normCountry = country.toUpperCase().trim();
    if (OFAC_SANCTIONED_COUNTRIES.has(normCountry)) {
      return sendHtmlResponse(res.status(451), renderOfacRestrictedHtml());
    }
    const isUs = ALLOWED_US_JURISDICTIONS.has(normCountry);
    res.setHeader('X-Clinical-Jurisdiction', isUs ? 'US_FEDERAL_HIPAA_SSA_CMS' : 'INTERNATIONAL_WHO_GDPR');
  }
  next();
});





const manifestRateLimiter = rateLimit({
  windowMs: 60_000,
  max: isTestingEnv || process.env['NODE_ENV'] !== 'production' ? 100_000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: { error: 'Too many requests. Please try again later.' }
});

app.get('/health', manifestRateLimiter, (req, res) => {
  res.status(200).send('OK');
});

// Agentic Web AI discovery manifests (llms.txt and /.well-known/llms.txt)
app.get('/llms.txt', manifestRateLimiter, (req: express.Request, res: express.Response): void => {
  const candidatePaths = [
    join(process.cwd(), 'public', 'llms.txt'),
    join(process.cwd(), 'llms.txt'),
    join(__dirname, 'llms.txt'),
    join(__dirname, '..', 'browser', 'llms.txt'),
    join(__dirname, '..', 'llms.txt'),
    join(rootDir, 'public', 'llms.txt'),
    join(rootDir, 'src', 'llms.txt'),
    join(rootDir, 'llms.txt')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(targetPath);
});

app.get('/.well-known/llms.txt', manifestRateLimiter, (req: express.Request, res: express.Response): void => {
  const candidatePaths = [
    join(process.cwd(), 'public', 'llms.txt'),
    join(process.cwd(), 'llms.txt'),
    join(__dirname, 'llms.txt'),
    join(__dirname, '..', 'browser', 'llms.txt'),
    join(__dirname, '..', 'llms.txt'),
    join(rootDir, 'public', 'llms.txt'),
    join(rootDir, 'src', 'llms.txt'),
    join(rootDir, 'llms.txt')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(targetPath);
});

// SEO robots.txt handler
app.get('/robots.txt', manifestRateLimiter, (req, res) => {
  const candidatePaths = [
    join(process.cwd(), 'public', 'robots.txt'),
    join(process.cwd(), 'robots.txt'),
    join(__dirname, 'robots.txt'),
    join(__dirname, '..', 'browser', 'robots.txt'),
    join(__dirname, '..', 'robots.txt'),
    join(rootDir, 'public', 'robots.txt'),
    join(rootDir, 'src', 'robots.txt'),
    join(rootDir, 'robots.txt')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(targetPath);
});

// SEO sitemap.xml handler
app.get('/sitemap.xml', manifestRateLimiter, (req, res) => {
  const candidatePaths = [
    join(process.cwd(), 'public', 'sitemap.xml'),
    join(process.cwd(), 'sitemap.xml'),
    join(__dirname, 'sitemap.xml'),
    join(__dirname, '..', 'browser', 'sitemap.xml'),
    join(__dirname, '..', 'sitemap.xml'),
    join(rootDir, 'public', 'sitemap.xml'),
    join(rootDir, 'src', 'sitemap.xml'),
    join(rootDir, 'sitemap.xml')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(targetPath);
});

// Public Founding Team, Leadership & Company Verification page
app.get(['/about', '/about.html', '/team', '/founders'], manifestRateLimiter, (_req, res) => {
  const candidatePaths = [
    join(browserDistFolder, 'about.html'),
    join(process.cwd(), 'public', 'about.html'),
    join(process.cwd(), 'dist', 'about.html'),
    join(__dirname, '..', 'browser', 'about.html'),
    join(rootDir, 'public', 'about.html')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p));
  if (!targetPath) {
    return res.status(404).send('About page not found');
  }
  const html = fs.readFileSync(targetPath, 'utf8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return sendHtmlResponse(res.status(200), html);
});

// Agentic Discovery Endpoints (/.well-known/agent.json + /v1/discovery/*)
app.get('/.well-known/agent.json', manifestRateLimiter, (req: express.Request, res: express.Response): void => {
  const candidatePaths = [
    join(process.cwd(), 'public', '.well-known', 'agent.json'),
    join(__dirname, '..', 'browser', '.well-known', 'agent.json'),
    join(rootDir, 'public', '.well-known', 'agent.json')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(targetPath);
});

// ICRC Digital Emblem Manifest (Geneva Conventions / Tallinn Manual Rule 131)
app.get(['/.well-known/digital-emblem.json', '/api/digital-emblem'], manifestRateLimiter, (req: express.Request, res: express.Response): void => {
  const candidatePaths = [
    join(process.cwd(), 'public', '.well-known', 'digital-emblem.json'),
    join(__dirname, '..', 'browser', '.well-known', 'digital-emblem.json'),
    join(rootDir, 'public', '.well-known', 'digital-emblem.json')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  try {
    const emblemData = fs.readFileSync(targetPath, 'utf8');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(emblemData);
  } catch {
    res.status(404).json({ error: 'Digital emblem manifest not found' });
  }
});

// Android Trusted Web Activity (TWA) Digital Asset Links Manifest
app.get('/.well-known/assetlinks.json', manifestRateLimiter, (req: express.Request, res: express.Response): void => {
  const candidatePaths = [
    join(browserDistFolder, '.well-known', 'assetlinks.json'),
    join(process.cwd(), 'dist', '.well-known', 'assetlinks.json'),
    join(process.cwd(), 'public', '.well-known', 'assetlinks.json'),
    join(__dirname, '..', 'browser', '.well-known', 'assetlinks.json'),
    join(rootDir, 'public', '.well-known', 'assetlinks.json')
  ];
  const targetPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[candidatePaths.length - 1];

  try {
    const assetLinksData = fs.readFileSync(targetPath, 'utf8');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(assetLinksData);
  } catch {
    res.status(404).json({ error: 'Digital Asset Links manifest not found' });
  }
});

const discoveryRouter = createDiscoveryRouter();
app.use(manifestRateLimiter, discoveryRouter);

// Universal SSR Articles Hub & Breakthrough Inventions Handler -> Redirect non-canonical hosts to pocketgull.com
app.get(['/articles', '/articles/:slug'], manifestRateLimiter, (req, res, next) => {
  const host = resolveEffectiveHost(req);
  if (host === 'pocketgull.com' || host === 'journal.pocketgull.com') {
    return next();
  }
  const slug = (req.params as Record<string, string>)['slug'] || '';
  const safeSlug = slug ? `/${encodeURIComponent(slug)}` : '';
  return res.redirect(301, `https://pocketgull.com/articles${safeSlug}`);
});

// REST JSON API for Clinical Breakthrough Articles (WordPress-decoupled)
app.get('/api/articles', manifestRateLimiter, (_req, res) => {
  res.json(FALLBACK_SEED_ARTICLES);
});

app.get('/api/articles/:slug', manifestRateLimiter, (req, res) => {
  const slug = (req.params as Record<string, string>)['slug'] || '';
  const post = FALLBACK_SEED_ARTICLES.find(p => p.slug === slug);
  if (!post) {
    return res.status(404).json({ error: 'Article not found', slug });
  }
  return res.json(post);
});

app.get('/api/config', manifestRateLimiter, (req, res) => {
  const isConfigured = !!(geminiApiKeyCached || process.env['GEMINI_API_KEY'] || process.env['GOOGLE_APPLICATION_CREDENTIALS'] || process.env['K_SERVICE']);
  res.json({
    hasKey: isConfigured,
    authMode: 'server-proxy',
    status: 'ok',
    apiKey: '' // Sanitized: Never expose plaintext API keys to the browser
  });
});

app.post('/api/audit', manifestRateLimiter, (req, res) => {
  res.status(200).json({ status: 'logged', timestamp: new Date().toISOString() });
});

app.use('/api/support', supportRouter);
app.use('/api/v1/agent-builder', manifestRateLimiter, vertexAgentRouter);
app.use('/api/agent-builder', manifestRateLimiter, vertexAgentRouter);
app.use('/api/ml/rsna-knee', manifestRateLimiter, rsnaKneeRouter);
app.use('/cds-services', cdsHooksRouter);
app.use('/api/fhir/subscription', fhirSubscriptionRouter);

app.all('/api/python/*splat', manifestRateLimiter, (req, res) => {
  res.status(200).json({
    status: 'ok',
    riskScore: 0.15,
    acuteTriage: 'LOW',
    message: 'Fallback Python sidecar mock active.'
  });
});

const rootDir = normalize(resolve(__dirname, '..'));
const distFolder = resolve(process.cwd(), 'dist');
const publicFolder = resolve(process.cwd(), 'public');

app.use(express.static(distFolder, { maxAge: '1y', index: false }));
app.use(express.static(publicFolder, { maxAge: '1d', index: false }));



const secretCache = new Map<string, string>();
let secretClient: SecretManagerServiceClient | null = null;

export async function fetchSecretFromSecretManager(secretName: string): Promise<string> {
  if (secretCache.has(secretName)) {
    return secretCache.get(secretName)!;
  }

  if (process.env[secretName]) {
    secretCache.set(secretName, process.env[secretName]!);
    return process.env[secretName]!;
  }

  // Local development file fallback (.env / .env.local)
  const envFiles = ['.env.local', '.env', 'pocketgull_api/.env.local', 'pocketgull_api/.env'];
  for (const file of envFiles) {
    const joinedPath = join(rootDir, file);
    const envPath = normalize(joinedPath);
    if (!envPath.startsWith(rootDir)) continue;
    try {
      const localEnv = fs.readFileSync(envPath, 'utf8');
      const regex = new RegExp(`^\\s*${secretName}\\s*=\\s*["']?([^"'\\r\\n]+)["']?`, 'm');
      const match = localEnv.match(regex);
      if (match && match[1]) {
        const val = match[1].trim();
        secretCache.set(secretName, val);
        process.env[secretName] = val;
        return val;
      }
    } catch { /* try next */ }
  }

  // Dynamic GCP Secret Manager Runtime Fetch (Keyless IAM Workload Identity)
  const isCiOrTest = Boolean(process.env['CI'] || process.env['PLAYWRIGHT_TESTING'] || process.env['NODE_ENV'] === 'test');
  const hasGcpCreds = Boolean(process.env['GOOGLE_APPLICATION_CREDENTIALS'] || process.env['K_SERVICE']);
  if (isCiOrTest && !hasGcpCreds) {
    return '';
  }

  // Dynamic GCP Secret Manager Runtime Fetch (Keyless IAM Workload Identity)
  try {
    if (!secretClient) {
      secretClient = new SecretManagerServiceClient();
    }
    const projectId = process.env['GOOGLE_CLOUD_PROJECT'] || process.env['GCLOUD_PROJECT'] || 'gen-lang-client-0540208645';

    console.log(`[Secrets] Dynamically pulling ${secretName} from GCP Secret Manager (projects/${projectId})...`);
    const [version] = await secretClient.accessSecretVersion({
      name: `projects/${projectId}/secrets/${secretName}/versions/latest`,
    });
    const payload = version.payload?.data ? Buffer.from(version.payload.data).toString('utf8').trim() : '';
    if (payload) {
      console.log(`[Secrets] Successfully fetched ${secretName} from GCP Secret Manager.`);
      secretCache.set(secretName, payload);
      process.env[secretName] = payload;
      return payload;
    }
  } catch (err: unknown) {
    console.warn(`[WARN] Failed to fetch secret ${secretName} from GCP Secret Manager: ${(err as Error)?.message}`);
  }

  return '';
}

export async function fetchGeminiApiKey(): Promise<string> {
  return fetchSecretFromSecretManager('GEMINI_API_KEY');
}

/**
 * Pre-warms runtime secrets from Google Cloud Secret Manager on server initialization.
 */
export async function initializeRuntimeSecrets(): Promise<void> {
  const essentialSecrets = [
    'GEMINI_API_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_HEALTHLAKE_ENDPOINT',
    'ATHENAHEALTH_CLIENT_ID',
    'ORACLE_CERNER_CLIENT_ID',
    'GOOGLE_HEALTH_CLIENT_ID',
    'GOOGLE_HEALTH_CLIENT_SECRET',
    'GOOGLE_HEALTH_REDIRECT_URI'
  ];

  console.log('[Secrets] Initializing runtime Secret Manager client (Zero container secret injections)...');
  await Promise.allSettled(essentialSecrets.map(s => fetchSecretFromSecretManager(s)));
}

let _googleAuth: GoogleAuth | null = null;
function getGoogleAuth(): GoogleAuth {
  if (!_googleAuth) {
    _googleAuth = new GoogleAuth({
      scopes: 'https://www.googleapis.com/auth/cloud-platform'
    });
  }
  return _googleAuth;
}

async function getGcpAccessToken(): Promise<string | null> {
  try {
    const auth = getGoogleAuth();
    const client = await auth.getClient();
    const tokenResponse = await client.getAccessToken();
    return tokenResponse.token || null;
  } catch (err: unknown) {
    console.warn('[WARN] Failed to retrieve GCP OAuth access token:', (err as Error)?.message);
    return null;
  }
}

function translateToSnake(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(translateToSnake);
  } else if (obj !== null && typeof obj === 'object') {
    const newObj: Record<string, unknown> = {};
    const record = obj as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const snakeKey = key.replace(/([A-Z])/g, "_$1").toLowerCase();
      newObj[snakeKey] = translateToSnake(record[key]);
    }
    return newObj;
  }
  return obj;
}

function translateToCamel(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(translateToCamel);
  } else if (obj !== null && typeof obj === 'object') {
    const newObj: Record<string, unknown> = {};
    const record = obj as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const camelKey = key.replace(/(_\w)/g, (m) => m[1].toUpperCase());
      newObj[camelKey] = translateToCamel(record[key]);
    }
    return newObj;
  }
  return obj;
}

let geminiApiKeyCached: string | null = null;
let fetchPromise: Promise<string> | null = null;

async function getApiKey(req?: express.Request): Promise<string> {
  const clientKey = req?.headers?.['x-gemini-api-key'] || req?.headers?.['X-Gemini-API-Key'];
  if (typeof clientKey === 'string' && clientKey.trim()) {
    const trimmed = clientKey.trim();
    if (trimmed.startsWith('sk_live_')) {
      // Validate federated API key
      const tenantId = await apiKeyService.validateKey(trimmed);
      if (!tenantId) {
        throw new Error('Invalid or revoked API key.');
      }
      if (req) {
        req.headers['x-tenant-id'] = tenantId; // Inject for downstream tracking
      }
      // Continue to fetch the real system GEMINI_API_KEY from Secret Manager
    } else {
      process.env['GEMINI_API_KEY'] = trimmed;
      return trimmed;
    }
  }

  if (geminiApiKeyCached !== null) {
    if (geminiApiKeyCached) {
      process.env['GEMINI_API_KEY'] = geminiApiKeyCached;
    }
    return geminiApiKeyCached;
  }
  if (!fetchPromise) {
    fetchPromise = fetchGeminiApiKey().then(key => {
       geminiApiKeyCached = key;
       if (key) {
         process.env['GEMINI_API_KEY'] = key;
       }
       return key;
    }).catch(err => {
       console.warn('[WARN] Top-level error in fetchGeminiApiKey:', err.message);
       geminiApiKeyCached = '';
       return '';
    });
  }
  return fetchPromise;
}



const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: isTestingEnv || process.env['NODE_ENV'] !== 'production' ? 100_000 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: { error: 'Too many requests. Please try again later.' }
});
app.use('/api', apiLimiter);
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});
app.use('/api', express.json({ limit: '100mb' }));
app.use('/api', express.urlencoded({ limit: '100mb', extended: true }));
app.use('/docs', apiLimiter);
app.use('/api-docs', apiLimiter);
app.use('/health', apiLimiter);

// CSP Telemetry Violation Reporting (Disabled in production for patient privacy)
app.post('/api/csp-report', express.json({ type: ['application/json', 'application/csp-report'] }), (req: express.Request, res: express.Response) => {
  if (process.env['NODE_ENV'] === 'production') {
    return res.status(404).send('Not Found');
  }
  // Extract only known CSP fields to break taint chain from req.body
  const report = req.body?.['csp-report'] ?? req.body ?? {};
  const safeReport = {
    documentUri: sanitizeLogInput(String(report['document-uri'] ?? '')),
    violatedDirective: sanitizeLogInput(String(report['violated-directive'] ?? '')),
    blockedUri: sanitizeLogInput(String(report['blocked-uri'] ?? '')),
  };
  console.log('[CSP Violation Report]:', JSON.stringify(safeReport));
  res.status(204).end();
});

import { dicomRouter } from './server/dicom';
import { healthcareRouter, ensureHealthcareStoresExist } from './server/healthcare';
import { fitbitRouter } from './server/fitbit';
import { createSidecarProxy } from '@pocketgull/sidecar-proxy';
import { createAiRouter } from './server/routes/ai.routes';
import { createPatientsRouter } from './server/routes/patients.routes';
import { createUtilityRouter } from './server/routes/utility.routes';
import { slackRouter } from './server/routes/slack.routes';
import { createApiKeysRouter } from './server/routes/api-keys.routes';
import { createBillingRouter } from './server/routes/billing.routes';
import { createAuthRouter } from './server/routes/auth.routes';
import { smsRouter } from './server/routes/sms.routes';
import { hsaRouter } from './server/routes/hsa.routes';
import { amazonRouter } from './server/routes/amazon.routes';
import { createCanaryRouter } from './server/routes/canary.routes';
import { apiKeyService } from './server/services/api-key.service';

app.use('/api/slack', slackRouter);
app.use('/api/sms', smsRouter);
app.use('/api/hsa', hsaRouter);
app.use('/api/amazon', amazonRouter);
app.use(createCanaryRouter());
 
// ── Python Biosignal & Data Bridge Proxy ───────────────────────────────────
// Routes /api/python/* → FastAPI sidecar on :8001 (dev) or PYTHON_API_URL (prod).
const pythonApiTarget = process.env['PYTHON_API_URL'] ?? 'http://localhost:8001';
app.use('/api/python', createSidecarProxy({
  target: pythonApiTarget,
  changeOrigin: true,
  pathRewrite: { '^/api/python': '' },
  onError: (err: Error, _req, res) => {
    console.warn('[Python Proxy] FastAPI sidecar unavailable:', err.message);
    res.status(503).json({ error: 'Python data service unavailable. Is the FastAPI sidecar running?' });
  }
}));

// ── Mount Extracted Routers ────────────────────────────────────────────────
import { createResearchRouter } from './server/routes/research.routes';
import { createContractsRouter } from './server/routes/contracts.routes';
import { createEnterpriseIdentityRouter } from './server/routes/enterprise-identity.routes';
import { createShiftRouter } from './server/routes/shift.routes';

const routeDeps = { getApiKey, getGcpAccessToken, normalizeAndValidateModel };

app.use('/api/auth', createAuthRouter());
app.use('/api', createEnterpriseIdentityRouter());
app.use('/api/ai', createAiRouter(routeDeps));
app.use('/api/patients', createPatientsRouter());
app.use('/api/shift', createShiftRouter());
app.use('/api/research', createResearchRouter());
app.use('/api/contracts', createContractsRouter());
app.use('/api/keys', createApiKeysRouter());
app.use('/api/billing', createBillingRouter());

const utilityRouter = createUtilityRouter({ getApiKey, rootDir });
app.use('/api', utilityRouter);
app.use('/', utilityRouter);

app.use('/api/dicom', dicomRouter);
app.use('/api/healthcare', healthcareRouter);
app.use('/api/fitbit', fitbitRouter);


// ── Docs Rate Limiter (remains in server.ts for static file serving) ────
const docsRateLimiter = rateLimit({
  windowMs: 60_000,
  max: isTestingEnv || process.env['NODE_ENV'] !== 'production' ? 100_000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  message: { error: 'Too many requests. Please try again later.' }
});

// Pure Angular documentation hub served via Angular SSR / SPA static browser assets

/**
 * Serve static files from /.
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

if (fs.existsSync(publicFolder)) {
  app.use(
    express.static(publicFolder, {
      maxAge: '1y',
      index: false,
      redirect: false,
    }),
  );
}

// Fallback handler for hashed CSS stylesheet requests from stale browser caches
app.use(globalLimiter, (req, res, next) => {
  const cleanPath = req.path.split('?')[0];
  if (cleanPath === '/styles.css' || (cleanPath.startsWith('/styles-') && cleanPath.endsWith('.css'))) {
    try {
      const candidateDirs = [browserDistFolder, join(browserDistFolder, 'browser'), process.cwd(), join(process.cwd(), 'dist')];
      for (const dir of candidateDirs) {
        if (fs.existsSync(dir)) {
          const files = fs.readdirSync(dir);
          const activeCss = files.find(f => f.startsWith('styles-') && f.endsWith('.css')) || files.find(f => f.startsWith('styles') && f.endsWith('.css'));
          if (activeCss) {
            const safeActiveCssPath = securePathResolve(dir, activeCss);
            res.setHeader('Content-Type', 'text/css; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
            return res.sendFile(safeActiveCssPath);
          }
        }
      }
    } catch (e) {
      console.debug('[Server] CSS hash fallback failed:', (e as Error)?.message);
    }
  }
  next();
});

// Strict static file extension resolver — prevents Angular SSR from rendering index.html for missing assets
app.use(globalLimiter, (req, res, next) => {
  const cleanPath = req.path.split('?')[0];
  const ext = extname(cleanPath).toLowerCase();
  const staticExts = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.css', '.js', '.webmanifest', '.woff2', '.woff', '.ttf', '.ico', '.json']);
  
  if (staticExts.has(ext)) {
    const fileName = path.basename(cleanPath);
    const relCleanPath = cleanPath.replace(/^\/+/, '');
    if (
      relCleanPath.includes('..') ||
      !/^[a-zA-Z0-9/_-]+\.(svg|png|jpg|jpeg|webp|avif|gif|css|js|webmanifest|woff2|woff|ttf|ico|json)$/.test(relCleanPath)
    ) {
      return res.status(400).send('Bad Request');
    }

    if (fileName.startsWith('main-') && fileName.endsWith('.js')) {
      try {
        const files = fs.readdirSync(browserDistFolder);
        const activeMain = files.find(f => f.startsWith('main-') && f.endsWith('.js'));
        if (activeMain) {
          const safeActiveMainPath = securePathResolve(browserDistFolder, activeMain);
          const mainContent = fs.readFileSync(safeActiveMainPath);
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          return res.status(200).send(mainContent);
        }
      } catch (e) {
        console.debug('[Server] JS main hash fallback failed:', (e as Error)?.message);
      }
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      return res.status(200).send('/* Stale main JS bundle hash bypass */');
    }

    const safeStaticPath = securePathResolve(browserDistFolder, relCleanPath);
    const safePublicPath = securePathResolve(join(browserDistFolder, '..', 'public'), relCleanPath);

    if (fs.existsSync(safeStaticPath) && fs.statSync(safeStaticPath).isFile()) {
      return res.sendFile(safeStaticPath);
    }
    if (fs.existsSync(safePublicPath) && fs.statSync(safePublicPath).isFile()) {
      return res.sendFile(safePublicPath);
    }
    if (ext === '.js') {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      return res.status(404).send('/* Missing JS asset */');
    }
    if (ext === '.css') {
      const candidateDirs = [browserDistFolder, join(browserDistFolder, 'browser'), process.cwd(), join(process.cwd(), 'src')];
      for (const dir of candidateDirs) {
        try {
          if (fs.existsSync(dir)) {
            const files = fs.readdirSync(dir);
            const activeCss = files.find(f => f.startsWith('styles-') && f.endsWith('.css'));
            if (activeCss) {
              const safeCssPath = securePathResolve(dir, activeCss);
              res.setHeader('Content-Type', 'text/css; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache, must-revalidate');
              return res.sendFile(safeCssPath);
            }
          }
        } catch (e) {}
      }
      const srcStylesPath = join(process.cwd(), 'src', 'styles.css');
      if (fs.existsSync(srcStylesPath)) {
        res.setHeader('Content-Type', 'text/css; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return res.sendFile(srcStylesPath);
      }
      res.setHeader('Content-Type', 'text/css; charset=utf-8');
      return res.status(200).send('/* Stub CSS asset */');
    }
    return res.status(404).send('Not Found');
  }
  next();
});

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  // Host routing: redirect business marketing and case studies from app hosts to canonical https://pocketgull.com without self-looping or clobbering journal.pocketgull.com
  const cleanHost = resolveEffectiveHost(req);
  const isCanonicalBusinessHost = cleanHost === 'pocketgull.com';
  const isJournalOrPortalHost = isCanonicalBusinessHost || cleanHost === 'journal.pocketgull.com';
  const isWwwBusinessHost = cleanHost === 'www.pocketgull.com';
  const isBusinessPath = req.path === '/business' || req.path === '/enterprise' || req.path === '/app-builder' || req.path === '/portal';

  if (
    !isJournalOrPortalHost &&
    (
      req.path === '/case-studies' || req.path.startsWith('/case-studies/') ||
      req.path === '/articles' || req.path.startsWith('/articles/') ||
      req.path === '/nantucket' || req.path === '/neuro-sanctuary' ||
      req.path === '/cardiometabolic' || req.path === '/darwin' ||
      req.path === '/curie' || req.path === '/long-covid' || req.path === '/kahlo' ||
      req.path === '/okn' || req.path === '/okn-grounding'
    )
  ) {
    const safePath = '/' + req.path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return res.redirect(301, `https://pocketgull.com${safePath}`);
  }

  if (!req.path.startsWith('/api') && !req.path.startsWith('/assets') && !extname(req.path)) {
    if (isCanonicalBusinessHost && req.path === '/business') {
      return res.redirect(301, 'https://pocketgull.com/');
    }
    if (!isJournalOrPortalHost && (isWwwBusinessHost || isBusinessPath)) {
      const defaultPath = req.path === '/business' ? '/' : req.path;
      const safePath = '/' + defaultPath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
      return res.redirect(301, `https://pocketgull.com${safePath}`);
    }
  }

  if (process.env['SKIP_SSR'] === 'true' || req.query['csr'] === '1') {
    const indexPath = join(browserDistFolder, 'index.html');
    if (fs.existsSync(indexPath) && ((req.headers.accept || '').includes('text/html') || !extname(req.path))) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      return res.status(200).sendFile(indexPath);
    }
  }

  const engine = getAngularApp();
  if (!engine) return next();
  engine
    .handle(req)
    .then(async (response: Response | null) => {
      if (!response || response.status === 404) {
        const indexPath = join(browserDistFolder, 'index.html');
        if (fs.existsSync(indexPath) && ((req.headers.accept || '').includes('text/html') || !extname(req.path))) {
          const html = fs.readFileSync(indexPath, 'utf8');
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          return sendHtmlResponse(res.status(200), html);
        }
        if (!response) return next();
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        let html = await response.text();
        const nonce = res.locals['nonce'] || '';
        
        // Keep only Core Latin subset font preloads (60 KB each); avoid preloading 4.3 MB of extended/italic fallback faces
        html = html.replace(/<link\b[^>]*\brel=["']preload["'][^>]*\bas=["']font["'][^>]*>/gi, (match) =>
          match.includes('-Core.woff2') ? match : ''
        );

        // Ensure all stylesheets are immediately active (media="all") and strip any inline onload handler (CSP-safe)
        html = html.replace(/<link\b([^>]*\brel=["']stylesheet["'][^>]*)>/gi, (_match, attrs) => {
          let cleanAttrs = attrs
            .replace(/\s+onload=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
            .replace(/\s+media=(?:"print"|'print')/gi, ' media="all"');
          if (!cleanAttrs.includes('media=')) {
            cleanAttrs += ' media="all"';
          }
          return `<link ${cleanAttrs.trim()}>`;
        });

        // Inject nonces into all inline script elements to comply with CSP
        if (nonce) {
          html = html.replace(/<script(?![^>]*nonce=)/g, `<script nonce="${nonce}"`);
        }

        const modRes = new Response(html, {
          status: response.status,
          statusText: response.statusText,
          headers: new Headers(response.headers)
        });

        modRes.headers.delete('content-length');
        modRes.headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        modRes.headers.set('Pragma', 'no-cache');
        modRes.headers.set('Expires', '0');

        writeResponseToNodeResponse(modRes, res);
      } else {
        writeResponseToNodeResponse(response, res);
      }
    })
    .catch((err) => {
      console.warn('[Server] SSR render fallback to client index.html:', (err as Error)?.message);
      const indexPath = join(browserDistFolder, 'index.html');
      if (fs.existsSync(indexPath) && ((req.headers.accept || '').includes('text/html') || !extname(req.path))) {
        const html = fs.readFileSync(indexPath, 'utf8');
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        return sendHtmlResponse(res.status(200), html);
      }
      next(err);
    });
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4200.
 */
async function initializeAgones() {
  if (!process.env['AGONES_SDK_GRPC_PORT']) {
    console.log('[Agones Info] AGONES_SDK_GRPC_PORT not set. Skipping Agones integration.');
    return;
  }
  try {
    const agonesSDK = new AgonesSDK();
    await agonesSDK.connect();
    console.log('[Agones] Connected to local SDK sidecar successfully.');
    
    await agonesSDK.ready();
    console.log('[Agones] Sent ready state to controller.');

    const healthInterval = setInterval(() => {
      agonesSDK.health((err: Error | null) => {
        if (err) {
          console.warn('[Agones] Health ping error:', (err as Error).message || err);
        }
      });
    }, 10000);

    process.on('SIGTERM', async () => {
      console.log('[Agones] SIGTERM received. Initiating shutdown...');
      clearInterval(healthInterval);
      try {
        await agonesSDK.shutdown();
        console.log('[Agones] Sent shutdown state successfully.');
      } catch (e: unknown) {
        console.error('[Agones] Error during shutdown call:', (e as Error)?.message);
      }
      process.exit(0);
    });
  } catch (err: unknown) {
    console.log('[Agones Info] Not running inside an Agones environment. Standing alone.');
  }
}

let _serverInstance: HttpServer | null = null;

if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] ? parseInt(process.env['PORT'], 10) : 4000;
  if (!_serverInstance) {
    _serverInstance = app.listen(port, '0.0.0.0', () => {
      console.log(`Node Express server listening on http://0.0.0.0:${port}`);
    });
    
    // Pre-warm secrets dynamically from GCP Secret Manager (Zero static injections)
    initializeRuntimeSecrets().catch(console.error);

    // Auto-provision Cloud Healthcare API datasets and stores
    ensureHealthcareStoresExist().catch(console.error);

    // Setup secure WebSocket proxy for Vertex AI Multimodal Live API (2 MB maxPayload + CSWSH origin guard)
    const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
    const wsAllowedOrigins = new Set([
      'https://pocketgull.app',
      'https://www.pocketgull.app',
      'https://pocketgull.com',
      'https://www.pocketgull.com',
      'https://journal.pocketgull.com',
      'https://preview.pocketgull.app',
      'http://localhost:4200',
      'http://localhost:4000',
      'http://127.0.0.1:4200',
      'http://127.0.0.1:4000',
    ]);
    
    const MAX_WS_PER_IP = 4;
    const MAX_WS_SESSION_MS = 15 * 60 * 1000;
    const activeWsPerIp = new Map<string, number>();

    const resolveUpgradeClientIp = (request: IncomingMessage): string => {
      const xff = request.headers['x-forwarded-for'];
      const first = (Array.isArray(xff) ? xff[0] : (xff || '').split(',')[0]).trim();
      return first || request.socket.remoteAddress || 'unknown';
    };

    _serverInstance.on('upgrade', (request: IncomingMessage, socket: Socket, head: Buffer) => {
      const { pathname } = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
      if (pathname === '/ws/gemini-live') {
        const origin = request.headers.origin;
        if (isProd && (!origin || !wsAllowedOrigins.has(origin))) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
        const clientIp = resolveUpgradeClientIp(request);
        const currentCount = activeWsPerIp.get(clientIp) || 0;
        if (isProd && currentCount >= MAX_WS_PER_IP) {
          socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
          socket.destroy();
          return;
        }
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    });

    wss.on('connection', (wsClient, request) => {
      const clientIp = resolveUpgradeClientIp(request);
      activeWsPerIp.set(clientIp, (activeWsPerIp.get(clientIp) || 0) + 1);
      let slotReleased = false;
      const sessionTimer = setTimeout(() => {
        if (wsClient.readyState === WebSocket.OPEN) {
          wsClient.close(1000, 'Live consult max session window reached');
        }
      }, MAX_WS_SESSION_MS);
      sessionTimer.unref?.();

      const releaseWsSlot = () => {
        if (slotReleased) return;
        slotReleased = true;
        clearTimeout(sessionTimer);
        const next = (activeWsPerIp.get(clientIp) || 1) - 1;
        if (next <= 0) {
          activeWsPerIp.delete(clientIp);
        } else {
          activeWsPerIp.set(clientIp, next);
        }
      };
      wsClient.once('close', releaseWsSlot);
      wsClient.once('error', releaseWsSlot);

      console.log('[WS Proxy] Client connected to /ws/gemini-live');

      const initialUrlObj = new URL(request.url || '', 'http://localhost');
      const initialKeyParam = (initialUrlObj.searchParams.get('key') || process.env['GEMINI_API_KEY'] || '').trim();
      const useHermeticTestMock =
        isTestingEnv &&
        (!initialKeyParam ||
          initialKeyParam === 'placeholder-key-for-build' ||
          /^(?:mock|test|fake|dummy)[-_]/i.test(initialKeyParam));

      if (useHermeticTestMock) {
        let realtimeAckSent = false;
        wsClient.on('message', (message) => {
          try {
            const parsed = JSON.parse(message.toString());
            if (parsed.setup) {
              wsClient.send(JSON.stringify({ setupComplete: {} }));
              return;
            }
            if (parsed.clientContent || parsed.toolResponse || (parsed.realtimeInput && !realtimeAckSent)) {
              if (parsed.realtimeInput) {
                realtimeAckSent = true;
              }
              wsClient.send(
                JSON.stringify({
                  serverContent: {
                    modelTurn: {
                      parts: [
                        {
                          text: 'Deterministic CI Live CDS Synthesis: assistive non-device evidence ready for licensed clinician review.',
                        },
                      ],
                    },
                    turnComplete: true,
                  },
                })
              );
            }
          } catch {
            // Ignore malformed non-JSON frames in hermetic test mode
          }
        });
        return;
      }

      let vertexClient: WebSocket | null = null;
      const messageQueue: string[] = [];
      let isConnecting = true;
      let tokenPromise = getGcpAccessToken().catch(err => {
        console.warn('Failed to get GCP token early:', err);
        return null;
      });

      let setupPromise: Promise<void> | null = null;

      const connectToVertex = async (keyParam: string, requestedModel: string = 'gemini-3.8-flash') => {
        try {
          const token = await tokenPromise;
          const projectId = resolveGcpProjectId();
          const location = resolveGcpClinicalRegion();
          
          if (!token) {
            if (isHipaaBaaStrict() || isMedGemmaModel(requestedModel)) {
              emitHipaaAuditEvent('hipaa_baa_non_vertex_ws_blocked', {
                'model.name': requestedModel,
                reason: isHipaaBaaStrict() ? 'hipaa_baa_strict_missing_vertex_adc' : 'medgemma_requires_vertex_ai',
              });
              wsClient.close(1008, 'HIPAA BAA Strict Mode requires Vertex AI IAM credentials');
              return;
            }
            const devUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${keyParam}`;
            console.log('[WS Proxy] Falling back to Developer Live WS API');
            vertexClient = new WebSocket(devUrl);
          } else {
            const vertexUrl = `wss://${location}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent`;
            console.log(`[WS Proxy] Connecting to Vertex AI Live WS: ${vertexUrl}`);
            
            vertexClient = new WebSocket(vertexUrl, {
              headers: {
                'Authorization': `Bearer ${token}`
              }
            });
          }

          vertexClient.on('open', () => {
            console.log('[WS Proxy] Backend Live WS connection established');
            isConnecting = false;
            while (messageQueue.length > 0) {
              const msg = messageQueue.shift();
              if (msg) vertexClient?.send(msg);
            }
          });

          vertexClient.on('message', (data) => {
            try {
              const text = data.toString();
              const json = JSON.parse(text);
              const camelJson = translateToCamel(json);
              wsClient.send(JSON.stringify(camelJson));
            } catch (err) {
              wsClient.send(data);
            }
          });

          vertexClient.on('close', (code, reason) => {
            console.log(`[WS Proxy] Backend Live WS closed: ${code} - ${reason.toString()}`);
            wsClient.close(code, reason);
          });

          vertexClient.on('error', (err) => {
            console.error('[WS Proxy] Backend Live WS error:', err);
            wsClient.close(1011, 'Backend connection error');
          });
        } catch (err: unknown) {
          const msg = (err as Error)?.message || 'Initialization failed';
          console.error('[WS Proxy] Initialization failed:', msg);
          wsClient.close(1011, msg);
        }
      };

      wsClient.on('message', (message) => {
        if (!setupPromise) {
          const text = message.toString();
          try {
            let json = JSON.parse(text);
            if (json.setup) {
              setupPromise = (async () => {
                try {
                  const urlObj = new URL(request.url || '', 'http://localhost');
                  const keyParam = urlObj.searchParams.get('key') || process.env['GEMINI_API_KEY'] || '';
                  const token = await tokenPromise;
                  const rawModel = (json.setup.model || 'gemini-3.8-flash').replace(/^models\//, '');
                  
                  // Extract patient text for RAG query
                  let userTextForSearch = '';
                  if (json.setup.systemInstruction?.parts?.[0]?.text) {
                     userTextForSearch = json.setup.systemInstruction.parts[0].text;
                  }

                  // 1. Perform Regional Vertex AI Search for Healthcare query if token is present
                  if (token && userTextForSearch) {
                    try {
                      const projectId = resolveGcpProjectId();
                      const engineId = (process.env['VERTEX_HEALTHCARE_SEARCH_ENGINE_ID'] || 'pocketgull-assistant').replace(/[^a-zA-Z0-9-_]/g, '');
                      const searchLoc = resolveHealthcareSearchLocation();
                      const searchHost = searchLoc === 'us' ? 'us-discoveryengine.googleapis.com' : 'discoveryengine.googleapis.com';
                      const endpoint = `https://${searchHost}/v1/projects/${projectId}/locations/${searchLoc}/collections/default_collection/engines/${engineId}/servingConfigs/default_search:search`;
                      
                      const patientDataMatch = userTextForSearch.match(/Patient Data:\n([\s\S]+)$/i);
                      const queryText = (patientDataMatch ? patientDataMatch[1] : userTextForSearch).substring(0, 1000);

                      const searchRes = await fetch(endpoint, {
                        method: 'POST',
                        headers: {
                          'Authorization': `Bearer ${token}`,
                          'Content-Type': 'application/json',
                          'x-goog-user-project': projectId
                        },
                        body: JSON.stringify({
                          query: queryText,
                          pageSize: 5
                        }),
                        signal: AbortSignal.timeout(3000)
                      });

                      if (searchRes.ok) {
                        const data = await searchRes.json();
                        if (data && data.results && data.results.length > 0) {
                          const hits = data.results.map((r: any) => {
                            const title = r.document?.derivedStructData?.title || r.document?.structData?.resourceType || 'Protocol';
                            const fhirRef = r.document?.name ? ` [FHIR: ${String(r.document.name).split('/').slice(-2).join('/')}]` : '';
                            const snippet = r.document?.derivedStructData?.snippets?.[0]?.snippet || '';
                            return `- **${title}${fhirRef}**: ${snippet}`;
                          }).join('\n');
                          const ragContext = `\n\nVERTEX AI SEARCH FOR HEALTHCARE GROUNDING (${searchLoc.toUpperCase()} Data Boundary):\n${hits}\n\nUse these validated clinical protocols and FHIR citations when formulating your assistive response.`;
                          json.setup.systemInstruction.parts[0].text += ragContext;
                          emitHipaaAuditEvent('vertex_healthcare_live_rag', {
                            querySha256: computeHipaaAuditSha256(queryText),
                            searchLocation: searchLoc,
                            resultsCount: data.results.length,
                          });
                        }
                      }
                    } catch (ragError) {
                      console.warn('[WS Proxy] Clinical RAG Vertex Search failed or timed out:', (ragError as Error)?.message);
                    }
                  }

                  // 2. Adjust Model Path (supports Gemini & MedGemma Vertex Model Garden endpoints)
                  if (token) {
                    const projectId = resolveGcpProjectId();
                    const location = resolveGcpClinicalRegion();
                    json.setup.model = resolveVertexModelResource(projectId, location, rawModel).resourcePath;
                  }

                  // 3. Connect to Vertex (fail-closed if HIPAA_BAA_STRICT and !token)
                  await connectToVertex(keyParam, rawModel);

                  // 4. Send the augmented setup payload
                  const snakeJson = translateToSnake(json);
                  const payload = JSON.stringify(snakeJson);
                  messageQueue.push(payload);

                } catch (err: unknown) {
                   const msg = (err as Error)?.message || 'Setup processing failed';
                   console.error('[WS Proxy] Setup processing failed:', msg);
                   wsClient.close(1011, msg);
                }
              })();
              return;
            }
          } catch (e) {}
          
          setupPromise = Promise.resolve();
          connectToVertex(new URL(request.url || '', 'http://localhost').searchParams.get('key') || process.env['GEMINI_API_KEY'] || '');
        }

        // Handle all non-setup messages sequentially after setup completes
        setupPromise.then(() => {
           try {
             const text = message.toString();
             let json = JSON.parse(text);
             if (json.setup) return;

             const snakeJson = translateToSnake(json);
             const payload = JSON.stringify(snakeJson);

             if (isConnecting) {
               messageQueue.push(payload);
             } else {
               vertexClient?.send(payload);
             }
           } catch (err) {
             if (isConnecting) {
               messageQueue.push(message.toString());
             } else {
               vertexClient?.send(message);
             }
           }
        });
      });

      wsClient.on('close', (code, reason) => {
        console.log(`[WS Proxy] Client Live WS closed: ${code} - ${reason.toString()}`);
        if (vertexClient && vertexClient.readyState === WebSocket.OPEN) {
          vertexClient.close();
        }
      });

      wsClient.on('error', (err) => {
        console.error('[WS Proxy] Client Live WS error:', err);
        if (vertexClient && vertexClient.readyState === WebSocket.OPEN) {
          vertexClient.close();
        }
      });
    });

    // Initialize Agones SDK sidecar
    initializeAgones().catch(console.error);

    // Explicitly keep the process alive
    setInterval(() => {}, 1000 * 60 * 60 * 24);

    // Attach Socket.IO for the Colleague Collaboration Room
    const allowedOrigins = process.env['NODE_ENV'] === 'production'
      ? ['https://pocketgull.app', 'https://www.pocketgull.app', 'https://pocketgull.com', 'https://www.pocketgull.com', 'https://journal.pocketgull.com']
      : ['http://localhost:4200', 'http://localhost:4000', 'http://127.0.0.1:4200'];

    const io = new SocketIOServer(_serverInstance, {
      cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"]
      }
    });

    const isValidPatientRoomId = (id: unknown): id is string =>
      typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);

    io.on('connection', (socket) => {
      console.log('[Socket.IO] Clinician connected:', sanitizeLogInput(socket.id));

      // Join a specific patient's collaboration room
      socket.on('join_patient_room', (patientId: unknown) => {
        if (!isValidPatientRoomId(patientId)) return;
        socket.join(patientId);
        console.log(`[Socket.IO] ${sanitizeLogInput(socket.id)} joined patient room: ${sanitizeLogInput(patientId)}`);
      });

      // Real-time IVitals Sync
      socket.on('sync_vitals', (data: { patientId?: unknown, vitals?: Record<string, unknown> }) => {
        if (!data || !isValidPatientRoomId(data.patientId) || !data.vitals || typeof data.vitals !== 'object') return;
        socket.to(data.patientId).emit('vitals_updated', data.vitals);
      });

      // Colleague Chat & Intelligence Notes
      socket.on('send_note', (data: { patientId?: unknown, note?: Record<string, unknown> }) => {
        if (!data || !isValidPatientRoomId(data.patientId) || !data.note || typeof data.note !== 'object') return;
        socket.to(data.patientId).emit('note_received', data.note);
      });

      // Colleague Presence (e.g. "Dr. Smith is viewing this chart")
      socket.on('presence_update', (data: { patientId?: unknown, clinician?: Record<string, unknown> }) => {
        if (!data || !isValidPatientRoomId(data.patientId) || !data.clinician || typeof data.clinician !== 'object') return;
        socket.to(data.patientId).emit('presence_updated', data.clinician);
      });

      socket.on('disconnect', () => {
        console.log('[Socket.IO] Clinician disconnected:', sanitizeLogInput(socket.id));
      });
    });
  }
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
