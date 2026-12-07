import { Component, ChangeDetectionStrategy, inject, signal, computed, effect, viewChild, ElementRef, OnDestroy, AfterViewInit, output, input, PLATFORM_ID, NgZone } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import * as THREE from 'three';
import * as TWEEN from '@tweenjs/tween.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { USDZLoader } from 'three/examples/jsm/loaders/USDZLoader.js';
import { PatientStateService, ShadingProfile } from '../../services/patient-state.service';
import { PatientManagementService } from '../../services/patient-management.service';
import { ThemeService } from '../../services/theme.service';
import { EnvironmentalTelemetryService } from '../../services/environmental-telemetry.service';
import { AdobeFireflyTextureService } from '../../services/adobe-firefly-texture.service';
import { BodyMeshFactoryService, AnatomicalArchetype } from '../../services/body-mesh-factory.service';
import { RaycastSelectionService } from '../../services/raycast-selection.service';
import { SeverityParticleService } from '../../services/severity-particle.service';
import { SocraticComorbidityRadarService } from '../../services/socratic-comorbidity-radar.service';
import { RadialPieMenuComponent, RadialPieAction } from './radial-pie-menu.component';
import { BiophysicalTwinTimelineComponent } from './biophysical-twin-timeline.component';
import { ClinicalHolodeckViewerComponent } from '../clinical-holodeck-viewer.component';
import { LidarScanUploadModalComponent } from '../modals/lidar-scan-upload-modal.component';
import { SpatialLesionMarkupService } from '../../services/spatial-lesion-markup.service';
import { AvsEngineService } from '../../services/avs-engine.service';
import { VeoService } from '../../services/veo.service';
import { ClinicalSpecialtyRiskSuiteService } from '../../services/clinical-specialty-risk-suite.service';
import { KinesiologyBiomechanicsService, IPrescriptiveRehabPlan } from '../../services/kinesiology-biomechanics.service';
import { ClinicalMoERouterService, SpatialCameraPreset, SynapseSharedToken } from '../../services/clinical-moe-router.service';
import { createVesalianWoodcutMaterial, createGhostFresnelMaterial, createOregonatorTuringMaterial, WoodCutType, SurfaceStyle, getWoodCutTypeCode } from '../../shaders';
import { IBodyPartIssue } from '../../services/patient.types';
import { PgTranslatePipe } from '../../pipes/pg-translate.pipe';

const PART_NAMES: Record<string, string> = {
    'head': 'Head & Neck',
    'brain': 'Brain & Nervous System',
    'thyroid': 'Thyroid & Endocrine',
    'chest': 'Chest & Thorax',
    'heart': 'Heart & Cardiovascular System',
    'lungs': 'Lungs & Respiratory System',
    'abdomen': 'Abdomen & Digestive Tract',
    'liver': 'Liver & Hepatic System',
    'stomach': 'Stomach & Gastric Pouch',
    'kidneys': 'Kidneys & Renal System',
    'pelvis': 'Pelvis & Hips',
    'r_shoulder': 'Right Shoulder',
    'r_arm': 'Right Arm',
    'r_hand': 'Right Hand & Wrist',
    'l_shoulder': 'Left Shoulder',
    'l_arm': 'Left Arm',
    'l_hand': 'Left Hand & Wrist',
    'r_thigh': 'Right Thigh',
    'r_shin': 'Right Lower Leg',
    'r_foot': 'Right Foot',
    'l_thigh': 'Left Thigh',
    'l_shin': 'Left Lower Leg',
    'l_foot': 'Left Foot',
    'spine_cervical': 'Cervical Spine (C1-C8)',
    'spine_thoracic': 'Thoracic Spine (T1-T12)',
    'spine_lumbar': 'Lumbar Spine (L1-L5)',
    'spine_sacral': 'Sacral Spine (S1-S5)',
    'dermatome_c6_c8': 'C6-C8 Radial & Ulnar Dermatome',
    'dermatome_l4_l5': 'L4-L5 Sciatic Nerve Dermatome',
    // 🌿 Eastern TCM 12 Jing-Luo Acupoint Touch Targets
    'acupoint_gv20': 'GV-20 Baihui (Crown Hundred Convergences)',
    'acupoint_cv17': 'CV-17 Danzhong (Sea of Qi Heart Center)',
    'acupoint_cv12': 'CV-12 Zhongwan (Stomach Qi Front-Mu)',
    'acupoint_st36_r': 'ST-36 Zusanli (Right Leg Three Miles Earth Point)',
    'acupoint_st36_l': 'ST-36 Zusanli (Left Leg Three Miles Earth Point)',
    'acupoint_li4_r': 'LI-4 Hegu (Right Hand Joining Valley Yuan-Source)',
    'acupoint_li4_l': 'LI-4 Hegu (Left Hand Joining Valley Yuan-Source)',
    'acupoint_sp6_r': 'SP-6 Sanyinjiao (Right Three Yin Intersection)',
    'acupoint_sp6_l': 'SP-6 Sanyinjiao (Left Three Yin Intersection)',
    // 🧘 Ayurvedic 7 Sushumna Chakra Touch Nodes
    'chakra_sahasrara': 'Sahasrara (Crown 1000-Petal Lotus Chakra)',
    'chakra_ajna': 'Ajna (Third Eye Command Center Chakra)',
    'chakra_vishuddha': 'Throat & Oral FDI Odontogram Spatial Lens',
    'chakra_anahata': 'Anahata (Heart & Acoustic Respiratory Airway Lens)',
    'oral_fdi_teeth': 'Teledentistry FDI 32-Tooth Matrix & Smith-Knight TWI Lens',
    'respiratory_airway': 'Micro-Acoustic Wheeze & Stridor Spectrum Lens',
    'chakra_manipura': 'Manipura (Solar Plexus Agni Fire City)',
    'chakra_svadhisthana': 'Svadhisthana (Sacral Water Dwell Chakra)',
    'chakra_muladhara': 'Muladhara (Root Earth Base Support Chakra)',
    // 🩺 Orthopedic Fixation Hardware & Bioactive Silica Bone Scaffolds
    'orthopedic_femur_fixation': 'Femoral DCP Titanium Plate & Cortical Screws',
    'orthopedic_lumbar_hardware': 'L4-L5 Pedicle Screws & Spinal Fusion Rods',
    'silica_bone_scaffold': 'Bioactive Silica Scaffold (Bioglass 45S5 Osteoconductive Graft)'
};

export type AnatomyViewMode = 'skin' | 'muscle' | 'skeleton' | 'organs' | 'molecular' | 'eastern' | 'ayurvedic' | 'osteopathic' | 'typographic' | 'biomechanical_strain' | 'vesalian_woodcut' | 'ghost' | 'oregonator_turing' | 'fluid_dynamics' | 'nutrigenomics';

@Component({
    selector: 'app-body-3d-viewer',
    standalone: true,
    host: {
        'ngSkipHydration': 'true'
    },
    imports: [
        CommonModule, 
        RadialPieMenuComponent, 
        BiophysicalTwinTimelineComponent,
        ClinicalHolodeckViewerComponent,
        LidarScanUploadModalComponent,
        PgTranslatePipe
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,

    template: `
    <div class="flex flex-col flex-1 h-full w-full min-h-[540px] bg-white/95 dark:bg-zinc-950/95 overflow-hidden font-sans thematic-3d-container">

      <!-- 1. Dedicated Top Unobstructed HUD Ribbon -->
      <div *ngIf="webglSupported()" class="px-3 py-2 bg-slate-100/90 dark:bg-zinc-950/90 border-b border-slate-300 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 font-mono text-xs">
        <!-- Camera Angle Presets -->
        <div class="flex items-center gap-1">
          <span class="text-[10px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider mr-1 hidden sm:inline">{{ 'Camera:' | pgT:'body.camera' }}</span>
          <button (click)="setCameraPreset('cranial')" class="min-h-[34px] px-2 py-1 rounded-xs bg-white hover:bg-sky-100 dark:bg-zinc-900 dark:hover:bg-cyan-950 text-sky-900 dark:text-cyan-300 font-bold transition cursor-pointer border border-slate-300 dark:border-zinc-800 flex items-center gap-1" title="Focus Head & Brain">
            <span>🧠</span><span class="text-[10px] uppercase font-bold">{{ 'Cranial' | pgT:'body.cranial' }}</span>
          </button>
          <button (click)="setCameraPreset('visceral')" class="min-h-[34px] px-2 py-1 rounded-xs bg-white hover:bg-teal-100 dark:bg-zinc-900 dark:hover:bg-teal-950 text-teal-900 dark:text-teal-300 font-bold transition cursor-pointer border border-slate-300 dark:border-zinc-800 flex items-center gap-1" title="Focus Thorax & Organs">
            <span>🫀</span><span class="text-[10px] uppercase font-bold">{{ 'Visceral' | pgT:'body.visceral' }}</span>
          </button>
          <button (click)="setCameraPreset('spinal')" class="min-h-[34px] px-2 py-1 rounded-xs bg-white hover:bg-indigo-100 dark:bg-zinc-900 dark:hover:bg-indigo-950 text-indigo-900 dark:text-indigo-300 font-bold transition cursor-pointer border border-slate-300 dark:border-zinc-800 flex items-center gap-1" title="Focus Spine & Posterior">
            <span>🦴</span><span class="text-[10px] uppercase font-bold">{{ 'Spine' | pgT:'body.spine' }}</span>
          </button>
          <button (click)="setCameraPreset('peripheral')" class="min-h-[34px] px-2 py-1 rounded-xs bg-white hover:bg-amber-100 dark:bg-zinc-900 dark:hover:bg-amber-950 text-amber-900 dark:text-amber-300 font-bold transition cursor-pointer border border-slate-300 dark:border-zinc-800 flex items-center gap-1" title="Focus Legs & Feet">
            <span>🦵</span><span class="text-[10px] uppercase font-bold">{{ 'Extremities' | pgT:'body.extremities' }}</span>
          </button>
        </div>

        <!-- 🧬 Species & Demographic Archetype Selector (Hidden under Focused Micro-Skill Sparsity) -->
        @if (!isExploratoryCollapsed()) {
          <div class="flex items-center gap-1">
            <span class="text-[10px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider mr-1 hidden lg:inline">{{ 'Archetype:' | pgT:'body.archetype' }}</span>
            <select [value]="activeArchetype()" 
                    (change)="onArchetypeChange($event)"
                    aria-label="3D Species and Demographic Archetype Selector"
                    class="min-h-[34px] px-2 py-1 rounded-xs bg-white dark:bg-zinc-900 text-teal-800 dark:text-cyan-300 font-bold border border-slate-300 dark:border-zinc-800 text-[10.5px] cursor-pointer outline-none">
              <option value="homo_sapiens_female">👩 Homo Sapiens (Female)</option>
              <option value="homo_sapiens_male">👨 Homo Sapiens (Male)</option>
              <option value="homo_sapiens_senior">👵 Homo Sapiens (Senior)</option>
              <option value="homo_sapiens_pediatric">👶 Homo Sapiens (Pediatric)</option>
              <option value="ecorche">🏛️ Vesalian Écorché (1543 Cast)</option>
              <option value="pongo_pygmaeus">🦧 Pongo Pygmaeus (Orangutan)</option>
            </select>
          </div>
        }

        <!-- 🏛️ Anatomical Paradigm / Layer Selector -->
        <div class="flex items-center gap-1">
          <span class="text-[10px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wider mr-1 hidden lg:inline">{{ 'Layer:' | pgT:'body.layer' }}</span>
          <select [value]="effectiveAnatomyViewMode()" 
                  (change)="onParadigmChange($event)"
                  aria-label="3D Anatomical Paradigm Layer Selector"
                  class="min-h-[34px] px-2 py-1 rounded-xs bg-white dark:bg-zinc-900 text-amber-700 dark:text-amber-300 font-bold border border-slate-300 dark:border-zinc-800 text-[10.5px] cursor-pointer outline-none">
            <option value="vesalian_woodcut">🏛️ Smooth Écorché / Vesalian</option>
            @if (!isExploratoryCollapsed()) {
              <option value="oregonator_turing">⚛️ Turing Reaction-Diffusion (Oregonator)</option>
            }
            <option value="muscle">🥩 Muscular System</option>
            <option value="skeleton">🦴 Skeletal Architecture</option>
            <option value="organs">🫀 Visceral Organs</option>
            <option value="skin">👤 Surface Habitus</option>
            <option value="ghost">👻 Ghost Fresnel Envelope</option>
            <option value="fluid_dynamics">🌊 Whole-Body Fluid Dynamics (Arterial, Venous, Lymphatic)</option>
            @if (!isExploratoryCollapsed()) {
              <option value="nutrigenomics">🧬 Whole-Body Nutrigenomics (Nrf2, Butyrate, AMPK, Methylation)</option>
            }
            <option value="eastern">🌿 TCM Jing-Luo Meridian</option>
            <option value="ayurvedic">🧘 Ayurvedic Sushumna</option>
            <option value="biomechanical_strain">⚖️ Biomechanical Strain</option>
          </select>
        </div>

        <!-- 🤖 Autonomous SMoE Spatial Sub-Selector & Exam Attestation Controls -->
        @if (spatialPolicy(); as policy) {
          <div class="flex items-center gap-1">
            <button type="button"
                    (click)="applyAutonomousSpatialPolicy()"
                    class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 bg-indigo-950/80 hover:bg-indigo-900 text-indigo-200 border border-indigo-500/40 text-[10px] uppercase"
                    [title]="policy.policyRationale">
              <span>🤖</span>
              <span>{{ 'Auto:' | pgT:'body.auto_prefix' }} {{ policy.recommendedCamera }} • {{ policy.recommendedShader }}</span>
              @if (policy.manualCameraHysteresisLocked) {
                <span class="px-1 rounded bg-amber-500/20 text-amber-300 text-[9px]">🔒</span>
              }
            </button>
            <button type="button"
                    (click)="attestAndRetireSpatialExam()"
                    class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/50 text-[10px] uppercase"
                    title="Stamp 21 CFR Part 11 Spatial Exam Receipt (including pinned lesions) and complete 3D review">
              <span>✓</span>
              <span>{{ 'Attest 3D Exam' | pgT:'body.attest_3d' }}</span>
            </button>
          </div>
        }

        <!-- Occupational Hazard & Strain Telemetry Badge -->
        <div *ngIf="occupationalStrainInfo() as info" class="flex items-center gap-1.5 px-2.5 py-1 rounded-xs bg-amber-500/10 dark:bg-cyan-950/50 border border-amber-500/30 dark:border-cyan-700/40 text-amber-900 dark:text-cyan-200">
          <span>{{ info.icon }}</span>
          <span class="text-[10.5px] font-bold tracking-wide hidden md:inline">{{ info.focusLabel }}</span>
          <button (click)="setCameraPreset(info.cameraPreset)" class="px-1.5 py-0.5 rounded-2xs bg-amber-500/20 dark:bg-cyan-800/40 hover:bg-amber-500/30 text-[9.5px] uppercase font-extrabold cursor-pointer border border-amber-500/40 dark:border-cyan-600/50 transition" title="Focus Ergonomic Strain Region">
            {{ 'Focus Strain' | pgT:'body.focus_strain' }} 🎯
          </button>
        </div>

        <!-- Viewport Spin, Reset & Vision Accessibility Controls -->
        <div class="flex flex-wrap items-center gap-1">
          <button (click)="isHighContrastVision.set(!isHighContrastVision())" 
            [class.bg-amber-400]="isHighContrastVision()"
            [class.text-black]="isHighContrastVision()"
            [class.bg-white]="!isHighContrastVision()"
            [class.dark:bg-zinc-900]="!isHighContrastVision()"
            [class.dark:text-amber-300]="!isHighContrastVision()"
            class="min-h-[34px] px-2 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800"
            title="Toggle Non-Glare High-Contrast Vision Mode for Low Vision">
            <span>👁️</span>
            <span class="text-[10px] uppercase font-bold">{{ isHighContrastVision() ? ('High Contrast ON' | pgT:'body.high_contrast_on') : ('High Contrast' | pgT:'body.high_contrast') }}</span>
          </button>

          <button (click)="isReducedMotion.set(!isReducedMotion())" 
            [class.bg-emerald-600]="isReducedMotion()"
            [class.text-white]="isReducedMotion()"
            [class.bg-white]="!isReducedMotion()"
            [class.dark:bg-zinc-900]="!isReducedMotion()"
            [class.dark:text-emerald-400]="!isReducedMotion()"
            class="min-h-[34px] px-2 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800"
            title="Freeze Animations for Photosensitive Safety & Motion Sensitivity">
            <span>⚡</span>
            <span class="text-[10px] uppercase font-bold">{{ isReducedMotion() ? ('Motion FREEZE' | pgT:'body.motion_freeze') : ('Motion' | pgT:'body.motion') }}</span>
          </button>

          <button (click)="toggleAutoSpin()" 
            [class.bg-sky-600]="isAutoSpinning()"
            [class.text-white]="isAutoSpinning()"
            [class.bg-white]="!isAutoSpinning()"
            [class.dark:bg-zinc-900]="!isAutoSpinning()"
            [class.text-gray-800]="!isAutoSpinning()"
            [class.dark:text-cyan-300]="!isAutoSpinning()"
            class="min-h-[34px] px-2 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800"
            title="Toggle 360° Auto-Spin">
            <span [class.animate-spin]="isAutoSpinning()">🔄</span>
            <span class="text-[10px] uppercase font-bold">{{ isAutoSpinning() ? ('Spin ON' | pgT:'body.spin_on') : '360°' }}</span>
          </button>

          <button (click)="resetCameraView()" 
            class="min-h-[34px] px-2 py-1 rounded-xs bg-white hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-gray-800 dark:text-zinc-300 font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800"
            title="Reset Camera View">
            <span>🎯</span>
            <span class="text-[10px] uppercase font-bold">{{ 'Reset' | pgT:'body.reset' }}</span>
          </button>

          <!-- 📍 3D Spatial Lesion Pinning Mode Toggle -->
          <button (click)="lesionMarkup.toggleMarkupMode()"
            [class.bg-rose-600]="lesionMarkup.isMarkupMode()"
            [class.text-white]="lesionMarkup.isMarkupMode()"
            [class.bg-white]="!lesionMarkup.isMarkupMode()"
            [class.dark:bg-zinc-900]="!lesionMarkup.isMarkupMode()"
            [class.text-rose-700]="!lesionMarkup.isMarkupMode()"
            [class.dark:text-rose-400]="!lesionMarkup.isMarkupMode()"
            class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800 shadow-xs"
            title="Click to enable 3D raycast surface lesion placement">
            <span>📍</span>
            <span class="text-[10px] uppercase font-bold">{{ lesionMarkup.isMarkupMode() ? ('Pinning ACTIVE' | pgT:'body.pinning_active') : ('Pin Lesion' | pgT:'body.pin_lesion') }}</span>
            <span *ngIf="lesionMarkup.activeLesions().length > 0" class="ml-1 px-1.5 py-0.2 rounded-full text-[9px] bg-rose-950 text-rose-200 font-mono">
              {{ lesionMarkup.activeLesions().length }}
            </span>
          </button>

          @if (!isExploratoryCollapsed()) {
            <!-- 🎧 3D HRTF Spatial Audio Pinning Toggle -->
            <button (click)="lesionMarkup.toggleAcousticPinning()"
              [class.bg-teal-600]="lesionMarkup.isAcousticPinningActive()"
              [class.text-white]="lesionMarkup.isAcousticPinningActive()"
              [class.bg-white]="!lesionMarkup.isAcousticPinningActive()"
              [class.dark:bg-zinc-900]="!lesionMarkup.isAcousticPinningActive()"
              [class.text-teal-700]="!lesionMarkup.isAcousticPinningActive()"
              [class.dark:text-teal-400]="!lesionMarkup.isAcousticPinningActive()"
              class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800 shadow-xs"
              title="Toggle 3D Binaural HRTF Spatial Audio locked to active lesion coordinates">
              <span>🎧</span>
              <span class="text-[10px] uppercase font-bold">{{ lesionMarkup.isAcousticPinningActive() ? ('3D HRTF ACTIVE' | pgT:'body.hrtf_active_3d') : ('3D Spatial Audio' | pgT:'body.spatial_audio_3d') }}</span>
              @if (lesionMarkup.isAcousticPinningActive() && avsEngine) {
                <span class="ml-1 px-1.5 py-0.2 rounded-full text-[9px] bg-teal-950 text-teal-200 font-mono">
                  {{ avsEngine.spatialAzimuthDeg() }}°
                </span>
              }
            </button>

            <!-- 📋 3D Spatial Lesion & AVS FHIR R4 Bundle Export -->
            @if (lesionMarkup.activeLesions().length > 0) {
              <button (click)="lesionMarkup.downloadFhirBundleJson()"
                class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-500 shadow-xs text-[10px] uppercase"
                title="Export and download standardized HL7 FHIR R4 Document Bundle of 3D Lesions and AVS Procedures">
                <span>📋</span>
                <span>{{ 'Export FHIR R4' | pgT:'body.export_fhir_r4' }}</span>
              </button>
            }

            <!-- 🥽 3D Holodeck WebXR Dissection Viewer Button -->
            <button (click)="showHolodeckModal.set(true)"
              class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 bg-teal-700 hover:bg-teal-800 text-white border border-teal-600 shadow-xs text-[10px] uppercase"
              title="Launch 3D WebXR Joint Dissection Holodeck">
              <span>🥽</span>
              <span>{{ 'Holodeck' | pgT:'body.holodeck' }}</span>
            </button>

            <!-- 📸 LiDAR / 3D Mesh Upload Button -->
            <button type="button" data-testid="btn-lidar-scan" (click)="showLidarModal.set(true)"
              class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 bg-cyan-700 hover:bg-cyan-800 text-white border border-cyan-600 shadow-xs text-[10px] uppercase"
              title="Import custom 3D LiDAR scan or photogrammetry model">
              <span>📸</span>
              <span>{{ 'LiDAR Scan' | pgT:'body.lidar_scan' }}</span>
            </button>
          }

          <!-- 🧠 MS Neuro-Lesion 3D Layer Toggle -->
          @if (isMsActive()) {
            <button (click)="showMsLesions.set(!showMsLesions())"
              [class.bg-purple-600]="showMsLesions()"
              [class.text-white]="showMsLesions()"
              [class.bg-white]="!showMsLesions()"
              [class.dark:bg-zinc-900]="!showMsLesions()"
              [class.text-purple-700]="!showMsLesions()"
              [class.dark:text-purple-400]="!showMsLesions()"
              class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-purple-500 shadow-xs"
              title="Toggle 3D Central Nervous System (CNS) MS Demyelinating Lesion Beacons">
              <span>🧠</span>
              <span class="text-[10px] uppercase font-bold">{{ showMsLesions() ? 'MS Lesions ON' : 'MS Lesions' }}</span>
            </button>

            <!-- 🌡️ Uhthoff Thermal Conduction Field Toggle -->
            <button (click)="showUhthoffThermal.set(!showUhthoffThermal())"
              [class.bg-amber-600]="showUhthoffThermal()"
              [class.text-white]="showUhthoffThermal()"
              [class.bg-white]="!showUhthoffThermal()"
              [class.dark:bg-zinc-900]="!showUhthoffThermal()"
              [class.text-amber-700]="!showUhthoffThermal()"
              [class.dark:text-amber-400]="!showUhthoffThermal()"
              class="min-h-[34px] px-2.5 py-1 rounded-xs font-bold transition cursor-pointer flex items-center gap-1 border border-amber-500 shadow-xs"
              title="Toggle 3D Uhthoff Thermal Conduction Reserve Field">
              <span>🌡️</span>
              <span class="text-[10px] uppercase font-bold">{{ showUhthoffThermal() ? 'Uhthoff Field ON' : 'Uhthoff Field' }}</span>
            </button>
          }
        </div>

        <!-- 🔪 3D Anatomical Cross-Section & Slice Plane Controls -->
        <div class="flex items-center gap-1 p-0.5 bg-slate-200/90 dark:bg-zinc-900 rounded-xs border border-slate-300 dark:border-zinc-800 text-[10.5px]">
          <span class="font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider text-[9.5px] px-1">🔪 {{ 'Slice:' | pgT:'body.slice' }}</span>
          
          <button type="button" (click)="setSlicePlaneMode('none')"
                  [class.bg-zinc-800]="slicePlaneMode() === 'none'"
                  [class.text-white]="slicePlaneMode() === 'none'"
                  [class.text-zinc-400]="slicePlaneMode() !== 'none'"
                  class="px-1.5 py-0.5 rounded-2xs font-bold transition cursor-pointer">
            {{ 'Off' | pgT:'body.slice_off' }}
          </button>
          <button type="button" (click)="setSlicePlaneMode('axial')"
                  [class.bg-sky-600]="slicePlaneMode() === 'axial'"
                  [class.text-white]="slicePlaneMode() === 'axial'"
                  [class.text-zinc-400]="slicePlaneMode() !== 'axial'"
                  class="px-1.5 py-0.5 rounded-2xs font-bold transition cursor-pointer"
                  title="Axial Transverse (Horizontal) Cross-Section">
            {{ 'Axial' | pgT:'body.slice_axial' }}
          </button>
          <button type="button" (click)="setSlicePlaneMode('coronal')"
                  [class.bg-emerald-600]="slicePlaneMode() === 'coronal'"
                  [class.text-white]="slicePlaneMode() === 'coronal'"
                  [class.text-zinc-400]="slicePlaneMode() !== 'coronal'"
                  class="px-1.5 py-0.5 rounded-2xs font-bold transition cursor-pointer"
                  title="Coronal (Frontal / Anterior-Posterior) Cross-Section">
            {{ 'Coronal' | pgT:'body.slice_coronal' }}
          </button>
          <button type="button" (click)="setSlicePlaneMode('sagittal')"
                  [class.bg-purple-600]="slicePlaneMode() === 'sagittal'"
                  [class.text-white]="slicePlaneMode() === 'sagittal'"
                  [class.text-zinc-400]="slicePlaneMode() !== 'sagittal'"
                  class="px-1.5 py-0.5 rounded-2xs font-bold transition cursor-pointer"
                  title="Sagittal (Lateral / Medial-Lateral) Cross-Section">
            {{ 'Sagittal' | pgT:'body.slice_sagittal' }}
          </button>

          @if (slicePlaneMode() !== 'none') {
            <div class="flex items-center gap-1.5 ml-1 pl-1 border-l border-zinc-700">
              <input type="range" min="-100" max="100" [value]="slicePlaneDepth()"
                     (input)="setSlicePlaneDepth(+$any($event.target).value)"
                     aria-label="3D Anatomical Slice Depth Slider"
                     class="w-20 sm:w-28 accent-emerald-500 h-1.5 cursor-pointer" />
              <span class="text-[9.5px] font-mono text-emerald-400 font-bold whitespace-nowrap">{{ slicePlaneDepthLabel() }}</span>
              <button type="button" (click)="toggleSlicePlaneInversion()"
                      [class.bg-amber-600]="slicePlaneInverted()"
                      [class.text-white]="slicePlaneInverted()"
                      class="px-1.5 py-0.5 rounded text-[9px] font-bold border border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                      title="Invert Slice Normal (Flip Cut Direction)">
                🔄 {{ 'Flip' | pgT:'body.slice_flip' }}
              </button>
            </div>
          }
        </div>

        <!-- 🔥 3D Dynamic Organ Biomarker Risk Heatmap Button -->
        <button type="button" (click)="toggleBiomarkerHeatmap()"
                [class.bg-rose-600]="biomarkerHeatmapMode()"
                [class.text-white]="biomarkerHeatmapMode()"
                [class.text-zinc-700]="!biomarkerHeatmapMode()"
                [class.dark:text-zinc-300]="!biomarkerHeatmapMode()"
                class="min-h-[36px] px-2.5 py-1 rounded-md bg-white hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 font-bold transition cursor-pointer flex items-center gap-1 border border-slate-300 dark:border-zinc-800 text-[10px] uppercase tracking-wider font-mono shadow-2xs"
                title="Toggle WHO / NIH Real-Time Organ Biomarker Risk Heatmap">
          <span>🔥</span>
          <span>{{ biomarkerHeatmapMode() ? ('Biomarkers (ON)' | pgT:'body.biomarkers_on') : ('Biomarkers' | pgT:'body.biomarkers') }}</span>
        </button>
      </div>

      <!-- 2. Central Unobstructed 3D Viewport Canvas -->
      <div #canvasContainer class="w-full flex-1 min-h-[460px] relative bg-transparent overflow-hidden touch-none" [class.cursor-grab]="webglSupported()" [class.active:cursor-grabbing]="webglSupported()">
        <!-- Dynamic Translucent Radial Grid Backdrop (Allows Background Textures to Shine Through) -->
        <div class="absolute inset-0 pointer-events-none transition-all duration-500 z-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-500/10 via-transparent to-transparent dark:from-cyan-500/10 dark:via-transparent dark:to-transparent"></div>

        <!-- ⚡ Innovation 3: Live Cross-Component 3D Organ <-> Clinical Synapse Floating Pill -->
        @if (activeSynapseOrganBadge(); as syn) {
          <div class="absolute top-3 left-3 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-950/90 border border-emerald-500/50 backdrop-blur-md shadow-xl font-mono text-[11px] text-emerald-300">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            <span>⚡ Synapse: <strong class="text-white">{{ syn.organLabel }}</strong> ⟷ {{ syn.parameterSummary }}</span>
            <button type="button"
                    (click)="focusSynapseOrgan(syn.cameraPreset, syn.partId)"
                    class="px-2 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-100 border border-emerald-400/40 font-bold text-[10px] cursor-pointer">
              🎯 Fly
            </button>
          </div>
        }

        <!-- 📡 Innovation 4: Off-Frustum Spatial Whisper Badges (Max 2 Off-Camera Drift Alerts) -->
        @if (offFrustumWhispers().length > 0) {
          <div class="absolute bottom-4 left-4 z-30 flex flex-wrap items-center gap-2 font-mono text-[11px]">
            @for (whisper of offFrustumWhispers(); track whisper.regionId) {
              <button type="button"
                      (click)="focusSynapseOrgan(whisper.regionId, whisper.partId)"
                      class="px-3 py-1.5 rounded-xl backdrop-blur-md shadow-xl flex items-center gap-1.5 transition cursor-pointer border"
                      [class.bg-rose-950/90]="whisper.severity === 'drift-alert'"
                      [class.border-rose-500/60]="whisper.severity === 'drift-alert'"
                      [class.text-rose-200]="whisper.severity === 'drift-alert'"
                      [class.bg-amber-950/90]="whisper.severity === 'watch'"
                      [class.border-amber-500/50]="whisper.severity === 'watch'"
                      [class.text-amber-200]="whisper.severity === 'watch'"
                      title="Off-frustum physiological drift detected outside current camera view — click to fly camera">
                <span>{{ whisper.icon }}</span>
                <span class="font-bold">{{ whisper.regionLabel }}:</span>
                <span>{{ whisper.metricSummary }}</span>
                <span class="text-[9px] uppercase px-1.5 py-0.5 rounded bg-black/40 font-bold">🎯 Fly</span>
              </button>
            }
          </div>
        }
        
        <canvas *ngIf="!webglSupported()" class="absolute opacity-0 pointer-events-none w-[1px] h-[1px]" aria-label="3D Anatomical Mannequin Canvas"></canvas>
        <div *ngIf="!webglSupported()" class="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#FAF8F0] dark:bg-zinc-950 text-gray-900 dark:text-zinc-100 rounded-lg border border-amber-200 dark:border-zinc-800">
          <svg class="w-10 h-10 text-teal-600 dark:text-cyan-400 mb-2 opacity-60 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span class="text-xs font-bold text-gray-800 dark:text-zinc-300">{{ '3D Holographic Engine Initializing...' | pgT:'body.engine_init' }}</span>
          <span *ngIf="webglError()" class="text-[11px] text-rose-500 dark:text-rose-400 mt-2 max-w-xs break-words font-mono">{{ webglError() }}</span>
        </div>

        <!-- Sleek Dynamic Hover Tooltip -->
        <div *ngIf="showHoverTooltip()" 
             class="absolute pointer-events-none z-50 bg-white/95 dark:bg-zinc-950/95 border border-teal-500/40 backdrop-blur-md rounded-lg p-3 shadow-xl text-xs max-w-xs transition-all duration-75 text-gray-900 dark:text-zinc-100 font-mono"
             [style.left.px]="tooltipX()"
             [style.top.px]="tooltipY()"
             [style.transform]="'translate(12px, 12px)'">
          <div class="flex items-center gap-2 font-bold text-gray-900 dark:text-white mb-1">
            <span class="text-base">{{ getPartIcon(hoveredPartId()) }}</span>
            <span class="text-teal-700 dark:text-cyan-200 font-bold text-xs">{{ hoveredPartName() }}</span>
          </div>
          <div class="text-[9.5px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-teal-100 dark:bg-cyan-950 text-teal-900 dark:text-cyan-300 w-fit mb-1.5 border border-teal-300 dark:border-cyan-800/60">
            {{ hoveredPartSystem() }}
          </div>
          <div *ngIf="hoveredPartPain() > 0" class="flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 mb-1">
            <span>⚠️ Pain Level: {{ hoveredPartPain() }}/10</span>
          </div>
          <div *ngIf="hoveredPartNotes()" class="text-[11px] text-gray-600 dark:text-zinc-300 italic mb-1 max-w-[200px] truncate font-sans">
            "{{ hoveredPartNotes() }}"
          </div>
          <div class="text-[9px] text-gray-500 dark:text-zinc-500 font-mono tracking-tight mt-1.5 border-t border-gray-200 dark:border-zinc-800 pt-1 flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-cyan-400 animate-ping"></span>
            <span>Click 3D node to select region</span>
          </div>
        </div>

        <!-- Selected Anatomical Node Overlay Card with 3D Double-Click Flip State Machine -->
        @if (state.selectedPartId(); as partId) {
          @let isFlipped = isSelectedPartFlipped();
          <div (dblclick)="toggleSelectedPartFlip($event)"
               class="hidden md:block absolute bottom-4 right-4 z-40 max-w-xs sm:max-w-sm w-full perspective-1000 group cursor-pointer h-52 font-mono select-none"
               title="Double-click to flip over for Somatic Innervation & Vagus Nerve Rationale">
            
            <div [class.rotate-y-180]="isFlipped"
                 class="relative w-full h-full transition-transform duration-500 transform-style-3d">

              <!-- FRONT FACE: Anatomical Telemetry -->
              <div class="p-4 rounded-2xl bg-zinc-950/90 text-white border border-teal-500/40 shadow-2xl backdrop-blur-xl flex flex-col justify-between h-full w-full absolute inset-0 backface-hidden">
                <div>
                  <div class="flex items-center justify-between border-b border-teal-800/80 pb-1.5 mb-2 font-mono text-xs">
                    <span class="text-teal-300 font-bold uppercase flex items-center gap-1.5 truncate">
                      <span>{{ getPartIcon(partId) }}</span>
                      <span class="truncate">{{ state.selectedPartName() || partId }}</span>
                    </span>
                    <span class="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30 uppercase shrink-0">
                      dblclick 🔄
                    </span>
                  </div>

                  <div class="space-y-1.5 text-xs text-zinc-300">
                    <div class="flex justify-between items-center text-[11px]">
                      <span>Spatial Lens:</span>
                      <span class="font-bold text-teal-400 uppercase">{{ effectiveAnatomyViewMode() }} Paradigm</span>
                    </div>
                    <div class="flex justify-between items-center text-[11px]">
                      <span>Acute Pain Rating:</span>
                      <span class="font-bold text-rose-400 font-mono">{{ getPartPainLevel(partId) }}/10</span>
                    </div>
                    <div class="flex justify-between items-center text-[11px]">
                      <span>Reported Issues:</span>
                      <span class="font-bold text-amber-300">{{ (state.issues()[partId] || []).length }} Note(s)</span>
                    </div>
                  </div>
                </div>

                <div class="pt-1.5 border-t border-zinc-800 flex items-center justify-between font-mono text-[9px] text-zinc-400">
                  <span>3D Node: {{ partId }}</span>
                  <span class="text-teal-400 font-bold">Double-click flip</span>
                </div>
              </div>

              <!-- BACK FACE: Somatic Innervation & Vagal Shield -->
              <div class="p-4 rounded-2xl bg-teal-950 text-white border border-teal-400/50 shadow-2xl flex flex-col justify-between h-full w-full absolute inset-0 rotate-y-180 backface-hidden font-sans text-xs">
                <div>
                  <div class="flex items-center justify-between border-b border-teal-800 pb-1.5 mb-2 font-mono text-xs">
                    <span class="text-teal-200 font-bold uppercase flex items-center gap-1">
                      <span>🧠</span> Somatic & Nerve Innervation
                    </span>
                    <span class="text-teal-400 font-mono text-[9px]">dblclick flip</span>
                  </div>
                  <div class="space-y-1.5 text-teal-100 font-mono text-[11px]">
                    <p><strong>Nerve Root:</strong> {{ getPartNerveInnervation(partId) }}</p>
                    <p><strong>Vagal Co-Regulation:</strong> {{ getPartVagalTip(partId) }}</p>
                  </div>
                </div>

                <div class="pt-1.5 border-t border-teal-900 font-mono text-[9px] text-teal-300 flex justify-between">
                  <span>Somatic Innervation Shield</span>
                  <span>Double-click to return</span>
                </div>
              </div>

            </div>
          </div>
        }

        <!-- 🚦 Kaizen Continuous Improvement Traffic-Light Legend HUD -->
        <div class="hidden sm:flex absolute top-3 left-3 z-30 flex-col gap-1.5 p-2.5 rounded-xl bg-slate-900/90 dark:bg-zinc-950/90 border border-slate-700/80 dark:border-zinc-800 shadow-2xl backdrop-blur-md text-white font-mono text-[10.5px] select-none">
          <div class="flex items-center justify-between gap-2 pb-1 border-b border-slate-700/60 dark:border-zinc-800 text-[10px] font-bold text-slate-300">
            <span class="flex items-center gap-1"><span>🚦</span> <span>KAIZEN HEALTH TRIAGE</span></span>
            <span class="text-[9px] px-1 rounded bg-slate-800 text-cyan-400">LIVE INTAKE</span>
          </div>

          <div class="flex flex-col gap-1 text-[10px]">
            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-1.5 text-emerald-400 font-bold">
                <span class="h-2 w-2 rounded-full bg-emerald-500"></span> Grade A (Optimal 0)
              </span>
              <span class="font-bold font-mono px-1.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/40">
                {{ kaizenCounts().gradeA }}
              </span>
            </div>

            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-1.5 text-amber-400 font-bold">
                <span class="h-2 w-2 rounded-full bg-amber-500"></span> Grade B (Mild 1-4)
              </span>
              <span class="font-bold font-mono px-1.5 rounded bg-amber-950/80 text-amber-300 border border-amber-800/40">
                {{ kaizenCounts().gradeB }}
              </span>
            </div>

            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-1.5 text-orange-400 font-bold">
                <span class="h-2 w-2 rounded-full bg-orange-500"></span> Grade C (Mod 5-7)
              </span>
              <span class="font-bold font-mono px-1.5 rounded bg-orange-950/80 text-orange-300 border border-orange-800/40">
                {{ kaizenCounts().gradeC }}
              </span>
            </div>

            <div class="flex items-center justify-between gap-3">
              <span class="flex items-center gap-1.5 text-rose-400 font-bold">
                <span class="h-2 w-2 rounded-full bg-rose-500 animate-pulse"></span> Grade D (Urgent 8-10)
              </span>
              <span class="font-bold font-mono px-1.5 rounded bg-rose-950/80 text-rose-300 border border-rose-800/40">
                {{ kaizenCounts().gradeD }}
              </span>
            </div>
          </div>
        </div>

        <!-- 3D Fitts's Law Radial Pie Menu -->
        @if (showRadialPieMenu()) {
          <app-radial-pie-menu
            [x]="pieMenuX()"
            [y]="pieMenuY()"
            [partId]="pieMenuPartId()"
            [partName]="pieMenuPartName()"
            [partIcon]="pieMenuPartIcon()"
            (actionSelected)="handleRadialAction($event)"
            (close)="showRadialPieMenu.set(false)" />
        }

        <!-- 🪢 Socratic Comorbidity Referral Radar HUD -->
        @if (activeReferrals(); as referrals) {

          @if (referrals.length > 0) {
            <div class="absolute top-3 right-3 z-30 flex flex-col gap-2 max-w-xs w-full pointer-events-auto font-mono text-xs select-none animate-in fade-in slide-in-from-right-3 duration-200">
              @for (ref of referrals; track ref.id) {
                <div class="p-3 rounded-xl bg-zinc-950/95 border border-amber-500/50 shadow-2xl backdrop-blur-md text-white flex flex-col gap-1.5">
                  <div class="flex items-center justify-between gap-1 text-[11px] font-bold text-amber-300">
                    <span class="flex items-center gap-1">
                      <span class="animate-pulse">⚠️</span>
                      <span class="truncate">{{ ref.title }}</span>
                    </span>
                    <button (click)="dismissReferral(ref.id)" 
                            class="p-0.5 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white"
                            title="Dismiss Referral Radar">
                      ✕
                    </button>
                  </div>
                  <p class="text-[10px] text-zinc-300 leading-snug font-sans">
                    {{ ref.mechanism }}
                  </p>
                  <div class="flex items-center justify-between pt-1 border-t border-zinc-800 text-[9.5px]">
                    <span class="text-amber-400/80">{{ ref.evidenceLevel }}</span>
                    <button (click)="state.selectPart(ref.targetPartId); setCameraPreset('visceral')" 
                            class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 hover:bg-amber-500/40 border border-amber-500/40 font-bold uppercase transition-colors cursor-pointer">
                      Target {{ ref.targetPartName }} &rarr;
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        }

        <!-- 📜 Vesalian Kinematic Mentor & Ghost Lantern HUD -->
        @if (effectiveAnatomyViewMode() === 'ghost' || effectiveAnatomyViewMode() === 'vesalian_woodcut') {
          <div class="hidden md:block absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-11/12 max-w-2xl bg-zinc-950/95 border border-amber-500/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl font-mono text-xs select-none">
            <!-- Header -->
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800 text-[11px]">
              <div class="flex items-center gap-1.5">
                <span class="text-amber-400 font-bold">📜 VESALIAN 1543 MENTOR</span>
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  {{ effectiveAnatomyViewMode() === 'ghost' ? 'GHOST FRESNEL & LANTERN' : (state.activeSurfaceStyle() === 'ecorche_cast' ? 'SMOOTH ÉCORCHÉ CAST' : 'CHIAROSCURO COPPER ENGRAVING') }}
                </span>
              </div>
              <span class="text-[10px] text-zinc-400 font-mono">
                Decompression: <span class="text-emerald-400 font-bold">+{{ activeRehabPlan()?.decompressionPercent || 30 }}%</span> | 
                Torque: <span class="text-cyan-400 font-bold">-{{ activeRehabPlan()?.torqueReductionNm || 35 }} N·m</span>
              </span>
            </div>

            <!-- Big Three Condition Selector Buttons -->
            <div class="flex items-center gap-1.5 my-2 flex-wrap">
              <button (click)="onRehabConditionSelect('lumbar_pelvic_alignment')"
                      [class.bg-amber-600]="state.activeRehabCondition() === 'lumbar_pelvic_alignment'"
                      [class.text-white]="state.activeRehabCondition() === 'lumbar_pelvic_alignment'"
                      [class.bg-zinc-900]="state.activeRehabCondition() !== 'lumbar_pelvic_alignment'"
                      [class.text-zinc-400]="state.activeRehabCondition() !== 'lumbar_pelvic_alignment'"
                      class="px-2.5 py-1 rounded-md text-[10px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer">
                🦴 Lumbar L4–L5 / Pelvis
              </button>
              <button (click)="onRehabConditionSelect('patellofemoral_tracking')"
                      [class.bg-amber-600]="state.activeRehabCondition() === 'patellofemoral_tracking'"
                      [class.text-white]="state.activeRehabCondition() === 'patellofemoral_tracking'"
                      [class.bg-zinc-900]="state.activeRehabCondition() !== 'patellofemoral_tracking'"
                      [class.text-zinc-400]="state.activeRehabCondition() !== 'patellofemoral_tracking'"
                      class="px-2.5 py-1 rounded-md text-[10px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer">
                🦵 Patellofemoral Knee
              </button>
              <button (click)="onRehabConditionSelect('cervical_spine_posture')"
                      [class.bg-amber-600]="state.activeRehabCondition() === 'cervical_spine_posture'"
                      [class.text-white]="state.activeRehabCondition() === 'cervical_spine_posture'"
                      [class.bg-zinc-900]="state.activeRehabCondition() !== 'cervical_spine_posture'"
                      [class.text-zinc-400]="state.activeRehabCondition() !== 'cervical_spine_posture'"
                      class="px-2.5 py-1 rounded-md text-[10px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer">
                🧠 Cervical Spine (Tech Neck)
              </button>
            </div>

            <!-- 🏛️ Surface Style Mode: Smooth Écorché Cast vs 1543 Woodblock -->
            @if (effectiveAnatomyViewMode() === 'vesalian_woodcut') {
              <div class="flex items-center justify-between gap-2 my-1.5 p-1.5 rounded-lg bg-zinc-900/80 border border-zinc-800">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-[9px] text-zinc-400 font-bold uppercase tracking-wider">Cast Surface:</span>
                  <button (click)="onSurfaceStyleSelect('ecorche_cast')"
                          [class.bg-teal-700]="state.activeSurfaceStyle() === 'ecorche_cast'"
                          [class.text-white]="state.activeSurfaceStyle() === 'ecorche_cast'"
                          [class.bg-zinc-800]="state.activeSurfaceStyle() !== 'ecorche_cast'"
                          [class.text-zinc-400]="state.activeSurfaceStyle() !== 'ecorche_cast'"
                          class="px-2.5 py-1 rounded text-[10px] font-bold border border-zinc-700 transition hover:border-teal-400/50 cursor-pointer flex items-center gap-1"
                          title="Smooth Écorché Cast: Matte alabaster & terracotta with curvature AO; zero moiré, resting vision">
                    <span>🏛️</span>
                    <span>Smooth Écorché Cast (Restful)</span>
                    <span class="text-[8px] px-1 py-0.2 rounded bg-teal-950 text-teal-300 font-mono">0% Moiré</span>
                  </button>
                  <button (click)="onSurfaceStyleSelect('woodcut')"
                          [class.bg-amber-700]="state.activeSurfaceStyle() === 'woodcut'"
                          [class.text-white]="state.activeSurfaceStyle() === 'woodcut'"
                          [class.bg-zinc-800]="state.activeSurfaceStyle() !== 'woodcut'"
                          [class.text-zinc-400]="state.activeSurfaceStyle() !== 'woodcut'"
                          class="px-2.5 py-1 rounded text-[10px] font-bold border border-zinc-700 transition hover:border-amber-400/50 cursor-pointer flex items-center gap-1"
                          title="1543 Woodblock: Tactile chisel hatching, gouges & pearwood xylem grain">
                    <span>🪵</span>
                    <span>1543 Woodblock (Art)</span>
                  </button>
                </div>
                <span class="text-[9px] text-zinc-500 font-mono hidden sm:inline">
                  {{ state.activeSurfaceStyle() === 'ecorche_cast' ? 'Curvature AO • Zero Eyestrain' : 'Physical Xylem Hatching' }}
                </span>
              </div>

              <!-- 💡 Chiaroscuro Shading Lighting Presets -->
              <div class="flex items-center gap-1.5 my-1.5 flex-wrap">
                <span class="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">Shading Light:</span>
                <button (click)="onShadingProfileSelect('atelier')"
                        [class.bg-amber-600]="state.activeShadingProfile() === 'atelier'"
                        [class.text-white]="state.activeShadingProfile() === 'atelier'"
                        [class.bg-zinc-900]="state.activeShadingProfile() !== 'atelier'"
                        [class.text-zinc-400]="state.activeShadingProfile() !== 'atelier'"
                        class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                        title="Atelier: Warm chiaroscuro 3200K key light for anatomical volumetric depth">
                  🎨 Atelier (3200K)
                </button>
                <button (click)="onShadingProfileSelect('clinical')"
                        [class.bg-teal-600]="state.activeShadingProfile() === 'clinical'"
                        [class.text-white]="state.activeShadingProfile() === 'clinical'"
                        [class.bg-zinc-900]="state.activeShadingProfile() !== 'clinical'"
                        [class.text-zinc-400]="state.activeShadingProfile() !== 'clinical'"
                        class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-teal-500/50 cursor-pointer"
                        title="Clinical: Balanced neutral daylight 4500K for diagnostic precision">
                  🏥 Clinical (4500K)
                </button>
                <button (click)="onShadingProfileSelect('theatre')"
                        [class.bg-sky-600]="state.activeShadingProfile() === 'theatre'"
                        [class.text-white]="state.activeShadingProfile() === 'theatre'"
                        [class.bg-zinc-900]="state.activeShadingProfile() !== 'theatre'"
                        [class.text-zinc-400]="state.activeShadingProfile() !== 'theatre'"
                        class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-sky-500/50 cursor-pointer"
                        title="Operating Room (OR): High-lumen surgical cool 5600K with crisp directional edge rims">
                  💡 Operating Room / OR (5600K)
                </button>
                <button (click)="onShadingProfileSelect('scotopic')"
                        [class.bg-rose-700]="state.activeShadingProfile() === 'scotopic'"
                        [class.text-white]="state.activeShadingProfile() === 'scotopic'"
                        [class.bg-zinc-900]="state.activeShadingProfile() !== 'scotopic'"
                        [class.text-zinc-400]="state.activeShadingProfile() !== 'scotopic'"
                        class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-rose-500/50 cursor-pointer"
                        title="Scotopic: 650nm Amber-Red dark-adapted night mode (zero melatonin suppression)">
                  🌙 Scotopic (650nm)
                </button>
              </div>

              <!-- 🪵 Woodcut Relief Profiles (Atelier Xylem 1543 Taxonomy) -->
              @if (state.activeSurfaceStyle() === 'woodcut') {
                <div class="flex items-center gap-1.5 my-1.5 flex-wrap">
                  <span class="text-[9px] text-zinc-500 font-bold uppercase tracking-wider">Relief Cut:</span>
                  <button (click)="onWoodCutTypeSelect('v_ribbed')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'v_ribbed'"
                          [class.text-white]="state.activeWoodCutType() === 'v_ribbed'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'v_ribbed'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'v_ribbed'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="V-Parting Tool: Sharp knife-bevel incisions on tendons & bone ridges">
                    🪵 V-Ribbed
                  </button>
                  <button (click)="onWoodCutTypeSelect('fluted')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'fluted'"
                          [class.text-white]="state.activeWoodCutType() === 'fluted'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'fluted'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'fluted'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="U-Gouge: Concave troughs capturing velvety chiaroscuro in contractile muscle bellies">
                    🌊 Fluted
                  </button>
                  <button (click)="onWoodCutTypeSelect('reeded')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'reeded'"
                          [class.text-white]="state.activeWoodCutType() === 'reeded'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'reeded'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'reeded'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="Reeding Plane: Proud convex rounded ridges tracing pennate muscle fiber trajectories">
                    🪓 Reeded
                  </button>
                  <button (click)="onWoodCutTypeSelect('slatted')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'slatted'"
                          [class.text-white]="state.activeWoodCutType() === 'slatted'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'slatted'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'slatted'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="Architectural Louvers: Parallel stepped cuts for ribs, vertebrae, and skeletal scaffolding">
                    🏛️ Slatted
                  </button>
                  <button (click)="onWoodCutTypeSelect('burl')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'burl'"
                          [class.text-white]="state.activeWoodCutType() === 'burl'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'burl'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'burl'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="End-Grain Burl: Concentric growth knot whorls and wild organic pearwood grain for joints">
                    🌀 Burl
                  </button>
                  <button (click)="onWoodCutTypeSelect('camaieu_auto')"
                          [class.bg-amber-600]="state.activeWoodCutType() === 'camaieu_auto'"
                          [class.text-white]="state.activeWoodCutType() === 'camaieu_auto'"
                          [class.bg-zinc-900]="state.activeWoodCutType() !== 'camaieu_auto'"
                          [class.text-zinc-400]="state.activeWoodCutType() !== 'camaieu_auto'"
                          class="px-2 py-0.5 rounded text-[9.5px] font-bold border border-zinc-800 transition hover:border-amber-500/50 cursor-pointer"
                          title="Camaïeu Multi-Block: Tissue-adaptive 1543 Renaissance master plate">
                    ✨ Camaïeu Auto
                  </button>
                </div>
              }
            }

            <!-- Single Scrubber -->
            <div class="space-y-1 my-2">
              <div class="flex justify-between text-[10px] font-semibold">
                <span class="text-rose-400">Habitual Distortion (0%)</span>
                <span class="text-amber-300 font-bold font-mono">{{ (state.activeRehabProgress() * 100).toFixed(0) }}% Restorative</span>
                <span class="text-emerald-400">Therapeutic Goal (100%)</span>
              </div>
              <input type="range" min="0" max="1" step="0.01"
                     [value]="state.activeRehabProgress()"
                     (input)="onRehabProgressChange($event)"
                     aria-label="Therapeutic Posture Restoration Scrubber"
                     class="w-full accent-amber-500 bg-zinc-800 h-1.5 rounded-lg cursor-pointer" />
            </div>

            <!-- Bio-Tensor Muscle Action Cues & Directive -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 text-[10px]">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-zinc-500 font-bold">Bio-Tensors:</span>
                @for (cue of activeRehabPlan()?.bioTensorCues || []; track cue.name) {
                  <span class="px-2 py-0.5 rounded text-[9.5px] font-bold"
                        [style.backgroundColor]="cue.colorHex + '22'"
                        [style.borderColor]="cue.colorHex + '66'"
                        [style.color]="cue.colorHex"
                        style="border-width: 1px;">
                    {{ cue.action === 'contract' ? '⚡ Contract' : '🍃 Relax' }}: {{ cue.name }}
                  </span>
                }
              </div>
              @if (effectiveAnatomyViewMode() === 'ghost') {
                <div class="flex items-center gap-1.5 text-zinc-400">
                  <span>Lantern:</span>
                  <input type="range" min="1.0" max="5.0" step="0.2"
                         [value]="state.activeRehabCutawayRadius()"
                         (input)="onCutawayRadiusChange($event)"
                         aria-label="Cutaway Lantern Radius"
                         class="w-20 accent-cyan-400 bg-zinc-800 h-1 rounded cursor-pointer" />
                  <span class="font-mono text-[9px] text-cyan-300">{{ state.activeRehabCutawayRadius().toFixed(1) }}m</span>
                </div>
              }
            </div>

            <!-- Plain-English Directive -->
            @if (activeRehabPlan()?.plainEnglishDirective; as directive) {
              <div class="mt-2 px-2 py-1 rounded bg-amber-950/40 border border-amber-700/30 text-amber-200 text-[10px] leading-relaxed font-sans">
                💡 <span class="font-semibold">{{ directive }}</span>
              </div>
            }
          </div>
        }

        <!-- 🌊 Whole-Body Fluid Dynamics HUD Overlay -->
        @if (effectiveAnatomyViewMode() === 'fluid_dynamics') {
          <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-11/12 max-w-2xl bg-zinc-950/95 border border-cyan-500/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl font-mono text-xs select-none">
            <!-- Header -->
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800 text-[11px]">
              <div class="flex items-center gap-1.5">
                <span class="text-cyan-400 font-bold">🌊 WHOLE-BODY FLUID DYNAMICS</span>
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  4-CHANNEL STREAMLINES
                </span>
              </div>
              <span class="text-[10px] text-zinc-400 font-mono">
                CO: <span class="text-rose-400 font-bold">{{ patientCardiacOutput() }} L/min</span> | 
                HR: <span class="text-amber-400 font-bold">{{ patientHeartRate() }} bpm</span> | 
                Lymph: <span class="text-emerald-400 font-bold">2.5 mL/min</span>
              </span>
            </div>

            <!-- Channel Selector Buttons -->
            <div class="flex items-center gap-1.5 my-2 flex-wrap text-[10px]">
              <button type="button" (click)="toggleFluidChannel('arterial')"
                      [class.bg-rose-600]="fluidShowArterial()"
                      [class.text-white]="fluidShowArterial()"
                      [class.bg-zinc-900]="!fluidShowArterial()"
                      [class.text-zinc-500]="!fluidShowArterial()"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🔴</span>
                <span>Arterial Tree (Pulsatile)</span>
              </button>

              <button type="button" (click)="toggleFluidChannel('venous')"
                      [class.bg-sky-600]="fluidShowVenous()"
                      [class.text-white]="fluidShowVenous()"
                      [class.bg-zinc-900]="!fluidShowVenous()"
                      [class.text-zinc-500]="!fluidShowVenous()"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🔵</span>
                <span>Venous Return (Laminar)</span>
              </button>

              <button type="button" (click)="toggleFluidChannel('lymphatic')"
                      [class.bg-emerald-600]="fluidShowLymphatic()"
                      [class.text-white]="fluidShowLymphatic()"
                      [class.bg-zinc-900]="!fluidShowLymphatic()"
                      [class.text-zinc-500]="!fluidShowLymphatic()"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🟢</span>
                <span>Lymphatic Drainage</span>
              </button>

              <button type="button" (click)="toggleFluidChannel('capillary')"
                      [class.bg-purple-600]="fluidShowCapillary()"
                      [class.text-white]="fluidShowCapillary()"
                      [class.bg-zinc-900]="!fluidShowCapillary()"
                      [class.text-zinc-500]="!fluidShowCapillary()"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🟣</span>
                <span>Microvascular Beds</span>
              </button>
            </div>

            <!-- Velocity Multiplier Slider -->
            <div class="flex items-center justify-between text-zinc-400 text-[10px] pt-1 border-t border-zinc-850">
              <div class="flex items-center gap-2">
                <span>Velocity Multiplier:</span>
                <input type="range" min="0.5" max="3.0" step="0.25"
                       [value]="fluidFlowVelocity()"
                       (input)="onFluidVelocityChange($event)"
                       class="w-24 accent-cyan-400 bg-zinc-800 h-1 rounded cursor-pointer" />
                <span class="text-cyan-300 font-bold">{{ fluidFlowVelocity().toFixed(2) }}x</span>
              </div>
              <span class="text-zinc-500">Poiseuille &amp; Starling-Levick Model</span>
            </div>
          </div>
        }

        <!-- 🧬 Whole-Body Nutrigenomics HUD Overlay -->
        @if (effectiveAnatomyViewMode() === 'nutrigenomics') {
          <div class="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-11/12 max-w-2xl bg-zinc-950/95 border border-emerald-500/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl font-mono text-xs select-none">
            <!-- Header -->
            <div class="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800 text-[11px]">
              <div class="flex items-center gap-1.5">
                <span class="text-emerald-400 font-bold">🧬 WHOLE-BODY NUTRIGENOMIC SIGNALING</span>
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  5 EPIGENETIC CIRCUITS
                </span>
              </div>
              <span class="text-[10px] text-zinc-400 font-mono">
                ARE Transcription: <span class="text-emerald-400 font-bold">+340%</span> | 
                HDACi: <span class="text-cyan-400 font-bold">88%</span> | 
                PGC-1&alpha;: <span class="text-rose-400 font-bold">+42%</span>
              </span>
            </div>

            <!-- Ligand Selector Buttons -->
            <div class="flex items-center gap-1.5 my-2 flex-wrap text-[10px]">
              <button type="button" (click)="setNutriLigand('all')"
                      [class.bg-emerald-600]="nutriActiveLigand() === 'all'"
                      [class.text-white]="nutriActiveLigand() === 'all'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'all'"
                      [class.text-zinc-400]="nutriActiveLigand() !== 'all'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>✨</span>
                <span>All Pathways</span>
              </button>

              <button type="button" (click)="setNutriLigand('sulforaphane')"
                      [class.bg-amber-600]="nutriActiveLigand() === 'sulforaphane'"
                      [class.text-white]="nutriActiveLigand() === 'sulforaphane'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'sulforaphane'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'sulforaphane'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🥦</span>
                <span>Sulforaphane (Liver Nrf2)</span>
              </button>

              <button type="button" (click)="setNutriLigand('butyrate')"
                      [class.bg-emerald-600]="nutriActiveLigand() === 'butyrate'"
                      [class.text-white]="nutriActiveLigand() === 'butyrate'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'butyrate'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'butyrate'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🌾</span>
                <span>Butyrate (Colon SCFA)</span>
              </button>

              <button type="button" (click)="setNutriLigand('resveratrol')"
                      [class.bg-rose-600]="nutriActiveLigand() === 'resveratrol'"
                      [class.text-white]="nutriActiveLigand() === 'resveratrol'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'resveratrol'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'resveratrol'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🍇</span>
                <span>Resveratrol (Muscle Mito)</span>
              </button>

              <button type="button" (click)="setNutriLigand('methyl')"
                      [class.bg-purple-600]="nutriActiveLigand() === 'methyl'"
                      [class.text-white]="nutriActiveLigand() === 'methyl'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'methyl'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'methyl'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1">
                <span>🧬</span>
                <span>5-MTHF (Cerebral SAMe)</span>
              </button>

              <button type="button" (click)="setNutriLigand('curcumin')"
                      [class.bg-amber-500]="nutriActiveLigand() === 'curcumin'"
                      [class.text-black]="nutriActiveLigand() === 'curcumin'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'curcumin'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'curcumin'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1"
                      title="Curcumin-Piperine Hepatic Complex (Mesenteric Portal Vein, 2000% Bioavailability & Nrf2 Translocation)">
                <span>🟡</span>
                <span>Curcumin (Portal Nrf2)</span>
              </button>

              <button type="button" (click)="setNutriLigand('nitric_oxide')"
                      [class.bg-cyan-600]="nutriActiveLigand() === 'nitric_oxide'"
                      [class.text-white]="nutriActiveLigand() === 'nitric_oxide'"
                      [class.bg-zinc-900]="nutriActiveLigand() !== 'nitric_oxide'"
                      [class.text-zinc-500]="nutriActiveLigand() !== 'nitric_oxide'"
                      class="px-2.5 py-1 rounded-md font-bold border border-zinc-800 transition cursor-pointer flex items-center gap-1"
                      title="Entero-Salivary Nitrate-Nitrite-NO Pathway (Oral Veillonella to Systemic Endothelial Vasodilation)">
                <span>🌊</span>
                <span>Nitric Oxide (NO Vasodilation)</span>
              </button>
            </div>

            <!-- Footer Toggles -->
            <div class="flex items-center justify-between gap-3 pt-2 border-t border-zinc-850 text-[10px] text-zinc-400">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" [checked]="nutriShowBeacons()" (change)="toggleNutriBeacons()" class="rounded bg-zinc-900 border-zinc-700 text-emerald-500">
                <span>Show 3D Epigenetic Hub Beacons</span>
              </label>
              <div class="flex items-center gap-2">
                <span>Flux Velocity:</span>
                <button type="button" (click)="setNutriVelocity(0.5)" [class.text-emerald-400]="nutriVelocity() === 0.5" class="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800">0.5x</button>
                <button type="button" (click)="setNutriVelocity(1.0)" [class.text-emerald-400]="nutriVelocity() === 1.0" class="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800">1.0x</button>
                <button type="button" (click)="setNutriVelocity(2.0)" [class.text-emerald-400]="nutriVelocity() === 2.0" class="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800">2.0x</button>
              </div>
            </div>
          </div>
        }
      </div>

      <!-- 🧬 24-Hour Predictive Biophysical Twin Timeline Scrubber Ribbon -->
      <app-biophysical-twin-timeline />

      <!-- 🥽 3D WebXR Clinical Holodeck Viewer Modal Overlay -->
      @if (showHolodeckModal()) {
        <div class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div class="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-zinc-950 rounded-2xl border border-zinc-800 shadow-2xl p-2">
            <button (click)="showHolodeckModal.set(false)"
                    class="absolute top-4 right-4 z-50 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white font-mono text-xs font-bold transition cursor-pointer">
              ✕ Close Holodeck
            </button>
            <app-clinical-holodeck-viewer />
          </div>
        </div>
      }

      <!-- 📸 LiDAR & Photogrammetry Mesh Upload Modal -->
      @if (showLidarModal()) {
        <app-lidar-scan-upload-modal
          (closeModal)="showLidarModal.set(false)"
          (modelLoaded)="showLidarModal.set(false)" />
      }

    </div>
  `,

    styles: [`
    :host { display: flex; flex-direction: column; flex: 1 1 0%; height: 100%; min-height: 540px; width: 100%; }
    canvas { outline: none; display: block; width: 100% !important; height: 100% !important; }
  `]
})
export class Body3DViewerComponent implements AfterViewInit, OnDestroy {
    protected readonly state = inject(PatientStateService);
    private readonly patientManagement = inject(PatientManagementService);
    protected readonly themeService = inject(ThemeService);
    protected readonly envTelemetry = inject(EnvironmentalTelemetryService);
    protected readonly fireflyTexture = inject(AdobeFireflyTextureService);
    protected readonly radarService = inject(SocraticComorbidityRadarService, { optional: true });
    protected readonly veoService = inject(VeoService, { optional: true });
    protected readonly riskSuite = inject(ClinicalSpecialtyRiskSuiteService, { optional: true });
    protected readonly kinesiologyService = inject(KinesiologyBiomechanicsService, { optional: true });
    readonly moeRouter = inject(ClinicalMoERouterService, { optional: true });

    /** Autonomous 3D SMoE Sub-Selector & Synapse Computed Signals */
    readonly spatialPolicy = computed(() => this.moeRouter?.activeSpatialBodyPolicy() ?? null);

    readonly isExploratoryCollapsed = computed(() =>
      Boolean(this.moeRouter?.microSkillDisplayPolicy().collapseExploratorySubViews)
    );

    readonly suppressHeavyBloom = computed(() =>
      Boolean(this.spatialPolicy()?.suppressHeavyPostProcessing) || this.isReducedMotion()
    );

    readonly offFrustumWhispers = computed(() =>
      this.moeRouter?.computeOffFrustumSpatialWhispers(this.activeCameraPreset()) ?? []
    );

    readonly activeSynapseOrganBadge = computed(() => {
      const pulse = this.moeRouter?.activeSynapsePulse();
      if (!pulse) return null;

      if (pulse.token === 'glycemic-renal-coupling') {
        return {
          organLabel: 'Kidneys & Renal Cortex',
          partId: 'kidneys',
          cameraPreset: 'visceral' as SpatialCameraPreset,
          parameterSummary: `${pulse.parameterLabel} (${pulse.parameterValue})`
        };
      }
      if (pulse.token === 'kinematic-shear-coupling') {
        return {
          organLabel: 'Tibiofemoral / Axial Chain',
          partId: 'r_shin',
          cameraPreset: 'peripheral' as SpatialCameraPreset,
          parameterSummary: `${pulse.parameterLabel} (${pulse.parameterValue})`
        };
      }
      if (pulse.token === 'visceral-cardiopulmonary-coupling' || pulse.token === 'hemodynamic-posology-coupling') {
        return {
          organLabel: 'Cardiopulmonary Thorax',
          partId: 'heart',
          cameraPreset: 'visceral' as SpatialCameraPreset,
          parameterSummary: `${pulse.parameterLabel} (${pulse.parameterValue})`
        };
      }
      return null;
    });

    // 📜 Vesalian Woodcut, Fresnel Ghost & Oregonator Turing Materials
    protected vesalianWoodcutMaterial: THREE.ShaderMaterial | null = null;
    protected vesalianBoneWoodcutMaterial: THREE.ShaderMaterial | null = null;
    protected ghostFresnelMaterial: THREE.ShaderMaterial | null = null;
    protected oregonatorTuringMaterial: THREE.ShaderMaterial | null = null;

    private cascadeTweens: TWEEN.Tween[] = [];
    private cascadeObjects: THREE.Object3D[] = [];

    readonly activeRehabPlan = computed<IPrescriptiveRehabPlan | null>(() => {
      if (!this.kinesiologyService) return null;
      return this.kinesiologyService.getPrescriptivePlan(this.state.activeRehabCondition());
    });

    onRehabConditionSelect(conditionKey: string): void {
      this.state.activeRehabCondition.set(conditionKey);
      if (conditionKey === 'cervical_spine_posture') {
        this.setCameraPreset('cranial');
      } else if (conditionKey === 'patellofemoral_tracking') {
        this.setCameraPreset('peripheral');
      } else {
        this.setCameraPreset('spinal');
      }
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(20);
      }
    }

    onRehabProgressChange(event: Event): void {
      const input = event.target as HTMLInputElement;
      const val = parseFloat(input.value);
      this.state.activeRehabProgress.set(val > 1.0 ? val / 100.0 : val);
    }

    onRehabTimelineChange(event: Event): void {
      this.onRehabProgressChange(event);
    }

    onCutawayRadiusChange(event: Event): void {
      const input = event.target as HTMLInputElement;
      const val = parseFloat(input.value);
      this.state.activeRehabCutawayRadius.set(val);
    }

    onRehabCutawayRadiusChange(event: Event): void {
      this.onCutawayRadiusChange(event);
    }

    public triggerSystemicCascade(sourcePartId: string, targetPartId: string, colorHex: number = 0xff0055) {
        // 1. Get origin and destination meshes
        const sourceMesh = this.scene?.getObjectByName(sourcePartId) as THREE.Mesh;
        const targetMesh = this.scene?.getObjectByName(targetPartId) as THREE.Mesh;
        
        if (!sourceMesh || !targetMesh || !this.scene) return;

        const sourcePos = new THREE.Vector3();
        const targetPos = new THREE.Vector3();
        sourceMesh.getWorldPosition(sourcePos);
        targetMesh.getWorldPosition(targetPos);

        // 2. Create Arcing Bezier Curve (Parasympathetic Spatial Arc)
        const midPoint = sourcePos.clone().lerp(targetPos, 0.5);
        midPoint.z += 0.4; // Arching outward from the body
        midPoint.y += 0.2;

        const curve = new THREE.QuadraticBezierCurve3(sourcePos, midPoint, targetPos);
        const points = curve.getPoints(50);
        const geometry = new THREE.BufferGeometry().setFromPoints(points);

        // 3. Glowing Spline Material (WebGL Bloom will catch this)
        const material = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.6,
        });

        const splineObject = new THREE.Line(geometry, material);
        splineObject.name = `cascade_spline_${sourcePartId}_${targetPartId}`;
        this.scene.add(splineObject);
        this.cascadeObjects.push(splineObject);

        // 4. Particle Flow Animation (Bio-Rhythmic Pacing - 0.1Hz / 10s cycle or faster for acute events)
        const particleGeo = new THREE.SphereGeometry(0.02, 8, 8);
        const particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const particle = new THREE.Mesh(particleGeo, particleMat);
        this.scene.add(particle);
        this.cascadeObjects.push(particle);

        const tween = new TWEEN.Tween({ t: 0 })
            .to({ t: 1 }, 3000) // 3 seconds per cycle
            .easing(TWEEN.Easing.Quadratic.InOut)
            .onUpdate((obj) => {
                const currentPos = curve.getPoint(obj.t);
                particle.position.copy(currentPos);
            })
            .repeat(Infinity)
            .start();
            
        this.cascadeTweens.push(tween);
    }

    onWoodCutTypeSelect(type: WoodCutType): void {
      this.state.activeWoodCutType.set(type);
      const code = getWoodCutTypeCode(type);
      if (this.vesalianWoodcutMaterial && this.vesalianWoodcutMaterial.uniforms && this.vesalianWoodcutMaterial.uniforms['uWoodCutType']) {
        this.vesalianWoodcutMaterial.uniforms['uWoodCutType'].value = code;
      }
      if (this.vesalianBoneWoodcutMaterial && this.vesalianBoneWoodcutMaterial.uniforms && this.vesalianBoneWoodcutMaterial.uniforms['uWoodCutType']) {
        this.vesalianBoneWoodcutMaterial.uniforms['uWoodCutType'].value = type === 'camaieu_auto' ? getWoodCutTypeCode('slatted') : code;
      }
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(15);
      }
    }

    onSurfaceStyleSelect(style: SurfaceStyle): void {
      this.state.activeSurfaceStyle.set(style);
      const val = style === 'ecorche_cast' ? 0.0 : 1.0;
      if (this.vesalianWoodcutMaterial?.uniforms && this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle']) {
        this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle'].value = val;
      }
      if (this.vesalianBoneWoodcutMaterial?.uniforms && this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle']) {
        this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle'].value = val;
      }
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(15);
      }
    }

    onShadingProfileSelect(profile: ShadingProfile): void {
      this.state.activeShadingProfile.set(profile);
      this.applyShadingProfile(profile);
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(15);
      }
    }

    applyShadingProfile(profile: ShadingProfile): void {
      if (!this.ambientLight || !this.directionalLight || !this.backLight) return;

      switch (profile) {
        case 'atelier':
          // Warm Chiaroscuro 3200K
          this.ambientLight.color.setHex(0xffecd2);
          this.ambientLight.intensity = 1.6;
          this.directionalLight.color.setHex(0xffd59e);
          this.directionalLight.intensity = 2.4;
          this.directionalLight.position.set(4.0, 6.0, 4.5);
          this.backLight.color.setHex(0x523420);
          this.backLight.intensity = 0.8;
          this.setShaderScotopic(false);
          break;
        case 'clinical':
          // Neutral 4500K Daylight
          this.ambientLight.color.setHex(0xf4f6f8);
          this.ambientLight.intensity = 2.0;
          this.directionalLight.color.setHex(0xffffff);
          this.directionalLight.intensity = 1.8;
          this.directionalLight.position.set(2.0, 8.0, 5.0);
          this.backLight.color.setHex(0xa0aec0);
          this.backLight.intensity = 1.0;
          this.setShaderScotopic(false);
          break;
        case 'theatre':
          // Cool Surgical 5600K
          this.ambientLight.color.setHex(0xe0f2fe);
          this.ambientLight.intensity = 1.4;
          this.directionalLight.color.setHex(0xbae6fd);
          this.directionalLight.intensity = 2.8;
          this.directionalLight.position.set(5.0, 7.0, 3.0);
          this.backLight.color.setHex(0x38bdf8);
          this.backLight.intensity = 1.5;
          this.setShaderScotopic(false);
          break;
        case 'scotopic':
          // 650nm Scotopic Amber-Red Circadian
          this.ambientLight.color.setHex(0x450a0a);
          this.ambientLight.intensity = 1.2;
          this.directionalLight.color.setHex(0xf97316);
          this.directionalLight.intensity = 2.2;
          this.directionalLight.position.set(3.0, 5.0, 4.0);
          this.backLight.color.setHex(0xd97706);
          this.backLight.intensity = 1.0;
          this.setShaderScotopic(true);
          break;
      }
    }

    private setShaderScotopic(isScotopic: boolean): void {
      if (this.vesalianWoodcutMaterial?.uniforms && this.vesalianWoodcutMaterial.uniforms['uScotopicMode']) {
        this.vesalianWoodcutMaterial.uniforms['uScotopicMode'].value = isScotopic;
      }
      if (this.vesalianBoneWoodcutMaterial?.uniforms && this.vesalianBoneWoodcutMaterial.uniforms['uScotopicMode']) {
        this.vesalianBoneWoodcutMaterial.uniforms['uScotopicMode'].value = isScotopic;
      }
    }

    // 🧠 Multiple Sclerosis & Uhthoff Thermal Overlays
    readonly showMsLesions = signal<boolean>(true);
    readonly showUhthoffThermal = signal<boolean>(true);
    readonly isMsActive = computed(() => {
      const patientId = this.patientManagement.selectedPatientId();
      if (['p_mara_santos', 'p_poms_adolescent', 'p_loms_elder'].includes(patientId || '')) return true;
      const patient = this.patientManagement.selectedPatient();
      const conditions = (patient?.preexistingConditions || []) as string[];
      return conditions.some(c => c.toLowerCase().includes('sclerosis') || c.toLowerCase().includes('demyelinat'));
    });

    private readonly platformId = inject(PLATFORM_ID);
    private readonly canvasContainer = viewChild<ElementRef<HTMLDivElement>>('canvasContainer');

    // 🥽 WebXR Holodeck & 📸 LiDAR Scan Modal Signals
    readonly showHolodeckModal = signal<boolean>(false);
    readonly showLidarModal = signal<boolean>(false);

    // 🪢 Socratic Referral Radar Computed List
    readonly activeReferrals = computed(() => this.radarService?.activeReferrals() ?? []);
    dismissReferral(id: string): void {
      this.radarService?.dismissReferral(id);
    }

    // 🚦 Kaizen Continuous Improvement Traffic Light Counts
    readonly kaizenCounts = computed(() => {
      const issues = this.state.issues();
      let gradeA = 0, gradeB = 0, gradeC = 0, gradeD = 0;
      const allParts = Object.keys(PART_NAMES);
      allParts.forEach(p => {
        const list = issues[p] || [];
        const maxP = list.reduce((m, i) => Math.max(m, i.painLevel || 0), 0);
        if (maxP === 0) gradeA++;
        else if (maxP <= 4) gradeB++;
        else if (maxP <= 7) gradeC++;
        else gradeD++;
      });
      return { gradeA, gradeB, gradeC, gradeD, total: allParts.length };
    });


    // 🖱️ 3D Fitts's Law Radial Pie Menu State
    readonly showRadialPieMenu = signal<boolean>(false);
    readonly pieMenuX = signal<number>(200);
    readonly pieMenuY = signal<number>(200);
    readonly pieMenuPartId = signal<string>('heart');
    readonly pieMenuPartName = signal<string>('Heart & Cardiovascular');
    readonly pieMenuPartIcon = signal<string>('🫀');

    private ambientLight?: THREE.AmbientLight;
    private directionalLight?: THREE.DirectionalLight;
    private backLight?: THREE.DirectionalLight;
    private molecularScienceGroup?: THREE.Group;

    partSelected = output<{ id: string, name: string }>();

    rotation = input<number>(0);
    zoom = input<number>(1);
    anatomyViewMode = input<AnatomyViewMode>('skin');
    customModelUrl = input<string | null>(null);

    readonly effectiveAnatomyViewMode = computed<AnatomyViewMode>(() => {
      return this.state.anatomyViewMode() || this.anatomyViewMode();
    });

    onParadigmChange(event: Event): void {
      const val = (event.target as HTMLSelectElement).value as AnatomyViewMode;
      this.state.anatomyViewMode.set(val);
      this.updateTransparency(val);
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(15);
      }
    }

    readonly webglSupported = signal<boolean>(true);
    readonly webglError = signal<string>('');
    readonly showDermatomeLayer = signal<boolean>(false);
    readonly activeCameraPreset = signal<'front' | 'back' | 'left' | 'right' | 'cranial' | 'spinal' | 'visceral' | 'peripheral' | 'systemic'>('front');
    readonly activeArchetype = signal<AnatomicalArchetype>('homo_sapiens_male');

    // 🌊 Whole-Body Fluid Dynamics Channels & Telemetry
    readonly fluidShowArterial = signal<boolean>(true);
    readonly fluidShowVenous = signal<boolean>(true);
    readonly fluidShowLymphatic = signal<boolean>(true);
    readonly fluidShowCapillary = signal<boolean>(true);
    readonly fluidFlowVelocity = signal<number>(1.0);

    toggleFluidChannel(channel: 'arterial' | 'venous' | 'lymphatic' | 'capillary'): void {
      if (channel === 'arterial') {
        this.fluidShowArterial.update(v => !v);
        if (this.fluidArterialParticles) this.fluidArterialParticles.visible = this.fluidShowArterial();
      } else if (channel === 'venous') {
        this.fluidShowVenous.update(v => !v);
        if (this.fluidVenousParticles) this.fluidVenousParticles.visible = this.fluidShowVenous();
      } else if (channel === 'lymphatic') {
        this.fluidShowLymphatic.update(v => !v);
        if (this.fluidLymphaticParticles) this.fluidLymphaticParticles.visible = this.fluidShowLymphatic();
      } else if (channel === 'capillary') {
        this.fluidShowCapillary.update(v => !v);
        if (this.fluidCapillaryParticles) this.fluidCapillaryParticles.visible = this.fluidShowCapillary();
      }
    }

    onFluidVelocityChange(event: Event): void {
      const val = Number((event.target as HTMLInputElement).value);
      if (!isNaN(val)) this.fluidFlowVelocity.set(val);
    }

    readonly patientHeartRate = computed<number>(() => {
      return parseInt(String(this.state.vitals()?.hr || '72'), 10) || 72;
    });

    readonly patientCardiacOutput = computed<string>(() => {
      const hr = this.patientHeartRate();
      return ((hr * 70) / 1000).toFixed(1);
    });

    // 🧬 Whole-Body Nutrigenomics Signaling & Telemetry
    readonly nutriActiveLigand = signal<'all' | 'sulforaphane' | 'butyrate' | 'resveratrol' | 'methyl' | 'curcumin' | 'nitric_oxide'>('all');
    readonly nutriShowBeacons = signal<boolean>(true);
    readonly nutriVelocity = signal<number>(1.0);

    setNutriLigand(ligand: 'all' | 'sulforaphane' | 'butyrate' | 'resveratrol' | 'methyl' | 'curcumin' | 'nitric_oxide'): void {
      this.nutriActiveLigand.set(ligand);
      this.updateNutrigenomicParticleColors();
      if (this.state.selectedNutrigenomicLigand?.set) {
        this.state.selectedNutrigenomicLigand.set(ligand === 'methyl' ? 'methyl_5mthf' : ligand === 'all' ? 'omega3_dha' : ligand);
      }
    }

    toggleNutriBeacons(): void {
      this.nutriShowBeacons.update(v => !v);
      if (this.nutriBeaconGroup) {
        this.nutriBeaconGroup.visible = this.nutriShowBeacons();
      }
    }

    setNutriVelocity(v: number): void {
      this.nutriVelocity.set(v);
    }

    onArchetypeChange(event: Event): void {
      const val = (event.target as HTMLSelectElement).value as AnatomicalArchetype;
      this.activeArchetype.set(val);
      this.rebuildMannequinForArchetype(val);
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate([20, 30, 20]);
      }
    }

    public rebuildMannequinForArchetype(archetype: AnatomicalArchetype): void {
      if (!this.scene) return;
      if (this.mannequinGroup) {
        this.scene.remove(this.mannequinGroup);
        this.disposeHierarchy(this.mannequinGroup);
      }
      const mannequinData = this.meshFactory.createMannequinGroup('III', archetype);
      this.mannequinGroup = mannequinData.group;
      this.parts = mannequinData.parts;
      this.scene.add(this.mannequinGroup);
      this.updateTransparency(this.effectiveAnatomyViewMode());
      this.updatePartColors();
      if (this.slicePlaneMode() !== 'none') {
        this.updateClippingPlane();
      }
    }
    readonly activeCameraPresetLabel = computed(() => {
      switch (this.activeCameraPreset()) {
        case 'cranial': return '🧠 Cranial';
        case 'spinal': return '🦴 Spine/Nerve';
        case 'visceral': return '🫀 Visceral';
        case 'peripheral': return '🦵 Peripheral';
        case 'systemic': return '🛡️ Systemic';
        default: return '🌐 Full Body';
      }
    });
    readonly isAutoSpinning = signal<boolean>(false);

    // 🔪 Anatomical Cross-Section & Slice Plane State
    readonly slicePlaneMode = signal<'none' | 'axial' | 'coronal' | 'sagittal'>('none');
    readonly slicePlaneDepth = signal<number>(0); // -100 to 100 mm displacement
    readonly slicePlaneInverted = signal<boolean>(false);

    setSlicePlaneMode(mode: 'none' | 'axial' | 'coronal' | 'sagittal'): void {
      this.slicePlaneMode.set(mode);
      this.updateClippingPlane();
    }

    setSlicePlaneDepth(depth: number): void {
      this.slicePlaneDepth.set(depth);
      this.updateClippingPlane();
    }

    toggleSlicePlaneInversion(): void {
      this.slicePlaneInverted.update(v => !v);
      this.updateClippingPlane();
    }

    readonly slicePlaneDepthLabel = computed(() => {
      const mode = this.slicePlaneMode();
      const depth = this.slicePlaneDepth();
      if (mode === 'none') return 'Full 3D';
      if (mode === 'axial') {
        if (depth > 40) return `Cranial (+${depth}mm)`;
        if (depth > 10) return `Thoracic T4-T8 (+${depth}mm)`;
        if (depth > -20) return `Lumbar L1-L5 (${depth}mm)`;
        return `Pelvic / Lower (${depth}mm)`;
      }
      if (mode === 'coronal') {
        return depth >= 0 ? `Anterior (+${depth}mm)` : `Posterior (${depth}mm)`;
      }
      if (mode === 'sagittal') {
        return depth >= 0 ? `Right (+${depth}mm)` : `Left (${depth}mm)`;
      }
      return `${depth}mm`;
    });

    private clippingPlane?: THREE.Plane;
    private slicePlaneHelperGroup = new THREE.Group();

    private updateClippingPlane(): void {
      const mode = this.slicePlaneMode();
      if (!this.mannequinGroup) return;

      if (mode === 'none') {
        this.clippingPlane = undefined;
        this.applyClippingPlaneToMeshes(null);
        this.updateSlicePlaneHelper(null);
        return;
      }

      const inv = this.slicePlaneInverted() ? -1 : 1;
      const normalizedDepth = (this.slicePlaneDepth() / 100) * 1.5; // Scale to model units

      let normal = new THREE.Vector3(0, inv, 0); // Axial default
      if (mode === 'coronal') {
        normal = new THREE.Vector3(0, 0, inv);
      } else if (mode === 'sagittal') {
        normal = new THREE.Vector3(inv, 0, 0);
      }

      const constant = -normalizedDepth * inv;
      this.clippingPlane = new THREE.Plane(normal, constant);
      this.applyClippingPlaneToMeshes(this.clippingPlane);
      this.updateSlicePlaneHelper(this.clippingPlane);
    }

    private updateSlicePlaneHelper(plane: THREE.Plane | null): void {
      while (this.slicePlaneHelperGroup.children.length > 0) {
        const child = this.slicePlaneHelperGroup.children[0] as THREE.Group;
        this.disposeHierarchy(child);
        this.slicePlaneHelperGroup.remove(child);
      }

      if (!plane || this.slicePlaneMode() === 'none') return;

      const size = 2.4;
      const geom = new THREE.PlaneGeometry(size, size);
      const edges = new THREE.EdgesGeometry(geom);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      });
      const wireframe = new THREE.LineSegments(edges, lineMat);

      const surfMat = new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const surfMesh = new THREE.Mesh(geom, surfMat);

      const helper = new THREE.Group();
      helper.add(wireframe);
      helper.add(surfMesh);

      const normal = plane.normal.clone().normalize();
      const pos = normal.clone().multiplyScalar(-plane.constant);
      helper.position.copy(pos);
      helper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

      this.slicePlaneHelperGroup.add(helper);
    }

    private applyClippingPlaneToMeshes(plane: THREE.Plane | null): void {
      if (!this.mannequinGroup) return;
      const planes = plane ? [plane] : [];
      this.mannequinGroup.traverse((child: any) => {
        if (child.isMesh && child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach((mat: any) => {
              mat.clippingPlanes = planes;
              mat.clipShadows = true;
              mat.needsUpdate = true;
            });
          } else {
            child.material.clippingPlanes = planes;
            child.material.clipShadows = true;
            child.material.needsUpdate = true;
          }
        }
      });
    }

    // --- 🔥 3D Dynamic Organ Biomarker Risk Heatmap ---
    biomarkerHeatmapMode = signal<boolean>(false);

    toggleBiomarkerHeatmap(): void {
      const next = !this.biomarkerHeatmapMode();
      this.biomarkerHeatmapMode.set(next);
      this.applyBiomarkerHeatmapToMeshes(next);
    }

    private applyBiomarkerHeatmapToMeshes(enabled: boolean): void {
      if (!this.mannequinGroup) return;
      this.mannequinGroup.traverse((child: any) => {
        if (child.isMesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((mat: any) => {
            if (enabled) {
              const name = (child.name || '').toLowerCase();
              if (name.includes('heart') || name.includes('cardio') || name.includes('chest')) {
                mat.emissive = new THREE.Color(0xff2244); // Cardiometabolic Risk Ruby
                mat.emissiveIntensity = 0.6;
              } else if (name.includes('brain') || name.includes('head') || name.includes('cranial')) {
                mat.emissive = new THREE.Color(0x38bdf8); // Vagal Autonomic Cyan
                mat.emissiveIntensity = 0.5;
              } else if (name.includes('liver') || name.includes('spleen') || name.includes('organ')) {
                mat.emissive = new THREE.Color(0x10b981); // TCM Organ Emerald
                mat.emissiveIntensity = 0.45;
              } else {
                mat.emissive = new THREE.Color(0x1e1b4b);
                mat.emissiveIntensity = 0.15;
              }
            } else {
              mat.emissive = new THREE.Color(0x000000);
              mat.emissiveIntensity = 0;
            }
            mat.needsUpdate = true;
          });
        }
      });
    }

    readonly occupationalProfile = computed(() => this.state.occupationalProfile());
    readonly occupationalStrainInfo = computed(() => {
      const prof = this.occupationalProfile();
      if (!prof) return null;

      const code = prof.socCode;
      if (code.includes('SWIM')) {
        return { cameraPreset: 'visceral' as const, focusLabel: '🫁 Pulmonary & Shoulder Rotator Cuff Strain', targetPartIds: ['r_shoulder', 'l_shoulder', 'lungs'], icon: '🏊‍♂️' };
      }
      if (code.includes('BIKE')) {
        return { cameraPreset: 'spinal' as const, focusLabel: '🦴 Pudendal Nerve & Cervical Spine Strain', targetPartIds: ['spine_cervical', 'spine_lumbar', 'pelvis'], icon: '🚴‍♂️' };
      }
      if (code.includes('RUN')) {
        return { cameraPreset: 'peripheral' as const, focusLabel: '🦵 Plantar Fascia & Tibial Stress Strain', targetPartIds: ['r_shin', 'l_shin', 'r_foot', 'l_foot'], icon: '🏃‍♂️' };
      }
      if (code === '27-2031') {
        return { cameraPreset: 'peripheral' as const, focusLabel: '🩰 Metatarsal & Ankle Flexor Strain', targetPartIds: ['r_foot', 'l_foot', 'r_shin', 'l_shin'], icon: '💃' };
      }
      if (code === '11-1011-ROYAL') {
        return { cameraPreset: 'cranial' as const, focusLabel: '👑 C1-C7 Crown Compression & Cervical Posture', targetPartIds: ['spine_cervical', 'head'], icon: '👑' };
      }
      if (code === '21-2011') {
        return { cameraPreset: 'peripheral' as const, focusLabel: '✝️ Genuflection Knee & Pastoral Grief Heart', targetPartIds: ['r_shin', 'l_shin', 'heart'], icon: '✝️' };
      }
      if (code === '11-1021-POLY') {
        return { cameraPreset: 'cranial' as const, focusLabel: '🌐 Interdisciplinary Brain & Hyper-Synthesis Matrix', targetPartIds: ['brain', 'head'], icon: '🌐' };
      }
      if (code === '37-3011') {
        return { cameraPreset: 'peripheral' as const, focusLabel: '🌿 Hand Vibrational Raynaud & Lumbar Back Strain', targetPartIds: ['r_hand', 'l_hand', 'spine_lumbar', 'lungs'], icon: '🌿' };
      }
      if (code === '37-2011') {
        return { cameraPreset: 'spinal' as const, focusLabel: '🧹 Maintenance Lumbar Disc & Knee Joint Strain', targetPartIds: ['spine_lumbar', 'r_shin', 'l_shin'], icon: '🧹' };
      }
      if (code === '55-1011-ASTRO') {
        return { cameraPreset: 'cranial' as const, focusLabel: '🚀 Cephalad Fluid Shift & Spaceflight SANS Ocular', targetPartIds: ['head', 'spine_cervical', 'spine_lumbar'], icon: '👨‍🚀' };
      }
      if (code === '55-1011-AQUA') {
        return { cameraPreset: 'spinal' as const, focusLabel: '🤿 Hyperbaric Decompression & HPNS Neuromuscular', targetPartIds: ['spine_lumbar', 'r_shin', 'l_shin'], icon: '🤿' };
      }
      if (code === '27-2021-ALPINE') {
        return { cameraPreset: 'visceral' as const, focusLabel: '🏔️ High-Altitude Hypobaric Hypoxia & Pulmonary HAPE', targetPartIds: ['lungs', 'brain', 'r_foot', 'l_foot'], icon: '🏔️' };
      }
      if (code === '51-8011') {
        return { cameraPreset: 'cranial' as const, focusLabel: '⚛️ SCADA Attentional Vigilance & Thyroid Shield', targetPartIds: ['head', 'thyroid', 'spine_cervical'], icon: '⚛️' };
      }
      if (code === '17-1011' || code === '17-2051') {
        return { cameraPreset: 'cranial' as const, focusLabel: '📐 Drafting Cervical Flexion & FEA Screen Asthenopia', targetPartIds: ['spine_cervical', 'head'], icon: '📐' };
      }
      return { cameraPreset: 'spinal' as const, focusLabel: `${prof.professionTitle} Ergonomic Strain`, targetPartIds: ['spine_lumbar'], icon: '🛡️' };
    });

    readonly hoveredPartId = signal<string | null>(null);
    readonly hoveredPartName = signal<string>('');
    readonly hoveredPartSystem = signal<string>('');
    readonly hoveredPartPain = signal<number>(0);
    readonly hoveredPartNotes = signal<string>('');
    readonly tooltipX = signal<number>(0);
    readonly tooltipY = signal<number>(0);
    readonly showHoverTooltip = signal<boolean>(false);
    readonly quickPainLevel = signal<number>(3);
    readonly quickSymptomText = signal<string>('');

    readonly isSelectedPartFlipped = signal<boolean>(false);
    private lastPartFlipTime = 0;

    toggleSelectedPartFlip(event?: Event) {
      if (event) event.stopPropagation();
      const now = Date.now();
      if (now - this.lastPartFlipTime < 200) return;
      this.lastPartFlipTime = now;
      this.isSelectedPartFlipped.update(v => !v);
    }
    readonly isHighContrastVision = signal<boolean>(false);
    readonly isReducedMotion = signal<boolean>(false);

    getPartIcon(partId: string | null): string {
      if (!partId) return '📍';
      const id = partId.toLowerCase();
      if (id.includes('head') || id.includes('brain') || id.includes('cranial')) return '🧠';
      if (id.includes('heart') || id.includes('cardio')) return '🫀';
      if (id.includes('lung') || id.includes('resp')) return '🫁';
      if (id.includes('stomach') || id.includes('digest') || id.includes('abdo') || id.includes('liver')) return '🫄';
      if (id.includes('spine') || id.includes('cervical') || id.includes('lumbar') || id.includes('dermatome')) return '🦴';
      if (id.includes('arm') || id.includes('hand') || id.includes('shoulder')) return '🦾';
      if (id.includes('leg') || id.includes('thigh') || id.includes('foot') || id.includes('shin')) return '🦵';
      if (id.includes('acupoint')) return '☯️';
      if (id.includes('chakra')) return '🧘';
      return '📍';
    }

    getPartPainLevel(partId: string): number {
      const issues = this.state.issues()[partId] || [];
      if (issues.length === 0) return 0;
      return Math.max(...issues.map(i => i.painLevel || 0));
    }

    getPartNerveInnervation(partId: string): string {
      const id = partId.toLowerCase();
      if (id.includes('head') || id.includes('brain')) return 'Cranial Nerves I-XII & Vagus (CN X)';
      if (id.includes('heart') || id.includes('chest')) return 'T1-T5 Sympathetic Cardiac Accelerators & Vagus';
      if (id.includes('lung')) return 'T2-T6 Intercostal Nerves & Phrenic (C3-C5)';
      if (id.includes('abdo') || id.includes('stomach') || id.includes('liver')) return 'T5-T12 Splanchnic Nerves & Enteric Nervous System (ENS)';
      if (id.includes('spine_cervical')) return 'C1-C8 Cervical Plexus & Suboccipital Nerve';
      if (id.includes('spine_lumbar') || id.includes('dermatome_l4')) return 'L1-L5 Lumbar Plexus & Sciatic Nerve Root';
      if (id.includes('arm') || id.includes('hand') || id.includes('shoulder')) return 'C5-T1 Brachial Plexus & Median/Radial/Ulnar Nerves';
      if (id.includes('leg') || id.includes('thigh') || id.includes('foot')) return 'L4-S3 Sacral Plexus & Femoral/Tibial Nerves';
      return 'Autonomic Nervous System & Somosensory Dermatome';
    }

    getPartVagalTip(partId: string): string {
      const id = partId.toLowerCase();
      if (id.includes('heart') || id.includes('chest')) return 'Practice 0.1 Hz RSA diaphragmatic breathing (4s in, 6s out) to increase vagal baroreflex power.';
      if (id.includes('head') || id.includes('brain')) return 'Apply gentle pressure to suboccipital release points and practice vocal humming (Om/Shen) to stimulate auricular vagus branch.';
      if (id.includes('abdo') || id.includes('stomach')) return 'Warm castor oil pack over epigastrium to ease splanchnic vasoconstriction and activate parasympathetic digestion.';
      if (id.includes('spine') || id.includes('dermatome')) return 'Postural decompression and gentle spinal cat-cow rotations to relieve intervertebral nerve root compression.';
      return 'Perform 5 minutes of physiological sighing (double inhale through nose, long exhale through mouth) for autonomic reset.';
    }

    private isSlidingPatient = false;

    triggerPatientSlideTransition() {
      if (!this.mannequinGroup) return;
      this.isSlidingPatient = true;
      this.mannequinGroup.position.x = -3.5;
      if (this.customModelGroup) this.customModelGroup.position.x = -3.5;
    }

    resetCameraView() {
      if (this.camera && this.controls) {
        this.camera.position.set(0, 1.2, 3.2);
        this.controls.target.set(0, 1.0, 0);
        this.controls.update();
      }
    }

    readonly sentinelTriageLevel = computed(() => {
      const issues = this.state.issues();
      let maxPain = 0;
      let criticalSystem = 'Baseline Baseline';

      Object.entries(issues).forEach(([part, list]) => {
        list.forEach(i => {
          if (i.painLevel > maxPain) {
            maxPain = i.painLevel;
            criticalSystem = PART_NAMES[part] || part;
          }
        });
      });

      if (maxPain >= 8) return { level: 'Level 1 - Emergency Resuscitation', code: 'L1-RED', color: 'text-rose-400', bg: 'bg-rose-950/80 border-rose-500/50', system: criticalSystem, pain: maxPain };
      if (maxPain >= 6) return { level: 'Level 2 - Emergent Triage', code: 'L2-ORANGE', color: 'text-orange-400', bg: 'bg-orange-950/80 border-orange-500/50', system: criticalSystem, pain: maxPain };
      if (maxPain >= 4) return { level: 'Level 3 - Urgent Assessment', code: 'L3-YELLOW', color: 'text-amber-300', bg: 'bg-amber-950/80 border-amber-500/50', system: criticalSystem, pain: maxPain };
      return { level: 'Level 4/5 - Stable Routine Care', code: 'L4-GREEN', color: 'text-emerald-400', bg: 'bg-emerald-950/80 border-emerald-500/50', system: criticalSystem, pain: maxPain };
    });

    toggleDermatomeLayer(): void {
      this.showDermatomeLayer.set(!this.showDermatomeLayer());
      this.updateTransparency(this.effectiveAnatomyViewMode());
    }

    focusOnPart(partId: string | null): void {
      if (!partId) return;
      const id = partId.toLowerCase();

      // 1. Cranial / Neuro / Head / Cervical hotzones
      if (
        id.includes('head') || id.includes('brain') || id.includes('cranial') ||
        id.includes('thyroid') || id.includes('cervical') || id.includes('gv20') ||
        id.includes('adhipati') || id.includes('sthapani') || id.includes('sahasrara') ||
        id.includes('ajna') || id.includes('vishuddha') || id.includes('oral_fdi')
      ) {
        this.setCameraPreset('cranial');
        return;
      }

      // 2. Visceral / Cardiopulmonary / Digestive / Thoracic hotzones
      if (
        id.includes('heart') || id.includes('lung') || id.includes('chest') ||
        id.includes('stomach') || id.includes('liver') || id.includes('kidney') ||
        id.includes('abdo') || id.includes('cv17') || id.includes('cv12') ||
        id.includes('hridaya') || id.includes('nabhi') || id.includes('anahata') ||
        id.includes('manipura') || id.includes('respiratory') || id.includes('mitochondria') ||
        id.includes('cellular')
      ) {
        this.setCameraPreset('visceral');
        return;
      }

      // 3. Spinal / Posterior / Pelvic / Sciatic hotzones
      if (
        id.includes('thoracic') || id.includes('lumbar') || id.includes('sacral') ||
        id.includes('spine') || id.includes('pelvis') || id.includes('dermatome_l4') ||
        id.includes('bl23') || id.includes('bl40') || id.includes('basti') ||
        id.includes('svadhisthana') || id.includes('muladhara') || id.includes('diaphragm')
      ) {
        this.setCameraPreset('spinal');
        return;
      }

      // 4. Peripheral / Extremities / Hands / Feet / Shoulders hotzones
      if (
        id.includes('shoulder') || id.includes('arm') || id.includes('hand') ||
        id.includes('leg') || id.includes('thigh') || id.includes('shin') ||
        id.includes('foot') || id.includes('dermatome_c6') || id.includes('st36') ||
        id.includes('li4') || id.includes('sp6') || id.includes('pc6') ||
        id.includes('lr3') || id.includes('ki1') || id.includes('gb20') ||
        id.includes('kshipra') || id.includes('talahridaya')
      ) {
        this.setCameraPreset('peripheral');
        return;
      }

      // Default fallback
      this.setCameraPreset('front');
    }

    setCameraPreset(
      preset: 'front' | 'back' | 'left' | 'right' | 'cranial' | 'spinal' | 'visceral' | 'peripheral' | 'systemic',
      fromAutonomous = false
    ): void {
      this.activeCameraPreset.set(preset);
      this.isAutoSpinning.set(false);
      if (
        !fromAutonomous &&
        (preset === 'front' || preset === 'cranial' || preset === 'spinal' || preset === 'visceral' || preset === 'peripheral' || preset === 'systemic')
      ) {
        this.moeRouter?.lockSpatialCamera(preset);
      }
      if (!this.camera || !this.controls) return;

      if (preset === 'front') {
        this.camera.position.set(0, 1.2, 5);
        this.controls.target.set(0, 1, 0);
      } else if (preset === 'back') {
        this.camera.position.set(0, 1.2, -5); // Directly view posterior spinal column & dermatomes!
        this.controls.target.set(0, 1, 0);
      } else if (preset === 'left') {
        this.camera.position.set(-5, 1.2, 0);
        this.controls.target.set(0, 1, 0);
      } else if (preset === 'right') {
        this.camera.position.set(5, 1.2, 0);
        this.controls.target.set(0, 1, 0);
      } else if (preset === 'cranial') {
        // Cranial Neuro Sentinel View (Head / Brain & Cervical Spine C1-C8)
        this.camera.position.set(0, 1.75, 2.2);
        this.controls.target.set(0, 1.7, 0);
      } else if (preset === 'spinal') {
        // Spinal & Dermatomal Sentinel View (Posterior Thoracic/Lumbar Spine & Sciatic Nerve)
        this.camera.position.set(0, 1.15, -3.8);
        this.controls.target.set(0, 1.1, 0);
        this.showDermatomeLayer.set(true);
      } else if (preset === 'visceral') {
        // Visceral & Cardiopulmonary Sentinel View (Heart, Lungs, Liver, Kidneys)
        this.camera.position.set(-1.2, 1.25, 2.8);
        this.controls.target.set(0, 1.1, 0);
      } else if (preset === 'peripheral') {
        // Peripheral Dermatome Sentinel View (Bilateral limbs & Nerve pathways)
        this.camera.position.set(1.5, 0.4, 3.2);
        this.controls.target.set(0, 0.4, 0);
        this.showDermatomeLayer.set(true);
      } else if (preset === 'systemic') {
        // Systemic Whole-Body Sentinel Orbit View
        this.camera.position.set(0, 1.2, 5);
        this.controls.target.set(0, 1, 0);
        this.isAutoSpinning.set(true);
      }

      this.controls.update();
      this.updateTransparency(this.effectiveAnatomyViewMode());
    }

    private setupInteractions() {
        const container = this.canvasContainer()?.nativeElement;
        if (!container) return;

        const onPointerMove = (e: MouseEvent) => {
            if ((e as PointerEvent).pointerType === 'touch') return;
            const rect = container.getBoundingClientRect();
            const mouse = this.raycastService.getNormalizedMouse(e.clientX, e.clientY, rect);

            this.tooltipX.set(e.clientX - rect.left);
            this.tooltipY.set(e.clientY - rect.top);

            const hit = this.raycastService.pickObject(mouse, this.camera, this.mannequinGroup);
            if (hit) {
                container.style.cursor = 'pointer';
                const issues = this.state.issues()[hit.hitPartId] || [];
                const maxPain = issues.reduce((m, i) => Math.max(m, i.painLevel), 0);
                const desc = issues[0]?.description || '';

                this.hoveredPartId.set(hit.hitPartId);
                this.hoveredPartName.set(hit.partName);
                this.hoveredPartSystem.set(hit.systemLabel);
                this.hoveredPartPain.set(maxPain);
                this.hoveredPartNotes.set(desc);
                this.showHoverTooltip.set(true);
                this.state.hoveredPartIdForOverlay.set(hit.hitPartId);
                return;
            }

            container.style.cursor = 'grab';
            this.showHoverTooltip.set(false);
            this.state.hoveredPartIdForOverlay.set(null);
        };

        let pointerDownPos: { x: number; y: number } | null = null;

        const onPointerDown = (e: MouseEvent) => {
            if (e.button !== 0) return; // Primary click or touch tap
            pointerDownPos = { x: e.clientX, y: e.clientY };
        };

        const onPointerUp = (e: MouseEvent) => {
            if (e.button !== 0 || !pointerDownPos) return;
            const dragThresholdPx = (e as PointerEvent).pointerType === 'touch' ? 16 : 6;
            const travel = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
            pointerDownPos = null;
            if (travel >= dragThresholdPx) return; // Ignore orbit/drag gestures

            const rect = container.getBoundingClientRect();
            const mouse = this.raycastService.getNormalizedMouse(e.clientX, e.clientY, rect);

            if (this.lesionMarkup.isMarkupMode() && this.mannequinGroup) {
                this.raycaster.setFromCamera(mouse, this.camera);
                const intersects = this.raycaster.intersectObjects(this.mannequinGroup.children, true);
                if (intersects.length > 0) {
                    const hitPoint = intersects[0].point;
                    const hitObj = intersects[0].object;
                    const partId = hitObj.userData['partId'] || 'torso';
                    this.lesionMarkup.addLesion({
                        label: `Spatial Lesion (${(PART_NAMES[partId] || partId).replace(/_/g, ' ')})`,
                        partId: partId,
                        position: { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z },
                        severity: this.lesionMarkup.activeSeverity(),
                        morphology: this.lesionMarkup.activeMorphology(),
                        clinicalNotes: `Marked at 3D coordinate (${hitPoint.x.toFixed(2)}, ${hitPoint.y.toFixed(2)}, ${hitPoint.z.toFixed(2)})`
                    });
                    this.updateLesionPins();
                    return;
                }
            }

            const hit = this.raycastService.pickObject(mouse, this.camera, this.mannequinGroup);
            if (hit) {
                const hitPartId = hit.hitPartId;
                const name = hit.partName;
                this.state.selectPart(hitPartId);
                this.partSelected.emit({ id: hitPartId, name });
                this.emitOrganSynapsePulse(hitPartId, name);

                const existingIssue = (this.state.issues()[hitPartId] || [])[0];
                if (existingIssue) {
                    this.quickPainLevel.set(existingIssue.painLevel);
                    this.quickSymptomText.set(existingIssue.description || '');
                } else {
                    this.quickPainLevel.set(3);
                    this.quickSymptomText.set('');
                }
            }
        };

        const onContextMenu = (e: MouseEvent) => {
            e.preventDefault();
            const rect = container.getBoundingClientRect();
            const mouse = this.raycastService.getNormalizedMouse(e.clientX, e.clientY, rect);
            const hit = this.raycastService.pickObject(mouse, this.camera, this.mannequinGroup);

            const targetPartId = hit ? hit.hitPartId : (this.state.selectedPartId() || 'heart');
            const targetName = hit ? hit.partName : (PART_NAMES[targetPartId] || targetPartId);
            const targetIcon = this.getPartIcon(targetPartId);

            this.pieMenuX.set(e.clientX);
            this.pieMenuY.set(e.clientY);
            this.pieMenuPartId.set(targetPartId);
            this.pieMenuPartName.set(targetName);
            this.pieMenuPartIcon.set(targetIcon);
            this.showRadialPieMenu.set(true);
        };

        container.addEventListener('pointermove', onPointerMove);
        container.addEventListener('pointerdown', onPointerDown);
        container.addEventListener('pointerup', onPointerUp);
        container.addEventListener('contextmenu', onContextMenu);
    }

    handleRadialAction(event: { action: RadialPieAction; partId: string }): void {
        this.showRadialPieMenu.set(false);
        const partId = event.partId;
        const name = PART_NAMES[partId] || partId;
        this.state.selectPart(partId);
        this.partSelected.emit({ id: partId, name });
        this.emitOrganSynapsePulse(partId, name);

        switch (event.action) {
            case 'logSymptom':
                this.scrollToIntakeForm();
                break;
            case 'orderLab':
                this.saveQuickIssueNote();
                break;
            case 'checkDrugs':
                this.state.selectedPartId.set(partId);
                break;
            case 'launchWhatIf':
                this.state.selectedPartId.set(partId);
                break;
        }
    }

    getSelectedPartName(): string {
        const id = this.state.selectedPartId();
        if (!id) return '';
        return PART_NAMES[id] || id;
    }

    deselectPart(): void {
        this.state.selectPart('');
    }

    /** Innovation 1: Apply the autonomous SMoE Spatial Camera & Shader policy on demand or release manual lock */
    applyAutonomousSpatialPolicy(): void {
        this.moeRouter?.lockSpatialCamera(null);
        const policy = this.moeRouter?.activeSpatialBodyPolicy();
        if (!policy) return;

        this.setCameraPreset(policy.recommendedCamera, true);
        this.state.anatomyViewMode.set(policy.recommendedShader);
        if (policy.freezeAutoSpin) {
            this.isAutoSpinning.set(false);
        }
        if (policy.targetOrganId && typeof this.state.selectPart === 'function') {
            this.state.selectPart(policy.targetOrganId);
        }
        this.updateTransparency(policy.recommendedShader);
    }

    /** Innovation 3: Broadcast a 3D Anatomical Raycast Synapse Pulse to co-mounted clinical skills */
    emitOrganSynapsePulse(partId: string, partName?: string): void {
        if (!this.moeRouter) return;
        const resolvedName = partName || PART_NAMES[partId] || partId;
        const id = partId.toLowerCase();

        let synapseTopic = 'visceral-cardiopulmonary-coupling' as SynapseSharedToken;
        let targetExpert = 'edge-ml-hud';

        if (id.includes('kidney') || id.includes('liver') || id.includes('abdomen') || id.includes('stomach')) {
            synapseTopic = 'glycemic-renal-coupling';
            targetExpert = 'ismp-posology';
        } else if (
            id.includes('shin') ||
            id.includes('thigh') ||
            id.includes('foot') ||
            id.includes('spine') ||
            id.includes('pelvis') ||
            id.includes('dermatome') ||
            id.includes('orthopedic')
        ) {
            synapseTopic = 'kinematic-shear-coupling';
            targetExpert = 'knee-hologram';
        }

        this.moeRouter.emitSynapseSignalPulse(
            synapseTopic,
            'spatial-body-twin',
            targetExpert,
            '3D Anatomy Raycast',
            resolvedName
        );
    }

    /** Fly camera directly to a Synapse-coupled or Off-Frustum Whisper organ */
    focusSynapseOrgan(preset: SpatialCameraPreset, partId: string): void {
        this.setCameraPreset(preset, true);
        if (typeof this.state.selectPart === 'function') {
            this.state.selectPart(partId);
        }
    }

    /** Innovation 4: Stamp a 64-char hex 21 CFR Part 11 Spatial Exam Receipt (including 3D lesion count) */
    attestAndRetireSpatialExam(): void {
        const lesionCount = this.lesionMarkup?.activeLesions?.().length ?? 0;
        const summary = `3D Spatial Exam (${this.activeCameraPreset()} • ${this.effectiveAnatomyViewMode()} • ${lesionCount} lesions pinned)`;
        this.moeRouter?.completeAndRetireSkillGoal('spatial-body-twin', summary);
    }

    onPainSliderChange(event: Event): void {
        const val = parseInt((event.target as HTMLInputElement).value, 10);
        this.quickPainLevel.set(val);
        this.saveQuickIssueNote();
    }

    onQuickSymptomInput(event: Event): void {
        const text = (event.target as HTMLTextAreaElement).value;
        this.quickSymptomText.set(text);
    }

    saveQuickIssueNote(): void {
        const id = this.state.selectedPartId();
        if (!id) return;
        const name = this.getSelectedPartName();
        const painLevel = this.quickPainLevel();
        const description = this.quickSymptomText().trim() || `3D Map Target: ${name}`;

        const noteId = `note_3d_${Date.now()}`;
        const newIssue: IBodyPartIssue = {
            id,
            noteId,
            name,
            painLevel,
            description,
            symptoms: [name]
        };

        const issues = { ...this.state.issues() };
        issues[id] = [newIssue];
        this.state.issues.set(issues);
        this.state.selectNote(noteId);
        this.updatePartColors();
    }

    scrollToIntakeForm(): void {
        const el = document.getElementById('patient-intake-section');
        if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
        }
    }

    toggleAutoSpin(): void {
      this.isAutoSpinning.set(!this.isAutoSpinning());
    }

    shufflePainLevels(): void {
      const partIds = [
        'spine_cervical', 'spine_thoracic', 'spine_lumbar', 'spine_sacral',
        'dermatome_c6_c8', 'dermatome_l4_l5', 'head', 'chest', 'heart', 'lungs',
        'abdomen', 'r_shoulder', 'l_shoulder', 'r_arm', 'l_arm'
      ];
      const currentIssues = { ...this.state.issues() };
      partIds.forEach(id => {
        const randomPain = Math.floor(Math.random() * 10);
        if (randomPain > 2) {
          currentIssues[id] = [{
            id,
            noteId: `shuffled-${id}-${Date.now()}`,
            name: `Shuffled Pain Signal (${randomPain}/10)`,
            painLevel: randomPain,
            description: `Pain level ${randomPain}/10 registered during Sentinel Triage scan.`,
            symptoms: []
          }];
        } else {
          delete currentIssues[id];
        }
      });
      this.state.issues.set(currentIssues);
      this.updatePartColors();
    }

    private meshFactory = inject(BodyMeshFactoryService);
    private raycastService = inject(RaycastSelectionService);
    private particleService = inject(SeverityParticleService);
    public lesionMarkup = inject(SpatialLesionMarkupService);
    public avsEngine = inject(AvsEngineService, { optional: true });

    private lesionPinGroup = new THREE.Group();

    public updateLesionPins(): void {
        while (this.lesionPinGroup.children.length > 0) {
            const child = this.lesionPinGroup.children[0] as THREE.Group | THREE.Mesh;
            this.disposeHierarchy(child);
            this.lesionPinGroup.remove(child);
        }

        const lesions = this.lesionMarkup.activeLesions();
        for (const l of lesions) {
            const color = l.severity === 'critical' ? 0xef4444 : l.severity === 'moderate' ? 0xf59e0b : 0x06b6d4;
            const beaconGroup = new THREE.Group();
            beaconGroup.position.set(l.position.x, l.position.y, l.position.z);
            beaconGroup.userData = {
                lesionId: l.id,
                isLesionBeacon: true,
                severity: l.severity,
                phase: Math.random() * Math.PI * 2
            };

            // 1. Inner glowing core sphere
            const coreGeo = new THREE.SphereGeometry(0.042, 16, 16);
            const coreMat = new THREE.MeshStandardMaterial({
                color,
                emissive: color,
                emissiveIntensity: 0.9,
                roughness: 0.15,
                metalness: 0.85
            });
            const coreMesh = new THREE.Mesh(coreGeo, coreMat);
            coreMesh.userData = { isBeaconCore: true };
            beaconGroup.add(coreMesh);

            // 2. Pulsing billboarded beacon halo ring
            const ringGeo = new THREE.RingGeometry(0.05, 0.085, 32);
            const ringMat = new THREE.MeshBasicMaterial({
                color,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.75,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const ringMesh = new THREE.Mesh(ringGeo, ringMat);
            ringMesh.userData = { isBeaconRing: true };
            beaconGroup.add(ringMesh);

            // 3. Vertical micro-beacon light ray pillar
            const rayGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.25, 8);
            rayGeo.translate(0, 0.125, 0);
            const rayMat = new THREE.MeshBasicMaterial({
                color,
                transparent: true,
                opacity: 0.6,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            });
            const rayMesh = new THREE.Mesh(rayGeo, rayMat);
            rayMesh.userData = { isBeaconRay: true };
            beaconGroup.add(rayMesh);

            this.lesionPinGroup.add(beaconGroup);
        }
    }

    private renderer!: THREE.WebGLRenderer;
    private scene!: THREE.Scene;
    private camera!: THREE.PerspectiveCamera;
    private controls!: OrbitControls;
    private mannequinGroup!: THREE.Group;
    private customModelGroup: THREE.Group | null = null;
    private arborealTreeGroup: THREE.Group | null = null;
    private automotiveChassisGroup: THREE.Group | null = null;
    private parts: Map<string, THREE.Group | THREE.Mesh> = new Map();
    private raycaster = new THREE.Raycaster();
    private mouse = new THREE.Vector2();
    private animationFrameId?: number;
    private composer!: EffectComposer;
    private bloomPass!: UnrealBloomPass;
    private timer = new THREE.Timer();
    private ngZone = inject(NgZone, { optional: true });
    private intersectionObserver: IntersectionObserver | null = null;
    private isViewerVisible = true;
    private resizeObserver: ResizeObserver | null = null;

    private handleResize = () => {
        const container = this.canvasContainer()?.nativeElement;
        if (!container) return;
        let w = container.clientWidth;
        let h = container.clientHeight;
        // Skip resizing while hidden in an inactive mobile tab (display: none) to avoid corrupting WebGL framebuffer dimensions
        if (w === 0 && h === 0 && container.offsetParent === null) {
            return;
        }
        if (w === 0 || h === 0 || h < 480) {
            const parentRect = container.parentElement?.getBoundingClientRect();
            w = parentRect?.width || container.offsetWidth || 350;
            h = Math.max(parentRect?.height || container.offsetHeight || 0, 480);
        }
        h = Math.max(h, 480);
        w = Math.max(w, 300);
        if (this.camera) {
            this.camera.aspect = w / (h || 1);
            this.camera.updateProjectionMatrix();
        }
        if (this.renderer) {
            this.renderer.setSize(w, h);
            const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
            const maxDpr = isMobile ? 1.5 : 2;
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        }
        if (this.composer) {
            this.composer.setSize(w, h);
        }
    };

    constructor() {
        // React to patient selection changes -> Trigger 3D Slide-to-Right Transition!
        effect(() => {
            const patientId = this.patientManagement.selectedPatientId();
            if (patientId && this.mannequinGroup) {
                this.triggerPatientSlideTransition();
            }
        });

        // React to selection changes in the state
        effect(() => {
            const selectedId = this.state.selectedPartId();
            this.updatePartColors();
            this.focusOnPart(selectedId);
        });

        // React to issue changes (pain levels)
        effect(() => {
            const issues = this.state.issues();
            this.updatePartColors();
        });

        // React to internal/external view toggle
        effect(() => {
            const mode = this.effectiveAnatomyViewMode();
            this.updateTransparency(mode);
            if (this.bloomPass) {
                this.bloomPass.strength = (mode === 'organs' || mode === 'molecular') ? 0.3 : 0.15;
            }
            if (mode === 'vesalian_woodcut') {
                this.applyShadingProfile(this.state.activeShadingProfile());
            }
        });

        // React to active chiaroscuro shading profile
        effect(() => {
            const profile = this.state.activeShadingProfile();
            if (this.effectiveAnatomyViewMode() === 'vesalian_woodcut') {
                this.applyShadingProfile(profile);
            }
        });

        // React to active surface style
        effect(() => {
            const style = this.state.activeSurfaceStyle();
            const val = style === 'ecorche_cast' ? 0.0 : 1.0;
            if (this.vesalianWoodcutMaterial?.uniforms && this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle']) {
                this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle'].value = val;
            }
            if (this.vesalianBoneWoodcutMaterial?.uniforms && this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle']) {
                this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle'].value = val;
            }
        });

        // React to active philosophy (Western vs Eastern TCM vs Ayurvedic) for 3D Meridian/Organ Heatmap Sync
        effect(() => {
            const philosophy = this.state.activePhilosophy();
            this.updatePartColors();
            this.updateTransparency(this.effectiveAnatomyViewMode());
        });

        // React to AVS session activation to toggle neural globe visibility instantly
        effect(() => {
            const avsActive = this.state.isAvsSessionActive();
            const mode = this.effectiveAnatomyViewMode();
            this.updateTransparency(mode);
        });

        // React to zoom changes to avoid updating projection matrix every frame
        effect(() => {
            const currentZoom = this.zoom();
            if (this.camera) {
                this.camera.zoom = currentZoom;
                this.camera.updateProjectionMatrix();
            }
        });

        // React to Theme changes to dynamically tune Three.js scene background & studio lighting
        effect(() => {
            const theme = this.themeService.currentTheme();
            const active = this.themeService.activeTheme();
            this.updateThemeLightingAndMaterials();
        });

        // React to custom model URL changes
        effect(() => {
            const url = this.customModelUrl();
            if (this.scene) {
                this.loadCustomModel(url);
            }
        });

        // React to MS patient and overlay toggle changes
        effect(() => {
            const patientId = this.patientManagement.selectedPatientId();
            const showLesions = this.showMsLesions();
            const showThermal = this.showUhthoffThermal();
            const isMs = this.isMsActive();

            if (this.msNeuroLesionGroup) {
                this.msNeuroLesionGroup.visible = isMs && showLesions;
                if (isMs) {
                    this.populateMsLesionNodes(patientId);
                }
            }
            if (this.uhthoffThermalGroup) {
                this.uhthoffThermalGroup.visible = isMs && showThermal;
                if (isMs) {
                    const reserve = this.riskSuite?.computeUhthoffThermalReserve(37.0, 72, 8) ?? 0.6;
                    this.updateUhthoffThermalColor(reserve);
                }
            }
        });

        // React to 3D spatial lesion markup updates in real-time
        effect(() => {
            const _ = this.lesionMarkup.activeLesions();
            if (this.scene) {
                this.updateLesionPins();
            }
        });

        // React to selected nutrigenomic ligand changes from external components (e.g. Precision Nutrition Calculator)
        effect(() => {
            const ligand = this.state.selectedNutrigenomicLigand();
            const mapped = (ligand === 'methyl_5mthf' ? 'methyl' : ligand === 'omega3_dha' ? 'all' : ligand) as 'all' | 'sulforaphane' | 'butyrate' | 'resveratrol' | 'methyl' | 'curcumin' | 'nitric_oxide';
            if (this.nutriActiveLigand() !== mapped) {
                this.nutriActiveLigand.set(mapped);
                this.updateNutrigenomicParticleColors();
            }
        });
    }

    private updateThemeLightingAndMaterials() {
        if (!this.scene || !this.renderer) return;

        // Clear alpha set to 0.0 (fully transparent) so background textures/images show through underneath!
        this.renderer.setClearColor(0x000000, 0.0);

        // In Vesalian / Écorché mode, calibrate lights using active chiaroscuro shading profile
        if (this.effectiveAnatomyViewMode() === 'vesalian_woodcut') {
            this.applyShadingProfile(this.state.activeShadingProfile());
            return;
        }

        const theme = this.themeService.currentTheme();
        const active = this.themeService.activeTheme();
        const isDarkTheme = active === 'dark' || theme === 'dark' || theme === 'spark';

        if (theme === 'spark') {
            // Ember Spark Mode studio lights
            if (this.ambientLight) { this.ambientLight.color.setHex(0xfb923c); this.ambientLight.intensity = 2.2; }
            if (this.directionalLight) { this.directionalLight.color.setHex(0xf97316); this.directionalLight.intensity = 2.0; }
            if (this.backLight) { this.backLight.color.setHex(0xe11d48); this.backLight.intensity = 1.2; }
            if (this.bloomPass) this.bloomPass.strength = 0.25;
        } else if (isDarkTheme) {
            // Dark obsidian spatial canvas
            if (this.ambientLight) { this.ambientLight.color.setHex(0xffffff); this.ambientLight.intensity = 1.8; }
            if (this.directionalLight) { this.directionalLight.color.setHex(0x38bdf8); this.directionalLight.intensity = 2.0; }
            if (this.backLight) { this.backLight.color.setHex(0x818cf8); this.backLight.intensity = 1.2; }
            if (this.bloomPass) this.bloomPass.strength = 0.15;
        } else {
            // Light Parchment studio lighting
            if (this.ambientLight) { this.ambientLight.color.setHex(0xfff8ee); this.ambientLight.intensity = 2.4; }
            if (this.directionalLight) { this.directionalLight.color.setHex(0xfff5e6); this.directionalLight.intensity = 2.0; }
            if (this.backLight) { this.backLight.color.setHex(0x38bdf8); this.backLight.intensity = 0.8; }
            if (this.bloomPass) this.bloomPass.strength = 0.05;
        }
    }

    ngAfterViewInit() {
        if (!isPlatformBrowser(this.platformId)) {
            this.webglSupported.set(false);
            return;
        }

        try {
            this.initScene();
            const mannequinData = this.meshFactory.createMannequinGroup('III', this.activeArchetype());
            this.mannequinGroup = mannequinData.group;
            this.parts = mannequinData.parts;
            this.scene.add(this.mannequinGroup);
            this.scene.add(this.lesionPinGroup);
            this.scene.add(this.slicePlaneHelperGroup);
            this.updateLesionPins();

            this.startAnimation();
            this.setupInteractions();

            // Bind window and container ResizeObserver to handle tab changes and dynamic layout resizes
            const container = this.canvasContainer()?.nativeElement;
            if (typeof ResizeObserver !== 'undefined' && container) {
                this.resizeObserver = new ResizeObserver(() => this.handleResize());
                this.resizeObserver.observe(container);
            }
            if (typeof IntersectionObserver !== 'undefined' && container) {
                this.intersectionObserver = new IntersectionObserver((entries) => {
                    this.isViewerVisible = entries.some(e => e.isIntersecting);
                }, { threshold: 0.05 });
                this.intersectionObserver.observe(container);
            }
            window.addEventListener('resize', this.handleResize);

            requestAnimationFrame(() => this.handleResize());
            setTimeout(() => {
                this.handleResize();
                if (this.controls) {
                    this.controls.update();
                }
            }, 50);
            setTimeout(() => this.handleResize(), 300);
            setTimeout(() => this.handleResize(), 800);
        } catch (e: any) {
            console.warn("3D Viewer disabled: WebGL not supported on this device.", e);
            this.webglSupported.set(false);
            this.webglError.set(e?.message || String(e));
        }
    }

    ngOnDestroy() {
        // Clean up tweens and cascade meshes
        this.cascadeTweens.forEach(t => t.stop());
        this.cascadeObjects.forEach(obj => {
            if (this.scene) this.scene.remove(obj);
            if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) (obj.material as THREE.Material).dispose();
            }
        });

        if (isPlatformBrowser(this.platformId)) {
            window.removeEventListener('resize', this.handleResize);
            if (this.resizeObserver) {
                this.resizeObserver.disconnect();
                this.resizeObserver = null;
            }
            if (this.intersectionObserver) {
                this.intersectionObserver.disconnect();
                this.intersectionObserver = null;
            }
        }
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        if (this.controls) {
            this.controls.dispose();
        }
        if (this.mannequinGroup) {
            this.disposeHierarchy(this.mannequinGroup);
        }
        if (this.customModelGroup) {
            this.disposeHierarchy(this.customModelGroup);
        }
        if (this.arborealTreeGroup) {
            this.disposeHierarchy(this.arborealTreeGroup);
        }
        if (this.automotiveChassisGroup) {
            this.disposeHierarchy(this.automotiveChassisGroup);
        }
        if (this.renderer) {
            this.renderer.dispose();
            this.renderer.forceContextLoss();
            this.renderer.domElement?.remove();
        }
    }

    private disposeHierarchy(obj: THREE.Object3D) {
        obj.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(m => m.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
            }
        });
    }

    private loadCustomModel(url: string | null) {
        if (this.customModelGroup) {
            this.scene.remove(this.customModelGroup);
            this.disposeHierarchy(this.customModelGroup);
            this.customModelGroup = null;
        }

        if (!url) {
            if (this.mannequinGroup) {
                this.mannequinGroup.visible = true;
                this.restoreMannequinParts();
                this.updatePartColors();
                this.updateTransparency(this.effectiveAnatomyViewMode());
            }
            return;
        }

        if (this.mannequinGroup) {
            this.mannequinGroup.visible = false;
        }

        const isUSDZ = url.toLowerCase().endsWith('.usdz');
        
        if (isUSDZ) {
            const loader = new USDZLoader();
            loader.load(
                url,
                (usdz: any) => {
                    this.processLoadedModel(usdz);
                },
                undefined,
                (error: any) => {
                    console.error('Failed to load USDZ model, falling back to mannequin:', error);
                    if (this.mannequinGroup) {
                        this.mannequinGroup.visible = true;
                        this.restoreMannequinParts();
                        this.updatePartColors();
                        this.updateTransparency(this.effectiveAnatomyViewMode());
                    }
                }
            );
        } else {
            const loader = new GLTFLoader();
            loader.load(
                url,
                (gltf) => {
                    this.processLoadedModel(gltf.scene);
                },
                undefined,
                (error) => {
                    console.error('Failed to load GLTF model, falling back to mannequin:', error);
                    if (this.mannequinGroup) {
                        this.mannequinGroup.visible = true;
                        this.restoreMannequinParts();
                        this.updatePartColors();
                        this.updateTransparency(this.effectiveAnatomyViewMode());
                    }
                }
            );
        }
    }

    private processLoadedModel(loadedObject: THREE.Object3D) {
        this.customModelGroup = new THREE.Group();
        this.customModelGroup.add(loadedObject);
        this.scene.add(this.customModelGroup);

        this.parts.clear();
        const meshesToMap: Array<{ mesh: THREE.Mesh; mappedId: string; layer: string }> = [];

        loadedObject.traverse((child: THREE.Object3D) => {
            if (child instanceof THREE.Mesh) {
                const nameLower = child.name.toLowerCase();
                let mappedId = '';
                
                if (nameLower.includes('head') || nameLower.includes('skull') || nameLower.includes('brain') || nameLower.includes('neck')) mappedId = 'head';
                else if (nameLower.includes('chest') || nameLower.includes('torso') || nameLower.includes('lung') || nameLower.includes('heart') || nameLower.includes('ribs')) mappedId = 'chest';
                else if (nameLower.includes('abdomen') || nameLower.includes('stomach') || nameLower.includes('liver') || nameLower.includes('kidney') || nameLower.includes('intestine')) mappedId = 'abdomen';
                else if (nameLower.includes('pelvis') || nameLower.includes('hip') || nameLower.includes('spine') || nameLower.includes('back')) mappedId = 'pelvis';
                else if (nameLower.includes('r_shoulder') || (nameLower.includes('shoulder') && nameLower.includes('right'))) mappedId = 'r_shoulder';
                else if (nameLower.includes('l_shoulder') || (nameLower.includes('shoulder') && nameLower.includes('left'))) mappedId = 'l_shoulder';
                else if (nameLower.includes('r_arm') || (nameLower.includes('arm') && nameLower.includes('right'))) mappedId = 'r_arm';
                else if (nameLower.includes('l_arm') || (nameLower.includes('arm') && nameLower.includes('left'))) mappedId = 'l_arm';
                else if (nameLower.includes('r_hand') || (nameLower.includes('hand') && nameLower.includes('right'))) mappedId = 'r_hand';
                else if (nameLower.includes('l_hand') || (nameLower.includes('hand') && nameLower.includes('left'))) mappedId = 'l_hand';
                else if (nameLower.includes('r_thigh') || (nameLower.includes('thigh') && nameLower.includes('right')) || (nameLower.includes('femur') && nameLower.includes('right'))) mappedId = 'r_thigh';
                else if (nameLower.includes('l_thigh') || (nameLower.includes('thigh') && nameLower.includes('left')) || (nameLower.includes('femur') && nameLower.includes('left'))) mappedId = 'l_thigh';
                else if (nameLower.includes('r_shin') || (nameLower.includes('shin') && nameLower.includes('right')) || (nameLower.includes('tibia') && nameLower.includes('right'))) mappedId = 'r_shin';
                else if (nameLower.includes('l_shin') || (nameLower.includes('shin') && nameLower.includes('left')) || (nameLower.includes('tibia') && nameLower.includes('left'))) mappedId = 'l_shin';
                else if (nameLower.includes('r_foot') || (nameLower.includes('foot') && nameLower.includes('right'))) mappedId = 'r_foot';
                else if (nameLower.includes('l_foot') || (nameLower.includes('foot') && nameLower.includes('left'))) mappedId = 'l_foot';

                if (mappedId) {
                    let layer = 'skin';
                    if (nameLower.includes('bone') || nameLower.includes('skeleton')) layer = 'bone';
                    else if (nameLower.includes('muscle')) layer = 'muscle';
                    meshesToMap.push({ mesh: child, mappedId, layer });
                }
            }
        });

        meshesToMap.forEach(({ mesh, mappedId, layer }) => {
            if (!(mesh.material instanceof THREE.MeshStandardMaterial)) {
                const oldMat = mesh.material as any;
                mesh.material = new THREE.MeshStandardMaterial({
                    color: oldMat.color || 0xfdfdfd,
                    roughness: oldMat.roughness || 0.4,
                    metalness: oldMat.metalness || 0.1,
                    transparent: true,
                    opacity: 0.9,
                    depthWrite: true
                });
            }

            mesh.userData['id'] = mappedId;
            mesh.userData['layer'] = layer;

            let partGroup = this.parts.get(mappedId) as THREE.Group;
            if (!partGroup) {
                partGroup = new THREE.Group();
                partGroup.userData['id'] = mappedId;
                this.parts.set(mappedId, partGroup);
                this.customModelGroup!.add(partGroup);
            }
            partGroup.add(mesh);
        });

        this.updatePartColors();
        this.updateTransparency(this.effectiveAnatomyViewMode());
    }

    private restoreMannequinParts() {
        this.parts.clear();
        this.mannequinGroup.traverse((child) => {
            if (child instanceof THREE.Group && child.userData['id']) {
                this.parts.set(child.userData['id'], child);
            }
        });
    }

    private isWebGLAvailable(): boolean {
        try {
            // Guard against SSR / non-browser environments
            if (typeof window === 'undefined' || typeof document === 'undefined') {
                return false;
            }
            const canvas = document.createElement('canvas');
            return !!(
                window.WebGLRenderingContext &&
                (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
            );
        } catch (e) {
            return false;
        }
    }

    private initScene() {
        const container = this.canvasContainer()!.nativeElement;
        const width = container.clientWidth;
        const height = container.clientHeight;

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x09090b, 0.008);

        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(0, 1.2, 5);

        // Check for WebGL support before attempting to create the renderer
        if (!this.isWebGLAvailable()) {
            throw new Error('WebGL is not supported in this environment.');
        }

        try {
            this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
        } catch (e) {
            throw new Error('WebGL is not supported in this environment.');
        }
        this.renderer.setSize(width, height);
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        const maxDpr = isMobile ? 1.5 : 2;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        container.appendChild(this.renderer.domElement);

        // Setup Post-processing (Bloom)
        const renderScene = new RenderPass(this.scene, this.camera);
        // Resolution, strength, radius, threshold
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.2, 0.5, 0.3);
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(renderScene);
        this.composer.addPass(this.bloomPass);

        this.ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
        this.scene.add(this.ambientLight);

        this.directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
        this.directionalLight.position.set(5, 10, 7);
        this.scene.add(this.directionalLight);

        this.backLight = new THREE.DirectionalLight(0xffffff, 0.3);
        this.backLight.position.set(-5, 5, -5);
        this.scene.add(this.backLight);

        this.updateThemeLightingAndMaterials();

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.minDistance = 2;
        this.controls.maxDistance = 10;
        this.controls.target.set(0, 1, 0);
        this.controls.mouseButtons = {
            LEFT: null as any,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE
        };
    }

    private createMannequin() {
        this.mannequinGroup = new THREE.Group();
        this.scene.add(this.mannequinGroup);

        // Adobe Firefly AI Procedural PBR Textures
        const skinTexture = this.fireflyTexture.getFireflyTexture('skin');
        const muscleTexture = this.fireflyTexture.getFireflyTexture('muscle');
        const boneTexture = this.fireflyTexture.getFireflyTexture('skeleton');
        const organTexture = this.fireflyTexture.getFireflyTexture('organs');

        // Base Layer Materials wrapped with Adobe Firefly Generative Textures
        const skinMaterial = new THREE.MeshStandardMaterial({
            color: 0x38bdf8, bumpMap: skinTexture, bumpScale: 0.04, roughness: 0.35, metalness: 0.15, emissive: 0x0369a1, emissiveIntensity: 0.15, transparent: true, opacity: 0.92, depthWrite: true
        });
        const muscleMaterial = new THREE.MeshStandardMaterial({
            color: 0xbe123c, bumpMap: muscleTexture, bumpScale: 0.08, roughness: 0.65, metalness: 0.1, transparent: true, opacity: 0.0, depthWrite: false
        });
        const boneMaterial = new THREE.MeshStandardMaterial({
            color: 0xf5f5f4, bumpMap: boneTexture, bumpScale: 0.03, roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.0, depthWrite: false
        });

        // Organ Layer Materials with Distinct Anatomical Colors & Emissive Highlights
        const brainMaterial = new THREE.MeshStandardMaterial({
            color: 0x9333ea, roughness: 0.3, metalness: 0.2, emissive: 0x6b21a8, emissiveIntensity: 0.2, transparent: true, opacity: 0.0, depthWrite: false
        });
        const thyroidMaterial = new THREE.MeshStandardMaterial({
            color: 0xc084fc, roughness: 0.4, metalness: 0.1, emissive: 0x9333ea, emissiveIntensity: 0.15, transparent: true, opacity: 0.0, depthWrite: false
        });
        const heartMaterial = new THREE.MeshStandardMaterial({
            color: 0xef4444, roughness: 0.3, metalness: 0.2, emissive: 0x991b1b, emissiveIntensity: 0.3, transparent: true, opacity: 0.0, depthWrite: false
        });
        const lungMaterial = new THREE.MeshStandardMaterial({
            color: 0x38bdf8, roughness: 0.5, metalness: 0.1, emissive: 0x0284c7, emissiveIntensity: 0.15, transparent: true, opacity: 0.0, depthWrite: false
        });
        const liverMaterial = new THREE.MeshStandardMaterial({
            color: 0xd97706, roughness: 0.4, metalness: 0.1, emissive: 0x92400e, emissiveIntensity: 0.15, transparent: true, opacity: 0.0, depthWrite: false
        });
        const stomachMaterial = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, roughness: 0.4, metalness: 0.1, emissive: 0xb45309, emissiveIntensity: 0.15, transparent: true, opacity: 0.0, depthWrite: false
        });
        const kidneyMaterial = new THREE.MeshStandardMaterial({
            color: 0xe11d48, roughness: 0.4, metalness: 0.1, emissive: 0x9f1239, emissiveIntensity: 0.15, transparent: true, opacity: 0.0, depthWrite: false
        });
        const vascularMaterial = new THREE.MeshStandardMaterial({
            color: 0xd97706, roughness: 0.2, metalness: 0.4, emissive: 0xd97706, emissiveIntensity: 0.4, transparent: true, opacity: 0.0, depthWrite: false
        });

        // Andreas Vesalius 1543 Chiaroscuro Copperplate Shader Material (Warm Honey Teakwood / Terracotta)
        this.vesalianWoodcutMaterial = createVesalianWoodcutMaterial({
            pennationAngleDeg: 20.0,
            muscleTension: 0.0,
            hatchScale: 28.0,
            inkColor: 0xcd8d58, // Warm Honey Teak / Pearwood (matches reference plate, gentle on eyes)
            paperColor: 0x22150e, // Deep Walnut Carved Hollow
            scotopicMode: true,
            woodCutType: this.state.activeWoodCutType(),
            surfaceStyle: this.state.activeSurfaceStyle(),
            grainStrength: 0.85,
            reliefDepth: 1.8
        });

        // Andreas Vesalius 1543 Skeletal Architectural Woodcut Material (Antique Boxwood Ivory / Alabaster)
        this.vesalianBoneWoodcutMaterial = createVesalianWoodcutMaterial({
            pennationAngleDeg: 0.0,
            muscleTension: 0.0,
            hatchScale: 32.0,
            inkColor: 0xdfcca6, // Antique Boxwood / Bone Ivory
            paperColor: 0x1c130b, // Deep Sepia Cutaway
            scotopicMode: true,
            woodCutType: this.state.activeWoodCutType() === 'camaieu_auto' ? 'slatted' : this.state.activeWoodCutType(),
            surfaceStyle: this.state.activeSurfaceStyle(),
            grainStrength: 0.90,
            reliefDepth: 2.2
        });

        // Translucent Fresnel Ghost Envelope with Rehabilitation Cutaway Lantern
        this.ghostFresnelMaterial = createGhostFresnelMaterial({
            innerAlpha: 0.08,
            rimAlpha: 0.88,
            rimPower: 2.8,
            cutawayCenter: new THREE.Vector3(0, 0, 0),
            cutawayRadius: 2.5,
            cutawayActive: true
        });

        // ⚛️ Dr. Irving Epstein Oregonator & Turing Reaction-Diffusion Shader Material
        this.oregonatorTuringMaterial = createOregonatorTuringMaterial({
            baseColor: 0x18181b,
            activatorColor: 0xf43f5e,
            inhibitorColor: 0x14b8a6,
            waveFrequency: 18.0
        });

        // Enhanced Procedural GLSL Shader Material with Myocardial Ischemia & Cerebral Perfusion Lenses
        const molecularMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uPainLevel: { value: 0.0 },
                uTime: { value: 0.0 },
                uColor: { value: new THREE.Color(0x00ffff) },
                uHeatColor: { value: new THREE.Color(0xff0066) },
                uVascularColor: { value: new THREE.Color(0x38bdf8) },
                uNerveSignalColor: { value: new THREE.Color(0xfacc15) },
                uIschemiaColor: { value: new THREE.Color(0xd97706) },
                uCerebralPerfusionColor: { value: new THREE.Color(0xa855f7) }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;
                varying vec3 vWorldPosition;
                uniform float uTime;
                uniform float uPainLevel;
                void main() {
                    vUv = uv;
                    vNormal = normalize(normalMatrix * normal);
                    
                    vec3 pos = position;
                    // Dynamic arterial/venous vessel wall expansion
                    float vascularPulse = sin(uTime * 7.5 + pos.y * 12.0) * 0.015;
                    pos += normal * vascularPulse;

                    if (uPainLevel > 0.0) {
                        float pulse = sin(uTime * 6.0) * 0.5 + 0.5;
                        pos += normal * pulse * uPainLevel * 0.05;
                    }
                    
                    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
                    vWorldPosition = worldPos.xyz;
                    vPosition = (modelViewMatrix * vec4(pos, 1.0)).xyz;
                    gl_Position = projectionMatrix * vec4(vPosition, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uPainLevel;
                uniform float uTime;
                uniform vec3 uColor;
                uniform vec3 uHeatColor;
                uniform vec3 uVascularColor;
                uniform vec3 uNerveSignalColor;
                uniform vec3 uIschemiaColor;
                uniform vec3 uCerebralPerfusionColor;
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vPosition;
                varying vec3 vWorldPosition;
                void main() {
                    float pulse = (sin(uTime * 6.0) * 0.5 + 0.5) * uPainLevel;
                    vec3 viewDir = normalize(-vPosition);
                    float rim = 1.0 - max(dot(viewDir, vNormal), 0.0);
                    rim = smoothstep(0.4, 1.0, rim);
                    
                    // ⚡ High-speed nerve action potential impulse wave
                    float nerveWave = sin(vWorldPosition.y * 35.0 - uTime * 14.0);
                    float nerveImpulse = smoothstep(0.85, 1.0, nerveWave);
                    
                    // 🫀 Arterial systolic pressure wave cycle & Myocardial Ischemia pulse
                    float vascularWave = sin(uTime * 8.0 - vWorldPosition.y * 8.0) * 0.5 + 0.5;
                    float ischemiaPulse = sin(uTime * 10.0) * 0.5 + 0.5;

                    // 🧠 Cerebral Perfusion Flow Wave (Cranial region)
                    float cerebralWave = sin(vWorldPosition.y * 20.0 + uTime * 5.0) * 0.5 + 0.5;

                    vec3 baseColor = mix(uColor, uHeatColor, uPainLevel);
                    vec3 vascularTone = mix(baseColor, uVascularColor, vascularWave * 0.5);
                    vec3 ischemiaTone = mix(vascularTone, uIschemiaColor, ischemiaPulse * 0.35);
                    vec3 cerebralTone = mix(ischemiaTone, uCerebralPerfusionColor, cerebralWave * 0.3);
                    vec3 nerveGlow = mix(cerebralTone, uNerveSignalColor, nerveImpulse * 0.85);

                    vec3 finalColor = mix(nerveGlow, vec3(1.0, 1.0, 1.0), pulse * 0.7 + rim * uPainLevel);
                    
                    gl_FragColor = vec4(finalColor, mix(0.2, 0.95, max(uPainLevel, nerveImpulse * 0.6)));
                }
            `,
            transparent: true,
            depthWrite: false,
            wireframe: true
        });

        // Procedural Primitive Helpers
        const rSkin = (w: number, h: number, d: number) => new THREE.CapsuleGeometry(Math.min(w, d), h, 4, 16);
        const rBone = (l: number, thickness: number = 0.03) => new THREE.CylinderGeometry(thickness, thickness, l, 8);
        const rJoint = (r: number = 0.05) => new THREE.SphereGeometry(r, 16, 16);
        const rBox = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
        const rSphere = (r: number) => new THREE.SphereGeometry(r, 32, 32);

        // 1. Head & Neck Complex (Head, Skull, Brain, Thyroid)
        this.addPartComplex('head',
            rSphere(0.25), skinMaterial, { y: 1.75 },
            rSphere(0.24), muscleMaterial, { y: 1.75 },
            rSphere(0.22), boneMaterial, { y: 1.75 },
            rSphere(0.18), brainMaterial, { y: 1.77, z: 0.01 }, // Brain Cerebrum
            rSphere(0.26), molecularMaterial, { y: 1.75 }
        );
        this.addPartComplex('brain',
            rSphere(0.01), skinMaterial, { y: 1.77 },
            rSphere(0.01), muscleMaterial, { y: 1.77 },
            rSphere(0.01), boneMaterial, { y: 1.77 },
            rSphere(0.18), brainMaterial, { y: 1.77, z: 0.01 },
            rSphere(0.19), molecularMaterial, { y: 1.77 }
        );
        this.addPartComplex('neck',
            rSkin(0.12, 0.15, 0.12), skinMaterial, { y: 1.55 },
            rSkin(0.11, 0.14, 0.11), muscleMaterial, { y: 1.55 },
            rBone(0.15, 0.04), boneMaterial, { y: 1.55 },
            undefined, undefined, undefined,
            rSkin(0.13, 0.16, 0.13), molecularMaterial, { y: 1.55 }
        );
        this.addPartComplex('thyroid',
            rSphere(0.01), skinMaterial, { y: 1.54, z: 0.05 },
            rSphere(0.01), muscleMaterial, { y: 1.54, z: 0.05 },
            rSphere(0.01), boneMaterial, { y: 1.54, z: 0.05 },
            rBox(0.08, 0.04, 0.03), thyroidMaterial, { y: 1.54, z: 0.05 },
            rBox(0.09, 0.05, 0.04), molecularMaterial, { y: 1.54, z: 0.05 }
        );

        // 2. Chest / Thorax Complex (Chest, Ribcage, Heart, Lungs, Aorta)
        this.addPartComplex('chest',
            rBox(0.5, 0.45, 0.3), skinMaterial, { y: 1.3 },
            rBox(0.48, 0.43, 0.28), muscleMaterial, { y: 1.3 },
            rBox(0.45, 0.4, 0.25), boneMaterial, { y: 1.3 },
            undefined, undefined, undefined,
            rBox(0.52, 0.47, 0.32), molecularMaterial, { y: 1.3 }
        );

        // Heart Organ Group (Levocardia: positioned in left mediastinum at +X, matching leftLung at +0.14 and stomach at +0.10)
        const heartGroup = new THREE.Group();
        // Move the pivot point (the group position) to the anatomical center of the heart
        heartGroup.position.set(0.05, 1.34, 0.00);
        
        const cardiacMesh = new THREE.Mesh(rSphere(0.09), heartMaterial.clone());
        cardiacMesh.scale.set(1, 1.2, 1);
        cardiacMesh.position.set(0, 0, 0); // Local to the group
        cardiacMesh.userData['layer'] = 'organ';
        cardiacMesh.userData['organ'] = 'heart';
        cardiacMesh.userData['id'] = 'heart';
        heartGroup.add(cardiacMesh);

        // Ascending Aorta Trunk
        const aortaMesh = new THREE.Mesh(rBone(0.2, 0.025), vascularMaterial.clone());
        aortaMesh.position.set(-0.02, 0.08, -0.02); // Local to the group
        aortaMesh.rotation.z = 0.2;
        aortaMesh.userData['layer'] = 'organ';
        aortaMesh.userData['organ'] = 'heart';
        aortaMesh.userData['id'] = 'heart';
        heartGroup.add(aortaMesh);
        
        heartGroup.userData['id'] = 'heart';
        this.mannequinGroup.add(heartGroup);
        this.parts.set('heart', heartGroup);

        // Lungs Organ Group (Left & Right)
        const lungsGroup = new THREE.Group();
        lungsGroup.position.set(0, 1.32, 0.02); // Set group origin

        const leftLung = new THREE.Mesh(rSkin(0.1, 0.25, 0.12), lungMaterial.clone());
        leftLung.position.set(0.14, 0, 0);
        leftLung.userData['layer'] = 'organ';
        leftLung.userData['organ'] = 'lungs';
        leftLung.userData['id'] = 'lungs';
        lungsGroup.add(leftLung);

        const rightLung = new THREE.Mesh(rSkin(0.1, 0.25, 0.12), lungMaterial.clone());
        rightLung.position.set(-0.14, 0, 0);
        rightLung.userData['layer'] = 'organ';
        rightLung.userData['organ'] = 'lungs';
        rightLung.userData['id'] = 'lungs';
        lungsGroup.add(rightLung);

        lungsGroup.userData['id'] = 'lungs';
        this.mannequinGroup.add(lungsGroup);
        this.parts.set('lungs', lungsGroup);

        // 3. Abdomen Complex (Abdomen, Liver, Stomach, Kidneys)
        this.addPartComplex('abdomen',
            rBox(0.45, 0.3, 0.28), skinMaterial, { y: 0.95 },
            rBox(0.43, 0.28, 0.26), muscleMaterial, { y: 0.95 },
            rBone(0.3, 0.05), boneMaterial, { y: 0.95 },
            undefined, undefined, undefined,
            rBox(0.47, 0.32, 0.30), molecularMaterial, { y: 0.95 }
        );

        // Liver Organ
        const liverGroup = new THREE.Group();
        const liverMesh = new THREE.Mesh(rBox(0.18, 0.12, 0.14), liverMaterial.clone());
        liverMesh.position.set(-0.12, 1.04, 0.03);
        liverMesh.userData['layer'] = 'organ';
        liverMesh.userData['organ'] = 'liver';
        liverMesh.userData['id'] = 'liver';
        liverGroup.add(liverMesh);
        liverGroup.userData['id'] = 'liver';
        this.mannequinGroup.add(liverGroup);
        this.parts.set('liver', liverGroup);

        // Stomach Organ
        const stomachGroup = new THREE.Group();
        const stomachMesh = new THREE.Mesh(rSphere(0.09), stomachMaterial.clone());
        stomachMesh.scale.set(1.2, 0.8, 1);
        stomachMesh.position.set(0.10, 1.02, 0.03);
        stomachMesh.userData['layer'] = 'organ';
        stomachMesh.userData['organ'] = 'stomach';
        stomachMesh.userData['id'] = 'stomach';
        stomachGroup.add(stomachMesh);
        stomachGroup.userData['id'] = 'stomach';
        this.mannequinGroup.add(stomachGroup);
        this.parts.set('stomach', stomachGroup);

        // Kidneys Organ (Bilateral Renal)
        const kidneysGroup = new THREE.Group();
        const leftKidney = new THREE.Mesh(rSphere(0.05), kidneyMaterial.clone());
        leftKidney.scale.set(0.8, 1.3, 0.8);
        leftKidney.position.set(0.12, 0.92, -0.07);
        leftKidney.userData['layer'] = 'organ';
        leftKidney.userData['organ'] = 'kidneys';
        leftKidney.userData['id'] = 'kidneys';
        kidneysGroup.add(leftKidney);

        const rightKidney = new THREE.Mesh(rSphere(0.05), kidneyMaterial.clone());
        rightKidney.scale.set(0.8, 1.3, 0.8);
        rightKidney.position.set(-0.12, 0.90, -0.07);
        rightKidney.userData['layer'] = 'organ';
        rightKidney.userData['organ'] = 'kidneys';
        rightKidney.userData['id'] = 'kidneys';
        kidneysGroup.add(rightKidney);
        kidneysGroup.userData['id'] = 'kidneys';
        this.mannequinGroup.add(kidneysGroup);
        this.parts.set('kidneys', kidneysGroup);

        // 4. Pelvis & Spine Complex
        this.addPartComplex('pelvis',
            rBox(0.48, 0.25, 0.3), skinMaterial, { y: 0.7 },
            rBox(0.46, 0.23, 0.28), muscleMaterial, { y: 0.7 },
            rBox(0.4, 0.2, 0.2), boneMaterial, { y: 0.7 },
            undefined, undefined, undefined,
            rBox(0.50, 0.27, 0.32), molecularMaterial, { y: 0.7 }
        );

        // 4b. Posterior Spinal Column Segments (Cervical C1-C8, Thoracic T1-T12, Lumbar L1-L5, Sacral S1-S5)
        this.addPartComplex('spine_cervical',
            rSkin(0.06, 0.15, 0.06), skinMaterial, { y: 1.55, z: -0.10 },
            rSkin(0.05, 0.14, 0.05), muscleMaterial, { y: 1.55, z: -0.10 },
            rBone(0.15, 0.035), boneMaterial, { y: 1.55, z: -0.10 },
            undefined, undefined, undefined,
            rSkin(0.07, 0.16, 0.07), molecularMaterial, { y: 1.55, z: -0.10 }
        );
        this.addPartComplex('spine_thoracic',
            rSkin(0.08, 0.38, 0.08), skinMaterial, { y: 1.28, z: -0.14 },
            rSkin(0.07, 0.36, 0.07), muscleMaterial, { y: 1.28, z: -0.14 },
            rBone(0.38, 0.045), boneMaterial, { y: 1.28, z: -0.14 },
            undefined, undefined, undefined,
            rSkin(0.09, 0.40, 0.09), molecularMaterial, { y: 1.28, z: -0.14 }
        );
        this.addPartComplex('spine_lumbar',
            rSkin(0.10, 0.28, 0.10), skinMaterial, { y: 0.95, z: -0.15 },
            rSkin(0.09, 0.26, 0.09), muscleMaterial, { y: 0.95, z: -0.15 },
            rBone(0.28, 0.055), boneMaterial, { y: 0.95, z: -0.15 },
            undefined, undefined, undefined,
            rSkin(0.11, 0.30, 0.11), molecularMaterial, { y: 0.95, z: -0.15 }
        );
        this.addPartComplex('spine_sacral',
            rSkin(0.11, 0.18, 0.08), skinMaterial, { y: 0.70, z: -0.14 },
            rSkin(0.10, 0.16, 0.07), muscleMaterial, { y: 0.70, z: -0.14 },
            rBox(0.12, 0.16, 0.06), boneMaterial, { y: 0.70, z: -0.14 },
            undefined, undefined, undefined,
            rSkin(0.12, 0.20, 0.09), molecularMaterial, { y: 0.70, z: -0.14 }
        );

        // 4c. Neural Dermatome Layer Overlays (C6-C8 Radial/Ulnar & L4-L5 Sciatic Nerve)
        const dermatomeMaterialC6C8 = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, depthWrite: true, wireframe: true
        });
        const dermatomeMaterialL4L5 = new THREE.MeshStandardMaterial({
            color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, depthWrite: true, wireframe: true
        });

        // C6-C8 Dermatome Mesh Group
        const dermC6C8Group = new THREE.Group();
        const meshC6 = new THREE.Mesh(rSkin(0.10, 0.42, 0.10), dermatomeMaterialC6C8.clone());
        meshC6.position.set(-0.42, 1.15, 0.05);
        meshC6.userData['layer'] = 'dermatome';
        meshC6.userData['id'] = 'dermatome_c6_c8';
        dermC6C8Group.add(meshC6);
        const meshC8 = new THREE.Mesh(rSkin(0.10, 0.42, 0.10), dermatomeMaterialC6C8.clone());
        meshC8.position.set(0.42, 1.15, 0.05);
        meshC8.userData['layer'] = 'dermatome';
        meshC8.userData['id'] = 'dermatome_c6_c8';
        dermC6C8Group.add(meshC8);
        dermC6C8Group.userData['id'] = 'dermatome_c6_c8';
        this.mannequinGroup.add(dermC6C8Group);
        this.parts.set('dermatome_c6_c8', dermC6C8Group);

        // L4-L5 Sciatic Dermatome Mesh Group
        const dermL4L5Group = new THREE.Group();
        const meshL4 = new THREE.Mesh(rSkin(0.14, 0.9, 0.14), dermatomeMaterialL4L5.clone());
        meshL4.position.set(-0.18, 0.05, 0.02);
        meshL4.userData['layer'] = 'dermatome';
        meshL4.userData['id'] = 'dermatome_l4_l5';
        dermL4L5Group.add(meshL4);
        const meshL5 = new THREE.Mesh(rSkin(0.14, 0.9, 0.14), dermatomeMaterialL4L5.clone());
        meshL5.position.set(0.18, 0.05, 0.02);
        meshL5.userData['layer'] = 'dermatome';
        meshL5.userData['id'] = 'dermatome_l4_l5';
        dermL4L5Group.add(meshL5);
        dermL4L5Group.userData['id'] = 'dermatome_l4_l5';
        this.mannequinGroup.add(dermL4L5Group);
        this.parts.set('dermatome_l4_l5', dermL4L5Group);

        // 5. Appendages (Arms & Legs)
        this.addPartComplex('r_shoulder', rJoint(0.12), skinMaterial, { x: -0.32, y: 1.45 }, rJoint(0.11), muscleMaterial, { x: -0.32, y: 1.45 }, rJoint(0.06), boneMaterial, { x: -0.32, y: 1.45 }, undefined, undefined, undefined, rJoint(0.13), molecularMaterial, { x: -0.32, y: 1.45 });
        this.addPartComplex('r_arm', rSkin(0.08, 0.4, 0.08), skinMaterial, { x: -0.42, y: 1.15, z: 0.05, rx: 0.1 }, rSkin(0.07, 0.38, 0.07), muscleMaterial, { x: -0.42, y: 1.15, z: 0.05, rx: 0.1 }, rBone(0.4), boneMaterial, { x: -0.42, y: 1.15, z: 0.05, rx: 0.1 }, undefined, undefined, undefined, rSkin(0.09, 0.42, 0.09), molecularMaterial, { x: -0.42, y: 1.15, z: 0.05, rx: 0.1 });
        this.addPartComplex('r_hand', rBox(0.08, 0.15, 0.05), skinMaterial, { x: -0.5, y: 0.82, rx: 0.2 }, rBox(0.07, 0.14, 0.04), muscleMaterial, { x: -0.5, y: 0.82, rx: 0.2 }, rBox(0.06, 0.12, 0.03), boneMaterial, { x: -0.5, y: 0.82, rx: 0.2 }, undefined, undefined, undefined, rBox(0.09, 0.16, 0.06), molecularMaterial, { x: -0.5, y: 0.82, rx: 0.2 });

        this.addPartComplex('l_shoulder', rJoint(0.12), skinMaterial, { x: 0.32, y: 1.45 }, rJoint(0.11), muscleMaterial, { x: 0.32, y: 1.45 }, rJoint(0.06), boneMaterial, { x: 0.32, y: 1.45 }, undefined, undefined, undefined, rJoint(0.13), molecularMaterial, { x: 0.32, y: 1.45 });
        this.addPartComplex('l_arm', rSkin(0.08, 0.4, 0.08), skinMaterial, { x: 0.42, y: 1.15, z: 0.05, rx: 0.1 }, rSkin(0.07, 0.38, 0.07), muscleMaterial, { x: 0.42, y: 1.15, z: 0.05, rx: 0.1 }, rBone(0.4), boneMaterial, { x: 0.42, y: 1.15, z: 0.05, rx: 0.1 }, undefined, undefined, undefined, rSkin(0.09, 0.42, 0.09), molecularMaterial, { x: 0.42, y: 1.15, z: 0.05, rx: 0.1 });
        this.addPartComplex('l_hand', rBox(0.08, 0.15, 0.05), skinMaterial, { x: 0.5, y: 0.82, rx: 0.2 }, rBox(0.07, 0.14, 0.04), muscleMaterial, { x: 0.5, y: 0.82, rx: 0.2 }, rBox(0.06, 0.12, 0.03), boneMaterial, { x: 0.5, y: 0.82, rx: 0.2 }, undefined, undefined, undefined, rBox(0.09, 0.16, 0.06), molecularMaterial, { x: 0.5, y: 0.82, rx: 0.2 });

        this.addPartComplex('r_thigh', rSkin(0.12, 0.5, 0.12), skinMaterial, { x: -0.18, y: 0.35 }, rSkin(0.11, 0.48, 0.11), muscleMaterial, { x: -0.18, y: 0.35 }, rBone(0.5, 0.04), boneMaterial, { x: -0.18, y: 0.35 }, undefined, undefined, undefined, rSkin(0.13, 0.52, 0.13), molecularMaterial, { x: -0.18, y: 0.35 });
        this.addPartComplex('r_shin', rSkin(0.1, 0.5, 0.1), skinMaterial, { x: -0.18, y: -0.25 }, rSkin(0.09, 0.48, 0.09), muscleMaterial, { x: -0.18, y: -0.25 }, rBone(0.5, 0.03), boneMaterial, { x: -0.18, y: -0.25 }, undefined, undefined, undefined, rSkin(0.11, 0.52, 0.11), molecularMaterial, { x: -0.18, y: -0.25 });
        this.addPartComplex('r_foot', rBox(0.15, 0.08, 0.25), skinMaterial, { x: -0.18, y: -0.58, z: 0.05 }, rBox(0.14, 0.07, 0.24), muscleMaterial, { x: -0.18, y: -0.58, z: 0.05 }, rBox(0.12, 0.06, 0.22), boneMaterial, { x: -0.18, y: -0.58, z: 0.05 }, undefined, undefined, undefined, rBox(0.16, 0.09, 0.26), molecularMaterial, { x: -0.18, y: -0.58, z: 0.05 });

        this.addPartComplex('l_thigh', rSkin(0.12, 0.5, 0.12), skinMaterial, { x: 0.18, y: 0.35 }, rSkin(0.11, 0.48, 0.11), muscleMaterial, { x: 0.18, y: 0.35 }, rBone(0.5, 0.04), boneMaterial, { x: 0.18, y: 0.35 }, undefined, undefined, undefined, rSkin(0.13, 0.52, 0.13), molecularMaterial, { x: 0.18, y: 0.35 });
        this.addPartComplex('l_shin', rSkin(0.1, 0.5, 0.1), skinMaterial, { x: 0.18, y: -0.25 }, rSkin(0.09, 0.48, 0.09), muscleMaterial, { x: 0.18, y: -0.25 }, rBone(0.5, 0.03), boneMaterial, { x: 0.18, y: -0.25 }, undefined, undefined, undefined, rSkin(0.11, 0.52, 0.11), molecularMaterial, { x: 0.18, y: -0.25 });
        this.addPartComplex('l_foot', rBox(0.15, 0.08, 0.25), skinMaterial, { x: 0.18, y: -0.58, z: 0.05 }, rBox(0.14, 0.07, 0.24), muscleMaterial, { x: 0.18, y: -0.58, z: 0.05 }, rBox(0.12, 0.06, 0.22), boneMaterial, { x: 0.18, y: -0.58, z: 0.05 }, undefined, undefined, undefined, rBox(0.16, 0.09, 0.26), molecularMaterial, { x: 0.18, y: -0.58, z: 0.05 });

        // Add subtle procedural "breathing" and idle mind core
        const mindGeo = new THREE.IcosahedronGeometry(0.5, 2);
        const mindMesh = new THREE.Mesh(mindGeo, new THREE.MeshStandardMaterial({
            color: 0x8b5cf6, emissive: 0x8b5cf6, emissiveIntensity: 0.5, wireframe: true, transparent: true, opacity: 0.0, visible: false
        }));
        mindMesh.position.set(0, 1.7, 0);
        mindMesh.userData['isMindCore'] = true;
        this.mannequinGroup.add(mindMesh);

        // Instantiate procedural 3D TCM Meridians, Ayurvedic Aura Fields, and Curie Radium Isotope Nodes
        this.createTcmMeridians();
        this.createAyurvedicAura();
        this.createCurieIsotopeNodes();
        this.createMsNeuroLesionNodes();
        this.createUhthoffThermalOverlay();
        this.createWholeBodyFluidDynamics();
        this.createWholeBodyNutrigenomics();

        this.updatePartColors();
        this.updateTransparency(this.effectiveAnatomyViewMode());
    }

    private addPartComplex(id: string,
        skinGeo: THREE.BufferGeometry, skinMat: THREE.Material, skinPos: any,
        muscleGeo: THREE.BufferGeometry, muscleMat: THREE.Material, musclePos: any,
        boneGeo: THREE.BufferGeometry, boneMat: THREE.Material, bonePos: any,
        mindGeo?: THREE.BufferGeometry, mindMat?: THREE.Material, mindPos?: any,
        molecularGeo?: THREE.BufferGeometry, molecularMat?: THREE.Material, molecularPos?: any) {

        const group = new THREE.Group();
        group.userData['id'] = id;

        // Set the pivot point to the skin position
        const baseX = skinPos?.x || 0;
        const baseY = skinPos?.y || 0;
        const baseZ = skinPos?.z || 0;
        group.position.set(baseX, baseY, baseZ);

        // 1. Skin Layer
        const meshSkin = new THREE.Mesh(skinGeo, skinMat.clone());
        this.applyPosRelative(meshSkin, skinPos, baseX, baseY, baseZ);
        meshSkin.userData['layer'] = 'skin';
        meshSkin.userData['id'] = id;
        group.add(meshSkin);

        // 2. Muscle Layer
        const meshMuscle = new THREE.Mesh(muscleGeo, muscleMat.clone());
        this.applyPosRelative(meshMuscle, musclePos, baseX, baseY, baseZ);
        meshMuscle.userData['layer'] = 'muscle';
        meshMuscle.userData['id'] = id;
        group.add(meshMuscle);

        // 3. Bone Layer
        const meshBone = new THREE.Mesh(boneGeo, boneMat.clone());
        this.applyPosRelative(meshBone, bonePos, baseX, baseY, baseZ);
        meshBone.userData['layer'] = 'bone';
        meshBone.userData['id'] = id;
        group.add(meshBone);

        // 4. Organ Layer (Optional)
        if (mindGeo && mindMat && mindPos) {
            const meshMind = new THREE.Mesh(mindGeo, mindMat.clone());
            this.applyPosRelative(meshMind, mindPos, baseX, baseY, baseZ);
            meshMind.userData['layer'] = 'organ';
            meshMind.userData['id'] = id;
            group.add(meshMind);
        }

        // 5. Molecular Layer (Optional)
        if (molecularGeo && molecularMat && molecularPos) {
            const meshMolecular = new THREE.Mesh(molecularGeo, molecularMat.clone());
            this.applyPosRelative(meshMolecular, molecularPos, baseX, baseY, baseZ);
            meshMolecular.userData['layer'] = 'molecular';
            meshMolecular.userData['id'] = id;
            group.add(meshMolecular);
        }

        this.mannequinGroup.add(group);
        this.parts.set(id, group);
    }

    private applyPosRelative(mesh: THREE.Mesh, pos: any, baseX: number, baseY: number, baseZ: number) {
        if (!pos) pos = {};
        mesh.position.set((pos.x || 0) - baseX, (pos.y || 0) - baseY, (pos.z || 0) - baseZ);
        if (pos.rx) mesh.rotation.x = pos.rx;
        if (pos.ry) mesh.rotation.y = pos.ry;
        if (pos.rz) mesh.rotation.z = pos.rz;
    }

    private wholeBodyFluidDynamicsGroup: THREE.Group | null = null;
    private fluidArterialParticles: THREE.Points | null = null;
    private fluidVenousParticles: THREE.Points | null = null;
    private fluidLymphaticParticles: THREE.Points | null = null;
    private fluidCapillaryParticles: THREE.Points | null = null;
    private arterialCurves: THREE.CatmullRomCurve3[] = [];
    private venousCurves: THREE.CatmullRomCurve3[] = [];
    private lymphaticCurves: THREE.CatmullRomCurve3[] = [];
    private arterialProgress: { curveIdx: number; t: number; speedOffset: number }[] = [];
    private venousProgress: { curveIdx: number; t: number; speedOffset: number }[] = [];
    private lymphaticProgress: { curveIdx: number; t: number; speedOffset: number }[] = [];

    private createWholeBodyFluidDynamics() {
        this.wholeBodyFluidDynamicsGroup = new THREE.Group();
        this.wholeBodyFluidDynamicsGroup.visible = false;
        this.mannequinGroup.add(this.wholeBodyFluidDynamicsGroup);

        // 1. Arterial Tree Splines (Aorta, Carotids, Brachials, Iliacs, Femorals)
        this.arterialCurves = [
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 1.25, 0.08),
                new THREE.Vector3(0, 1.38, 0.06),
                new THREE.Vector3(-0.02, 1.34, 0.02),
                new THREE.Vector3(-0.02, 1.10, 0.01),
                new THREE.Vector3(0, 0.75, 0.02)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 1.38, 0.06),
                new THREE.Vector3(-0.05, 1.55, 0.04),
                new THREE.Vector3(-0.06, 1.76, 0.02)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 1.38, 0.06),
                new THREE.Vector3(0.05, 1.55, 0.04),
                new THREE.Vector3(0.06, 1.76, 0.02)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.02, 1.36, 0.04),
                new THREE.Vector3(-0.22, 1.35, 0.02),
                new THREE.Vector3(-0.42, 1.15, 0.0),
                new THREE.Vector3(-0.58, 0.85, 0.02),
                new THREE.Vector3(-0.68, 0.65, 0.03)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.02, 1.36, 0.04),
                new THREE.Vector3(0.22, 1.35, 0.02),
                new THREE.Vector3(0.42, 1.15, 0.0),
                new THREE.Vector3(0.58, 0.85, 0.02),
                new THREE.Vector3(0.68, 0.65, 0.03)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 0.75, 0.02),
                new THREE.Vector3(-0.08, 0.60, 0.04),
                new THREE.Vector3(-0.13, 0.35, 0.05),
                new THREE.Vector3(-0.15, -0.05, 0.04),
                new THREE.Vector3(-0.14, -0.45, 0.02),
                new THREE.Vector3(-0.13, -0.85, 0.0)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, 0.75, 0.02),
                new THREE.Vector3(0.08, 0.60, 0.04),
                new THREE.Vector3(0.13, 0.35, 0.05),
                new THREE.Vector3(0.15, -0.05, 0.04),
                new THREE.Vector3(0.14, -0.45, 0.02),
                new THREE.Vector3(0.13, -0.85, 0.0)
            ])
        ];

        // 2. Venous Return Splines (Saphenous, IVC, Jugulars, SVC)
        this.venousCurves = [
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.13, -0.85, 0.04),
                new THREE.Vector3(-0.14, -0.45, 0.06),
                new THREE.Vector3(-0.16, -0.05, 0.06),
                new THREE.Vector3(-0.11, 0.35, 0.07),
                new THREE.Vector3(0.04, 0.60, 0.05),
                new THREE.Vector3(0.04, 0.95, 0.05),
                new THREE.Vector3(0.04, 1.22, 0.08)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.13, -0.85, 0.04),
                new THREE.Vector3(0.14, -0.45, 0.06),
                new THREE.Vector3(0.16, -0.05, 0.06),
                new THREE.Vector3(0.11, 0.35, 0.07),
                new THREE.Vector3(0.04, 0.60, 0.05),
                new THREE.Vector3(0.04, 0.95, 0.05),
                new THREE.Vector3(0.04, 1.22, 0.08)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.06, 1.76, 0.04),
                new THREE.Vector3(-0.05, 1.55, 0.06),
                new THREE.Vector3(0.04, 1.34, 0.08),
                new THREE.Vector3(0.04, 1.25, 0.08)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.06, 1.76, 0.04),
                new THREE.Vector3(0.05, 1.55, 0.06),
                new THREE.Vector3(0.04, 1.34, 0.08),
                new THREE.Vector3(0.04, 1.25, 0.08)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.68, 0.65, 0.05),
                new THREE.Vector3(-0.58, 0.85, 0.04),
                new THREE.Vector3(-0.42, 1.15, 0.02),
                new THREE.Vector3(-0.18, 1.32, 0.05),
                new THREE.Vector3(0.04, 1.30, 0.08)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.68, 0.65, 0.05),
                new THREE.Vector3(0.58, 0.85, 0.04),
                new THREE.Vector3(0.42, 1.15, 0.02),
                new THREE.Vector3(0.18, 1.32, 0.05),
                new THREE.Vector3(0.04, 1.30, 0.08)
            ])
        ];

        // 3. Lymphatic Network Splines
        this.lymphaticCurves = [
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(-0.13, -0.85, -0.02),
                new THREE.Vector3(-0.14, -0.35, -0.01),
                new THREE.Vector3(-0.11, 0.38, 0.04),
                new THREE.Vector3(0.0, 0.82, -0.02)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.13, -0.85, -0.02),
                new THREE.Vector3(0.14, -0.35, -0.01),
                new THREE.Vector3(0.11, 0.38, 0.04),
                new THREE.Vector3(0.0, 0.82, -0.02)
            ]),
            new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.0, 0.82, -0.02),
                new THREE.Vector3(-0.02, 1.10, -0.04),
                new THREE.Vector3(-0.04, 1.32, -0.03),
                new THREE.Vector3(-0.08, 1.40, 0.03)
            ])
        ];

        // Translucent vessel guide tubes
        const addVesselTubes = (curves: THREE.CatmullRomCurve3[], color: number, radius: number) => {
            curves.forEach(curve => {
                const geo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
                const mat = new THREE.MeshStandardMaterial({
                    color,
                    emissive: color,
                    emissiveIntensity: 0.3,
                    transparent: true,
                    opacity: 0.35,
                    depthWrite: false
                });
                const mesh = new THREE.Mesh(geo, mat);
                this.wholeBodyFluidDynamicsGroup!.add(mesh);
            });
        };

        addVesselTubes(this.arterialCurves, 0xf43f5e, 0.010);
        addVesselTubes(this.venousCurves, 0x0284c7, 0.011);
        addVesselTubes(this.lymphaticCurves, 0x10b981, 0.007);

        // A. Arterial Particles
        const arterialParticleCount = 280;
        this.arterialProgress = [];
        const artPositions = new Float32Array(arterialParticleCount * 3);
        for (let i = 0; i < arterialParticleCount; i++) {
            const curveIdx = i % this.arterialCurves.length;
            const t = Math.random();
            const pt = this.arterialCurves[curveIdx].getPoint(t);
            artPositions[i * 3] = pt.x;
            artPositions[i * 3 + 1] = pt.y;
            artPositions[i * 3 + 2] = pt.z;
            this.arterialProgress.push({ curveIdx, t, speedOffset: 0.9 + Math.random() * 0.2 });
        }
        const artGeo = new THREE.BufferGeometry();
        artGeo.setAttribute('position', new THREE.BufferAttribute(artPositions, 3));
        const artMat = new THREE.PointsMaterial({
            color: 0xf43f5e,
            size: 0.032,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending
        });
        this.fluidArterialParticles = new THREE.Points(artGeo, artMat);
        this.wholeBodyFluidDynamicsGroup.add(this.fluidArterialParticles);

        // B. Venous Particles
        const venousParticleCount = 280;
        this.venousProgress = [];
        const venPositions = new Float32Array(venousParticleCount * 3);
        for (let i = 0; i < venousParticleCount; i++) {
            const curveIdx = i % this.venousCurves.length;
            const t = Math.random();
            const pt = this.venousCurves[curveIdx].getPoint(t);
            venPositions[i * 3] = pt.x;
            venPositions[i * 3 + 1] = pt.y;
            venPositions[i * 3 + 2] = pt.z;
            this.venousProgress.push({ curveIdx, t, speedOffset: 0.9 + Math.random() * 0.2 });
        }
        const venGeo = new THREE.BufferGeometry();
        venGeo.setAttribute('position', new THREE.BufferAttribute(venPositions, 3));
        const venMat = new THREE.PointsMaterial({
            color: 0x38bdf8,
            size: 0.030,
            transparent: true,
            opacity: 0.90,
            blending: THREE.AdditiveBlending
        });
        this.fluidVenousParticles = new THREE.Points(venGeo, venMat);
        this.wholeBodyFluidDynamicsGroup.add(this.fluidVenousParticles);

        // C. Lymphatic Particles
        const lymphaticParticleCount = 140;
        this.lymphaticProgress = [];
        const lymphPositions = new Float32Array(lymphaticParticleCount * 3);
        for (let i = 0; i < lymphaticParticleCount; i++) {
            const curveIdx = i % this.lymphaticCurves.length;
            const t = Math.random();
            const pt = this.lymphaticCurves[curveIdx].getPoint(t);
            lymphPositions[i * 3] = pt.x;
            lymphPositions[i * 3 + 1] = pt.y;
            lymphPositions[i * 3 + 2] = pt.z;
            this.lymphaticProgress.push({ curveIdx, t, speedOffset: 0.8 + Math.random() * 0.4 });
        }
        const lymphGeo = new THREE.BufferGeometry();
        lymphGeo.setAttribute('position', new THREE.BufferAttribute(lymphPositions, 3));
        const lymphMat = new THREE.PointsMaterial({
            color: 0x10b981,
            size: 0.026,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending
        });
        this.fluidLymphaticParticles = new THREE.Points(lymphGeo, lymphMat);
        this.wholeBodyFluidDynamicsGroup.add(this.fluidLymphaticParticles);

        // D. Capillary Microvascular Bed Particles
        const capillaryCount = 220;
        const capPositions = new Float32Array(capillaryCount * 3);
        const bedCenters = [
            [0, 1.75, 0],
            [-0.14, 1.28, 0.08],
            [0.14, 1.28, 0.08],
            [0.08, 1.05, 0.05],
            [-0.08, 0.95, 0.04],
            [-0.68, 0.65, 0.03],
            [0.68, 0.65, 0.03],
            [-0.13, -0.85, 0.0],
            [0.13, -0.85, 0.0]
        ];

        for (let i = 0; i < capillaryCount; i++) {
            const center = bedCenters[i % bedCenters.length];
            capPositions[i * 3] = center[0] + (Math.random() - 0.5) * 0.09;
            capPositions[i * 3 + 1] = center[1] + (Math.random() - 0.5) * 0.09;
            capPositions[i * 3 + 2] = center[2] + (Math.random() - 0.5) * 0.09;
        }
        const capGeo = new THREE.BufferGeometry();
        capGeo.setAttribute('position', new THREE.BufferAttribute(capPositions, 3));
        const capMat = new THREE.PointsMaterial({
            color: 0xc084fc,
            size: 0.025,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        });
        this.fluidCapillaryParticles = new THREE.Points(capGeo, capMat);
        this.wholeBodyFluidDynamicsGroup.add(this.fluidCapillaryParticles);
    }

    private updateFluidDynamicsAnimation(time: number) {
        const vel = this.fluidFlowVelocity();
        const hr = this.patientHeartRate();
        const cardiacFreq = (hr / 60) * 2 * Math.PI;
        const systoleFactor = Math.pow(Math.max(0, Math.sin(time * cardiacFreq)), 3);

        if (this.fluidArterialParticles && this.fluidArterialParticles.visible) {
            const posAttr = this.fluidArterialParticles.geometry.attributes['position'];
            for (let i = 0; i < this.arterialProgress.length; i++) {
                const item = this.arterialProgress[i];
                const curve = this.arterialCurves[item.curveIdx];
                const speed = (0.007 + 0.018 * systoleFactor) * vel * item.speedOffset;
                item.t += speed;
                if (item.t > 1.0) item.t -= 1.0;
                const pt = curve.getPoint(item.t);
                posAttr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            posAttr.needsUpdate = true;
        }

        if (this.fluidVenousParticles && this.fluidVenousParticles.visible) {
            const posAttr = this.fluidVenousParticles.geometry.attributes['position'];
            for (let i = 0; i < this.venousProgress.length; i++) {
                const item = this.venousProgress[i];
                const curve = this.venousCurves[item.curveIdx];
                const speed = 0.006 * vel * item.speedOffset;
                item.t += speed;
                if (item.t > 1.0) item.t -= 1.0;
                const pt = curve.getPoint(item.t);
                posAttr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            posAttr.needsUpdate = true;
        }

        if (this.fluidLymphaticParticles && this.fluidLymphaticParticles.visible) {
            const posAttr = this.fluidLymphaticParticles.geometry.attributes['position'];
            const lymphPulse = Math.max(0, Math.sin(time * 1.5));
            for (let i = 0; i < this.lymphaticProgress.length; i++) {
                const item = this.lymphaticProgress[i];
                const curve = this.lymphaticCurves[item.curveIdx];
                const speed = (0.002 + 0.004 * lymphPulse) * vel * item.speedOffset;
                item.t += speed;
                if (item.t > 1.0) item.t -= 1.0;
                const pt = curve.getPoint(item.t);
                posAttr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            posAttr.needsUpdate = true;
        }

        if (this.fluidCapillaryParticles && this.fluidCapillaryParticles.visible) {
            const posAttr = this.fluidCapillaryParticles.geometry.attributes['position'];
            for (let i = 0; i < posAttr.count; i++) {
                const jx = Math.sin(time * 3 + i) * 0.0008;
                const jy = Math.cos(time * 3 + i * 2) * 0.0008;
                posAttr.setXYZ(i, posAttr.getX(i) + jx, posAttr.getY(i) + jy, posAttr.getZ(i));
            }
            posAttr.needsUpdate = true;
        }
    }

    private wholeBodyNutrigenomicsGroup?: THREE.Group;
    private nutriBeaconGroup?: THREE.Group;
    private nutriParticles?: THREE.Points;
    private nutriBeacons: { core: THREE.Mesh; ring: THREE.Mesh; name: string }[] = [];
    private nutriCurves: { curve: THREE.CatmullRomCurve3; ligandType: 'sulforaphane' | 'butyrate' | 'resveratrol' | 'methyl' | 'curcumin' | 'nitric_oxide'; defaultColor: number }[] = [];
    private nutriParticleData: { curveIdx: number; t: number; speedOffset: number; ligandType: 'sulforaphane' | 'butyrate' | 'resveratrol' | 'methyl' | 'curcumin' | 'nitric_oxide' }[] = [];

    private createWholeBodyNutrigenomics() {
        this.wholeBodyNutrigenomicsGroup = new THREE.Group();
        this.wholeBodyNutrigenomicsGroup.visible = false;
        this.mannequinGroup.add(this.wholeBodyNutrigenomicsGroup);

        this.nutriBeaconGroup = new THREE.Group();
        this.wholeBodyNutrigenomicsGroup.add(this.nutriBeaconGroup);

        // 1. CatmullRom splines for the 6 core nutrigenomic axes
        this.nutriCurves = [
            // A. Hepatic Nrf2 Axis (Mesenteric intestine -> Portal vein -> Liver parenchyma)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0, 0.70, 0.12),
                    new THREE.Vector3(0.08, 0.82, 0.14),
                    new THREE.Vector3(0.18, 0.90, 0.13),
                    new THREE.Vector3(0.24, 0.98, 0.11),
                    new THREE.Vector3(0.20, 1.05, 0.08)
                ]),
                ligandType: 'sulforaphane',
                defaultColor: 0xf59e0b // Amber gold
            },
            // B. Colonic Microbiome SCFA Axis (Cecum -> Ascending -> Transverse -> Descending)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0.15, 0.60, 0.10),
                    new THREE.Vector3(0.16, 0.78, 0.12),
                    new THREE.Vector3(0.08, 0.85, 0.15),
                    new THREE.Vector3(-0.08, 0.85, 0.15),
                    new THREE.Vector3(-0.16, 0.76, 0.12),
                    new THREE.Vector3(-0.15, 0.58, 0.10)
                ]),
                ligandType: 'butyrate',
                defaultColor: 0x10b981 // Emerald
            },
            // C. Mitochondrial Resveratrol / PGC-1a Axis (Heart -> Quadriceps & Muscle beds)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(-0.04, 1.25, 0.12),
                    new THREE.Vector3(0, 1.05, 0.06),
                    new THREE.Vector3(-0.08, 0.55, 0.04),
                    new THREE.Vector3(-0.16, 0.20, 0.06),
                    new THREE.Vector3(-0.15, -0.20, 0.05)
                ]),
                ligandType: 'resveratrol',
                defaultColor: 0xf43f5e // Rose crimson
            },
            // D. One-Carbon Folate / SAMe Cerebral Epigenetic Axis (Aorta -> Carotid -> Frontal Cortex)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0, 1.35, 0.06),
                    new THREE.Vector3(0.04, 1.55, 0.05),
                    new THREE.Vector3(0.05, 1.70, 0.06),
                    new THREE.Vector3(0, 1.78, 0.08),
                    new THREE.Vector3(-0.04, 1.72, 0.04)
                ]),
                ligandType: 'methyl',
                defaultColor: 0xa855f7 // Violet
            },
            // E. Curcumin-Piperine Hepatic Complex (Ileum -> Portal Vein -> Right Hepatic Sinusoids)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0.04, 0.65, 0.12),
                    new THREE.Vector3(0.12, 0.75, 0.14),
                    new THREE.Vector3(0.16, 0.88, 0.12),
                    new THREE.Vector3(0.20, 1.00, 0.10),
                    new THREE.Vector3(0.18, 1.10, 0.08)
                ]),
                ligandType: 'curcumin',
                defaultColor: 0xeab308 // Rich Golden Turmeric
            },
            // F. Entero-Salivary Nitric Oxide Vasodilation Axis (Submandibular -> Gastric -> Aorta -> Brachial tree)
            {
                curve: new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0.05, 1.58, 0.08),
                    new THREE.Vector3(0.0, 1.38, 0.07),
                    new THREE.Vector3(-0.06, 1.28, 0.10),
                    new THREE.Vector3(-0.25, 1.15, 0.04),
                    new THREE.Vector3(-0.45, 0.85, 0.02)
                ]),
                ligandType: 'nitric_oxide',
                defaultColor: 0x06b6d4 // Cyan-Teal Luminescence
            }
        ];

        // 2. Add glowing conduit tubes
        this.nutriCurves.forEach(({ curve, defaultColor }) => {
            const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.008, 6, false);
            const tubeMat = new THREE.MeshBasicMaterial({
                color: defaultColor,
                transparent: true,
                opacity: 0.35,
                depthWrite: false
            });
            this.wholeBodyNutrigenomicsGroup!.add(new THREE.Mesh(tubeGeo, tubeMat));
        });

        // 3. Populate Animated Ligand Stream Particles
        const totalParticles = 240;
        this.nutriParticleData = [];
        const positions = new Float32Array(totalParticles * 3);
        const colors = new Float32Array(totalParticles * 3);

        for (let i = 0; i < totalParticles; i++) {
            const curveIdx = i % this.nutriCurves.length;
            const curveItem = this.nutriCurves[curveIdx];
            const t = Math.random();
            const pt = curveItem.curve.getPoint(t);
            positions[i * 3] = pt.x;
            positions[i * 3 + 1] = pt.y;
            positions[i * 3 + 2] = pt.z;

            const c = new THREE.Color(curveItem.defaultColor);
            colors[i * 3] = c.r;
            colors[i * 3 + 1] = c.g;
            colors[i * 3 + 2] = c.b;

            this.nutriParticleData.push({
                curveIdx,
                t,
                speedOffset: 0.8 + Math.random() * 0.4,
                ligandType: curveItem.ligandType
            });
        }

        const particleGeo = new THREE.BufferGeometry();
        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const particleMat = new THREE.PointsMaterial({
            size: 0.038,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending
        });

        this.nutriParticles = new THREE.Points(particleGeo, particleMat);
        this.wholeBodyNutrigenomicsGroup.add(this.nutriParticles);

        // 4. Create 3D Epigenetic Hub Beacons
        const hubConfigs = [
            { pos: new THREE.Vector3(0.22, 0.98, 0.12), color: 0xf59e0b, name: 'Hepatic Nrf2 Hub' },
            { pos: new THREE.Vector3(0.0, 0.72, 0.14), color: 0x10b981, name: 'Colonic SCFA Hub' },
            { pos: new THREE.Vector3(0.0, 1.76, 0.07), color: 0xa855f7, name: 'Cerebral SAMe Hub' },
            { pos: new THREE.Vector3(-0.05, 1.25, 0.12), color: 0xf43f5e, name: 'Myocardial SIRT1 Hub' },
            { pos: new THREE.Vector3(-0.16, 0.15, 0.06), color: 0x06b6d4, name: 'Muscle PGC-1a Hub' },
            { pos: new THREE.Vector3(0.18, 1.05, 0.10), color: 0xeab308, name: 'Curcumin-Piperine Hepatic Complex' },
            { pos: new THREE.Vector3(-0.06, 1.28, 0.10), color: 0x06b6d4, name: 'Endothelial Nitric Oxide Dilator' }
        ];

        this.nutriBeacons = [];
        hubConfigs.forEach(cfg => {
            const coreGeo = new THREE.SphereGeometry(0.032, 12, 12);
            const coreMat = new THREE.MeshStandardMaterial({
                color: cfg.color,
                emissive: cfg.color,
                emissiveIntensity: 0.8
            });
            const core = new THREE.Mesh(coreGeo, coreMat);
            core.position.copy(cfg.pos);
            this.nutriBeaconGroup!.add(core);

            const ringGeo = new THREE.RingGeometry(0.055, 0.068, 24);
            const ringMat = new THREE.MeshBasicMaterial({
                color: cfg.color,
                transparent: true,
                opacity: 0.7,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.copy(cfg.pos);
            this.nutriBeaconGroup!.add(ring);

            this.nutriBeacons.push({ core, ring, name: cfg.name });
        });
    }

    private updateNutrigenomicsAnimation(time: number) {
        const vel = this.nutriVelocity();

        if (this.nutriParticles) {
            const posAttr = this.nutriParticles.geometry.attributes['position'];
            for (let i = 0; i < this.nutriParticleData.length; i++) {
                const item = this.nutriParticleData[i];
                const curveItem = this.nutriCurves[item.curveIdx];
                const speed = 0.007 * vel * item.speedOffset;
                item.t += speed;
                if (item.t > 1.0) item.t -= 1.0;
                const pt = curveItem.curve.getPoint(item.t);
                posAttr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            posAttr.needsUpdate = true;
        }

        // Animate Beacons
        this.nutriBeacons.forEach((b, idx) => {
            const pulse = 1.0 + Math.sin(time * 3.5 + idx) * 0.18;
            b.core.scale.set(pulse, pulse, pulse);
            b.ring.rotation.z += 0.02;
            if (this.camera) {
                b.ring.quaternion.copy(this.camera.quaternion);
            }
        });
    }

    private updateNutrigenomicParticleColors() {
        if (!this.nutriParticles) return;
        const colorAttr = this.nutriParticles.geometry.attributes['color'] as THREE.BufferAttribute;
        if (!colorAttr) return;

        const active = this.nutriActiveLigand();

        for (let i = 0; i < this.nutriParticleData.length; i++) {
            const item = this.nutriParticleData[i];
            const curveItem = this.nutriCurves[item.curveIdx];
            const matches = active === 'all' || active === item.ligandType;

            const c = new THREE.Color(curveItem.defaultColor);
            if (!matches) {
                c.setRGB(0.08, 0.08, 0.08); // dim non-active
            }

            colorAttr.setXYZ(i, c.r, c.g, c.b);
        }
        colorAttr.needsUpdate = true;
    }

    private tcmMeridianGroup: THREE.Group | null = null;
    private ayurvedicAuraGroup: THREE.Group | null = null;

    private createTcmMeridians() {
        this.tcmMeridianGroup = new THREE.Group();
        this.mannequinGroup.add(this.tcmMeridianGroup);

        const meridianPaths = [
            [new THREE.Vector3(0, 0.4, 0.15), new THREE.Vector3(0, 0.9, 0.17), new THREE.Vector3(0, 1.3, 0.18), new THREE.Vector3(0, 1.55, 0.12), new THREE.Vector3(0, 1.75, 0.25)],
            [new THREE.Vector3(0, 0.4, -0.15), new THREE.Vector3(0, 0.9, -0.17), new THREE.Vector3(0, 1.3, -0.18), new THREE.Vector3(0, 1.55, -0.12), new THREE.Vector3(0, 1.85, -0.1)],
            [new THREE.Vector3(0.18, 1.4, 0.08), new THREE.Vector3(0.35, 1.35, 0.0), new THREE.Vector3(0.48, 1.1, 0.0), new THREE.Vector3(0.65, 0.85, 0.0)],
            [new THREE.Vector3(-0.18, 1.4, 0.08), new THREE.Vector3(-0.35, 1.35, 0.0), new THREE.Vector3(-0.48, 1.1, 0.0), new THREE.Vector3(-0.65, 0.85, 0.0)],
            [new THREE.Vector3(0.12, 1.32, 0.04), new THREE.Vector3(0.32, 1.3, -0.02), new THREE.Vector3(0.46, 1.05, -0.02), new THREE.Vector3(0.64, 0.8, -0.02)],
            [new THREE.Vector3(-0.12, 1.32, 0.04), new THREE.Vector3(-0.32, 1.3, -0.02), new THREE.Vector3(-0.46, 1.05, -0.02), new THREE.Vector3(-0.64, 0.8, -0.02)]
        ];

        meridianPaths.forEach((pathPoints, idx) => {
            const curve = new THREE.CatmullRomCurve3(pathPoints);
            const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.006, 8, false);
            const color = idx < 2 ? 0x38bdf8 : (idx < 4 ? 0x10b981 : 0xef4444);
            const mat = new THREE.MeshStandardMaterial({
                color,
                emissive: color,
                emissiveIntensity: 0.6,
                transparent: true,
                opacity: 0.8
            });
            const tubeMesh = new THREE.Mesh(tubeGeo, mat);
            tubeMesh.userData['isMeridian'] = true;
            this.tcmMeridianGroup!.add(tubeMesh);
        });

        // 🌿 3D Acupoint Sphere Touch Target Nodes (Fast Tap Targets)
        const acupoints = [
            { id: 'acupoint_gv20', pos: [0, 1.86, 0.0], color: 0x8b5cf6 },
            { id: 'acupoint_cv17', pos: [0, 1.30, 0.18], color: 0xef4444 },
            { id: 'acupoint_cv12', pos: [0, 1.05, 0.16], color: 0xf59e0b },
            { id: 'acupoint_st36_r', pos: [-0.18, -0.15, 0.12], color: 0x38bdf8 },
            { id: 'acupoint_st36_l', pos: [0.18, -0.15, 0.12], color: 0x38bdf8 },
            { id: 'acupoint_li4_r', pos: [-0.52, 0.80, 0.05], color: 0x10b981 },
            { id: 'acupoint_li4_l', pos: [0.52, 0.80, 0.05], color: 0x10b981 },
            { id: 'acupoint_sp6_r', pos: [-0.16, -0.45, 0.05], color: 0x10b981 },
            { id: 'acupoint_sp6_l', pos: [0.16, -0.45, 0.05], color: 0x10b981 }
        ];

        acupoints.forEach(pt => {
            const geo = new THREE.SphereGeometry(0.035, 16, 16);
            const mat = new THREE.MeshStandardMaterial({
                color: pt.color,
                emissive: pt.color,
                emissiveIntensity: 0.8,
                roughness: 0.2
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(pt.pos[0], pt.pos[1], pt.pos[2]);
            mesh.userData['id'] = pt.id;
            mesh.userData['layer'] = 'acupoint';
            mesh.userData['paradigm'] = 'eastern';
            this.tcmMeridianGroup!.add(mesh);
            this.parts.set(pt.id, new THREE.Group().add(mesh));
        });
    }

    private createAyurvedicAura() {
        this.ayurvedicAuraGroup = new THREE.Group();
        this.mannequinGroup.add(this.ayurvedicAuraGroup);

        const particleCount = 200;
        const positions = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);

        const colorVata = new THREE.Color(0x38bdf8);
        const colorPitta = new THREE.Color(0xf59e0b);
        const colorKapha = new THREE.Color(0x10b981);

        for (let i = 0; i < particleCount; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos((Math.random() * 2) - 1);
            const radius = 0.5 + Math.random() * 0.8;

            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = 1.1 + radius * Math.cos(phi) * 0.7;
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

            const c = i % 3 === 0 ? colorVata : (i % 3 === 1 ? colorPitta : colorKapha);
            colors[i * 3] = c.r;
            colors[i * 3 + 1] = c.g;
            colors[i * 3 + 2] = c.b;
        }

        const auraGeo = new THREE.BufferGeometry();
        auraGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        auraGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const auraMat = new THREE.PointsMaterial({
            size: 0.04,
            vertexColors: true,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending
        });

        const particleSystem = new THREE.Points(auraGeo, auraMat);
        particleSystem.userData['isAura'] = true;
        this.ayurvedicAuraGroup.add(particleSystem);

        // 🧘 3D Ayurvedic Sushumna Chakra Touch Nodes
        const chakras = [
            { id: 'chakra_sahasrara', pos: [0, 1.88, 0.0], color: 0xa855f7 },
            { id: 'chakra_ajna', pos: [0, 1.70, 0.12], color: 0x6366f1 },
            { id: 'chakra_vishuddha', pos: [0, 1.50, 0.10], color: 0x0284c7 },
            { id: 'chakra_anahata', pos: [0, 1.30, 0.14], color: 0x10b981 },
            { id: 'chakra_manipura', pos: [0, 1.05, 0.14], color: 0xf59e0b },
            { id: 'chakra_svadhisthana', pos: [0, 0.82, 0.12], color: 0xf97316 },
            { id: 'chakra_muladhara', pos: [0, 0.62, 0.08], color: 0xef4444 }
        ];

        chakras.forEach(c => {
            const geo = new THREE.TorusGeometry(0.045, 0.015, 12, 24);
            const mat = new THREE.MeshStandardMaterial({
                color: c.color,
                emissive: c.color,
                emissiveIntensity: 0.9,
                roughness: 0.1
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.rotation.x = Math.PI / 2;
            mesh.position.set(c.pos[0], c.pos[1], c.pos[2]);
            mesh.userData['id'] = c.id;
            mesh.userData['layer'] = 'chakra';
            mesh.userData['paradigm'] = 'ayurvedic';
            this.ayurvedicAuraGroup!.add(mesh);
            this.parts.set(c.id, new THREE.Group().add(mesh));
        });
    }

    private curieIsotopeGroup: THREE.Group | null = null;

    private createCurieIsotopeNodes() {
        this.curieIsotopeGroup = new THREE.Group();
        this.mannequinGroup.add(this.curieIsotopeGroup);

        // ⚛️ 1950s Gilbert U-238 Radium-226 Isotope Alpha Emission Nodes
        const isotopes = [
            { id: 'chest', pos: [0, 1.30, 0.18], color: 0x00ff66, label: 'Radium-226 Hematopoietic Bone Marrow Stem Node' },
            { id: 'r_hand', pos: [-0.52, 0.80, 0.05], color: 0xfbbf24, label: 'Radium Palmar Desquamation Lesion Node' },
            { id: 'l_hand', pos: [0.52, 0.80, 0.05], color: 0xfbbf24, label: 'Polonium-210 Dermal Erythema Node' }
        ];

        isotopes.forEach(iso => {
            const haloGeo = new THREE.RingGeometry(0.04, 0.065, 24);
            const haloMat = new THREE.MeshBasicMaterial({
                color: iso.color,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85
            });
            const haloMesh = new THREE.Mesh(haloGeo, haloMat);
            haloMesh.position.set(iso.pos[0], iso.pos[1], iso.pos[2]);
            haloMesh.userData['id'] = iso.id;
            haloMesh.userData['isCurieNode'] = true;
            this.curieIsotopeGroup!.add(haloMesh);

            const innerGeo = new THREE.SphereGeometry(0.025, 16, 16);
            const innerMat = new THREE.MeshStandardMaterial({
                color: iso.color,
                emissive: iso.color,
                emissiveIntensity: 1.0,
                roughness: 0.1
            });
            const innerMesh = new THREE.Mesh(innerGeo, innerMat);
            innerMesh.position.set(iso.pos[0], iso.pos[1], iso.pos[2]);
            innerMesh.userData['id'] = iso.id;
            innerMesh.userData['isCurieNode'] = true;
            this.curieIsotopeGroup!.add(innerMesh);
        });

        // Alpha / Beta Decay Particle Emission Cloud
        const pCount = 120;
        const pPos = new Float32Array(pCount * 3);
        const pColors = new Float32Array(pCount * 3);
        const cGreen = new THREE.Color(0x00ff66);
        const cAmber = new THREE.Color(0xfbbf24);

        for (let i = 0; i < pCount; i++) {
            const rad = 0.3 + Math.random() * 0.5;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI;

            pPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
            pPos[i * 3 + 1] = 1.3 + rad * Math.cos(phi) * 0.6;
            pPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

            const col = i % 2 === 0 ? cGreen : cAmber;
            pColors[i * 3] = col.r;
            pColors[i * 3 + 1] = col.g;
            pColors[i * 3 + 2] = col.b;
        }

        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

        const pMat = new THREE.PointsMaterial({
            size: 0.035,
            vertexColors: true,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending
        });

        const particleCloud = new THREE.Points(pGeo, pMat);
        particleCloud.userData['isCurieCloud'] = true;
        this.curieIsotopeGroup.add(particleCloud);
    }

    private msNeuroLesionGroup: THREE.Group | null = null;
    private uhthoffThermalGroup: THREE.Group | null = null;
    private uhthoffThermalMaterial: THREE.MeshStandardMaterial | null = null;

    private createMsNeuroLesionNodes() {
        this.msNeuroLesionGroup = new THREE.Group();
        this.msNeuroLesionGroup.name = 'msNeuroLesions';
        this.mannequinGroup.add(this.msNeuroLesionGroup);
        const patientId = this.patientManagement.selectedPatientId();
        this.populateMsLesionNodes(patientId);
        this.msNeuroLesionGroup.visible = this.isMsActive() && this.showMsLesions();
    }

    public populateMsLesionNodes(patientId?: string) {
        if (!this.msNeuroLesionGroup) return;

        // Clear existing lesion nodes
        while (this.msNeuroLesionGroup.children.length > 0) {
            const child = this.msNeuroLesionGroup.children[0] as THREE.Object3D;
            this.disposeHierarchy(child);
            this.msNeuroLesionGroup.remove(child);
        }

        const id = patientId || this.patientManagement.selectedPatientId();
        let lesions: { id: string; pos: [number, number, number]; color: number; label: string; size: number }[] = [];

        if (id === 'p_mara_santos') {
            lesions = [
                { id: 'ms_optic_nerve', pos: [0.03, 1.76, 0.11], color: 0xa855f7, label: 'Left Optic Nerve Demyelinating Plaque (Optic Neuritis)', size: 0.022 },
                { id: 'ms_periventricular_r', pos: [0.06, 1.82, 0.02], color: 0xec4899, label: 'Right Periventricular White Matter (PIRA Smoldering)', size: 0.028 },
                { id: 'ms_periventricular_l', pos: [-0.06, 1.81, -0.02], color: 0xec4899, label: 'Left Periventricular White Matter Plaque', size: 0.025 },
                { id: 'ms_juxtacortical', pos: [0.07, 1.85, 0.05], color: 0xc084fc, label: 'Juxtacortical Subcortical Plaque', size: 0.020 }
            ];
        } else if (id === 'p_poms_adolescent') {
            lesions = [
                { id: 'ms_brainstem', pos: [0.0, 1.73, -0.02], color: 0xef4444, label: 'Brainstem Infratentorial Relapse Plaque (Diplopia)', size: 0.032 },
                { id: 'ms_cerebellum_l', pos: [-0.05, 1.71, -0.05], color: 0xf43f5e, label: 'Left Middle Cerebellar Peduncle Plaque', size: 0.026 },
                { id: 'ms_corpus_callosum', pos: [0.0, 1.80, 0.04], color: 0xf87171, label: 'Anterior Callosal Radiating Demyelination', size: 0.024 }
            ];
        } else if (id === 'p_loms_elder') {
            lesions = [
                { id: 'ms_cervical_cord', pos: [0.0, 1.55, -0.05], color: 0xd97706, label: 'Cervical Cord Atrophy (C2-C5 Spastic Paraparesis Motor Tract)', size: 0.035 },
                { id: 'ms_thoracic_cord', pos: [0.0, 1.38, -0.07], color: 0xb45309, label: 'Thoracic Spinal Cord Dorsal Column Plaque', size: 0.030 }
            ];
        } else {
            // Default demyelinating plaque profile
            lesions = [
                { id: 'ms_periventricular', pos: [0.05, 1.82, 0.02], color: 0xa855f7, label: 'Periventricular Demyelinating Plaque', size: 0.025 },
                { id: 'ms_optic_nerve', pos: [0.03, 1.76, 0.11], color: 0xc084fc, label: 'Optic Pathway Plaque', size: 0.020 }
            ];
        }

        lesions.forEach(l => {
            const group = new THREE.Group();
            group.position.set(l.pos[0], l.pos[1], l.pos[2]);

            // Inner emissive core
            const coreGeo = new THREE.SphereGeometry(l.size, 16, 16);
            const coreMat = new THREE.MeshStandardMaterial({
                color: l.color,
                emissive: l.color,
                emissiveIntensity: 0.9,
                roughness: 0.1
            });
            const coreMesh = new THREE.Mesh(coreGeo, coreMat);
            coreMesh.userData['isMsLesion'] = true;
            coreMesh.userData['id'] = l.id;
            coreMesh.userData['label'] = l.label;
            group.add(coreMesh);

            // Translucent outer halo ring
            const haloGeo = new THREE.RingGeometry(l.size * 1.2, l.size * 1.8, 24);
            const haloMat = new THREE.MeshBasicMaterial({
                color: l.color,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.75
            });
            const haloMesh = new THREE.Mesh(haloGeo, haloMat);
            haloMesh.userData['isMsLesion'] = true;
            haloMesh.userData['id'] = l.id;
            haloMesh.userData['label'] = l.label;
            group.add(haloMesh);

            this.msNeuroLesionGroup!.add(group);
        });
    }

    private createUhthoffThermalOverlay() {
        this.uhthoffThermalGroup = new THREE.Group();
        this.uhthoffThermalGroup.name = 'uhthoffThermalOverlay';
        this.mannequinGroup.add(this.uhthoffThermalGroup);

        // Cylindrical conduction mantle around spinal neuraxis
        const mantleGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.85, 24, 1, true);
        this.uhthoffThermalMaterial = new THREE.MeshStandardMaterial({
            color: 0x06b6d4,
            emissive: 0x06b6d4,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.22,
            side: THREE.DoubleSide,
            wireframe: false
        });
        const mantleMesh = new THREE.Mesh(mantleGeo, this.uhthoffThermalMaterial);
        mantleMesh.position.set(0, 1.48, -0.02);
        mantleMesh.userData['isUhthoffField'] = true;
        this.uhthoffThermalGroup.add(mantleMesh);

        // Calvarial cranial thermal mantle
        const cranialGeo = new THREE.SphereGeometry(0.16, 20, 20);
        const cranialMesh = new THREE.Mesh(cranialGeo, this.uhthoffThermalMaterial);
        cranialMesh.position.set(0, 1.80, 0);
        cranialMesh.userData['isUhthoffField'] = true;
        this.uhthoffThermalGroup.add(cranialMesh);

        const reserve = this.riskSuite?.computeUhthoffThermalReserve(37.0, 72, 8) ?? 0.6;
        this.updateUhthoffThermalColor(reserve);
        this.uhthoffThermalGroup.visible = this.isMsActive() && this.showUhthoffThermal();
    }

    public updateUhthoffThermalColor(reserve: number = 0.6) {
        if (!this.uhthoffThermalMaterial) return;
        let colorHex = 0x06b6d4; // Cyan (> 0.5°C reserve: safe baseline)
        if (reserve <= 0.3) {
            colorHex = 0xef4444; // Red / Crimson (critically narrow reserve: imminent conduction block)
        } else if (reserve <= 0.5) {
            colorHex = 0xf59e0b; // Amber / Orange (moderate heat vulnerability)
        }
        this.uhthoffThermalMaterial.color.setHex(colorHex);
        this.uhthoffThermalMaterial.emissive.setHex(colorHex);
    }

    private createArborealTreeModel() {
        this.arborealTreeGroup = new THREE.Group();
        this.scene.add(this.arborealTreeGroup);
        this.arborealTreeGroup.visible = false;

        const rootMat = new THREE.MeshStandardMaterial({
            color: 0x78350f, roughness: 0.85, metalness: 0.1
        });
        const rootSapMat = new THREE.MeshStandardMaterial({
            color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.6, roughness: 0.2
        });

        for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2;
            const rootGeo = new THREE.CylinderGeometry(0.04, 0.08, 0.9, 12);
            const rootMesh = new THREE.Mesh(rootGeo, rootMat);
            rootMesh.position.set(Math.cos(angle) * 0.4, -0.3, Math.sin(angle) * 0.4);
            rootMesh.rotation.z = Math.cos(angle) * 0.5;
            rootMesh.rotation.x = Math.sin(angle) * 0.5;
            rootMesh.userData['id'] = 'pelvis';
            rootMesh.userData['layer'] = 'organ';
            this.arborealTreeGroup.add(rootMesh);

            const nodeGeo = new THREE.SphereGeometry(0.06, 12, 12);
            const nodeMesh = new THREE.Mesh(nodeGeo, rootSapMat);
            nodeMesh.position.set(Math.cos(angle) * 0.65, -0.6, Math.sin(angle) * 0.65);
            this.arborealTreeGroup.add(nodeMesh);
        }

        const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 1.6, 24);
        const trunkMat = new THREE.MeshStandardMaterial({
            color: 0x5b21b6, roughness: 0.8, metalness: 0.1, emissive: 0x3b0764, emissiveIntensity: 0.2
        });
        const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
        trunkMesh.position.set(0, 0.8, 0);
        trunkMesh.userData['id'] = 'chest';
        trunkMesh.userData['layer'] = 'organ';
        this.arborealTreeGroup.add(trunkMesh);

        const sapCoreGeo = new THREE.CylinderGeometry(0.12, 0.15, 1.65, 16);
        const sapCoreMat = new THREE.MeshStandardMaterial({
            color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.8, transparent: true, opacity: 0.85
        });
        const sapCoreMesh = new THREE.Mesh(sapCoreGeo, sapCoreMat);
        sapCoreMesh.position.set(0, 0.8, 0);
        sapCoreMesh.userData['isSapCore'] = true;
        this.arborealTreeGroup.add(sapCoreMesh);

        const boughCoords = [
            { pos: [-0.45, 1.4, 0], rotZ: -0.6, id: 'l_shoulder' },
            { pos: [0.45, 1.4, 0], rotZ: 0.6, id: 'r_shoulder' },
            { pos: [-0.75, 1.2, 0.2], rotZ: -0.9, id: 'l_arm' },
            { pos: [0.75, 1.2, 0.2], rotZ: 0.9, id: 'r_arm' },
            { pos: [0, 1.7, 0], rotZ: 0, id: 'head' }
        ];

        boughCoords.forEach(b => {
            const boughGeo = new THREE.CylinderGeometry(0.08, 0.16, 0.7, 16);
            const boughMesh = new THREE.Mesh(boughGeo, trunkMat);
            boughMesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
            boughMesh.rotation.z = b.rotZ;
            boughMesh.userData['id'] = b.id;
            boughMesh.userData['layer'] = 'organ';
            this.arborealTreeGroup!.add(boughMesh);
        });

        const foliageCount = 120;
        const leafGeo = new THREE.DodecahedronGeometry(0.08, 1);
        const leafMat = new THREE.MeshStandardMaterial({
            color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5, roughness: 0.3
        });

        for (let i = 0; i < foliageCount; i++) {
            const leafMesh = new THREE.Mesh(leafGeo, leafMat);
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos((Math.random() * 2) - 1);
            const r = 0.4 + Math.random() * 0.7;

            leafMesh.position.set(
                r * Math.sin(phi) * Math.cos(theta),
                1.9 + r * Math.cos(phi) * 0.6,
                r * Math.sin(phi) * Math.sin(theta)
            );
            leafMesh.userData['isLeafNode'] = true;
            this.arborealTreeGroup.add(leafMesh);
        }
    }

    private createAutomotiveChassisModel() {
        this.automotiveChassisGroup = new THREE.Group();
        this.scene.add(this.automotiveChassisGroup);
        this.automotiveChassisGroup.visible = false;

        const steelMat = new THREE.MeshStandardMaterial({
            color: 0x64748b, roughness: 0.25, metalness: 0.85
        });
        const chromeMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0, roughness: 0.1, metalness: 0.95
        });
        const engineMat = new THREE.MeshStandardMaterial({
            color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.7
        });
        const redStressMat = new THREE.MeshStandardMaterial({
            color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.7, roughness: 0.2
        });

        [-0.22, 0.22].forEach(x => {
            const railGeo = new THREE.BoxGeometry(0.08, 2.2, 0.08);
            const railMesh = new THREE.Mesh(railGeo, steelMat);
            railMesh.position.set(x, 0.6, 0);
            railMesh.userData['id'] = 'chest';
            railMesh.userData['layer'] = 'bone';
            this.automotiveChassisGroup!.add(railMesh);
        });

        const engineBlockGeo = new THREE.BoxGeometry(0.55, 0.5, 0.45);
        const engineBlockMesh = new THREE.Mesh(engineBlockGeo, engineMat);
        engineBlockMesh.position.set(0, 1.3, 0);
        engineBlockMesh.userData['id'] = 'heart';
        engineBlockMesh.userData['layer'] = 'organ';
        engineBlockMesh.userData['isEngineBlock'] = true;
        this.automotiveChassisGroup.add(engineBlockMesh);

        [-0.2, 0.2].forEach(x => {
            const valveGeo = new THREE.BoxGeometry(0.18, 0.1, 0.42);
            const valveMesh = new THREE.Mesh(valveGeo, chromeMat);
            valveMesh.position.set(x, 1.58, 0);
            valveMesh.rotation.z = x > 0 ? -0.2 : 0.2;
            this.automotiveChassisGroup!.add(valveMesh);
        });

        const exhaustGeo = new THREE.TorusGeometry(0.2, 0.04, 12, 24, Math.PI);
        const exhaustMeshR = new THREE.Mesh(exhaustGeo, chromeMat);
        exhaustMeshR.position.set(0.28, 1.25, 0);
        exhaustMeshR.rotation.y = Math.PI / 2;
        this.automotiveChassisGroup.add(exhaustMeshR);

        const exhaustMeshL = new THREE.Mesh(exhaustGeo, chromeMat);
        exhaustMeshL.position.set(-0.28, 1.25, 0);
        exhaustMeshL.rotation.y = -Math.PI / 2;
        this.automotiveChassisGroup.add(exhaustMeshL);

        const receiverGeo = new THREE.BoxGeometry(0.22, 0.22, 0.35);
        const receiverMesh = new THREE.Mesh(receiverGeo, steelMat);
        receiverMesh.position.set(0, 0.45, -0.15);
        receiverMesh.userData['id'] = 'spine_lumbar';
        receiverMesh.userData['layer'] = 'bone';
        this.automotiveChassisGroup.add(receiverMesh);

        const ballGeo = new THREE.SphereGeometry(0.09, 16, 16);
        const ballMesh = new THREE.Mesh(ballGeo, chromeMat);
        ballMesh.position.set(0, 0.52, -0.32);
        this.automotiveChassisGroup.add(ballMesh);

        const tongueLoadGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.6, 12);
        const tongueLoadMesh = new THREE.Mesh(tongueLoadGeo, redStressMat);
        tongueLoadMesh.position.set(0, 0.35, -0.55);
        tongueLoadMesh.rotation.x = Math.PI / 3;
        this.automotiveChassisGroup.add(tongueLoadMesh);

        const strutPositions = [
            { x: -0.18, y: 0.35, z: 0, id: 'r_thigh' },
            { x: 0.18, y: 0.35, z: 0, id: 'l_thigh' },
            { x: -0.18, y: -0.25, z: 0, id: 'r_shin' },
            { x: 0.18, y: -0.25, z: 0, id: 'l_shin' },
            { x: -0.32, y: 1.45, z: 0, id: 'r_shoulder' },
            { x: 0.32, y: 1.45, z: 0, id: 'l_shoulder' }
        ];

        strutPositions.forEach(s => {
            const coilGeo = new THREE.TorusGeometry(0.1, 0.03, 12, 24);
            const coilMesh = new THREE.Mesh(coilGeo, chromeMat);
            coilMesh.position.set(s.x, s.y, s.z);
            coilMesh.rotation.x = Math.PI / 2;
            coilMesh.userData['id'] = s.id;
            coilMesh.userData['layer'] = 'bone';
            this.automotiveChassisGroup!.add(coilMesh);
        });
    }

    private createMolecularScienceModel() {
        this.molecularScienceGroup = new THREE.Group();
        this.scene.add(this.molecularScienceGroup);
        this.molecularScienceGroup.visible = false;

        const helixRadius = 0.55;
        const height = 2.4;
        const turns = 3;
        const numPoints = 80;
        
        const matA = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.9, roughness: 0.2 }); // Cyan
        const matT = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.9, roughness: 0.2 }); // Rose
        const matG = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.9, roughness: 0.2 }); // Emerald
        const matC = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.9, roughness: 0.2 }); // Amber
        const backboneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xcbd5e1, emissiveIntensity: 0.4, transparent: true, opacity: 0.8, roughness: 0.1 });

        for (let i = 0; i < numPoints; i++) {
            const t = i / numPoints;
            const angle = t * turns * Math.PI * 2;
            const y = (t * height) - (height / 2) + 1.0;

            const x1 = Math.cos(angle) * helixRadius;
            const z1 = Math.sin(angle) * helixRadius;
            const p1 = new THREE.Vector3(x1, y, z1);

            const x2 = Math.cos(angle + Math.PI) * helixRadius;
            const z2 = Math.sin(angle + Math.PI) * helixRadius;
            const p2 = new THREE.Vector3(x2, y, z2);

            const sphereGeo = new THREE.SphereGeometry(0.035, 12, 12);
            const s1 = new THREE.Mesh(sphereGeo, backboneMat);
            s1.position.copy(p1);
            this.molecularScienceGroup.add(s1);

            const s2 = new THREE.Mesh(sphereGeo, backboneMat);
            s2.position.copy(p2);
            this.molecularScienceGroup.add(s2);

            if (i % 3 === 0) {
                const rungCurve = new THREE.LineCurve3(p1, p2);
                const rungGeo = new THREE.TubeGeometry(rungCurve, 4, 0.012, 8, false);
                
                let mat = matA;
                if (i % 12 === 0) mat = matA;
                else if (i % 12 === 3) mat = matT;
                else if (i % 12 === 6) mat = matG;
                else mat = matC;

                const rungMesh = new THREE.Mesh(rungGeo, mat);
                this.molecularScienceGroup.add(rungMesh);

                const centerGeo = new THREE.SphereGeometry(0.045, 12, 12);
                const centerMesh = new THREE.Mesh(centerGeo, new THREE.MeshStandardMaterial({
                    color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2
                }));
                centerMesh.position.lerpVectors(p1, p2, 0.5);
                this.molecularScienceGroup.add(centerMesh);
            }
        }
    }

    private applyPos(mesh: THREE.Mesh, pos: any) {
        mesh.position.set(pos.x || 0, pos.y || 0, pos.z || 0);
        if (pos.rx) mesh.rotation.x = pos.rx;
        if (pos.ry) mesh.rotation.y = pos.ry;
        if (pos.rz) mesh.rotation.z = pos.rz;
    }

    private updatePartColors() {
        const selectedId = this.state.selectedPartId();
        const issues = this.state.issues();

        this.parts.forEach((group, id) => {
            const isSelected = selectedId === id;
            const issuesForPart = issues[id] || [];
            const maxPain = issuesForPart.reduce((max, issue) => Math.max(max, issue.painLevel), 0);

            group.children.forEach(child => {
                if (!(child instanceof THREE.Mesh)) return;
                const layer = child.userData['layer'];
                if (layer === 'molecular' && (child.material as any)?.uniforms) {
                    const intensity = maxPain > 0 ? maxPain / 10 : 0.0;
                    (child.material as any).uniforms['uPainLevel'].value = intensity;
                    return;
                }
                // Guard custom ShaderMaterials (e.g. vesalian_woodcut, ghost, oregonator_turing)
                // which do not expose MeshStandardMaterial .color / .emissive properties.
                if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
                const material = child.material;

                if (maxPain > 0) {
                    const intensity = maxPain / 10;
                    // Kaizen Traffic-Light Color Grades:
                    // Grade B (Mild 1-4): Amber/Gold (0xf59e0b)
                    // Grade C (Moderate 5-7): Vibrant Orange (0xf97316)
                    // Grade D (Severe 8-10): Crimson Red (0xef4444)
                    const kaizenHex = maxPain <= 4 ? 0xf59e0b : (maxPain <= 7 ? 0xf97316 : 0xef4444);
                    
                    if (layer === 'skin') {
                        (material as THREE.MeshStandardMaterial).color.setHex(kaizenHex);
                        (material as THREE.MeshStandardMaterial).emissive.setHex(kaizenHex);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.2 + intensity * 0.3;
                    }
                    if (layer === 'muscle') (material as THREE.MeshStandardMaterial).color.setHex(kaizenHex);
                    if (layer === 'bone') {
                        (material as THREE.MeshStandardMaterial).color.setHex(kaizenHex);
                        child.scale.setScalar(1.0 + intensity * 0.15);
                        child.userData['painIntensity'] = intensity;
                    }
                    if (layer === 'organ') (material as THREE.MeshStandardMaterial).color.setHex(kaizenHex);
                    if (layer === 'molecular' && (material as any).uniforms) {
                        (material as any).uniforms['uPainLevel'].value = intensity;
                    }
                } else {
                    // Kaizen Grade A (Optimal / Homeostasis / 0 Pain): Emerald / Sky Blue Sheen
                    if (layer === 'skin') {
                        (material as THREE.MeshStandardMaterial).color.setHex(0x10b981);
                        (material as THREE.MeshStandardMaterial).emissive.setHex(0x047857);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.1;
                    }
                    if (layer === 'muscle') (material as THREE.MeshStandardMaterial).color.setHex(0xbe123c);
                    if (layer === 'bone') {
                        (material as THREE.MeshStandardMaterial).color.setHex(0xf5f5f4);
                        child.scale.setScalar(1.0);
                        child.userData['painIntensity'] = 0;
                    }
                    if (layer === 'molecular' && (material as any).uniforms) {
                        (material as any).uniforms['uPainLevel'].value = 0.0;
                    }
                }


                if (isSelected) {
                    const philosophy = this.state.activePhilosophy();
                    const paradigmEmissive = philosophy === 'western' ? 0x0284c7 : (philosophy === 'eastern' ? 0x059669 : 0xd97706);
                    if (layer === 'skin') {
                        (material as THREE.MeshStandardMaterial).color.setHex(0x1C1C1C);
                        (material as THREE.MeshStandardMaterial).emissive.setHex(paradigmEmissive);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4;
                    } else if (layer !== 'molecular') {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(paradigmEmissive);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5;
                    }
                } else {
                    const philosophy = this.state.activePhilosophy();
                    const paradigmEmissive = philosophy === 'western' ? 0x0284c7 : (philosophy === 'eastern' ? 0x059669 : 0xd97706);
                    if (layer === 'organ') {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(paradigmEmissive);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
                    } else if (layer === 'silica') {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(0x0284c7);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.45;
                    } else if (layer === 'implant') {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(0x52525b);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25;
                    } else if (layer === 'bone' && maxPain > 0) {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(0xff3333);
                    } else if (layer !== 'molecular') {
                        (material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
                        (material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
                    }
                }
            });
        });
    }

    private updateTransparency(mode: AnatomyViewMode) {
        if (this.mannequinGroup) this.mannequinGroup.visible = true;
        if (this.molecularScienceGroup) this.molecularScienceGroup.visible = false;

        this.parts.forEach((group) => {
            const isSelected = this.state.selectedPartId() === group.userData['id'];
            group.children.forEach(child => {
                if (!(child instanceof THREE.Mesh)) return;
                if (!child.userData['baseMaterial']) {
                    child.userData['baseMaterial'] = child.material;
                }
                const baseMaterial = child.userData['baseMaterial'] as THREE.Material;
                const layer = child.userData['layer'];

                if (mode === 'vesalian_woodcut') {
                    if (layer === 'muscle') {
                        child.material = this.vesalianWoodcutMaterial || baseMaterial;
                        (child.material as any).opacity = 1.0;
                        (child.material as any).depthWrite = true;
                    } else if (layer === 'bone') {
                        child.material = this.vesalianBoneWoodcutMaterial || this.vesalianWoodcutMaterial || baseMaterial;
                        (child.material as any).opacity = 1.0;
                        (child.material as any).depthWrite = true;
                    } else if (layer === 'skin') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.12;
                            baseMaterial.depthWrite = false;
                        }
                    } else {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0;
                            baseMaterial.depthWrite = false;
                        }
                    }
                    return;
                }

                if (mode === 'ghost') {
                    if (layer === 'skin') {
                        child.material = this.ghostFresnelMaterial || baseMaterial;
                        (child.material as any).opacity = 0.88;
                        (child.material as any).depthWrite = false;
                    } else if (layer === 'bone') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.95;
                            baseMaterial.depthWrite = true;
                        }
                    } else if (layer === 'muscle') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.55;
                            baseMaterial.depthWrite = true;
                        }
                    } else if (layer === 'organ') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.85;
                            baseMaterial.depthWrite = true;
                        }
                    } else if (layer === 'implant') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 1.0;
                            baseMaterial.depthWrite = true;
                        }
                    } else if (layer === 'silica') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.92;
                            baseMaterial.depthWrite = true;
                        }
                    } else if (layer === 'neurovascular') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.75;
                            baseMaterial.depthWrite = true;
                        }
                    } else {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0;
                            baseMaterial.depthWrite = false;
                        }
                    }
                    return;
                }

                if (mode === 'fluid_dynamics') {
                    child.material = baseMaterial;
                    if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                        if (layer === 'skin') {
                            baseMaterial.opacity = 0.12;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'bone') {
                            baseMaterial.opacity = 0.20;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'muscle') {
                            baseMaterial.opacity = 0.08;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'organ') {
                            baseMaterial.opacity = 0.50;
                            baseMaterial.depthWrite = true;
                        } else if (layer === 'neurovascular') {
                            baseMaterial.opacity = 0.85;
                            baseMaterial.depthWrite = true;
                        } else if (layer === 'implant' || layer === 'silica') {
                            baseMaterial.opacity = 0.80;
                            baseMaterial.depthWrite = true;
                        } else {
                            baseMaterial.opacity = 0;
                            baseMaterial.depthWrite = false;
                        }
                    }
                    return;
                }

                if (mode === 'nutrigenomics') {
                    child.material = baseMaterial;
                    if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                        if (layer === 'skin') {
                            baseMaterial.opacity = 0.10;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'bone') {
                            baseMaterial.opacity = 0.20;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'muscle') {
                            baseMaterial.opacity = 0.08;
                            baseMaterial.depthWrite = false;
                        } else if (layer === 'organ') {
                            baseMaterial.opacity = 0.65;
                            baseMaterial.depthWrite = true;
                        } else if (layer === 'neurovascular') {
                            baseMaterial.opacity = 0.85;
                            baseMaterial.depthWrite = true;
                        } else if (layer === 'implant' || layer === 'silica') {
                            baseMaterial.opacity = 0.80;
                            baseMaterial.depthWrite = true;
                        } else {
                            baseMaterial.opacity = 0;
                            baseMaterial.depthWrite = false;
                        }
                    }
                    return;
                }

                if (mode === 'oregonator_turing') {
                    if (layer === 'skin') {
                        child.material = this.oregonatorTuringMaterial || baseMaterial;
                        (child.material as any).opacity = 0.95;
                        (child.material as any).depthWrite = true;
                    } else if (layer === 'bone') {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0.35;
                            baseMaterial.depthWrite = false;
                        }
                    } else {
                        child.material = baseMaterial;
                        if (baseMaterial instanceof THREE.MeshStandardMaterial) {
                            baseMaterial.opacity = 0;
                            baseMaterial.depthWrite = false;
                        }
                    }
                    return;
                }

                // Restore base material if returning from custom shader mode
                if (child.material !== baseMaterial) {
                    child.material = baseMaterial;
                }
                const material = child.material as THREE.MeshStandardMaterial;

                if (mode === 'skin') {
                    if (layer === 'skin') { material.opacity = isSelected ? 0.98 : 0.92; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'muscle') {
                    if (layer === 'skin') { material.opacity = 0.35; material.depthWrite = false; }
                    else if (layer === 'muscle') { material.opacity = 0.92; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'skeleton') {
                    if (layer === 'skin') { material.opacity = 0.25; material.depthWrite = false; }
                    else if (layer === 'muscle') { material.opacity = 0.0; material.depthWrite = false; }
                    else if (layer === 'bone') { material.opacity = 1.0; material.depthWrite = true; }
                    else if (layer === 'implant') { material.opacity = 1.0; material.depthWrite = true; }
                    else if (layer === 'silica') { material.opacity = 0.92; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'organs') {
                    if (layer === 'skin') { material.opacity = 0.40; material.depthWrite = false; }
                    else if (layer === 'organ') { material.opacity = 0.95; material.depthWrite = true; }
                    else if (layer === 'bone') { material.opacity = 0.20; material.depthWrite = false; }
                    else if (layer === 'silica') { material.opacity = 0.85; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'molecular') {
                    if (layer === 'skin') { material.opacity = 0.10; material.depthWrite = false; }
                    else if (layer === 'molecular') { material.opacity = 0.85; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'eastern') {
                    if (layer === 'skin') { material.opacity = 0.65; material.depthWrite = true; }
                    else if (layer === 'acupoint' || layer === 'meridian') { material.opacity = 1.0; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'ayurvedic') {
                    if (layer === 'skin') { material.opacity = 0.65; material.depthWrite = true; }
                    else if (layer === 'chakra' || layer === 'aura') { material.opacity = 1.0; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'biomechanical_strain') {
                    if (layer === 'skin') { material.opacity = 0.20; material.depthWrite = false; }
                    else if (layer === 'bone') { material.opacity = 1.0; material.depthWrite = true; }
                    else if (layer === 'implant') { material.opacity = 1.0; material.depthWrite = true; }
                    else if (layer === 'silica') { material.opacity = 0.90; material.depthWrite = true; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
                else if (mode === 'osteopathic') {
                    if (layer === 'skin') { material.opacity = 0.25; material.depthWrite = false; }
                    else if (layer === 'bone') { material.opacity = 0.95; material.depthWrite = true; }
                    else if (layer === 'implant') { material.opacity = 1.0; material.depthWrite = true; }
                    else if (layer === 'silica') { material.opacity = 0.95; material.depthWrite = true; }
                    else if (layer === 'organ') { material.opacity = 0.35; material.depthWrite = false; }
                    else { material.opacity = 0; material.depthWrite = false; }
                }
            });
        });

        // Update the neural field / brainwave entrainment globe (mindMesh)
        if (this.mannequinGroup) {
            const mindMesh = this.mannequinGroup.children.find(child => child.userData['isMindCore']);
            if (mindMesh && mindMesh instanceof THREE.Mesh) {
                const avsActive = this.state.isAvsSessionActive();
                const showGlobe = avsActive || mode === 'organs' || mode === 'molecular';
                
                mindMesh.visible = showGlobe;
                if (mindMesh.material instanceof THREE.MeshStandardMaterial) {
                    mindMesh.material.opacity = showGlobe ? (avsActive ? 0.25 : 0.08) : 0.0;
                    mindMesh.material.depthWrite = showGlobe;
                }
            }
        }

        // Update TCM Meridian & Ayurvedic Aura Visibilities based on Philosophy/View Mode
        if (this.tcmMeridianGroup) {
            const philosophy = this.state.activePhilosophy();
            const isEastern = philosophy === 'eastern' || mode === 'molecular';
            this.tcmMeridianGroup.visible = isEastern;
            this.tcmMeridianGroup.children.forEach(child => {
                if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                    child.material.opacity = isEastern ? 0.85 : 0.0;
                }
            });
        }

        if (this.ayurvedicAuraGroup) {
            const philosophy = this.state.activePhilosophy();
            const isAyurvedic = philosophy === 'ayurvedic' || mode === 'organs';
            this.ayurvedicAuraGroup.visible = isAyurvedic;
        }

        if (this.wholeBodyFluidDynamicsGroup) {
            this.wholeBodyFluidDynamicsGroup.visible = (mode === 'fluid_dynamics');
        }

        if (this.wholeBodyNutrigenomicsGroup) {
            this.wholeBodyNutrigenomicsGroup.visible = (mode === 'nutrigenomics');
        }
    }

    private startAnimation() {
        if (!isPlatformBrowser(this.platformId)) return;
        
        const runLoop = () => {
            const animate = () => {
                if (!this.renderer || !this.scene || !this.camera) return;
                this.animationFrameId = requestAnimationFrame(animate);

                TWEEN.update(); // CRITICAL for particle flow

                // Skip computation & WebGL draw calls when viewer is scrolled off-screen or tab is backgrounded
                if (!this.isViewerVisible || (typeof document !== 'undefined' && document.hidden)) {
                    return;
                }

                if (this.controls) this.controls.update();

                // Real-time 3D Binaural HRTF Spatial Acoustic Panning for pinned lesion targets
                if (this.lesionMarkup.isAcousticPinningActive() && this.lesionMarkup.selectedLesion() && this.avsEngine && this.camera) {
                    const lesion = this.lesionMarkup.selectedLesion()!;
                    const camPos = this.camera.position;
                    const camDir = new THREE.Vector3();
                    this.camera.getWorldDirection(camDir);

                    this.avsEngine.updateSpatialAudioPosition(
                        { x: lesion.position.x, y: lesion.position.y, z: lesion.position.z },
                        { x: camPos.x, y: camPos.y, z: camPos.z },
                        { x: camDir.x, y: camDir.y, z: camDir.z }
                    );
                }
            
            if (this.molecularScienceGroup && this.molecularScienceGroup.visible) {
                this.molecularScienceGroup.rotation.y += 0.012;
            }

            this.timer.update();
            const time = this.timer.getElapsed();
            const motionFreeze = this.isReducedMotion();
            
            // Idle & Biometric AVS breathing and mind wave entrainment animations
            if (this.mannequinGroup && !motionFreeze) {
                const avsActive = this.state.isAvsSessionActive();
                
                // 1. Respiratory & Organ Coherence Entrainment
                const chestPart = this.parts.get('chest');
                if (chestPart) {
                    if (avsActive) {
                        const pacingFrequency = (this.state.avsBreathingRate() / 60) * 2 * Math.PI;
                        chestPart.scale.set(
                            1 + Math.sin(time * pacingFrequency) * 0.035, 
                            1 + Math.sin(time * pacingFrequency) * 0.015, 
                            1 + Math.sin(time * pacingFrequency) * 0.045
                        );
                    } else {
                        chestPart.scale.set(
                            1 + Math.sin(time * 2) * 0.02, 
                            1 + Math.sin(time * 2) * 0.01, 
                            1 + Math.sin(time * 2) * 0.03
                        );
                    }
                }

                // SIGGRAPH-grade Real-Time Cardiac Double-Bump & Pulmonary Respiration (Synced to patient vitals)
                const heartPart = this.parts.get('heart');
                if (heartPart) {
                    const rawHr = this.state.vitals()?.hr;
                    const hrVal = rawHr ? (parseInt(String(rawHr), 10) || 72) : 72;
                    const bps = (hrVal / 60.0);
                    const cardiacCycle = (time * bps * 2 * Math.PI) % (2 * Math.PI);
                    const heartDoubleBump = Math.pow(Math.sin(cardiacCycle), 8) * 0.12 + Math.pow(Math.sin(cardiacCycle * 2 + 0.5), 12) * 0.06;
                    heartPart.scale.set(1 + heartDoubleBump, (1 + heartDoubleBump) * 1.1, 1 + heartDoubleBump);
                    heartPart.children.forEach(c => {
                        if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
                            c.material.emissiveIntensity = 0.3 + heartDoubleBump * 1.5;
                        }
                    });
                }

                const lungPart = this.parts.get('lungs');
                if (lungPart) {
                    const breathCycle = Math.sin(time * 1.2) * 0.05;
                    lungPart.scale.set(1 + breathCycle, 1 + breathCycle * 1.5, 1 + breathCycle);
                }

                // 1. Brain Neural Oscillations
                const brainPart = this.parts.get('brain');
                if (brainPart) {
                    const neuralGlow = 0.25 + Math.sin(time * 5) * 0.15 + Math.sin(time * 12) * 0.05;
                    brainPart.children.forEach(c => {
                        if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
                            c.material.emissiveIntensity = neuralGlow;
                        }
                    });
                }

                // MS Neuro-Lesion Beacons & Uhthoff Thermal Conduction Oscillations
                if (this.msNeuroLesionGroup && this.msNeuroLesionGroup.visible && !motionFreeze) {
                    const pulse = 1.0 + Math.sin(time * 3.5) * 0.12;
                    this.msNeuroLesionGroup.children.forEach(group => {
                        group.scale.set(pulse, pulse, pulse);
                    });
                }
                if (this.uhthoffThermalGroup && this.uhthoffThermalGroup.visible && !motionFreeze) {
                    const thermalWave = 0.22 + Math.sin(time * 1.5) * 0.08;
                    if (this.uhthoffThermalMaterial) {
                        this.uhthoffThermalMaterial.opacity = thermalWave;
                    }
                }
                
                // 2. Gentle floating animation
                this.mannequinGroup.position.y = Math.sin(time * 1.5) * 0.02;
                if (this.customModelGroup) {
                    this.customModelGroup.position.y = Math.sin(time * 1.5) * 0.02;
                }
                
                // 3. Update Shader Uniforms for Heatmaps
                this.parts.forEach((group) => {
                    group.children.forEach(child => {
                        if (child instanceof THREE.Mesh && child.userData['layer'] === 'molecular') {
                            if (child.material instanceof THREE.ShaderMaterial) {
                                child.material.uniforms['uTime'].value = time;
                            }
                        }
                    });
                });
                
                // 4. Update pulsing for inflamed bones
                this.parts.forEach((group) => {
                    group.children.forEach(child => {
                        if (child instanceof THREE.Mesh && child.userData['layer'] === 'bone') {
                            const pain = child.userData['painIntensity'] || 0;
                            if (pain > 0) {
                                // Subtle throbbing for acute inflammation
                                const pulse = Math.sin(time * 4) * 0.5 + 0.5;
                                if (child.material instanceof THREE.MeshStandardMaterial) {
                                    child.material.emissiveIntensity = pain * 0.5 * pulse;
                                }
                            }
                        }
                    });
                });

                // 4b. Andreas Vesalius & Fresnel Ghost Shader Uniforms & Kinematic Posture
                if (this.ghostFresnelMaterial && this.ghostFresnelMaterial.uniforms) {
                    this.ghostFresnelMaterial.uniforms['uTime'].value = time;
                    this.ghostFresnelMaterial.uniforms['uCutawayRadius'].value = this.state.activeRehabCutawayRadius();
                    const cond = this.state.activeRehabCondition();
                    let focalKey = 'pelvis';
                    if (cond === 'patellofemoral_tracking') focalKey = 'r_shin';
                    else if (cond === 'cervical_spine_posture') focalKey = 'head';
                    const focalPart = this.parts.get(focalKey);
                    if (focalPart) {
                        const wPos = new THREE.Vector3();
                        focalPart.getWorldPosition(wPos);
                        this.ghostFresnelMaterial.uniforms['uCutawayCenter'].value.copy(wPos);
                    }
                }
                if (this.vesalianWoodcutMaterial && this.vesalianWoodcutMaterial.uniforms) {
                    if (this.vesalianWoodcutMaterial.uniforms['uMuscleTension']) {
                        this.vesalianWoodcutMaterial.uniforms['uMuscleTension'].value = this.state.activeRehabProgress();
                    }
                    if (this.vesalianWoodcutMaterial.uniforms['uWoodCutType']) {
                        this.vesalianWoodcutMaterial.uniforms['uWoodCutType'].value = getWoodCutTypeCode(this.state.activeWoodCutType());
                    }
                    if (this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle']) {
                        this.vesalianWoodcutMaterial.uniforms['uSurfaceStyle'].value = this.state.activeSurfaceStyle() === 'ecorche_cast' ? 0.0 : 1.0;
                    }
                }
                if (this.vesalianBoneWoodcutMaterial && this.vesalianBoneWoodcutMaterial.uniforms) {
                    if (this.vesalianBoneWoodcutMaterial.uniforms['uWoodCutType']) {
                        const activeType = this.state.activeWoodCutType();
                        this.vesalianBoneWoodcutMaterial.uniforms['uWoodCutType'].value = activeType === 'camaieu_auto' ? getWoodCutTypeCode('slatted') : getWoodCutTypeCode(activeType);
                    }
                    if (this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle']) {
                        this.vesalianBoneWoodcutMaterial.uniforms['uSurfaceStyle'].value = this.state.activeSurfaceStyle() === 'ecorche_cast' ? 0.0 : 1.0;
                    }
                }
                if (this.oregonatorTuringMaterial && this.oregonatorTuringMaterial.uniforms) {
                    this.oregonatorTuringMaterial.uniforms['uTime'].value = time;
                    // Couple with 0.10 Hz parasympathetic respiratory oscillation
                    const bioBreathe = 0.5 + 0.5 * Math.sin(time * 0.628);
                    this.oregonatorTuringMaterial.uniforms['uBreatheScale'].value = bioBreathe;
                }

                // Real-Time Therapeutic Posture Interpolation
                const isRehabMode = this.effectiveAnatomyViewMode() === 'ghost' || this.effectiveAnatomyViewMode() === 'vesalian_woodcut';
                if (isRehabMode) {
                    const progress = this.state.activeRehabProgress();
                    const cond = this.state.activeRehabCondition();
                    if (cond === 'lumbar_pelvic_alignment') {
                        const pelvisPart = this.parts.get('pelvis');
                        const lumbarPart = this.parts.get('spine_lumbar');
                        if (pelvisPart) pelvisPart.rotation.x = (1.0 - progress) * 0.16;
                        if (lumbarPart) lumbarPart.rotation.x = -(1.0 - progress) * 0.12;
                    } else if (cond === 'cervical_spine_posture') {
                        const headPart = this.parts.get('head');
                        const neckPart = this.parts.get('neck');
                        if (headPart) {
                            headPart.position.z = (1.0 - progress) * 0.08;
                            headPart.rotation.x = (1.0 - progress) * 0.14;
                        }
                        if (neckPart) neckPart.rotation.x = (1.0 - progress) * 0.10;
                    } else if (cond === 'patellofemoral_tracking') {
                        const rThigh = this.parts.get('r_thigh');
                        const rShin = this.parts.get('r_shin');
                        if (rThigh) rThigh.rotation.z = -(1.0 - progress) * 0.08;
                        if (rShin) rShin.rotation.z = (1.0 - progress) * 0.05;
                    }
                }
                
                // 5. Mind Core & Neural Pathway Entrainment
                this.mannequinGroup.children.forEach(child => {
                    if (child.userData['isMindCore']) {
                        child.rotation.y += 0.01;
                        child.rotation.x += 0.005;
                        
                        if (avsActive) {
                            const wave = this.state.avsBrainwaveFrequency();
                            let waveFreq = 6.0; // default theta
                            if (wave === 'delta') waveFreq = 2.5;
                            else if (wave === 'theta') waveFreq = 6.0;
                            else if (wave === 'alpha') waveFreq = 10.0;
                            else if (wave === 'beta') waveFreq = 18.0;
                            
                            const wavePulsation = Math.sin(time * waveFreq * 2 * Math.PI);
                            child.scale.set(1 + wavePulsation * 0.06, 1 + wavePulsation * 0.06, 1 + wavePulsation * 0.06);
                            
                            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                                child.material.emissiveIntensity = 0.3 + wavePulsation * 0.2;
                            }
                        } else {
                            child.scale.set(1, 1, 1);
                            if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                                child.material.emissiveIntensity = 0.2;
                            }
                        }
                    }
                });

                // 6. 3D TCM Meridian Pulse & Ayurvedic Aura Particle Animations
                if (this.tcmMeridianGroup && this.tcmMeridianGroup.visible) {
                    const meridianPulse = 0.4 + Math.sin(time * 4) * 0.3;
                    this.tcmMeridianGroup.children.forEach(child => {
                        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                            child.material.emissiveIntensity = meridianPulse;
                        }
                    });
                }

                if (this.ayurvedicAuraGroup && this.ayurvedicAuraGroup.visible) {
                    this.ayurvedicAuraGroup.rotation.y += 0.005;
                    this.ayurvedicAuraGroup.children.forEach(child => {
                        if (child instanceof THREE.Points) {
                            child.rotation.y -= 0.003;
                        }
                        if (child instanceof THREE.Mesh && child.userData['layer'] === 'chakra') {
                            const timeShift = Number(child.userData['id']?.charCodeAt(7) || 0);
                            const auraPulse = 0.5 + Math.sin(time * 3 + timeShift) * 0.4;
                            child.material.opacity = auraPulse;
                        }
                    });
                }

                // 7. Whole-Body Fluid Dynamics 4-Channel Streamlines Animation
                if (this.wholeBodyFluidDynamicsGroup && this.wholeBodyFluidDynamicsGroup.visible) {
                    this.updateFluidDynamicsAnimation(time);
                }

                // 7b. Whole-Body Nutrigenomics 5-Circuit Epigenetic Animation
                if (this.wholeBodyNutrigenomicsGroup && this.wholeBodyNutrigenomicsGroup.visible) {
                    this.updateNutrigenomicsAnimation(time);
                }

                // 8. Arboreal Tree & Automotive Chassis Model Animation Cycles
                if (this.arborealTreeGroup && this.arborealTreeGroup.visible) {
                    this.arborealTreeGroup.position.y = Math.sin(time * 1.5) * 0.02;
                    this.arborealTreeGroup.children.forEach(child => {
                        if (child.userData['isSapCore'] && child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                            child.material.emissiveIntensity = 0.5 + Math.sin(time * 6) * 0.4;
                        }
                        if (child.userData['isLeafNode'] && child instanceof THREE.Mesh) {
                            child.rotation.y += 0.01;
                        }
                    });
                }

                if (this.automotiveChassisGroup && this.automotiveChassisGroup.visible) {
                    this.automotiveChassisGroup.position.y = Math.sin(time * 1.5) * 0.02;
                    this.automotiveChassisGroup.children.forEach(child => {
                        if (child.userData['isEngineBlock'] && child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                            const engineRpmPulse = 1 + Math.sin(time * 12) * 0.04;
                            child.scale.set(engineRpmPulse, engineRpmPulse, engineRpmPulse);
                            child.material.emissiveIntensity = 0.3 + Math.sin(time * 12) * 0.2;
                        }
                    });
                }

                // 8. 3D Spatial Lesion Beacon Pulsing & Billboard Ring Animation
                if (this.lesionPinGroup && this.lesionPinGroup.children.length > 0) {
                    this.lesionPinGroup.children.forEach(group => {
                        const phase = group.userData['phase'] || 0;
                        const pulse = Math.sin(time * 3.5 + phase);
                        const haloCycle = (time * 1.5 + phase) % 1.0;

                        group.children.forEach(child => {
                            if (child.userData['isBeaconCore'] && child instanceof THREE.Mesh) {
                                const s = 1.0 + pulse * 0.18;
                                child.scale.set(s, s, s);
                                if (child.material instanceof THREE.MeshStandardMaterial) {
                                    child.material.emissiveIntensity = 0.8 + pulse * 0.4;
                                }
                            } else if (child.userData['isBeaconRing'] && child instanceof THREE.Mesh) {
                                const ringScale = 1.0 + haloCycle * 1.6;
                                child.scale.set(ringScale, ringScale, ringScale);
                                if (child.material instanceof THREE.MeshBasicMaterial) {
                                    child.material.opacity = Math.max(0, 0.75 * (1.0 - haloCycle));
                                }
                                if (this.camera) {
                                    child.quaternion.copy(this.camera.quaternion);
                                }
                            } else if (child.userData['isBeaconRay'] && child instanceof THREE.Mesh) {
                                if (child.material instanceof THREE.MeshBasicMaterial) {
                                    child.material.opacity = 0.4 + pulse * 0.3;
                                }
                            }
                        });
                    });
                }

                // 9. Adaptive Depth-Fog Lensing Transitions
                if (this.scene && this.scene.fog instanceof THREE.FogExp2) {
                    const isCellular = this.state.bodyViewerMode() === 'cellular';
                    const targetDensity = isCellular ? 0.038 : 0.008;
                    const targetColorHex = isCellular ? 0x04131f : 0x09090b;

                    this.scene.fog.density += (targetDensity - this.scene.fog.density) * 0.05;
                    this.scene.fog.color.lerp(new THREE.Color(targetColorHex), 0.05);
                }

                // 10. Ambient Aura / Bloom entrainment
                if (this.bloomPass) {
                    if (avsActive) {
                        const pacingFrequency = (this.state.avsBreathingRate() / 60) * 2 * Math.PI;
                        this.bloomPass.strength = 0.4 + Math.sin(time * pacingFrequency) * 0.15;
                    } else {
                        const mode = this.anatomyViewMode();
                        this.bloomPass.strength = (mode === 'organs' || mode === 'molecular') ? 0.3 : 0.15;
                    }
                }
            }

            // High-speed interpolation for Patient 3D Slide-to-Right Transition
            if (this.isSlidingPatient) {
                if (this.mannequinGroup) {
                    this.mannequinGroup.position.x += (0 - this.mannequinGroup.position.x) * 0.22;
                    if (Math.abs(this.mannequinGroup.position.x) < 0.01) {
                        this.mannequinGroup.position.x = 0;
                        this.isSlidingPatient = false;
                    }
                }
                if (this.customModelGroup) {
                    this.customModelGroup.position.x += (0 - this.customModelGroup.position.x) * 0.22;
                }
            }

            // Sync external rotation or 360 Auto-Spinning Sentinel Orbit (Frozen automatically during STAT Safety Shield)
            if (this.isAutoSpinning() && !this.spatialPolicy()?.freezeAutoSpin) {
                if (this.mannequinGroup) this.mannequinGroup.rotation.y += 0.008;
                if (this.customModelGroup) this.customModelGroup.rotation.y += 0.008;
            } else {
                if (this.mannequinGroup) {
                    this.mannequinGroup.rotation.y = this.rotation();
                }
                if (this.customModelGroup) {
                    this.customModelGroup.rotation.y = this.rotation();
                }
            }

            if (this.composer && !this.suppressHeavyBloom()) {
                this.composer.render();
            } else if (this.renderer && this.scene && this.camera) {
                this.renderer.render(this.scene, this.camera);
            }
        };
        animate();
    };

    if (this.ngZone) {
        this.ngZone.runOutsideAngular(runLoop);
    } else {
        runLoop();
    }
}
}
