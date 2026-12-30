import '@angular/compiler';
import { vi } from 'vitest';
import { Injector, runInInjectionContext, PLATFORM_ID, signal, ɵChangeDetectionScheduler as ChangeDetectionScheduler } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { SecureSplashComponent } from './secure-splash.component';
import { SessionStateService } from '../services/session-state.service';
import { CircadianSleepinessService } from '../services/circadian-sleepiness.service';
import { FirestoreSyncService } from '../services/firestore-sync.service';
import { GamificationService } from '../services/gamification.service';
import { ThemeService } from '../services/theme.service';
import { PatientStateService } from '../services/patient-state.service';
import { PetAuditoryService } from '../services/pet-auditory.service';
import { EnvironmentalTelemetryService } from '../services/environmental-telemetry.service';
import { SecureStorageService } from '../services/secure-storage.service';
import { AuthSsoService } from '../services/auth-sso.service';
import { AuthService } from '../services/auth.service';
import { PatientManagementService } from '../services/patient-management.service';
import { WacomCryptoInkService } from '../services/wacom-crypto-ink.service';
import { MonroePersianTranceService, HEMISPHERIC_PRESETS } from '../services/monroe-persian-trance.service';
import { MissionSymphonyEngineService } from '../services/mission-symphony-engine.service';
import { LifeJourneyNavigatorService } from '../services/life-journey-navigator.service';
import { AvsEngineService } from '../services/avs-engine.service';
import { BleWearablesService } from '../services/hardware/ble-wearables.service';
import { VibroacousticHapticService } from '../services/hardware/vibroacoustic-haptic.service';
import { BionicReadingService } from '../services/bionic-reading.service';
import { deriveClinicianPinHash, verifyClinicianPin } from '../utils/security-helper';

describe('SecureSplashComponent Sensory Suite', () => {
  afterEach(() => {
    try { sessionStorage.removeItem('pg_splash_lockout_v1'); } catch {}
    try { localStorage.removeItem('pg_splash_lockout_v1'); } catch {}
  });

  const createComponent = () => {
    const mockSanitizer = { bypassSecurityTrustHtml: (val: string) => val };
    const mockAuth = { currentUser: signal(null), isAuthenticated: signal(false) };
    const mockPatientMgmt = { activePatient: signal(null) };
    const mockSyncService = {
      isAuthLoading: signal(false),
      currentUser: signal<string | null>(null),
      currentUserEmail: signal<string | null>(''),
      logout: vi.fn(async () => {}),
      isEmailRegistered: () => true,
      getRegisteredClinicians: () => []
    };
    const mockKssService = { currentScore: signal(3), kssTheme: signal('kss-3'), setScore: () => {} };
    const mockPatientState = {
      activeSymptoms: signal([]),
      vitals: signal({}),
      isAvsSessionActive: signal(false),
      avsBrainwaveFrequencyHz: signal(6),
      avsBrainwaveFrequency: signal('theta')
    };
    const mockGame = { currentPoints: signal(100), currentStreak: signal(3) };
    const mockAuthSso = {
      isAuthenticating: signal(false),
      user: signal<any>(null),
      signOut: vi.fn(async () => {}),
      launchGoogleSso: () => {},
      launchSmartFhirSso: () => {}
    };
    const mockWacomInk = {
      isInitialized: signal(true),
      strokeHistory: signal([]),
      validateBiologicalHumanKinematics: () => ({ isHuman: true }),
      resetCanvas: () => {}
    };
    const mockSecureStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    const mockScheduler = { notify: () => {}, runningTick: false };
    const mockThemeService = {
      currentTheme: signal('dark'),
      reduceMotion: signal(false),
      setReduceMotion: () => {},
      isHighContrast: signal(false),
      seagullPersona: signal('classic')
    };

    const mockAvsEngine = {
      sessionConfig: signal({ carrierFreqHz: 528, binauralBeatHz: 6, isIsochronicPulseEnabled: false }),
      applySolfeggioTone: (hz: number | string) => {
        mockAvsEngine.sessionConfig.update(c => ({ ...c, carrierFreqHz: typeof hz === 'number' ? hz : 528 }));
      },
      applyBrainwavePreset: () => {},
      toggleSession: () => true,
      isPlaying: signal(false)
    };

    const injector = Injector.create({
      providers: [
        { provide: ChangeDetectionScheduler, useValue: mockScheduler },
        { provide: DomSanitizer, useValue: mockSanitizer },
        { provide: AuthService, useValue: mockAuth },
        { provide: PatientManagementService, useValue: mockPatientMgmt },
        { provide: SessionStateService, useClass: SessionStateService },
        { provide: CircadianSleepinessService, useValue: mockKssService },
        { provide: FirestoreSyncService, useValue: mockSyncService },
        { provide: GamificationService, useValue: mockGame },
        { provide: ThemeService, useValue: mockThemeService },
        { provide: PatientStateService, useValue: mockPatientState },
        { provide: PetAuditoryService, useClass: PetAuditoryService },
        { provide: EnvironmentalTelemetryService, useClass: EnvironmentalTelemetryService },
        { provide: SecureStorageService, useValue: mockSecureStorage },
        { provide: AuthSsoService, useValue: mockAuthSso },
        { provide: WacomCryptoInkService, useValue: mockWacomInk },
        { provide: MonroePersianTranceService, useClass: MonroePersianTranceService },
        { provide: MissionSymphonyEngineService, useClass: MissionSymphonyEngineService },
        { provide: LifeJourneyNavigatorService, useClass: LifeJourneyNavigatorService },
        { provide: AvsEngineService, useValue: mockAvsEngine },
        {
          provide: BleWearablesService,
          useValue: {
            isConnected: signal(false),
            heartRate: signal(72),
            autonomicCoherenceScore: signal(85),
            cardiacResonanceHz: signal(0.10),
            recommendedEntrainmentHz: signal({ beatFreqHz: 7.83, carrierFreqHz: 432, stateLabel: 'Coherence' })
          }
        },
        {
          provide: VibroacousticHapticService,
          useValue: {
            isHapticsActive: signal(false),
            isGamepadConnected: signal(false),
            isMobileVibrationSupported: signal(true),
            hapticIntensity: signal(0.75),
            toggleHaptics: () => true
          }
        },
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: BionicReadingService, useValue: { isBionicReadingEnabled: signal(false), toggleBionicReading: vi.fn() } }
      ]
    });
    const comp = runInInjectionContext(injector, () => new SecureSplashComponent());
    comp.session.lock();
    return comp;
  };

  it('1. Initializes with available Hemispherical Sync Presets and Theme controls', () => {
    const component = createComponent();
    expect(component.hemisphericPresets).toBeDefined();
    expect(component.hemisphericPresets.length).toBeGreaterThanOrEqual(17);
    expect(component.missionThemes).toBeDefined();
    expect(component.journeyProfiles).toBeDefined();
  });

  it('2. Exposes Monroe, Indigenous, Persian, and Animal presets across all categories', () => {
    const component = createComponent();
    const categories = new Set(component.hemisphericPresets.map(p => p.category));
    expect(categories.has('monroe')).toBe(true);
    expect(categories.has('indigenous')).toBe(true);
    expect(categories.has('persian')).toBe(true);
    expect(categories.has('animal')).toBe(true);
  });

  it('3. Exposes Sacred Solfeggio Scale & AVS Studio Entrainment controls', () => {
    const component = createComponent();
    expect(component.solfeggioCatalog).toBeDefined();
    expect(component.solfeggioCatalog.length).toBe(10);
    expect(component.brainwavePresets).toBeDefined();
    expect(component.brainwavePresets.length).toBe(6);

    expect(component.avsEngine).toBeDefined();
    component.avsEngine?.applySolfeggioTone(528);
    expect(component.avsEngine?.sessionConfig().carrierFreqHz).toBe(528);
  });

  it('4. Exposes Wearable BLE integration for closed-loop biofeedback locking', () => {
    const component = createComponent();
    expect(component.bleWearables).toBeDefined();
    expect(component.bleWearables?.heartRate()).toBe(72);
    expect(component.bleWearables?.autonomicCoherenceScore()).toBe(85);
  });

  it('5. Exposes Vibroacoustic Somatosensory Haptics integration', () => {
    const component = createComponent();
    expect(component.haptics).toBeDefined();
    expect(component.haptics?.isHapticsActive()).toBe(false);
    expect(component.haptics?.isMobileVibrationSupported()).toBe(true);
  });

  it('6. Exposes Sloan 5:1 Bedside Thermal Print and Clinical Roles with native symbols', () => {
    const component = createComponent();
    expect(component.selectedIamRole).toBe('roles/aiplatform.user');
    expect(typeof component.printQuickBedsideLabel).toBe('function');
    // Calling printQuickBedsideLabel should execute safely without exceptions
    expect(() => component.printQuickBedsideLabel()).not.toThrow();
  });

  it('7. Strictly gates unauthenticated visitors to synthetic Demo Mode sandbox (HIPAA Safe Harbor)', () => {
    const component = createComponent();
    let demoEmitted = false;
    component.loadDemo.subscribe(() => {
      demoEmitted = true;
    });

    component.enterDemoSandbox();
    expect(demoEmitted).toBe(true);
    expect(component.session.isLocked()).toBe(false);
  });

  it('8. Enforces NIST SP 800-63B progressive lockout after 3 failed access code attempts', () => {
    const component = createComponent();
    expect(component.failedAttempts()).toBe(0);
    expect(component.isLockedOut()).toBe(false);

    // Attempt 1: wrong PIN
    component.pin = '0000';
    component.verifyPin();
    expect(component.failedAttempts()).toBe(1);
    expect(component.isLockedOut()).toBe(false);

    // Attempt 2: wrong PIN
    component.pin = '0001';
    component.verifyPin();
    expect(component.failedAttempts()).toBe(2);
    expect(component.isLockedOut()).toBe(false);

    // Attempt 3: wrong PIN -> triggers lockout
    component.pin = '0002';
    component.verifyPin();
    expect(component.failedAttempts()).toBe(3);
    expect(component.isLockedOut()).toBe(true);
    expect(component.lockoutSecondsRemaining()).toBe(30);

    // Subsequent attempt while locked out is blocked
    component.pin = '1234';
    component.verifyPin();
    expect(component.isLockedOut()).toBe(true);

    // Clean up timer
    component.ngOnDestroy();
  });

  it('9. Rejects trivial single-stroke gesture scratches that do not meet biometric entropy thresholds', () => {
    vi.useFakeTimers();
    try {
      const component = createComponent();
      // Simulate a single localized dot
      component.strokes = [[{ x: 10, y: 10, pressure: 0.5 }]];
      component.verifyGesture();

      vi.advanceTimersByTime(500);

      expect(component.failedAttempts()).toBe(1);
      expect(component.session.isLocked()).toBe(true);

      component.ngOnDestroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('10. Enforces 2-step formal STAT emergency override attestation under HIPAA § 164.512', () => {
    const component = createComponent();
    let emergencyEmitted = false;
    component.emergencyBypass.subscribe(() => {
      emergencyEmitted = true;
    });

    // Attempt confirm without attestation or badge ID -> blocked
    component.confirmStatEmergencyOverride();
    expect(emergencyEmitted).toBe(false);
    expect(component.session.isLocked()).toBe(true);

    // Provide badge ID and check attestation
    component.emergencyClinicianId.set('NPI-1982736450');
    component.emergencyAttestationAccepted.set(true);

    component.confirmStatEmergencyOverride();
    expect(emergencyEmitted).toBe(true);
    expect(component.session.isLocked()).toBe(false);
  });

  it('11. Unlocks session and emits openTriageRoster when enterTriageCommand is invoked', () => {
    const component = createComponent();
    let triageEmitted = false;
    component.openTriageRoster.subscribe(() => {
      triageEmitted = true;
    });

    component.enterTriageCommand();
    expect(triageEmitted).toBe(true);
    expect(component.session.isLocked()).toBe(false);
    expect(component.session.isOnboardingComplete()).toBe(true);
  });

  it('12. Permits Lay Bystander / Good Samaritan emergency override without clinician badge', () => {
    const component = createComponent();
    let emergencyEmitted = false;
    component.emergencyBypass.subscribe(() => {
      emergencyEmitted = true;
    });

    component.setEmergencyResponderType('BYSTANDER');
    expect(component.emergencyResponderType()).toBe('BYSTANDER');
    expect(component.emergencyBystanderToken().startsWith('SAMARITAN-')).toBe(true);

    // Without attestation, blocked
    component.confirmStatEmergencyOverride();
    expect(emergencyEmitted).toBe(false);
    expect(component.session.isLocked()).toBe(true);

    // With attestation, passes without requiring clinician badge
    component.emergencyAttestationAccepted.set(true);
    component.confirmStatEmergencyOverride();
    expect(emergencyEmitted).toBe(true);
    expect(component.session.isLocked()).toBe(false);
  });

  it('13. Verifies clinician PINs via salted SHA-256 digests with zero plaintext console logging', () => {
    const logSpy = vi.spyOn(console, 'log');
    try {
      const salt = 'test-salt-99';
      const pinHash = deriveClinicianPinHash('4829', salt);
      expect(pinHash).toMatch(/^pg-sha256-v1\$[a-f0-9]{64}$/);
      expect(pinHash).not.toContain('4829');
      expect(verifyClinicianPin('4829', { pinSalt: salt, pinHash })).toBe(true);
      expect(verifyClinicianPin('0000', { pinSalt: salt, pinHash })).toBe(false);

      const component = createComponent();
      component.onPinChange('482');
      component.pin = '4829';
      component.verifyPin();
      const loggedText = logSpy.mock.calls.flat().join(' ');
      expect(loggedText).not.toContain('4829');
      expect(loggedText).not.toContain('482');
      component.ngOnDestroy();
    } finally {
      logSpy.mockRestore();
      try { sessionStorage.removeItem('pg_splash_lockout_v1'); } catch {}
      try { localStorage.removeItem('pg_splash_lockout_v1'); } catch {}
    }
  });

  it('14. Persists NIST SP 800-63B lockout across component reloads and revokes authenticated user on Demo sandbox switch', () => {
    try {
      const first = createComponent();
      first.pin = '0000'; first.verifyPin();
      first.pin = '0001'; first.verifyPin();
      first.pin = '0002'; first.verifyPin();
      expect(first.isLockedOut()).toBe(true);
      first.ngOnDestroy();

      // Simulate page reload creating a fresh component instance
      const reloaded = createComponent();
      reloaded.restoreLockoutStateFromStorage();
      expect(reloaded.isLockedOut()).toBe(true);
      expect(reloaded.lockoutSecondsRemaining()).toBeGreaterThan(0);
      reloaded.ngOnDestroy();

      // Clear lockout, simulate unauthenticated Demo entry — must NOT call authSso.signOut() (avoids Clear-Site-Data IDB wipe)
      try { sessionStorage.removeItem('pg_splash_lockout_v1'); } catch {}
      try { localStorage.removeItem('pg_splash_lockout_v1'); } catch {}
      try { sessionStorage.removeItem('pocketgull_auth_session_v1'); } catch {}
      try { localStorage.removeItem('pocketgull_auth_session_v1'); } catch {}
      const guestDemo = createComponent();
      guestDemo.enterDemoSandbox();
      expect((guestDemo.authSso as any).signOut).not.toHaveBeenCalled();
      guestDemo.ngOnDestroy();

      // Simulate authenticated clinician whose session locked, then switch to Demo
      const lockedClinician = createComponent();
      lockedClinician.syncService.currentUser.set('uid-clinician-1');
      (lockedClinician.authSso as any).user.set({ uid: 'sso-clinician-1' });
      lockedClinician.enterDemoSandbox();
      expect(lockedClinician.syncService.currentUser()).toBeNull();
      expect((lockedClinician.authSso as any).signOut).toHaveBeenCalledTimes(1);
      expect(lockedClinician.isAuthorized()).toBe(false);
      lockedClinician.ngOnDestroy();
    } finally {
      try { sessionStorage.removeItem('pg_splash_lockout_v1'); } catch {}
      try { localStorage.removeItem('pg_splash_lockout_v1'); } catch {}
    }
  });
});
