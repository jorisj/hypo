import { Params } from '@angular/router';
import { DEFAULT_MORTGAGE_PARAMS, MortgageParams, parseLocalDate, RepaymentType, toIsoDate } from './mortgage.service';

/** The mortgage settings as they live in the form and in the URL. */
export interface MortgageFormValue {
  amount: number;
  startDate: string; // YYYY-MM-DD
  months: number;
  rate: number;
  type: RepaymentType;
  extra: number;
}

function num(value: unknown, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback;
}

export function defaultFormValue(): MortgageFormValue {
  return {
    amount: DEFAULT_MORTGAGE_PARAMS.amount,
    startDate: toIsoDate(new Date()),
    months: DEFAULT_MORTGAGE_PARAMS.months,
    rate: DEFAULT_MORTGAGE_PARAMS.rate,
    type: DEFAULT_MORTGAGE_PARAMS.type,
    extra: DEFAULT_MORTGAGE_PARAMS.extraMonthly,
  };
}

export function formValueFromQueryParams(params: Params): MortgageFormValue {
  const d = defaultFormValue();
  return {
    amount: num(params['amount'], d.amount),
    startDate: typeof params['startDate'] === 'string' ? params['startDate'] : d.startDate,
    months: num(params['months'], d.months),
    rate: num(params['rate'], d.rate),
    type: params['type'] === 'linear' ? 'linear' : 'annuity',
    extra: num(params['extra'], d.extra),
  };
}

export function toMortgageParams(v: MortgageFormValue): MortgageParams {
  return {
    amount: Number(v.amount),
    startDate: parseLocalDate(v.startDate),
    months: Number(v.months),
    rate: Number(v.rate),
    type: v.type,
    extraMonthly: Number(v.extra) || 0,
  };
}
