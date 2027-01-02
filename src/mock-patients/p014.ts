import { IPatient } from '../services/patient.types';

/**
 * Synthetic, de-identified Sickle Cell Disease (HbSS) archetype (HIPAA § 164.514 Safe Harbor).
 * Designed for Non-Device Clinical Decision Support (FDA 520(o)) evaluation across:
 * - Hydroxyurea HbF-induction monitoring (ANC, platelets, MCV, reticulocytes)
 * - Individualized acute vaso-occlusive crisis (VOC) hydration, oxygenation & non-stigmatizing pain plan
 * - Organ surveillance (TCD/iron overload ferritin, renal albuminuria, splenic/infection prophylaxis)
 */
export const p014: IPatient = {
  id: 'p014',
  name: 'Homo Sapiens (Female, Sickle Cell Disease HbSS, 29y)',
  age: 29,
  gender: 'Female',
  lastVisit: '2026.11.18',
  preexistingConditions: [
    'Sickle Cell Disease (Homozygous HbSS)',
    'Intermittent Vaso-Occlusive Pain Crises (VOC, 2 ED visits/past 12 mo)',
    'Chronic Hemolytic Anemia (Baseline Hgb 8.6 g/dL)',
    'Post-Transfusion Iron Overload Watch (Serum Ferritin Trend)',
    'Functional Asplenia (Encapsulated-Organism Prophylaxis Protocol)'
  ],
  patientGoals: 'Reduce vaso-occlusive crisis frequency on hydroxyurea, maintain daily hydration and thermal warmth, follow a clear individualized crisis action plan, protect kidney and heart health, and manage chronic bone/joint aching without stigma.',
  vitals: {
    bp: '112/68',
    hr: '86',
    temp: '98.4°F',
    spO2: '97%',
    weight: '134 lbs',
    height: "5'6\"",
    vitD3: '21 ng/mL',
    magnesium: '1.9 mg/dL',
    b12: '510 pg/mL',
    zinc: '62 mcg/dL'
  },
  oxidativeStressMarkers: [
    { id: '1', name: 'Hemoglobin (Baseline CBC)', value: '8.6 g/dL (Steady-State Baseline)' },
    { id: '2', name: 'Hemoglobin F (HbF %)', value: '18.4% (Hydroxyurea Induction Active)' },
    { id: '3', name: 'Reticulocyte Count', value: '8.2% (Chronic Compensated Hemolysis)' },
    { id: '4', name: 'Absolute Neutrophil Count (ANC)', value: '2,650 /uL (Safe On-Therapy Window)' },
    { id: '5', name: 'Serum Ferritin', value: '840 ng/mL (Transfusional Iron Watch)' },
    { id: '6', name: 'LDH (Lactate Dehydrogenase)', value: '410 U/L (Mild Hemolysis)' }
  ],
  antioxidantSources: [
    { id: '1', name: 'Structured Daily Hydration', value: '3.0 L/day warm or room-temperature water' },
    { id: '2', name: 'Thermal & Stress Protection', value: 'Layered clothing, cold-exposure avoidance, paced rest' }
  ],
  medications: [
    { id: '1', name: 'Hydroxyurea', value: '1,000mg PO Daily (HbF Induction — CBC/ANC Monitored)' },
    { id: '2', name: 'Folic Acid', value: '1mg PO Daily (Chronic Hemolysis Erythropoiesis Support)' },
    { id: '3', name: 'L-Glutamine Oral Powder', value: '15g PO BID (VOC Oxidative Stress Reduction)' },
    { id: '4', name: 'Vitamin D3 (Cholecalciferol)', value: '2,000 IU PO Daily (Repletion for Deficiency)' },
    { id: '5', name: 'Acetaminophen', value: '650mg PO Q6H PRN mild baseline pain (Max 3g/day)' }
  ],
  biometricHistory: [
    { timestamp: '2026-09-02T08:00:00Z', type: 'weight', value: 135 },
    { timestamp: '2026-10-10T08:00:00Z', type: 'weight', value: 134 },
    { timestamp: '2026-11-18T08:00:00Z', type: 'weight', value: 134 },
    { timestamp: '2026-11-18T08:00:00Z', type: 'hr', value: '86' },
    { timestamp: '2026-11-18T08:00:00Z', type: 'bp', value: '112/68' }
  ],
  tcmIntake: {
    tongueColor: 'purple',
    tongueCoating: 'thin-white',
    pulseQuality: 'choppy',
    thermalPreference: 'aversion-cold',
    sweatPattern: 'spontaneous-day',
    tasteInMouth: 'bland',
    tcmPattern: 'Blood Stasis with Qi & Blood Deficiency aggravated by Cold (Pain Crisis Pattern)'
  },
  ayurvedicIntake: {
    prakritiVata: 7,
    prakritiPitta: 5,
    prakritiKapha: 4,
    vikritiVata: 9,
    vikritiPitta: 6,
    vikritiKapha: 2,
    agniType: 'vishamagni',
    amaScore: 4.5,
    nadiPulseType: 'snake-vata',
    ayurvedicImbalance: 'High Vata Aggravation in Rakta & Asthi Dhatu (Cold-triggered vaso-occlusive aching)'
  },
  issues: {
    lower_back: [
      {
        id: 'lower_back',
        noteId: 'note_p014_voc_1',
        name: 'Vaso-Occlusive Bone & Lumbar Pain History',
        painLevel: 4,
        description: 'Baseline deep aching in lumbar spine and hips between crises, worsening with dehydration, cold air, or high altitude. Individualized ED pain protocol documented for timely analgesia (avoiding delay or stigma).',
        symptoms: [
          { name: 'Deep intermittent lumbar & pelvic bone aching', type: 'Hematologic', verified: true, timeline: 'Chronic' },
          { name: 'Cold-triggered vaso-occlusive flares', type: 'Vascular', verified: true, timeline: 'Intermittent' }
        ]
      }
    ],
    r_thigh: [
      {
        id: 'r_thigh',
        noteId: 'note_p014_hip_1',
        name: 'Right Hip / Femoral Head Surveillance',
        painLevel: 3,
        description: 'Intermittent right groin/thigh soreness with prolonged walking; monitored for early avascular necrosis (osteonecrosis) risk common in HbSS.',
        symptoms: [
          { name: 'Exertional right hip & thigh soreness', type: 'Musculoskeletal', verified: true, timeline: 'Intermittent' }
        ]
      }
    ],
    chest: [
      {
        id: 'chest',
        noteId: 'note_p014_acs_1',
        name: 'Acute Chest Syndrome (ACS) Prevention Watch',
        painLevel: 1,
        description: 'No current chest pain or hypoxia (SpO2 97%). Incentive spirometry education reinforced for any febrile illness or hospitalized pain crisis; immediate ED evaluation for fever >= 101.3°F (38.5°C) due to functional asplenia.',
        symptoms: [
          { name: 'High-priority febrile sepsis & ACS red-flag education', type: 'Pulmonary', verified: true, timeline: 'Chronic' }
        ]
      }
    ]
  },
  history: [
    {
      type: 'AnalysisRun',
      date: '2026.11.18',
      summary: 'Sickle Cell Disease (HbSS) Preventive, Hydroxyurea & Crisis Action Plan CDS Review',
      report: {
        'Summary Overview': '### Sickle Cell Disease (HbSS) Decision-Support Summary (Clinician Review Required)\nSynthetic adult homozygous Sickle Cell Disease (`HbSS`) profile at steady state (`Hgb 8.6 g/dL`, `HbF 18.4%`, `ANC 2,650 /uL`, `SpO2 97%`). Primary focus areas: sustaining **hydroxyurea + L-glutamine** crisis prevention, maintaining an **individualized rapid-analgesia VOC plan** (never withhold or stigmatize acute pain care), tracking **serum ferritin / iron overload**, and reinforcing **fever >= 101.3°F (38.5°C) emergency red flags**. Non-Device CDS reminder only — requires licensed hematology clinician oversight.',
        'Functional Protocols': '### Act I-III Salutogenic Sickle Cell Trajectory\n- **Act I (Crisis Prevention & Red-Flag Triage)**: Immediate ED evaluation for **fever >= 101.3°F (38.5°C)**, new chest pain/dyspnea/SpO2 drop (Acute Chest Syndrome), focal neurologic signs, or sudden pallor. Keep hydroxyurea CBC/ANC and renal microalbumin checks on schedule. Review **iron-overload ferritin (840 ng/mL)** if further transfusions occur — **avoid supplemental iron unless proven deficiency**.\n- **Act II (Hydration, Warmth & Sleep Recovery)**: 3 L/day warm/room-temp fluids, sleep hygiene, and gentle 0.1 Hz diaphragmatic breathing during subacute pain flares.\n- **Act III (Joint, Bone & Renal Resilience)**: Low-impact aquatic/warm movement, Vitamin D3 repletion (baseline `21 ng/mL`), and periodic hip/AVN imaging if exertional groin pain progresses.',
        'Nutrition': '### Anti-Oxidative & Hydration-Centered Nutrition\n- **Warm Hydrating Fluids**: Herbal teas, broths, and room-temperature water throughout the day to lower blood viscosity.\n- **Folate & Zinc Whole Foods**: Dark leafy greens, lentils, pumpkin seeds, and balanced protein for ongoing red-cell turnover.\n- **No Unprescribed Iron Supplements**: Because chronic hemolysis and prior transfusions elevate ferritin, confirm iron status before taking multivitamins containing iron.',
        'Precision Nutrients': '### Clinician-Reviewed Nutrient Considerations\n- **Folic Acid 1mg/day**: Standard support for elevated erythropoietic demand.\n- **L-Glutamine 15g BID**: FDA-approved adjunctive amino acid to reduce VOC frequency and oxidative stress.\n- **Vitamin D3 2,000 IU/day**: Corrects deficiency (`21 ng/mL`) and supports skeletal integrity.\n- **Zinc**: Re-check level (`62 mcg/dL`) periodically with hematology team.'
      }
    }
  ],
  bookmarks: [],
  scans: [
    {
      id: 'scan_p014_1',
      title: 'Hemoglobin Electrophoresis & Steady-State CBC Panel',
      type: 'Lab Report',
      date: '2026.11.12',
      bodyPartId: 'full_body',
      description: 'HbSS steady state with HbF 18.4% (reflects hydroxyurea response), Hgb 8.6 g/dL, MCV 104 fL, ANC 2,650 /uL, Ferritin 840 ng/mL.',
      status: 'Abnormal'
    },
    {
      id: 'scan_p014_2',
      title: 'Bilateral Hip Radiograph (AVN Surveillance)',
      type: 'X-Ray',
      date: '2026.07.22',
      bodyPartId: 'r_thigh',
      description: 'Preserved femoral head sphericity bilaterally. No subchondral collapse or acute osteonecrosis identified.',
      status: 'Normal'
    }
  ],
  environmentalIndex: {
    aqi: 52,
    pm25: '12.8 µg/m³',
    ozone: '38 ppb',
    pollenDensity: 'Low',
    heatIndex: '48°F',
    vulnerabilityWarning: 'Cool ambient temperature alert — cold exposure and rapid wind chill are common vaso-occlusive crisis triggers; prioritize thermal layering and warm hydration.'
  },
  careSchedule: [
    {
      id: 'cs_p014_1',
      title: 'Hydroxyurea Safety CBC, ANC & Reticulocytes',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-01-18',
      cadence: 'quarterly',
      status: 'scheduled',
      targetMetric: 'ANC >= 1,500 /uL; HbF >= 20%',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p014_2',
      title: 'Serum Ferritin & Iron-Overload Trend Review',
      category: 'lab',
      owner: 'clinician',
      dueDate: '2027-02-15',
      cadence: 'quarterly',
      status: 'pending-review',
      targetMetric: 'Ferritin < 1,000 ng/mL; no unprescribed iron',
      fhirResourceType: 'Task'
    },
    {
      id: 'cs_p014_3',
      title: 'Warm Hydration (3 L/day) & Thermal Layering',
      category: 'self-care',
      owner: 'patient',
      dueDate: '2026-12-30',
      cadence: 'daily',
      status: 'scheduled',
      targetMetric: 'Fever >= 101.3°F -> immediate ED',
      lowEnergyFloor: 'Keep one insulated mug of warm water within arm\'s reach and wear warm socks/layers.',
      fhirResourceType: 'CarePlan'
    },
    {
      id: 'cs_p014_4',
      title: 'Annual Urine Microalbumin & Renal Screen',
      category: 'lab',
      owner: 'care-team',
      dueDate: '2027-07-22',
      cadence: 'annual',
      status: 'scheduled',
      targetMetric: 'uACR < 30 mg/g',
      fhirResourceType: 'Appointment'
    },
    {
      id: 'cs_p014_5',
      title: 'Bilateral Hip AVN Symptom & Imaging Review',
      category: 'imaging',
      owner: 'clinician',
      dueDate: '2027-07-22',
      cadence: 'annual',
      status: 'scheduled',
      targetMetric: 'Preserved femoral head sphericity',
      fhirResourceType: 'Appointment'
    }
  ]
};
