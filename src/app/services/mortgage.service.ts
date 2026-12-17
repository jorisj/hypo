import { Injectable } from '@angular/core';

export type RepaymentType = 'annuity' | 'linear';

export interface MortgageParams {
  amount: number;
  rate: number; // Annual interest rate in percentage
  months: number;
  startDate: Date;
  type?: RepaymentType;
  extraMonthly?: number; // Extra monthly repayment on top of the regular payment
}

export interface MonthlyPayment {
  month: number;
  date: Date;
  payment: number;
  interest: number;
  principal: number; // Regular + extra repayment
  extra: number;
  remainingDebt: number;
}

export interface YearlyTotals {
  year: number;
  interest: number;
  principal: number;
}

export interface ScheduleSummary {
  totalInterest: number;
  totalPaid: number;
  endDate: Date | null;
  paymentsMade: number;
  remainingMonths: number;
  interestThisYear: number;
  nextPayment: MonthlyPayment | null;
}

export const DEFAULT_MORTGAGE_PARAMS = {
  amount: 300000,
  months: 360,
  rate: 4.0,
  type: 'annuity' as RepaymentType,
  extraMonthly: 0,
} as const;

/** Adds months to a date, clamping the day (e.g. Jan 31 + 1 month = Feb 28/29). */
export function addMonths(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/** Parses 'YYYY-MM-DD' as a local date (new Date('YYYY-MM-DD') would be UTC). */
export function parseLocalDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return new Date(NaN);
  return new Date(y, m - 1, d);
}

/** Formats a date as 'YYYY-MM-DD' in local time. */
export function toIsoDate(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

@Injectable({
  providedIn: 'root',
})
export class MortgageService {
  /**
   * Calculates the monthly annuity payment.
   * Formula: M = P * (r * (1 + r)^n) / ((1 + r)^n - 1)
   * where r is monthly interest rate (annual / 12 / 100)
   */
  calculateMonthlyPayment(amount: number, annualRate: number, months: number): number {
    if (amount <= 0 || months <= 0) return 0;
    if (annualRate === 0) return amount / months;

    const monthlyRate = annualRate / 100 / 12;
    const factor = Math.pow(1 + monthlyRate, months);
    return amount * ((monthlyRate * factor) / (factor - 1));
  }

  /**
   * Generates the amortization schedule. The first payment falls one month after the start date.
   * Extra repayments shorten the term; the regular payment stays the same.
   */
  generateSchedule(params: MortgageParams): MonthlyPayment[] {
    const { amount, rate, months, startDate } = params;
    const type = params.type ?? 'annuity';
    const extraMonthly = Math.max(0, params.extraMonthly ?? 0);
    if (amount <= 0 || months <= 0) return [];

    const monthlyRate = rate / 100 / 12;
    const annuity = this.calculateMonthlyPayment(amount, rate, months);
    const linearPrincipal = amount / months;

    let debt = amount;
    const schedule: MonthlyPayment[] = [];

    for (let i = 1; i <= months && debt > 0.005; i++) {
      const interest = debt * monthlyRate;
      let regular = type === 'linear' ? linearPrincipal : annuity - interest;
      let extra = extraMonthly;

      if (i === months || regular >= debt - 0.005) {
        // Last payment: settle whatever is left
        regular = debt;
        extra = 0;
      } else if (regular + extra > debt) {
        extra = debt - regular;
      }

      const principal = regular + extra;
      debt = Math.max(0, debt - principal);
      if (debt < 0.005) debt = 0;

      schedule.push({
        month: i,
        date: addMonths(startDate, i),
        payment: interest + principal,
        interest,
        principal,
        extra,
        remainingDebt: debt,
      });
    }

    return schedule;
  }

  /** Remaining debt after all payments up to and including `now`. */
  getCurrentDebt(params: MortgageParams, existingSchedule?: MonthlyPayment[], now = new Date()): number {
    const schedule = existingSchedule ?? this.generateSchedule(params);
    let debt = params.amount;
    for (const p of schedule) {
      if (p.date > now) break;
      debt = p.remainingDebt;
    }
    return debt;
  }

  /** Key figures for a schedule relative to `now`. */
  summarize(schedule: MonthlyPayment[], now = new Date()): ScheduleSummary {
    let totalInterest = 0;
    let totalPaid = 0;
    let paymentsMade = 0;
    let interestThisYear = 0;
    let nextPayment: MonthlyPayment | null = null;

    for (const p of schedule) {
      totalInterest += p.interest;
      totalPaid += p.payment;
      if (p.date <= now) paymentsMade++;
      else nextPayment ??= p;
      if (p.date.getFullYear() === now.getFullYear()) interestThisYear += p.interest;
    }

    return {
      totalInterest,
      totalPaid,
      endDate: schedule.length ? schedule[schedule.length - 1].date : null,
      paymentsMade,
      remainingMonths: schedule.length - paymentsMade,
      interestThisYear,
      nextPayment,
    };
  }

  /** Interest and repayment per calendar year. */
  calculateYearlyTotals(schedule: MonthlyPayment[]): { yearly: YearlyTotals[]; totalInterest: number; totalPrincipal: number } {
    const byYear = new Map<number, YearlyTotals>();
    let totalInterest = 0;
    let totalPrincipal = 0;

    for (const p of schedule) {
      const year = p.date.getFullYear();
      const row = byYear.get(year) ?? { year, interest: 0, principal: 0 };
      row.interest += p.interest;
      row.principal += p.principal;
      byYear.set(year, row);
      totalInterest += p.interest;
      totalPrincipal += p.principal;
    }

    const yearly = [...byYear.values()].sort((a, b) => a.year - b.year);
    return { yearly, totalInterest, totalPrincipal };
  }
}
