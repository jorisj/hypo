import { TestBed } from '@angular/core/testing';
import { addMonths, MortgageService, parseLocalDate } from './mortgage.service';
import { formValueFromQueryParams } from './mortgage-params';

describe('MortgageService', () => {
  let service: MortgageService;
  const base = { amount: 300000, rate: 4, months: 360, startDate: new Date(2024, 0, 1) };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MortgageService);
  });

  it('calculates the annuity payment', () => {
    expect(service.calculateMonthlyPayment(300000, 4, 360)).toBeCloseTo(1432.25, 2);
    expect(service.calculateMonthlyPayment(120000, 0, 120)).toBe(1000);
  });

  it('generates a full annuity schedule that ends at zero', () => {
    const schedule = service.generateSchedule(base);
    expect(schedule.length).toBe(360);
    expect(schedule.at(-1)!.remainingDebt).toBe(0);
    const principal = schedule.reduce((s, p) => s + p.principal, 0);
    expect(principal).toBeCloseTo(300000, 2);
  });

  it('dates the first payment one month after the start', () => {
    const schedule = service.generateSchedule(base);
    expect(schedule[0].date).toEqual(new Date(2024, 1, 1));
    expect(schedule.at(-1)!.date).toEqual(new Date(2054, 0, 1));
  });

  it('does not drift when starting at the end of a month', () => {
    const schedule = service.generateSchedule({ ...base, months: 3, startDate: new Date(2024, 0, 31) });
    expect(schedule.map((p) => p.date)).toEqual([new Date(2024, 1, 29), new Date(2024, 2, 31), new Date(2024, 3, 30)]);
  });

  it('calculates a linear schedule with constant principal', () => {
    const schedule = service.generateSchedule({ ...base, type: 'linear' });
    expect(schedule.length).toBe(360);
    expect(schedule[0].principal).toBeCloseTo(833.33, 2);
    expect(schedule[0].interest).toBeCloseTo(1000, 2);
    expect(schedule.at(-1)!.remainingDebt).toBe(0);
    expect(schedule[0].payment).toBeGreaterThan(schedule[100].payment);
  });

  it('shortens the term and saves interest with extra repayments', () => {
    const plain = service.summarize(service.generateSchedule(base));
    const schedule = service.generateSchedule({ ...base, extraMonthly: 200 });
    const extra = service.summarize(schedule);
    expect(schedule.length).toBeLessThan(360);
    expect(schedule.at(-1)!.remainingDebt).toBe(0);
    expect(extra.totalInterest).toBeLessThan(plain.totalInterest);
    expect(schedule.reduce((s, p) => s + p.principal, 0)).toBeCloseTo(300000, 2);
  });

  it('determines current debt relative to a given date', () => {
    const schedule = service.generateSchedule(base);
    expect(service.getCurrentDebt(base, schedule, new Date(2024, 0, 15))).toBe(300000);
    expect(service.getCurrentDebt(base, schedule, new Date(2024, 1, 1))).toBeCloseTo(schedule[0].remainingDebt);
    expect(service.getCurrentDebt(base, schedule, new Date(2060, 0, 1))).toBe(0);
  });

  it('summarizes the schedule', () => {
    const schedule = service.generateSchedule(base);
    const s = service.summarize(schedule, new Date(2025, 0, 15));
    expect(s.paymentsMade).toBe(12); // Feb 2024 .. Jan 2025
    expect(s.remainingMonths).toBe(348);
    expect(s.nextPayment?.month).toBe(13);
    expect(s.interestThisYear).toBeCloseTo(
      schedule.filter((p) => p.date.getFullYear() === 2025).reduce((a, p) => a + p.interest, 0),
    );
  });

  it('totals interest and principal per year', () => {
    const { yearly, totalPrincipal } = service.calculateYearlyTotals(service.generateSchedule(base));
    expect(yearly[0].year).toBe(2024);
    expect(yearly.at(-1)!.year).toBe(2054);
    expect(totalPrincipal).toBeCloseTo(300000, 2);
  });
});

describe('date helpers', () => {
  it('parses ISO dates as local dates', () => {
    expect(parseLocalDate('2024-03-15')).toEqual(new Date(2024, 2, 15));
  });

  it('clamps the day when adding months', () => {
    expect(addMonths(new Date(2023, 0, 31), 1)).toEqual(new Date(2023, 1, 28));
  });
});

describe('formValueFromQueryParams', () => {
  it('falls back to defaults for missing or invalid values', () => {
    const v = formValueFromQueryParams({ amount: 'abc', rate: '3.5', type: 'linear' });
    expect(v.amount).toBe(300000);
    expect(v.rate).toBe(3.5);
    expect(v.type).toBe('linear');
    expect(v.extra).toBe(0);
  });
});
