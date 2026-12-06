import { describe, expect, it } from 'vitest';
import { formatCurrencyINR, getGreetingForHour, getRouteTitle } from '../src/lib/format';

describe('UI formatting and route helpers', () => {
  it('formats INR currency consistently', () => {
    expect(formatCurrencyINR(1250)).toBe('₹1,250.00');
    expect(formatCurrencyINR(0)).toBe('₹0.00');
  });

  it('computes time-of-day greeting', () => {
    expect(getGreetingForHour(9)).toBe('Good morning, Admin');
    expect(getGreetingForHour(14)).toBe('Good afternoon, Admin');
    expect(getGreetingForHour(20)).toBe('Good evening, Admin');
  });

  it('maps navigation routes to Reportify Pro titles', () => {
    expect(getRouteTitle('dashboard')).toBe('Dashboard');
    expect(getRouteTitle('registration')).toBe('New Registration');
    expect(getRouteTitle('patients')).toBe('Patients');
  });
});
