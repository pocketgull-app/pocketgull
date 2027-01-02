import { IPatient } from '../services/patient.types';

/**
 * Synthetic, de-identified Chronic Myeloid Leukemia (CML) archetype (HIPAA § 164.514 Safe Harbor).
 * Designed for Non-Device Clinical Decision Support (FDA 520(o)) evaluation across:
 * - RxGuard CYP3A4 / QTc interaction checks for tyrosine kinase inhibitor (imatinib) therapy
 * - Longitudinal BCR-ABL1 (IS %) molecular response and CBC surveillance
 * - TKI side-effect ergonomics (periorbital edema, myalgias/cramps, GI protection, fatigue)
 */
export const p013: IPatient = {
  id: 'p013',
  name: 'Homo Sapiens (Male, Chronic Myeloid Leukemia BCR-ABL1+, 46y)',
  age: 46,
  gender: 'Male',
  lastVisit: '2026.11.04',
  preexistingConditions: [
    'Chronic Myeloid Leukemia (CML, Chronic Phase, BCR-ABL1 p210+)',
    'CYP3A4 Substrate Interaction Watch (Imatinib Therapy)',
    'TKI-Associated Mild Periorbital Edema & Nocturnal Leg Cramps',
    'Mild Normocytic Anemia (Hgb 12.1 g/dL, On-Therapy)'
  ],
  patientGoals: 'Maintain daily tyrosine kinase inhibitor adherence, track quarterly BCR-ABL1 molecular response toward major molecular response (MMR), avoid CYP3A4 drug/food interactions, reduce calf cramps, and protect daytime energy.',
  vitals: {
    bp: '124/78',
    hr: '70',
    temp: '98.1°F',
    spO2: '99%',
    weight: '176 lbs',
    height: "5'11\"",
    vitD3: '31 ng/mL',
    magnesium: '1.8 mg/dL',
    b12: '490 pg/mL',
    zinc: '78 mcg/dL'
  },
  oxidativeStressMarkers: [
    { id: '1', name: 'BCR-ABL1 PCR (International Scale)', value: '0.42% IS (Trending Down — 6-mo Milestone)' },
    { id: '2', name: 'WBC Count (CBC)', value: '5.8 x 10^3/uL (Complete Hematologic Response)' },
    { id: '3', name: 'Platelets (CBC)', value: '214 x 10^3/uL (Within Reference Range)' },
    { id: '4', name: 'Hemoglobin (CBC)', value: '12.1 g/dL (Mildly Low / Stable)' },
    { id: '5', name: 'ALT / AST (Hepatic Safety Panel)', value: '28 / 24 U/L (Normal)' }
  ],
  antioxidantSources: [
    { id: '1', name: 'Hydration & Electrolyte Balance', value: '2.5 L/day fluid intake with balanced sodium/potassium' },
    { id: '2', name: 'Consistent Meal Timing with TKI', value: 'Evening meal + full glass of water for GI tolerability' }
  ],
  medications: [
    { id: '1', name: 'Imatinib Mesylate', value: '400mg PO Daily with food & water (BCR-ABL1 TKI — CYP3A4 Substrate)' },
    { id: '2', name: 'Magnesium Glycinate', value: '200mg PO QHS (TKI Muscle Cramp Support — Clinician Approved)' },
    { id: '3', name: 'Vitamin D3 (Cholecalciferol)', value: '1,000 IU PO Daily (Maintenance)' }
  ],
  biometricHistory: [
    { timestamp: '2026-08-05T08:00:00Z', type: 'weight', value: 175 },
    { timestamp: '2026-09-16T08:00:00Z', type: 'weight', value: 176 },
    { timestamp: '2026-11-04T08:00:00Z', type: 'weight', value: 176 },
    { timestamp: '2026-11-04T08:00:00Z', type: 'hr', value: '70' },
    { timestamp: '2026-11-04T08:00:00Z', type: 'bp', value: '124/78' }
  ],
  tcmIntake: {
    tongueColor: 'pale',
    tongueCoating: 'thin-white',
    pulseQuality: 'deep-thready',
    thermalPreference: 'neutral',
    sweatPattern: 'night-sweats',
    tasteInMouth: 'bland',
    tcmPattern: 'Spleen Qi Deficiency with Mild Fluid Dampness (TKI Edema & Fatigue)'
  },
  ayurvedicIntake: {
    prakritiVata: 5,
    prakritiPitta: 5,
    prakritiKapha: 6,
    vikritiVata: 6,
    vikritiPitta: 4,
    vikritiKapha: 6,
    agniType: 'mandagni',
    amaScore: 3.1,
    nadiPulseType: 'swan-kapha',
    ayurvedicImbalance: 'Mild Kapha-Vata Imbalance (Periorbital fluid retention & neuromuscular cramping)'
  },
  issues: {
    head: [
      {
        id: 'head',
        noteId: 'note_p013_edema_1',
        name: 'TKI-Associated Mild Periorbital Edema',
        painLevel: 1,
        description: 'Morning periorbital puffiness without dyspnea, orthopnea, or rapid weight gain. Evaluated as expected imatinib fluid-retention effect; cardiac/renal causes reviewed.',
        symptoms: [
          { name: 'Morning periorbital puffiness', type: 'Hematologic', verified: true, timeline: 'Chronic' }
        ]
      }
    ],
    r_shin: [
      {
        id: 'r_shin',
        noteId: 'note_p013_cramps_1',
        name: 'Nocturnal Lower-Extremity Muscle Cramps',
        painLevel: 3,
        description: 'Intermittent bilateral calf cramps after prolonged standing, associated with imatinib therapy. Serum magnesium, calcium, and potassium monitored quarterly.',
        symptoms: [
          { name: 'Nocturnal calf cramping', type: 'Musculoskeletal', verified: true, timeline: 'Intermittent' }
        ]
      }
    ],
    full_body: [
      {
        id: 'full_body',
        noteId: 'note_p013_cml_1',
        name: 'Chronic Phase CML — Molecular Surveillance',
        painLevel: 1,
        description: 'Achieved complete hematologic response on first-line imatinib 400mg daily. BCR-ABL1 PCR trending down to 0.42% IS; oncology team monitors 3-month RT-qPCR milestones and CYP3A4 interaction safety.',
        symptoms: [
          { name: 'Mild afternoon fatigue', type: 'Oncologic', verified: true, timeline: 'Intermittent' }
        ]
      }
    ]
  },
  history: [
    {
      type: 'AnalysisRun',
      date: '2026.11.04',
      summary: 'Chronic Phase CML Molecular Response & CYP3A4 Safety CDS Review',
      report: {
        'Summary Overview': '### Chronic Myeloid Leukemia Decision-Support Summary (Clinician Review Required)\nSynthetic Chronic Phase CML (`BCR-ABL1 p210+`) profile on first-line imatinib 400mg daily. Complete hematologic response confirmed (`WBC 5.8 x 10^3/uL`, `Plt 214 x 10^3/uL`); molecular transcript trending down to `0.42% IS`. Non-Device CDS reminder only — dose adjustments, TKI switching, and milestone interpretation require licensed hematology/oncology clinician review.',
        'Functional Protocols': '### Act I-III Salutogenic Hematology Trajectory\n- **Act I (Medication & Interaction Safety)**: Strictly flag **CYP3A4 inhibitors/inducers** (grapefruit juice, St. John\'s wort, ketoconazole, rifampin) and **QTc-prolonging co-medications**. Maintain regular CBC, CMP, and hepatic panels.\n- **Act II (Sleep & Fatigue Pacing)**: Consistent bedtime window, evening magnesium support, and gentle calf stretching prior to sleep to minimize nocturnal cramping.\n- **Act III (Long-Term Resilience)**: Moderate aerobic conditioning and resistance training paced to hemoglobin recovery; periodic sodium-awareness for periorbital fluid retention.',
        'Nutrition': '### Supportive Whole-Food Nutrition\n- **Strict Grapefruit / Seville Orange Avoidance**: Prevents CYP3A4 inhibition and unintended imatinib serum elevation.\n- **GI-Protective Administration**: Always take imatinib with a meal and a large glass of water; avoid lying flat for 30 minutes afterward.\n- **Electrolyte-Rich Foods**: Leafy greens, legumes, bananas, and adequate water intake to help with TKI muscle cramping.',
        'Precision Nutrients': '### Clinician-Reviewed Nutrient Considerations\n- **Magnesium & Potassium**: Monitor serum levels before adjusting supplements; magnesium glycinate 200mg QHS supports cramp comfort.\n- **Botanical Interaction Guard**: **Avoid St. John\'s wort** (strong CYP3A4 inducer; can reduce imatinib exposure and jeopardize molecular response).'
      }
    }
  ],
  bookmarks: [],
  scans: [
    {
      id: 'scan_p013_1',
      title: 'Peripheral Blood BCR-ABL1 RT-qPCR (International Scale)',
      type: 'Lab Report',
      date: '2026.10.29',
      bodyPartId: 'full_body',
      description: 'BCR-ABL1/ABL1 ratio 0.42% IS (down from 12.6% at 3 months). Continues optimal downward molecular response trajectory; repeat RT-qPCR in 3 months.',
      status: 'Normal'
    },
    {
      id: 'scan_p013_2',
      title: 'Baseline Abdominal Ultrasound (Spleen Measurement)',
      type: 'Ultrasound',
      date: '2026.05.12',
      bodyPartId: 'abdomen',
      description: 'Mild baseline splenomegaly (13.8 cm craniocaudal length) at initial workup; no focal hepatic or splenic lesions.',
      status: 'Abnormal'
    }
  ],
  environmentalIndex: {
    aqi: 44,
    pm25: '10.1 µg/m³',
    ozone: '36 ppb',
    pollenDensity: 'Low',
    heatIndex: '66°F',
    vulnerabilityWarning: 'Avoid unnecessary volatile organic solvent exposure and maintain consistent indoor air quality during hematologic follow-up.'
  },
  careSchedule: [
    {
      id: 'cs_p013_1',
      title: 'Quarterly BCR-ABL1 RT-qPCR (International Scale)',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-01-29',
      cadence: 'quarterly',
      status: 'pending-review',
      targetMetric: 'BCR-ABL1 <= 0.1% IS (MMR)',
      notes: 'Trending down from 12.6% -> 0.42% IS; evaluate molecular milestone progression.',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p013_2',
      title: 'CBC, CMP & Hepatic Safety Panel',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-01-29',
      cadence: 'quarterly',
      status: 'scheduled',
      targetMetric: 'CHR maintained; ALT/AST < 2x ULN',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p013_3',
      title: 'Daily Imatinib w/ Meal + CYP3A4 Avoidance',
      category: 'self-care',
      owner: 'patient',
      dueDate: '2026-12-30',
      cadence: 'daily',
      status: 'scheduled',
      targetMetric: 'No grapefruit or St. John\'s wort',
      lowEnergyFloor: 'Take imatinib with a light snack and full glass of water; skip grapefruit.',
      fhirResourceType: 'CarePlan'
    },
    {
      id: 'cs_p013_4',
      title: 'Annual QTc & Co-Medication Reconciliation',
      category: 'medication-review',
      owner: 'care-team',
      dueDate: '2027-05-12',
      cadence: 'annual',
      status: 'scheduled',
      targetMetric: 'QTc < 450 ms; zero major CYP3A4 conflicts',
      fhirResourceType: 'Task'
    }
  ]
};
