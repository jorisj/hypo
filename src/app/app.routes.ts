import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/mortgage-calculator/mortgage-calculator.component').then((m) => m.MortgageCalculatorComponent),
  },
  {
    path: 'yearly-interest',
    loadComponent: () =>
      import('./features/yearly-interest/yearly-interest.component').then((m) => m.YearlyInterestComponent),
  },
  { path: '**', redirectTo: '' },
];
