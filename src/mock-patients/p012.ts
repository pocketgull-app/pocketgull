import { IPatient } from '../services/patient.types';

/**
 * Synthetic, de-identified breast oncology archetype (HIPAA § 164.514 Safe Harbor).
 * Designed for Non-Device Clinical Decision Support (FDA 520(o)) evaluation across:
 * - RxGuard CYP2D6 phenoconversion (Tamoxifen -> Endoxifen under Paroxetine inhibition)
 * - Life-Course Breast Screening Navigator & survivorship monitoring
 * - Endocrine therapy bone-density (DEXA), lymphedema, neuropathy, and circadian care
 */
export const p012: IPatient = {
  id: 'p012',
  name: 'Homo Sapiens (Female, ER+/PR+ Breast Oncology, 54y)',
  age: 54,
  gender: 'Female',
  lastVisit: '2026.10.14',
  preexistingConditions: [
    'Invasive Ductal Carcinoma of Left Breast (Stage IIA, ER+/PR+/HER2-)',
    'CYP2D6 Phenoconversion Risk (Tamoxifen + Strong Inhibitor Co-Prescribing)',
    'Chemotherapy-Induced Peripheral Neuropathy (Grade 1, Post-Taxane)',
    'Vasomotor Hot Flashes & Survivorship Sleep Disruption'
  ],
  patientGoals: 'Maintain adherence to adjuvant endocrine therapy, review SSRI drug-interaction alternatives with oncology team, protect bone mineral density, monitor left upper-extremity lymphedema symptoms, and improve restorative sleep.',
  vitals: {
    bp: '122/76',
    hr: '72',
    temp: '98.1°F',
    spO2: '98%',
    weight: '146 lbs',
    height: "5'5\"",
    vitD3: '29 ng/mL',
    magnesium: '1.9 mg/dL',
    b12: '440 pg/mL',
    zinc: '74 mcg/dL'
  },
  oxidativeStressMarkers: [
    { id: '1', name: 'Receptor Status (IHC)', value: 'ER 95%+, PR 80%+, HER2 Negative (1+)' },
    { id: '2', name: 'Ki-67 Proliferation Index', value: '18% (Intermediate)' },
    { id: '3', name: 'hs-CRP (C-Reactive Protein)', value: '3.1 mg/L (Mildly Elevated)' },
    { id: '4', name: 'DEXA Lumbar Spine T-Score (Baseline)', value: '-1.2 (Low-Normal / Osteopenia Watch)' }
  ],
  antioxidantSources: [
    { id: '1', name: 'Cruciferous Indole & Fiber Intake', value: 'Daily whole-food vegetables (25-30g fiber/day)' },
    { id: '2', name: 'Resistance & Aerobic Movement', value: '150 min/wk moderate walking + 2x/wk progressive strength' }
  ],
  medications: [
    { id: '1', name: 'Tamoxifen Citrate', value: '20mg PO Daily (Adjuvant Endocrine Therapy — CYP2D6 Prodrug)' },
    { id: '2', name: 'Paroxetine HCl', value: '10mg PO Daily (Vasomotor Hot Flashes — STRONG CYP2D6 Inhibitor Flag)' },
    { id: '3', name: 'Vitamin D3 (Cholecalciferol)', value: '2,000 IU PO Daily (Bone Health Support)' },
    { id: '4', name: 'Calcium Citrate', value: '500mg PO Daily with food (Total intake ~1,200mg/day diet + supplement)' },
    { id: '5', name: 'Magnesium Glycinate', value: '300mg PO QHS (Sleep & Neuropathy Comfort)' }
  ],
  biometricHistory: [
    { timestamp: '2026-08-18T08:00:00Z', type: 'weight', value: 147 },
    { timestamp: '2026-09-15T08:00:00Z', type: 'weight', value: 146 },
    { timestamp: '2026-10-14T08:00:00Z', type: 'weight', value: 146 },
    { timestamp: '2026-10-14T08:00:00Z', type: 'hr', value: '72' },
    { timestamp: '2026-10-14T08:00:00Z', type: 'bp', value: '122/76' }
  ],
  tcmIntake: {
    tongueColor: 'red',
    tongueCoating: 'yellow-dry',
    pulseQuality: 'deep-thready',
    thermalPreference: 'afternoon-tidal-heat',
    sweatPattern: 'night-sweats',
    tasteInMouth: 'normal',
    tcmPattern: 'Liver Qi Stagnation with Yin Deficiency Heat (Vasomotor Disharmony)'
  },
  ayurvedicIntake: {
    prakritiVata: 5,
    prakritiPitta: 6,
    prakritiKapha: 5,
    vikritiVata: 7,
    vikritiPitta: 7,
    vikritiKapha: 3,
    agniType: 'vishamagni',
    amaScore: 3.4,
    nadiPulseType: 'frog-pitta',
    ayurvedicImbalance: 'Pitta-Vata Elevation following systemic therapy (Vasomotor heat & nervous tissue sensitivity)'
  },
  issues: {
    chest: [
      {
        id: 'chest',
        noteId: 'note_p012_breast_1',
        name: 'Left Breast Oncology Surveillance (Post-Lumpectomy & RT)',
        painLevel: 2,
        description: 'Status post left lumpectomy with sentinel lymph node biopsy (pT2N0M0, Stage IIA ER+/PR+/HER2-) and adjuvant radiation therapy. Mild intermittent chest-wall tightness; routine mammographic and clinical exam surveillance active.',
        symptoms: [
          { name: 'Intermittent post-radiation chest-wall tightness', type: 'Oncologic', verified: true, timeline: 'Subacute' },
          { name: 'Vasomotor hot flashes & night sweats', type: 'Endocrine', verified: true, timeline: 'Chronic' }
        ]
      }
    ],
    l_arm: [
      {
        id: 'l_arm',
        noteId: 'note_p012_lymphedema_1',
        name: 'Left Upper-Extremity Lymphedema Surveillance',
        painLevel: 1,
        description: 'Mild subjective heaviness in left forearm after prolonged lifting. Serial circumferential limb measurements within 1.2 cm of baseline; physical therapy compression education provided.',
        symptoms: [
          { name: 'Mild left arm heaviness after exertion', type: 'Lymphatic', verified: true, timeline: 'Intermittent' }
        ]
      }
    ],
    l_hand: [
      {
        id: 'l_hand',
        noteId: 'note_p012_neuropathy_1',
        name: 'Post-Taxane Peripheral Neuropathy (Grade 1)',
        painLevel: 3,
        description: 'Symmetric tingling in distal fingertips without functional motor deficit following prior adjuvant taxane therapy. Clinician monitoring trend and fall-safety ergonomics.',
        symptoms: [
          { name: 'Distal fingertip paresthesia (CIPN Grade 1)', type: 'Neurologic', verified: true, timeline: 'Chronic' }
        ]
      }
    ]
  },
  history: [
    {
      type: 'AnalysisRun',
      date: '2026.10.14',
      summary: 'Breast Oncology Survivorship & CYP2D6 Drug-Interaction CDS Review',
      report: {
        'Summary Overview': '### Breast Oncology Decision-Support Summary (Clinician Review Required)\nSynthetic Stage IIA ER+/PR+/HER2- Invasive Ductal Carcinoma survivorship profile (post-lumpectomy, radiation, and taxane therapy). Primary clinical review flag: **Tamoxifen (20mg daily) co-prescribed with Paroxetine (10mg daily)**, a strong CYP2D6 inhibitor that can reduce conversion of tamoxifen to its active metabolite **endoxifen**. Non-Device CDS reminder only — all therapy changes require licensed oncology clinician review.',
        'Functional Protocols': '### Act I-III Salutogenic Survivorship Trajectory\n- **Act I (Metabolic & Medication Safety Bridge)**: Review Paroxetine -> non-inhibiting alternative (e.g., venlafaxine or non-pharmacologic vasomotor strategies) with prescribing oncologist before altering therapy. Avoid unvetted strong CYP2D6/CYP3A4 botanical inhibitors (goldenseal, St. John\'s wort).\n- **Act II (Sleep & Glymphatic Protection)**: Evening thermal cooling, consistent wake anchor, and 0.1 Hz slow paced breathing for vasomotor night awakenings.\n- **Act III (Somatosensory & Long-Term Resilience)**: Progressive strength training for bone mineral density (DEXA T-score -1.2), gentle lymphatic mobility, and fingertip desensitization / ergonomic grip pacing.',
        'Nutrition': '### Evidence-Aligned Survivorship Nutrition\n- **Mediterranean-Pattern Whole Foods**: Vegetables, legumes, berries, extra-virgin olive oil, and omega-3-rich fish aligned with AICR/ACS survivorship guidelines.\n- **Fiber & Glycemic Steadiness**: 25-30g/day dietary fiber; moderate whole-food soy intake only as discussed with oncology care team (avoid high-dose isoflavone concentrates without clinician approval).\n- **Alcohol Minimization**: Counsel on alcohol-related recurrence risk reduction.',
        'Precision Nutrients': '### Clinician-Reviewed Nutrient Considerations\n- **Vitamin D3**: Target serum 25(OH)D >= 30 ng/mL to support bone density alongside calcium intake.\n- **Magnesium Glycinate**: 300mg QHS for sleep comfort and neuromuscular relaxation.\n- **CYP2D6 Safety Guard**: Do not introduce concentrated herbal alkaloids (e.g., berberine, goldenseal) without pharmacist/oncologist interaction check.'
      }
    }
  ],
  bookmarks: [],
  scans: [
    {
      id: 'scan_p012_1',
      title: 'Diagnostic Bilateral Mammogram (Surveillance Baseline)',
      type: 'X-Ray',
      date: '2026.09.28',
      bodyPartId: 'chest',
      description: 'Post-lumpectomy architectural distortion in left upper-outer quadrant stable compared with prior imaging. No suspicious microcalcifications or contralateral masses. BI-RADS 2 (Benign post-treatment changes).',
      status: 'Normal'
    },
    {
      id: 'scan_p012_2',
      title: 'Baseline DEXA Bone Mineral Density Scan',
      type: 'X-Ray',
      date: '2026.09.10',
      bodyPartId: 'pelvis',
      description: 'Lumbar spine T-score -1.2, femoral neck T-score -0.9. Baseline documented prior to any future aromatase inhibitor transition review.',
      status: 'Abnormal'
    }
  ],
  environmentalIndex: {
    aqi: 38,
    pm25: '8.2 µg/m³',
    ozone: '34 ppb',
    pollenDensity: 'Low',
    heatIndex: '68°F',
    vulnerabilityWarning: 'Low ambient PM2.5; prioritize indoor air filtration and circadian morning daylight exposure during endocrine recovery.'
  },
  careSchedule: [
    {
      id: 'cs_p012_1',
      title: 'Review Tamoxifen + Paroxetine CYP2D6 Interaction',
      category: 'medication-review',
      owner: 'clinician',
      dueDate: '2026-10-28',
      cadence: 'once',
      status: 'overdue',
      targetMetric: 'Endoxifen-safe regimen confirmed',
      notes: 'Evaluate non-CYP2D6-inhibiting option (e.g., venlafaxine) with prescribing oncologist.',
      lowEnergyFloor: 'Write down current Tamoxifen + Paroxetine doses on one note for your oncology team.',
      fhirResourceType: 'Task'
    },
    {
      id: 'cs_p012_2',
      title: 'Serum 25(OH) Vitamin D3 Re-check',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-01-15',
      cadence: 'semiannual',
      status: 'scheduled',
      targetMetric: '25(OH)D >= 30 ng/mL',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p012_3',
      title: 'Left Arm Lymphedema Circumference Check',
      category: 'self-care',
      owner: 'patient',
      dueDate: '2027-04-01',
      cadence: 'semiannual',
      status: 'scheduled',
      targetMetric: '<= 2.0 cm bilateral delta',
      lowEnergyFloor: 'Gentle 5-minute shoulder rolls and note if left sleeve feels snugger than usual.',
      fhirResourceType: 'CarePlan'
    },
    {
      id: 'cs_p012_4',
      title: 'Diagnostic Bilateral Surveillance Mammogram',
      category: 'imaging',
      owner: 'care-team',
      dueDate: '2027-09-28',
      cadence: 'annual',
      status: 'scheduled',
      targetMetric: 'BI-RADS 1-2 stability',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p012_5',
      title: 'Repeat DEXA Bone Mineral Density Scan',
      category: 'imaging',
      owner: 'clinician',
      dueDate: '2028-09-10',
      cadence: 'biennial',
      status: 'scheduled',
      targetMetric: 'Lumbar T-score >= -1.5',
      fhirResourceType: 'Appointment'
    }
  ]
};
