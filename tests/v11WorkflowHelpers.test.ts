import { describe, expect, it } from 'vitest';
import {
  buildTrendAxisSlots,
  buildWhatsAppReportMessage,
  clampVisitDiscount,
  DEFAULT_PATIENT_COLUMNS,
  toggleColumnVisibility,
} from '../src/lib/clinicalHelpers';

describe('v1.1 clinical workflow helpers', () => {
  it('computes continuous trend heights with 0% for zero counts', () => {
    const slots = buildTrendAxisSlots([
      { label: '09:00', registrations: 0, completed: 0 },
      { label: '10:00', registrations: 4, completed: 2 },
      { label: '11:00', registrations: 2, completed: 0 },
    ]);
    expect(slots[0].regHeightPct).toBe(0);
    expect(slots[0].compHeightPct).toBe(0);
    expect(slots[1].regHeightPct).toBe(100);
    expect(slots[1].compHeightPct).toBe(50);
    expect(slots[2].compHeightPct).toBe(0);
  });

  it('builds formatted WhatsApp message, clamps visit discount, and protects patient column toggles', () => {
    const msg = buildWhatsAppReportMessage(
      {
        title: 'Mrs.',
        fullName: 'Soniya',
        uid: '45001',
        invoiceNo: 'INV-1001',
      },
      'Krishna Path Lab',
    );
    expect(msg).toContain('Mrs. Soniya');
    expect(msg).toContain('45001');
    expect(msg).toContain('INV-1001');
    expect(msg).toContain('Krishna Path Lab');

    expect(clampVisitDiscount(600, 500, 50)).toBe(450);
    expect(clampVisitDiscount(-10, 500, 50)).toBe(0);

    let cols = { ...DEFAULT_PATIENT_COLUMNS };
    expect(cols.uid).toBe(true);
    cols = toggleColumnVisibility(cols, 'refBy');
    expect(cols.refBy).toBe(false);

    // Prevent hiding the very last visible column
    const onlyUid = {
      uid: true,
      name: false,
      ageGender: false,
      refBy: false,
      tests: false,
      status: false,
      due: false,
      date: false,
    };
    expect(toggleColumnVisibility(onlyUid, 'uid').uid).toBe(true);
  });
});
