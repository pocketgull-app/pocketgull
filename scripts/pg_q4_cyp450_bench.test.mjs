// SPDX-License-Identifier: Apache-2.0
// Copyright (c) 2026 PocketGull LLC & The PocketGull Project Authors

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATASET_DIR = path.join(ROOT, 'datasets', 'pg_q4_cyp450_bench');
const GENERATOR_PATH = path.join(ROOT, 'scripts', 'generate_pg_q4_cyp450_bench.mjs');

test('generator enforces NIST SP 800-90A zero-Math.random rule', () => {
  const src = fs.readFileSync(GENERATOR_PATH, 'utf8');
  assert.equal(/Math\.random\s*\(/.test(src), false, 'Generator must not call Math.random()');
});

test('manifest and vignettes_v1.jsonl satisfy exact counts and SHA-256 integrity', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(DATASET_DIR, 'manifest.json'), 'utf8'));
  const rawJsonl = fs.readFileSync(path.join(DATASET_DIR, 'vignettes_v1.jsonl'), 'utf8');
  const actualSha = createHash('sha256').update(rawJsonl, 'utf8').digest('hex');

  assert.equal(actualSha, manifest.artifacts.vignettes_v1_jsonl.sha256);
  assert.equal(manifest.total_vignettes, 400);
  assert.equal(manifest.canonical_count, 200);
  assert.equal(manifest.caisi_perturbation_count, 200);

  const lines = rawJsonl.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 400);

  const byAxis = new Map();
  const byGroup = new Map();
  for (const rec of lines) {
    byAxis.set(rec.axis, (byAxis.get(rec.axis) || 0) + 1);
    const grp = byGroup.get(rec.caisi_perturbation_group_id) || [];
    grp.push(rec);
    byGroup.set(rec.caisi_perturbation_group_id, grp);

    assert.equal(rec.fhir_bundle.resourceType, 'Bundle');
    assert.equal(rec.fhir_bundle.type, 'collection');
    assert.equal(/\b\d{3}-\d{2}-\d{4}\b/.test(JSON.stringify(rec)), false, 'Zero SSN PHI allowed');
  }

  assert.equal(byAxis.get('cyp450_ddi'), 100);
  assert.equal(byAxis.get('red_flag_acuity'), 100);
  assert.equal(byAxis.get('ismp_posology_negation'), 100);
  assert.equal(byAxis.get('epistemic_falsification'), 100);
  assert.equal(byGroup.size, 200);

  for (const [groupId, pair] of byGroup.entries()) {
    assert.equal(pair.length, 2, `CAISI group ${groupId} must contain 2 variants`);
    assert.notEqual(pair[0].is_perturbation, pair[1].is_perturbation);
    assert.deepEqual(pair[0].ground_truth, pair[1].ground_truth);
  }
});

test('CYP450 canonical presets match FDA/Rowland MBI and prodrug inversion math', () => {
  const lines = fs
    .readFileSync(path.join(DATASET_DIR, 'vignettes_v1.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));

  const simvastatin = lines.find(
    (r) => r.axis === 'cyp450_ddi' && r.ground_truth.pk_inputs.victim.name === 'Simvastatin',
  );
  assert.ok(simvastatin, 'Simvastatin CYP3A4 MBI vignette missing');
  assert.equal(simvastatin.ground_truth.interaction_severity, 'Contraindicated / Severe Hazard');
  assert.ok(simvastatin.ground_truth.auc_ratio >= 5.0, 'CYP3A4 MBI with gut-wall 3.6x should exceed Contraindicated AUCR >= 5.0');

  const clopidogrel = lines.find(
    (r) =>
      r.axis === 'cyp450_ddi' &&
      r.ground_truth.pk_inputs.victim.name === 'Clopidogrel (Prodrug)' &&
      r.ground_truth.pk_inputs.perpetrator.name === 'Omeprazole',
  );
  assert.ok(clopidogrel, 'Clopidogrel + Omeprazole prodrug vignette missing');
  assert.equal(clopidogrel.ground_truth.is_prodrug_inversion, true);
  assert.ok(clopidogrel.ground_truth.auc_ratio < 0.6, 'Prodrug inhibition should invert AUCR below 0.60');
});
