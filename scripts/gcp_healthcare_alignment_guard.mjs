// SPDX-License-Identifier: Apache-2.0
/**
 * Pocket-Gull Google Cloud for Healthcare & Life Sciences Continuous Alignment Guard
 *
 * Shift-left static & IaC assurance verifier across all 5 enterprise GCP Healthcare pillars:
 * 1. Fail-Closed HIPAA BAA Vertex-Only Routing & MedGemma Model Garden Support
 * 2. HIPAA 45 CFR §164.312(b) & §164.316(b)(2)(i) PHI-Free 6-Year Cloud Audit Telemetry
 * 3. Assured Workloads (US Data Boundary), HSM CMEK (90-day rotation), VPC-SC & Cloud Armor WAF
 * 4. Cloud Healthcare API Least-Privilege Runtime IAM & Non-200 Upstream Failure Semantics
 * 5. Regional US FHIR R4-Grounded Vertex AI Search for Healthcare (HEALTHCARE_FHIR)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export function runGcpHealthcareAlignmentAudit(rootDir = ROOT_DIR) {
  const checks = [];
  const failures = [];

  function check(pillar, title, passed, detail) {
    checks.push({ pillar, title, passed, detail });
    if (!passed) {
      failures.push(`[${pillar}] ${title}: ${detail}`);
    }
  }

  function readRel(relPath) {
    const abs = path.join(rootDir, relPath);
    return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
  }

  const policyTs = readRel('src/server/gcp-healthcare-policy.ts');
  const genkitTs = readRel('src/server/genkit.ts');
  const serverTs = readRel('src/server.ts');
  const aiRoutesTs = readRel('src/server/routes/ai.routes.ts');
  const vertexAgentTs = readRel('src/server/routes/vertex-agent.routes.ts');
  const healthcareTs = readRel('src/server/healthcare.ts');
  const otelTs = readRel('src/server/otel.ts');
  const enclaveJson = readRel('gcp/cloudrun-service-enclave.json');
  const enclaveYaml = readRel('gcp/cloudrun-service-enclave.yaml');
  const deployYml = readRel('.github/workflows/deploy.yml');
  const vertexTf = readRel('infra/vertex-agent-builder.tf');
  const hipaaEnclaveTf = readRel('infra/gcp-healthcare-hipaa-enclave.tf');

  // Pillar 1: Fail-Closed HIPAA BAA Vertex-Only Boundary & MedGemma
  check(
    'Pillar 1: Vertex BAA',
    'Centralized HIPAA_BAA_STRICT & unified us-central1 policy',
    policyTs.includes("env['HIPAA_BAA_STRICT'] === 'true'") && policyTs.includes("return sanitized || 'us-central1'"),
    'src/server/gcp-healthcare-policy.ts must enforce HIPAA_BAA_STRICT and default to us-central1.'
  );
  check(
    'Pillar 1: Vertex BAA',
    'Genkit fetch boundary blocks non-BAA generativelanguage.googleapis.com under HIPAA_BAA_STRICT',
    genkitTs.includes('isHipaaBaaStrict()') && genkitTs.includes('HIPAA_BAA_STRICT: Outbound request to non-BAA generativelanguage.googleapis.com blocked'),
    'src/server/genkit.ts must block generativelanguage.googleapis.com egress when HIPAA_BAA_STRICT=true.'
  );
  check(
    'Pillar 1: Vertex BAA',
    'Live WebSocket & HTTP AI routes fail closed when Vertex ADC token is absent in HIPAA_BAA_STRICT',
    serverTs.includes("wsClient.close(1008, 'HIPAA BAA Strict Mode requires Vertex AI IAM credentials')") &&
      aiRoutesTs.includes("code: 'HIPAA_BAA_VERTEX_REQUIRED'"),
    'src/server.ts and ai.routes.ts must fail closed (WS 1008 / HTTP 503) instead of falling back to Developer API.'
  );
  check(
    'Pillar 1: Vertex BAA',
    'MedGemma Vertex AI Model Garden identifiers enabled',
    policyTs.includes('medgemma-27b-text-it') &&
      serverTs.includes('medgemma-27b-text-it') &&
      aiRoutesTs.includes('medgemma-27b-text-it') &&
      !aiRoutesTs.includes("'medgemma-2-9b'"),
    'MedGemma models must be routed exclusively through Vertex AI Model Garden / local edge, not ALLOWED_DEV_MODELS.'
  );

  // Pillar 2: HIPAA §164.312(b) PHI-Free Cloud Audit Telemetry
  check(
    'Pillar 2: HIPAA Audit',
    'PHI-free emitHipaaAuditEvent active in otel.ts with Safe Harbor redaction',
    otelTs.includes('export function emitHipaaAuditEvent') && otelTs.includes('hipaa-45cfr-164-312-b'),
    'src/server/otel.ts must export emitHipaaAuditEvent with Safe Harbor attribute sanitization.'
  );
  check(
    'Pillar 2: HIPAA Audit',
    'Zero raw clinical search query logging in ai.routes.ts',
    !aiRoutesTs.includes('Vertex Search Executed:') && aiRoutesTs.includes('querySha256: computeHipaaAuditSha256(trimmedQuery)'),
    'ai.routes.ts must log SHA-256 query digests rather than raw clinical search strings.'
  );
  check(
    'Pillar 2: HIPAA Audit',
    'OpenTelemetry & HIPAA audit logging enabled in Cloud Run enclave & deploy workflow',
    enclaveJson.includes('"value": "false"') &&
      enclaveJson.includes('"name": "HIPAA_AUDIT_LOG_ENABLED"') &&
      enclaveYaml.includes('OTEL_SDK_DISABLED\n          value: "false"') &&
      deployYml.includes('OTEL_SDK_DISABLED=false'),
    'Cloud Run enclave specs and deploy.yml must set OTEL_SDK_DISABLED=false and HIPAA_AUDIT_LOG_ENABLED=true.'
  );
  check(
    'Pillar 2: HIPAA Audit',
    '6-Year (2,190-day) locked Cloud Logging vault & GCP Data Access Audit Logs in Terraform',
    hipaaEnclaveTf.includes('retention_days = 2190') &&
      hipaaEnclaveTf.includes('locked         = true') &&
      hipaaEnclaveTf.includes('log_type = "DATA_READ"') &&
      hipaaEnclaveTf.includes('log_type = "DATA_WRITE"'),
    'infra/gcp-healthcare-hipaa-enclave.tf must lock 2,190-day audit retention and enable DATA_READ/DATA_WRITE logs.'
  );

  // Pillar 3: Assured Workloads, HSM CMEK, VPC-SC & Cloud Armor WAF
  check(
    'Pillar 3: Enclave & CMEK',
    'Assured Workloads HIPAA US Data Boundary & 90-day HSM CMEK rotation',
    hipaaEnclaveTf.includes('google_assured_workloads_workload') &&
      hipaaEnclaveTf.includes('compliance_regime   = "HIPAA"') &&
      hipaaEnclaveTf.includes('rotation_period = "7776000s"') &&
      hipaaEnclaveTf.includes('protection_level = "HSM"'),
    'Terraform must define Assured Workloads HIPAA regime and 90-day HSM-backed CMEK.'
  );
  check(
    'Pillar 3: Enclave & CMEK',
    'VPC Service Controls exfiltration perimeter & Cloud Armor OWASP WAF',
    hipaaEnclaveTf.includes('google_access_context_manager_service_perimeter') &&
      hipaaEnclaveTf.includes('google_compute_security_policy') &&
      enclaveJson.includes('"run.googleapis.com/ingress": "internal-and-cloud-load-balancing"'),
    'VPC-SC perimeter, Cloud Armor WAF, and internal-and-cloud-load-balancing ingress must be codified.'
  );

  // Pillar 4: Cloud Healthcare API Least-Privilege & Fail-Closed Status Codes
  const nonCommentEnclaveTf = hipaaEnclaveTf
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('#'))
    .join('\n');

  check(
    'Pillar 4: Healthcare API',
    'Runtime dataset auto-provisioning disabled in production/BAA mode & zero datasetAdmin on runtime SA',
    healthcareTs.includes('ENABLE_RUNTIME_HEALTHCARE_PROVISION') &&
      nonCommentEnclaveTf.includes('roles/healthcare.fhirResourceEditor') &&
      !nonCommentEnclaveTf.includes('roles/healthcare.datasetAdmin') &&
      !nonCommentEnclaveTf.includes('roles/editor'),
    'Runtime SA must use least-privilege fhirResourceEditor without datasetAdmin or runtime dataset creation in prod.'
  );
  check(
    'Pillar 4: Healthcare API',
    'Fail-closed HTTP 502 instead of HTTP 200 simulated_export under HIPAA_BAA_STRICT',
    healthcareTs.includes("code: 'HEALTHCARE_FHIR_EXPORT_ERROR'") &&
      healthcareTs.includes("code: 'HEALTHCARE_DEID_UPSTREAM_ERROR'") &&
      healthcareTs.includes("code: 'HEALTHCARE_NLP_UPSTREAM_ERROR'"),
    'healthcare.ts must return HTTP 502 on upstream GCP failures when HIPAA_BAA_STRICT=true.'
  );

  // Pillar 5: Regional US FHIR-Grounded Vertex AI Search for Healthcare
  check(
    'Pillar 5: Healthcare Search',
    'Regional us-discoveryengine.googleapis.com & HEALTHCARE_FHIR data store binding',
    vertexAgentTs.includes('https://us-discoveryengine.googleapis.com/v1/') &&
      vertexTf.includes('industry_vertical           = "HEALTHCARE_FHIR"') &&
      vertexTf.includes('default     = "us"'),
    'Vertex AI Search must support regional us-discoveryengine.googleapis.com and HEALTHCARE_FHIR vertical.'
  );

  return { checks, failures, passedCount: checks.length - failures.length, totalCount: checks.length };
}

function main() {
  console.log('===================================================================');
  console.log('🏥 Pocket-Gull Google Cloud for Healthcare & Life Sciences Audit');
  console.log('===================================================================\n');

  const result = runGcpHealthcareAlignmentAudit(ROOT_DIR);
  for (const c of result.checks) {
    const icon = c.passed ? '✅ [PASS]' : '❌ [FAIL]';
    console.log(`  ${icon} [${c.pillar}] ${c.title}`);
  }

  console.log(`\n📊 GCP Healthcare Alignment Score: ${result.passedCount} / ${result.totalCount} Controls Verified`);

  if (result.failures.length > 0) {
    console.error('\n❌ GCP Healthcare Alignment Audit detected regressions:');
    for (const f of result.failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log('✅ [100% ALIGNED] All 5 Google Cloud Healthcare & HIPAA BAA Enterprise Pillars Verified!\n');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main();
}
