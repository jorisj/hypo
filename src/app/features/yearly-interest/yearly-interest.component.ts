import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MortgageService } from '../../services/mortgage.service';
import { formValueFromQueryParams, toMortgageParams } from '../../services/mortgage-params';

@Component({
  selector: 'app-yearly-interest',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './yearly-interest.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearlyInterestComponent {
  private route = inject(ActivatedRoute);
  private mortgageService = inject(MortgageService);

  currentParams = toSignal(this.route.queryParams, { initialValue: {} });
  currentYear = new Date().getFullYear();

  private totals = computed(() => {
    const params = toMortgageParams(formValueFromQueryParams(this.currentParams()));
    return this.mortgageService.calculateYearlyTotals(this.mortgageService.generateSchedule(params));
  });

  yearly = computed(() => this.totals().yearly);
  totalInterest = computed(() => this.totals().totalInterest);
  totalPrincipal = computed(() => this.totals().totalPrincipal);
}
