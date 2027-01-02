// SPDX-License-Identifier: Apache-2.0
import { CareTaskCadence, CareTaskCategory, ICareTaskItem, IPatient } from './patient.types';
import { IDeprescribingAudit } from './deprescribing-depurator.service';

export type ReserveStatus = 'strong' | 'watch' | 'priority';

export interface IProtectiveReserveSlot {
  id: 'physical' | 'recovery' | 'social-access' | 'regimen-simplicity';
  label: string;
  status: ReserveStatus;
  metricText: string;
  nextBufferAction: string;
  lowEnergyFloor: string;
}

export interface IDeprescribingPrompt {
  id: string;
  title: string;
  category: 'cyp450' | 'stopp' | 'cascade' | 'polypharmacy' | 'anticholinergic';
  rationale: string;
  discussionPrompt: string;
  safetyNote: string;
}

export interface ISalutogenicLongevitySnapshot {
  reserves: IProtectiveReserveSlot[];
  deprescribingPrompts: IDeprescribingPrompt[];
  anticholinergicBurdenScore: number;
  medicationCount: number;
  lowEnergyDayFloor: string[];
}

const DEFAULT_SAFETY_NOTE =
  'FDA 520(o) Clinician Discussion Prompt — never stop or taper prescription medications without licensed prescriber guidance.';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toCompactIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function nextIsoDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return formatUtcDate(dt);
}

/**
 * Generates an RFC 5545 .ics calendar payload for open care schedule milestones.
 * Zero ePHI: excludes patient names, birthdates, and identifiers from all fields.
 */
export function buildCareScheduleIcs(
  tasks: ICareTaskItem[],
  calendarName = 'PocketGull Care Schedule'
): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PocketGull LLC//CareSchedule//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const openTasks = tasks.filter(
    (t) => t.status !== 'completed' && /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate)
  );

  for (const task of openTasks) {
    const descParts: string[] = [];
    if (task.targetMetric) {
      descParts.push(`Target: ${task.targetMetric}`);
    }
    if (task.lowEnergyFloor) {
      descParts.push(`Low-energy floor: ${task.lowEnergyFloor}`);
    }
    descParts.push('FDA 520(o) Non-Device CDS milestone reminder for licensed clinician coordination.');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(task.id)}@pocketgull.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${toCompactIcsDate(task.dueDate)}`);
    lines.push(`DTEND;VALUE=DATE:${toCompactIcsDate(nextIsoDay(task.dueDate))}`);
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function inferScreeningCategory(name: string): CareTaskCategory {
  const lower = name.toLowerCase();
  if (/mammogram|dexa|\bct\b|colonoscop|ultrasound|scan/.test(lower)) {
    return 'imaging';
  }
  if (/lipid|apob|glucose|hba1c|cbc|pap|cytology|blood|ferritin|pcr/.test(lower)) {
    return 'lab';
  }
  return 'visit';
}

function inferScreeningCadence(frequency: string): CareTaskCadence {
  const lower = frequency.toLowerCase();
  if (/every 2 years|biennial/.test(lower)) return 'biennial';
  if (/every 6 months|semiannual|twice/.test(lower)) return 'semiannual';
  if (/quarter|every 3 months/.test(lower)) return 'quarterly';
  if (/annual|every year|yearly/.test(lower)) return 'annual';
  return 'once';
}

/**
 * Converts a guideline screening card from LifeCourseScreeningNavigator into a
 * FHIR R4-aligned ICareTaskItem due 30 days from referenceDate.
 */
export function buildScreeningCareTask(
  item: { name: string; frequency: string; goldStandard: string; rationale: string },
  horizonDecade: string,
  referenceDate: Date = new Date()
): ICareTaskItem {
  const slug = item.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);

  const due = new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate() + 30)
  );

  return {
    id: `cs_screen_${slug}`,
    title: item.name,
    category: inferScreeningCategory(item.name),
    owner: 'clinician',
    dueDate: formatUtcDate(due),
    cadence: inferScreeningCadence(item.frequency),
    status: 'scheduled',
    targetMetric: item.goldStandard,
    notes: `${horizonDecade}: ${item.rationale}`,
    lowEnergyFloor:
      'Send one portal message or place one 2-minute call to request the order — no prep needed to schedule.',
    fhirResourceType: 'Appointment',
  };
}

/**
 * Converts a deprescribing / via negativa discussion prompt into a clinician review task
 * due 7 days from referenceDate.
 */
export function buildDeprescribingReviewTask(
  prompt: IDeprescribingPrompt,
  referenceDate: Date = new Date()
): ICareTaskItem {
  const due = new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate() + 7)
  );

  return {
    id: `cs_deprescribe_${prompt.id}`,
    title: `Clinician review: ${prompt.title}`,
    category: 'medication-review',
    owner: 'clinician',
    dueDate: formatUtcDate(due),
    cadence: 'once',
    status: 'pending-review',
    targetMetric: 'Regimen safety and simplification confirmed with prescriber',
    notes: `${prompt.rationale} Question: ${prompt.discussionPrompt}`,
    lowEnergyFloor: 'Bring your current pill bottles or a phone photo of labels to your clinician visit.',
    fhirResourceType: 'Task',
  };
}

function parseBpSystolic(bp?: string): number | null {
  if (!bp) return null;
  const match = bp.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  return match ? Number(match[1]) : null;
}

function parseNumericMetric(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

/**
 * Computes Antonovsky's 4-slot Protective Reserves (GRR), deprescribing prompts,
 * and a 3-item Low-Energy Day Floor from the active patient state.
 */
export function computeSalutogenicLongevity(
  patient: IPatient | null,
  audit?: IDeprescribingAudit
): ISalutogenicLongevitySnapshot {
  const meds = (patient?.medications ?? []).map((m) => `${m.name ?? ''} ${m.value ?? ''}`.trim());
  const lowerMeds = meds.map((m) => m.toLowerCase());
  const conditions = (patient?.preexistingConditions ?? []).map((c) => c.toLowerCase());
  const schedule = patient?.careSchedule ?? [];
  const acbScore = audit?.anticholinergicCognitiveBurdenScore ?? 0;

  // 1. Deprescribing & Via Negativa Prompts
  const deprescribingPrompts: IDeprescribingPrompt[] = [];

  // Strong CYP2D6 phenoconversion (Tamoxifen + strong inhibitor)
  const hasTamoxifen = lowerMeds.some((m) => m.includes('tamoxifen'));
  const strongCyp2d6Inhibitor = ['paroxetine', 'fluoxetine', 'bupropion'].find((drug) =>
    lowerMeds.some((m) => m.includes(drug))
  );
  if (hasTamoxifen && strongCyp2d6Inhibitor) {
    const capDrug = strongCyp2d6Inhibitor.charAt(0).toUpperCase() + strongCyp2d6Inhibitor.slice(1);
    deprescribingPrompts.push({
      id: 'cyp2d6_tamoxifen_phenoconversion',
      title: `Tamoxifen + ${capDrug} CYP2D6 interaction`,
      category: 'cyp450',
      rationale: `${capDrug} strongly inhibits CYP2D6, which may blunt conversion of tamoxifen to active endoxifen.`,
      discussionPrompt: `Could we review a non-CYP2D6-inhibiting alternative to ${capDrug} with the prescribing oncologist?`,
      safetyNote: DEFAULT_SAFETY_NOTE,
    });
  }

  for (const stopp of audit?.stoppAlerts ?? []) {
    deprescribingPrompts.push({
      id: `stopp_${stopp.criterionCode.toLowerCase()}`,
      title: `${stopp.medication} (${stopp.stoppCategory})`,
      category: 'stopp',
      rationale: stopp.clinicalRisk,
      discussionPrompt: stopp.recommendation,
      safetyNote: DEFAULT_SAFETY_NOTE,
    });
  }

  for (const cascade of audit?.identifiedCascades ?? []) {
    deprescribingPrompts.push({
      id: `cascade_${cascade.id.replace(/[^a-z0-9_]/gi, '_').toLowerCase()}`,
      title: `Cascade: ${cascade.primaryDrug} -> ${cascade.secondaryPrescribedDrug}`,
      category: 'cascade',
      rationale: `${cascade.adverseReaction}. ${cascade.cascadeMechanism}`,
      discussionPrompt: cascade.deprescribingGuidance,
      safetyNote: DEFAULT_SAFETY_NOTE,
    });
  }

  if (acbScore >= 3) {
    deprescribingPrompts.push({
      id: 'anticholinergic_burden_high',
      title: `Anticholinergic Cognitive Burden (score ${acbScore})`,
      category: 'anticholinergic',
      rationale: 'Cumulative anticholinergic load >= 3 is associated with increased sedation, delirium, and fall risk.',
      discussionPrompt: 'Are there lower-burden non-anticholinergic options to simplify this regimen?',
      safetyNote: DEFAULT_SAFETY_NOTE,
    });
  }

  if (meds.length >= 5 && deprescribingPrompts.length === 0) {
    deprescribingPrompts.push({
      id: 'polypharmacy_simplification_review',
      title: `Polypharmacy simplification (${meds.length} active entries)`,
      category: 'polypharmacy',
      rationale: 'Reviewing 5 or more concurrent medications or supplements helps catch duplicates and unnecessary burden.',
      discussionPrompt: 'Which of these daily items still carry a clear benefit-to-burden ratio today?',
      safetyNote: DEFAULT_SAFETY_NOTE,
    });
  }

  // 2. Antonovsky 4-Slot Protective Reserves (GRR)
  const systolic = parseBpSystolic(patient?.vitals?.bp);
  const vitD = parseNumericMetric(patient?.vitals?.vitD3);
  const physicalStatus: ReserveStatus =
    systolic !== null && systolic >= 140
      ? 'priority'
      : vitD !== null && vitD < 30
        ? 'watch'
        : 'strong';
  const physicalMetricParts: string[] = [];
  if (patient?.vitals?.bp) physicalMetricParts.push(`BP ${patient.vitals.bp}`);
  if (patient?.vitals?.vitD3) physicalMetricParts.push(`Vit D ${patient.vitals.vitD3}`);
  if (patient?.vitals?.spO2) physicalMetricParts.push(`SpO2 ${patient.vitals.spO2}`);

  const hasSleepOrFatigueIssue = conditions.some((c) =>
    /sleep|insomnia|hot flash|fatigue|circadian|cramp/.test(c)
  );
  const recoveryStatus: ReserveStatus = hasSleepOrFatigueIssue ? 'watch' : 'strong';

  const overdueCount = schedule.filter((t) => t.status === 'overdue').length;
  const openCount = schedule.filter((t) => t.status !== 'completed').length;
  const socialAccessStatus: ReserveStatus =
    overdueCount > 0 ? 'priority' : openCount > 0 ? 'watch' : 'strong';

  const regimenStatus: ReserveStatus = deprescribingPrompts.some(
    (p) => p.category === 'cyp450' || p.category === 'stopp' || p.category === 'cascade' || p.category === 'anticholinergic'
  )
    ? 'priority'
    : meds.length >= 5
      ? 'watch'
      : 'strong';

  const reserves: IProtectiveReserveSlot[] = [
    {
      id: 'physical',
      label: 'Physical & Metabolic Reserve',
      status: physicalStatus,
      metricText: physicalMetricParts.length > 0 ? physicalMetricParts.join(' · ') : 'Baseline vitals pending',
      nextBufferAction:
        vitD !== null && vitD < 30
          ? 'Re-check vitamin D level and maintain gentle strength + walking consistency.'
          : 'Maintain regular walking, grip/leg strength, and blood pressure awareness.',
      lowEnergyFloor: 'Take a relaxed 10-minute walk or do 2 minutes of gentle chair mobility.',
    },
    {
      id: 'recovery',
      label: 'Recovery & Circadian Rhythm',
      status: recoveryStatus,
      metricText: hasSleepOrFatigueIssue
        ? 'Active symptom drag on sleep or energy'
        : 'Steady circadian baseline',
      nextBufferAction:
        'Anchor morning daylight exposure and protect a consistent wake time before optimizing sleep.',
      lowEnergyFloor: 'Sit near a bright window for 5 minutes and pause for 2 minutes of 0.1 Hz slow breathing.',
    },
    {
      id: 'social-access',
      label: 'Social Anchor & Care Access',
      status: socialAccessStatus,
      metricText:
        overdueCount > 0
          ? `${overdueCount} overdue · ${openCount} open milestones`
          : openCount > 0
            ? `${openCount} open milestones tracked`
            : 'No overdue milestones',
      nextBufferAction:
        overdueCount > 0
          ? 'Close one overdue follow-up first and compare cash-pay / generic options if cost is a barrier.'
          : 'Keep one trusted contact looped in and verify low-cost pharmacy/lab benchmarks ahead of visits.',
      lowEnergyFloor: 'Send one short message to your clinic portal or a trusted person to share this week\'s next step.',
    },
    {
      id: 'regimen-simplicity',
      label: 'Regimen Simplicity (Via Negativa)',
      status: regimenStatus,
      metricText: `${meds.length} active · ACB ${acbScore} · ${deprescribingPrompts.length} prompts`,
      nextBufferAction:
        deprescribingPrompts.length > 0
          ? 'Schedule one clinician review to ask whether any interaction or duplicate can be simplified.'
          : 'Current regimen looks lean; confirm no new OTC duplicates at the next routine visit.',
      lowEnergyFloor: 'Snap one clear photo of your current pill bottles so your clinician can review them effortlessly.',
    },
  ];

  // 3. Low-Energy Day Floor (exact 3 concise, non-shaming actions)
  const floorItems: string[] = [];
  for (const task of schedule) {
    if (task.status !== 'completed' && task.lowEnergyFloor && !floorItems.includes(task.lowEnergyFloor)) {
      floorItems.push(task.lowEnergyFloor);
    }
    if (floorItems.length >= 3) break;
  }

  const universalFloors = [
    'Drink one full glass of water or warm broth alongside your anchor meal.',
    'Take a gentle 10-minute walk or seated stretch — consistency beats intensity.',
    'Practice 2 minutes of 0.1 Hz slow breathing (5s inhale, 5s exhale) to settle the nervous system.',
  ];
  for (const fallback of universalFloors) {
    if (floorItems.length >= 3) break;
    if (!floorItems.includes(fallback)) {
      floorItems.push(fallback);
    }
  }

  return {
    reserves,
    deprescribingPrompts,
    anticholinergicBurdenScore: acbScore,
    medicationCount: meds.length,
    lowEnergyDayFloor: floorItems.slice(0, 3),
  };
}
