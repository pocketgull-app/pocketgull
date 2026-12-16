# ─────────────────────────────────────────────────────────────────────────────
# Pocket-Gull Vertex AI Agent Builder & Discovery Engine Infrastructure
# Google Cloud Project: gen-lang-client-0540208645
# ─────────────────────────────────────────────────────────────────────────────

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

variable "project_id" {
  type        = string
  default     = "gen-lang-client-0540208645"
  description = "Target Google Cloud Project ID"
}

variable "region" {
  type        = string
  default     = "us-central1"
  description = "Google Cloud primary region"
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# 1. Enable Vertex AI & Discovery Engine APIs
resource "google_project_service" "discoveryengine" {
  project = var.project_id
  service = "discoveryengine.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "aiplatform" {
  project = var.project_id
  service = "aiplatform.googleapis.com"
  disable_on_destroy = false
}

# 2. GCS Bucket for Grounded Clinical Literature & Cochrane PDF Ingestion
resource "google_storage_bucket" "clinical_literature_corpus" {
  name          = "${var.project_id}-clinical-literature"
  location      = "US"
  force_destroy = false
  uniform_bucket_level_access = true

  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }
}

variable "search_location" {
  type        = string
  default     = "us"
  description = "Discovery Engine multi-region adhering to US Data Boundary for Healthcare and Life Sciences"
}

# 3. Discovery Engine Data Store for Unstructured Clinical Guidelines (US Data Boundary)
resource "google_discovery_engine_data_store" "clinical_datastore" {
  location                    = var.search_location
  data_store_id               = "pocketgull-clinical-docs"
  display_name                = "Pocket-Gull Grounded Clinical Literature Store"
  industry_vertical           = "GENERIC"
  content_config              = "CONTENT_REQUIRED"
  solution_types              = ["SOLUTION_TYPE_SEARCH", "SOLUTION_TYPE_CHAT"]
  create_advanced_site_search = false

  depends_on = [google_project_service.discoveryengine]
}

# 4. FHIR R4-Grounded Vertex AI Search for Healthcare Data Store & Engine
resource "google_discovery_engine_data_store" "fhir_healthcare_datastore" {
  location                    = var.search_location
  data_store_id               = "pocketgull-fhir-r4-store"
  display_name                = "Pocket-Gull Cloud Healthcare FHIR R4 Clinical Store"
  industry_vertical           = "HEALTHCARE_FHIR"
  content_config              = "NO_CONTENT"
  solution_types              = ["SOLUTION_TYPE_SEARCH"]
  create_advanced_site_search = false

  depends_on = [google_project_service.discoveryengine]
}

resource "google_discovery_engine_search_engine" "clinical_search_engine" {
  engine_id         = "pocketgull-fhir-healthcare-search"
  collection_id     = "default_collection"
  location          = var.search_location
  display_name      = "Pocket-Gull Vertex AI Search for Healthcare (FHIR + Guidelines)"
  industry_vertical = "HEALTHCARE_FHIR"
  data_store_ids = [
    google_discovery_engine_data_store.fhir_healthcare_datastore.data_store_id,
    google_discovery_engine_data_store.clinical_datastore.data_store_id,
  ]

  search_engine_config {
    search_tier    = "SEARCH_TIER_ENTERPRISE"
    search_add_ons = ["SEARCH_ADD_ON_LLM"]
  }

  depends_on = [
    google_discovery_engine_data_store.fhir_healthcare_datastore,
    google_discovery_engine_data_store.clinical_datastore,
  ]
}

# 5. Service Account for Cloud Run Invocations
resource "google_service_account" "agent_builder_invoker" {
  account_id   = "pocketgull-agent-builder-sa"
  display_name = "Pocket-Gull Vertex Agent Builder Runner"
}

# 6. IAM Binding: Grant Discovery Engine Viewer role to Service Account
resource "google_project_iam_member" "discovery_engine_viewer" {
  project = var.project_id
  role    = "roles/discoveryengine.viewer"
  member  = "serviceAccount:${google_service_account.agent_builder_invoker.email}"
}
