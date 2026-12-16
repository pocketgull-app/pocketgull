// SPDX-License-Identifier: Apache-2.0
/**
 * Google Cloud for Healthcare & Life Sciences — HIPAA BAA & Assured Workloads Policy
 *
 * Centralizes:
 * 1. Fail-closed HIPAA_BAA_STRICT enforcement (blocks non-BAA generativelanguage.googleapis.com fallback)
 * 2. Unified US Data Boundary regional defaults (us-central1 for Vertex AI, Cloud Run & Cloud Healthcare API;
 *    'us' multi-region for Vertex AI Search for Healthcare / Discovery Engine)
 * 3. MedGemma (Vertex AI Model Garden) model validation and endpoint resolution
 * 4. SSRF-safe static regional Discovery Engine / Vertex AI Search for Healthcare URL resolution
 */

import crypto from 'node:crypto';

export const MEDGEMMA_MODELS = new Set([
  'medgemma-27b-text-it',
  'medgemma-27b-it',
  'medgemma-4b-it',
]);

/**
 * Returns true when strict Google Cloud HIPAA Business Associate Agreement (BAA)
 * mode is enabled. In strict BAA mode:
 * - Non-BAA Gemini Developer API (`generativelanguage.googleapis.com`) egress is blocked fail-closed.
 * - Simulated 200 OK fallbacks on Cloud Healthcare API writes/exports are disabled.
 * - Discovery Engine / Vertex AI Search defaults to the `us` multi-region Data Boundary.
 */
export function isHipaaBaaStrict(env: NodeJS.ProcessEnv = process.env): boolean {
  return env['HIPAA_BAA_STRICT'] === 'true';
}

/**
 * Resolves the unified Google Cloud regional boundary for Vertex AI & Cloud Healthcare API.
 * Defaults to `us-central1` so Cloud Run, Cloud Healthcare API, and Vertex AI co-locate
 * inside a single US regional perimeter.
 */
export function resolveGcpClinicalRegion(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env['GOOGLE_CLOUD_REGION'] || env['GCLOUD_REGION'] || env['HC_LOCATION'] || 'us-central1').trim();
  const sanitized = raw.replace(/[^a-zA-Z0-9-]/g, '');
  return sanitized || 'us-central1';
}

export function resolveGcpProjectId(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env['GOOGLE_CLOUD_PROJECT'] || env['GCP_PROJECT_ID'] || env['GCLOUD_PROJECT'] || 'gen-lang-client-0540208645').trim();
  const sanitized = raw.replace(/[^a-zA-Z0-9-_]/g, '');
  return sanitized || 'gen-lang-client-0540208645';
}

export function isMedGemmaModel(model: string): boolean {
  return MEDGEMMA_MODELS.has(model.trim().replace(/^models\//, ''));
}

/**
 * Resolves the Vertex AI resource path for Gemini and MedGemma models.
 * Supports dedicated Vertex AI Model Garden endpoints via `MEDGEMMA_VERTEX_ENDPOINT_ID`
 * when routing clinical note/imaging workloads to a deployed MedGemma endpoint.
 */
export function resolveVertexModelResource(
  projectId: string,
  location: string,
  rawModel: string,
  env: NodeJS.ProcessEnv = process.env
): { resourcePath: string; generateContentUrl: string } {
  const cleanModel = rawModel.trim().replace(/^models\//, '');
  const medgemmaEndpointId = (env['MEDGEMMA_VERTEX_ENDPOINT_ID'] || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');

  if (isMedGemmaModel(cleanModel) && medgemmaEndpointId) {
    const resourcePath = `projects/${projectId}/locations/${location}/endpoints/${medgemmaEndpointId}`;
    return {
      resourcePath,
      generateContentUrl: `https://${location}-aiplatform.googleapis.com/v1/${resourcePath}:generateContent`,
    };
  }

  const resourcePath = `projects/${projectId}/locations/${location}/publishers/google/models/${cleanModel}`;
  return {
    resourcePath,
    generateContentUrl: `https://${location}-aiplatform.googleapis.com/v1/${resourcePath}:generateContent`,
  };
}

export type HealthcareSearchLocation = 'us' | 'global';

/**
 * Resolves the Vertex AI Search for Healthcare / Discovery Engine location.
 * Defaults to `'us'` whenever `HIPAA_BAA_STRICT=true` or `HC_SEARCH_LOCATION=us`
 * to honor Google Cloud's US Data Boundary for Healthcare and Life Sciences.
 */
export function resolveHealthcareSearchLocation(env: NodeJS.ProcessEnv = process.env): HealthcareSearchLocation {
  const explicit = (env['HC_SEARCH_LOCATION'] || '').trim().toLowerCase();
  if (explicit === 'us') return 'us';
  if (explicit === 'global' && !isHipaaBaaStrict(env)) return 'global';
  return isHipaaBaaStrict(env) ? 'us' : 'global';
}

/**
 * Computes a SHA-256 hex digest for HIPAA §164.312(b) & §164.312(c)(1) audit receipts
 * without storing or logging underlying clinical text.
 */
export function computeHipaaAuditSha256(payload: string): string {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}
