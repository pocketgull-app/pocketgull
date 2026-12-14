import '@angular/compiler';
import { describe, it, expect, vi } from 'vitest';
import { createShiftRouter, WM_SLOT_MAX } from './shift.routes';
import type { Request, Response } from 'express';

function createMockReqRes(
  body: unknown = {},
  query: Record<string, string> = {},
  method = 'GET'
) {
  const req = {
    body,
    query,
    params: {},
    method
  } as unknown as Request;

  let statusCode = 200;
  let jsonPayload: any = null;
  const headers: Record<string, string> = {};

  const res = {
    status: vi.fn((code: number) => {
      statusCode = code;
      return res;
    }),
    setHeader: vi.fn((key: string, val: string) => {
      headers[key.toLowerCase()] = val;
      return res;
    }),
    json: vi.fn((payload: any) => {
      jsonPayload = payload;
      return res;
    }),
    getStatus: () => statusCode,
    getJson: () => jsonPayload,
    getHeader: (key: string) => headers[key.toLowerCase()]
  } as unknown as Response & {
    getStatus: () => number;
    getJson: () => any;
    getHeader: (k: string) => string | undefined;
  };

  return { req, res };
}

function getRouteHandler(router: any, path: string, method: 'get' | 'post') {
  const layer = router.stack.find(
    (l: any) => l.route?.path === path && l.route?.methods?.[method]
  );
  const stack = layer?.route?.stack ?? [];
  return stack[stack.length - 1]?.handle;
}

describe('Role-Adaptive Shift Readiness & Non-Punitive Handoff Routes', () => {
  const router = createShiftRouter();

  it('1. GET /readiness returns 4-slot adaptive UI contract per role and elevates PharmD LASA shield after high-risk MD shift', () => {
    const handler = getRouteHandler(router, '/readiness', 'get');
    expect(handler).toBeDefined();

    const { req, res } = createMockReqRes(
      {},
      { role: 'pharmacist', passScore: '3', outgoingDoctorStrain: 'high-risk' },
      'GET'
    );
    handler(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const payload = res.getJson();
    expect(payload.maxWorkingMemorySlots).toBe(WM_SLOT_MAX);
    expect(payload.adaptation.role).toBe('pharmacist');
    expect(payload.adaptation.crossRoleShieldActive).toBe(true);
    expect(payload.adaptation.flags.expandIsmpTallManAndDecimalGuard).toBe(true);
    expect(payload.adaptation.flags.highlightLateShiftOrdersForDoubleCheck).toBe(true);
    expect(payload.adaptation.activeSafeguards.length).toBe(4);
  });

  it('2. POST /handoff computes KSS delta, SHA-256 seal, and 4-role downstream safety adaptations', () => {
    const handler = getRouteHandler(router, '/handoff', 'post');
    expect(handler).toBeDefined();

    const { req, res } = createMockReqRes(
      {
        outgoingRole: 'physician',
        startKss: 2,
        endKss: 8,
        shiftHours: 12.5,
        highAcuityOrderCount: 6,
        pajamaMinutesAvoided: 135
      },
      {},
      'POST'
    );
    handler(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const envelope = res.getJson();
    expect(envelope.handoffId).toMatch(/^shf_[0-9a-f]{16}$/);
    expect(envelope.kssDelta).toBe(6);
    expect(envelope.outgoingStrainTier).toBe('high-risk');
    expect(envelope.sbarSlots.length).toBe(4);
    expect(envelope.downstreamAdaptations.nurse.flags.highContrastSloanMarMode).toBe(true);
    expect(envelope.downstreamAdaptations.nurse.flags.muteNonStatAdvisoryBanners).toBe(true);
    expect(envelope.downstreamAdaptations.pharmacist.flags.expandIsmpTallManAndDecimalGuard).toBe(true);
    expect(envelope.downstreamAdaptations.caregiver_ems.flags.showOnePagePlainLanguageCard).toBe(true);
    expect(envelope.nonPunitiveAttestation.hrSurveillanceProhibited).toBe(true);
    expect(res.getHeader('x-shift-handoff-sha256')).toHaveLength(64);
  });

  it('3. Quiet Workshop Non-Punitive & Zero-PHI Invariant rejects RVU/productivity surveillance or patient identifiers with HTTP 422', () => {
    const handler = getRouteHandler(router, '/handoff', 'post');
    const { req, res } = createMockReqRes(
      {
        outgoingRole: 'physician',
        startKss: 3,
        endKss: 7,
        rvuTarget: 65,
        leaderboardScore: 99,
        mrn: 'MRN-12345'
      },
      {},
      'POST'
    );
    handler(req, res);

    expect(res.status).toHaveBeenCalledWith(422);
    const errBody = res.getJson();
    expect(errBody.prohibitedPunitiveKeys).toContain('rvuTarget');
    expect(errBody.prohibitedPunitiveKeys).toContain('leaderboardScore');
    expect(errBody.prohibitedPhiKeys).toContain('mrn');
  });
});
