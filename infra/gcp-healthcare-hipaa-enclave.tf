# ─────────────────────────────────────────────────────────────────────────────
# Pocket-Gull Google Cloud for Healthcare & Life Sciences HIPAA Enclave IaC
#
# Codifies the 5 enterprise healthcare infrastructure controls required for
# Covered-Entity deployments under a Google Cloud HIPAA BAA:
# 1. Assured Workloads (US Data Boundary for Healthcare and Life Sciences)
# 2. Cloud KMS Customer-Managed Encryption Keys (CMEK, 90-day rotation)
# 3. Cloud Healthcare API Dataset, FHIR R4 Store, DICOM Store & BigQuery Export
#    with Least-Privilege Runtime IAM (zero runtime datasetAdmin)
# 4. HIPAA 45 CFR §164.312(b) & §164.316(b)(2)(i) 6-Year Locked Cloud Audit Logs
# 5. VPC Service Controls (VPC-SC) Exfiltration Perimeter & Cloud Armor WAF
# ─────────────────────────────────────────────────────────────────────────────

variable "organization_id" {
  type        = string
  default     = "370756280534"
  description = "Google Cloud Organization ID for Assured Workloads & VPC-SC"
}

variable "billing_account_id" {
  type        = string
  default     = ""
  description = "Google Cloud Billing Account ID for Assured Workloads provisioning"
}

variable "access_context_policy_id" {
  type        = string
  default     = ""
  description = "Organization Access Context Manager Policy ID for VPC Service Controls"
}

variable "enable_org_assured_workload" {
  type        = bool
  default     = false
  description = "Set true when applying at the Organization level to create an Assured Workloads HIPAA folder"
}

# ── 1. Enable Required HIPAA BAA-Covered Google Cloud Healthcare APIs ─────────
resource "google_project_service" "healthcare_apis" {
  for_each = toset([
    "healthcare.googleapis.com",
    "cloudkms.googleapis.com",
    "bigquery.googleapis.com",
    "logging.googleapis.com",
    "compute.googleapis.com",
    "run.googleapis.com",
    "binaryauthorization.googleapis.com",
  ])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# Optional Organization-Level Assured Workload (US Data Boundary for Healthcare & Life Sciences)
resource "google_assured_workloads_workload" "hipaa_us_healthcare_boundary" {
  count               = var.enable_org_assured_workload && var.billing_account_id != "" ? 1 : 0
  display_name        = "PocketGull Clinical CDS HIPAA Enclave"
  compliance_regime   = "HIPAA"
  billing_account     = "billingAccounts/${var.billing_account_id}"
  organization        = var.organization_id
  location            = var.region

  resource_settings {
    resource_type = "CONSUMER_PROJECT"
    display_name  = "pocketgull-hipaa-enclave"
  }
}

# ── 2. Cloud KMS Customer-Managed Encryption Keys (CMEK — 90-Day Rotation) ───
resource "google_kms_key_ring" "clinical_cmek_ring" {
  name       = "pocketgull-clinical-hipaa-ring"
  location   = var.region
  project    = var.project_id
  depends_on = [google_project_service.healthcare_apis]
}

resource "google_kms_crypto_key" "clinical_phi_cmek" {
  name            = "pocketgull-fhir-dicom-bq-cmek"
  key_ring        = google_kms_key_ring.clinical_cmek_ring.id
  rotation_period = "7776000s" # 90 days (NIST SP 800-57 / HIPAA Security Rule)
  purpose         = "ENCRYPT_DECRYPT"

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "HSM"
  }

  lifecycle {
    prevent_destroy = true
  }
}

# ── 3. Cloud Healthcare API Dataset, FHIR R4 Store, DICOM Store & BigQuery ───
resource "google_bigquery_dataset" "fhir_analytics" {
  dataset_id                 = "pocketgull_fhir_analytics"
  friendly_name              = "PocketGull De-Identified & Longitudinal FHIR Analytics"
  location                   = var.region
  project                    = var.project_id
  delete_contents_on_destroy = false

  default_encryption_configuration {
    kms_key_name = google_kms_crypto_key.clinical_phi_cmek.id
  }

  depends_on = [google_kms_crypto_key.clinical_phi_cmek]
}

resource "google_healthcare_dataset" "clinical_primary" {
  name          = "pocket_gull_clinical"
  location      = var.region
  project       = var.project_id
  kms_key       = google_kms_crypto_key.clinical_phi_cmek.id
  depends_on    = [google_kms_crypto_key.clinical_phi_cmek]
}

resource "google_healthcare_dataset" "clinical_deidentified" {
  name          = "pocket_gull_clinical_deidentified"
  location      = var.region
  project       = var.project_id
  kms_key       = google_kms_crypto_key.clinical_phi_cmek.id
  depends_on    = [google_kms_crypto_key.clinical_phi_cmek]
}

resource "google_healthcare_fhir_store" "fhir_primary" {
  name                          = "fhir_primary"
  dataset                       = google_healthcare_dataset.clinical_primary.id
  version                       = "R4"
  enable_update_create          = true
  disable_referential_integrity = false
  disable_resource_versioning   = false

  stream_configs {
    resource_types = ["Patient", "Observation", "Condition", "MedicationRequest", "CarePlan"]
    bigquery_destination {
      dataset_uri = "bq://${var.project_id}.${google_bigquery_dataset.fhir_analytics.dataset_id}"
      schema_config {
        schema_type               = "ANALYTICS"
        recursive_structure_depth = 3
      }
    }
  }
}

resource "google_healthcare_dicom_store" "dicom_primary" {
  name    = "dicom_primary"
  dataset = google_healthcare_dataset.clinical_primary.id
}

# ── 4. Least-Privilege Runtime Cloud Run SA & 6-Year Locked HIPAA Audit Logs ─
resource "google_service_account" "cloudrun_clinical_runtime" {
  account_id   = "pocketgull-run"
  display_name = "PocketGull Cloud Run Least-Privilege Clinical Runtime"
  project      = var.project_id
}

# Scoped roles only — zero roles/editor, zero roles/healthcare.datasetAdmin
resource "google_project_iam_member" "cloudrun_least_privilege_roles" {
  for_each = toset([
    "roles/healthcare.fhirResourceEditor",
    "roles/healthcare.dicomEditor",
    "roles/healthcare.nlpReader",
    "roles/aiplatform.user",
    "roles/discoveryengine.viewer",
    "roles/logging.logWriter",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.cloudrun_clinical_runtime.email}"
}

# Mandatory GCP Data Access Audit Logs (45 CFR §164.312(b))
resource "google_project_iam_audit_config" "healthcare_and_vertex_audit" {
  for_each = toset([
    "healthcare.googleapis.com",
    "aiplatform.googleapis.com",
    "discoveryengine.googleapis.com",
  ])
  project = var.project_id
  service = each.value

  audit_log_config {
    log_type = "ADMIN_READ"
  }
  audit_log_config {
    log_type = "DATA_READ"
  }
  audit_log_config {
    log_type = "DATA_WRITE"
  }
}

# Immutable 6-Year HIPAA Audit Log Bucket (45 CFR §164.316(b)(2)(i) = 2,190 days)
resource "google_logging_project_bucket_config" "hipaa_locked_audit_vault" {
  project        = var.project_id
  location       = var.region
  bucket_id      = "pocketgull-hipaa-audit-6yr"
  retention_days = 2190
  locked         = true

  cmek_settings {
    kms_key_name = google_kms_crypto_key.clinical_phi_cmek.id
  }
}

resource "google_logging_project_sink" "hipaa_clinical_audit_sink" {
  name                   = "pocketgull-hipaa-clinical-audit-sink"
  project                = var.project_id
  destination            = "logging.googleapis.com/projects/${var.project_id}/locations/${var.region}/buckets/${google_logging_project_bucket_config.hipaa_locked_audit_vault.bucket_id}"
  filter                 = "labels.audit_standard=\"hipaa-45cfr-164-312-b\" OR logName:\"cloudaudit.googleapis.com\""
  unique_writer_identity = true
}

# ── 5. VPC Service Controls Exfiltration Perimeter & Cloud Armor WAF ─────────
resource "google_access_context_manager_service_perimeter" "hipaa_clinical_perimeter" {
  count          = var.access_context_policy_id != "" ? 1 : 0
  parent         = "accessPolicies/${var.access_context_policy_id}"
  name           = "accessPolicies/${var.access_context_policy_id}/servicePerimeters/pocketgull_hipaa_perimeter"
  title          = "PocketGull HIPAA Clinical Exfiltration Perimeter"
  perimeter_type = "PERIMETER_TYPE_REGULAR"

  status {
    restricted_services = [
      "healthcare.googleapis.com",
      "aiplatform.googleapis.com",
      "discoveryengine.googleapis.com",
      "bigquery.googleapis.com",
      "cloudkms.googleapis.com",
      "secretmanager.googleapis.com",
      "run.googleapis.com",
      "logging.googleapis.com",
    ]

    vpc_accessible_services {
      enable_restriction = true
      allowed_services = [
        "healthcare.googleapis.com",
        "aiplatform.googleapis.com",
        "discoveryengine.googleapis.com",
        "bigquery.googleapis.com",
        "cloudkms.googleapis.com",
        "secretmanager.googleapis.com",
        "logging.googleapis.com",
      ]
    }
  }
}

resource "google_compute_security_policy" "pocketgull_cloud_armor_waf" {
  name        = "pocketgull-hipaa-cloud-armor-waf"
  project     = var.project_id
  description = "Cloud Armor OWASP ModSecurity CRS & Rate-Limiting WAF fronting Cloud Run internal-and-cloud-load-balancing ingress"

  rule {
    action   = "deny(403)"
    priority = 1000
    match {
      expr {
        expression = "evaluatePreconfiguredWaf('sqli-v33-stable') || evaluatePreconfiguredWaf('xss-v33-stable') || evaluatePreconfiguredWaf('lfi-v33-stable') || evaluatePreconfiguredWaf('rce-v33-stable')"
      }
    }
    description = "Block OWASP Top-10 SQLi, XSS, LFI, and RCE payloads at Google Edge"
  }

  rule {
    action   = "throttle"
    priority = 2000
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 120
        interval_sec = 60
      }
    }
    description = "Per-IP volumetric rate limit (120 req/min)"
  }

  rule {
    action   = "allow"
    priority = 2147483647
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    description = "Default allow behind OWASP WAF & rate limiting"
  }
}
