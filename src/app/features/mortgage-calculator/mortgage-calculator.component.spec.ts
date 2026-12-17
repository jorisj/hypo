import { LOCALE_ID } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeNl from '@angular/common/locales/nl';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { MortgageCalculatorComponent } from './mortgage-calculator.component';

registerLocaleData(localeNl);

async function render(query: Record<string, string>) {
  await TestBed.configureTestingModule({
    imports: [MortgageCalculatorComponent],
    providers: [
      provideRouter([]),
      provideCharts(withDefaultRegisterables()),
      { provide: LOCALE_ID, useValue: 'nl-NL' },
      { provide: ActivatedRoute, useValue: { queryParams: of(query) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(MortgageCalculatorComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('MortgageCalculatorComponent', () => {
  it('renders the payment in Dutch format from URL params', async () => {
    const el = await render({ amount: '300000', rate: '4', months: '360', startDate: '2099-01-01' });
    const text = el.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('1.432,25');
    expect(text).toContain('300.000');
    expect(el.querySelectorAll('tbody tr').length).toBe(12);
    expect(text).not.toContain('bespaar je');
  });

  it('shows savings when an extra repayment is set', async () => {
    const el = await render({ amount: '300000', rate: '4', months: '360', startDate: '2099-01-01', extra: '200' });
    expect(el.textContent).toContain('bespaar je');
  });
});
