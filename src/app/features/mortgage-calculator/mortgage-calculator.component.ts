import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { MortgageService } from '../../services/mortgage.service';
import {
  defaultFormValue,
  formValueFromQueryParams,
  MortgageFormValue,
  toMortgageParams,
} from '../../services/mortgage-params';
import { CompactCurrencyPipe } from '../../pipes/compact-currency.pipe';

const isNarrow = () => typeof window !== 'undefined' && window.innerWidth < 640;

@Component({
  selector: 'app-mortgage-calculator',
  imports: [ReactiveFormsModule, CurrencyPipe, DatePipe, DecimalPipe, RouterLink, BaseChartDirective, CompactCurrencyPipe],
  templateUrl: './mortgage-calculator.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MortgageCalculatorComponent implements OnInit {
  private fb = inject(FormBuilder);
  private mortgageService = inject(MortgageService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form = this.fb.nonNullable.group({
    amount: [defaultFormValue().amount, [Validators.required, Validators.min(1)]],
    startDate: [defaultFormValue().startDate, Validators.required],
    months: [defaultFormValue().months, [Validators.required, Validators.min(1), Validators.max(1200)]],
    rate: [defaultFormValue().rate, [Validators.required, Validators.min(0), Validators.max(100)]],
    type: [defaultFormValue().type],
    extra: [defaultFormValue().extra, [Validators.min(0)]],
  });

  settingsCollapsed = signal(true);
  showFullSchedule = signal(false);

  private value = signal<MortgageFormValue>(defaultFormValue());
  private now = new Date();

  params = computed(() => toMortgageParams(this.value()));
  schedule = computed(() => this.mortgageService.generateSchedule(this.params()));
  hasExtra = computed(() => (this.params().extraMonthly ?? 0) > 0);

  /** Same mortgage without extra repayments, to show what they save. */
  private baseline = computed(() =>
    this.hasExtra() ? this.mortgageService.generateSchedule({ ...this.params(), extraMonthly: 0 }) : this.schedule(),
  );

  summary = computed(() => this.mortgageService.summarize(this.schedule(), this.now));
  currentDebt = computed(() => this.mortgageService.getCurrentDebt(this.params(), this.schedule(), this.now));

  savings = computed(() => {
    const base = this.mortgageService.summarize(this.baseline(), this.now);
    return {
      interest: base.totalInterest - this.summary().totalInterest,
      months: this.baseline().length - this.schedule().length,
    };
  });

  /** The payment due next (varies per month for linear mortgages). */
  monthlyPayment = computed(() => this.summary().nextPayment?.payment ?? 0);

  progressPercentage = computed(() => {
    const amount = this.params().amount;
    return amount > 0 ? ((amount - this.currentDebt()) / amount) * 100 : 0;
  });

  visibleRows = computed(() => (this.showFullSchedule() ? this.schedule() : this.schedule().slice(0, 12)));

  /** Month number of the next payment, to highlight it in the table. */
  nextMonth = computed(() => this.summary().nextPayment?.month ?? -1);

  lineChartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const schedule = this.schedule();
    const baseline = this.baseline();
    const current = this.summary().paymentsMade; // index of the last payment made + 1
    const isCurrent = (i: number) => i === current - 1;
    const datasets: ChartConfiguration<'line'>['data']['datasets'] = [
      {
        data: schedule.map((p) => p.remainingDebt),
        label: 'Restschuld',
        fill: true,
        tension: 0.3,
        borderColor: 'rgb(79, 70, 229)',
        backgroundColor: 'rgba(79, 70, 229, 0.1)',
        pointRadius: schedule.map((_, i) => (isCurrent(i) ? 6 : 0)),
        pointBackgroundColor: 'rgb(79, 70, 229)',
        pointHitRadius: 10,
      },
    ];
    if (this.hasExtra()) {
      datasets.push({
        data: baseline.map((p) => p.remainingDebt),
        label: 'Zonder extra aflossing',
        fill: false,
        tension: 0.3,
        borderColor: 'rgba(148, 163, 184, 0.8)',
        borderDash: [6, 4],
        pointRadius: 0,
        pointHitRadius: 10,
      });
    }
    // Labels follow the longest schedule so both lines fit
    const longest = baseline.length > schedule.length ? baseline : schedule;
    return { labels: longest.map((p) => p.date.getTime()), datasets };
  });

  lineChartOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          maxTicksLimit: 8,
          maxRotation: 0,
          color: '#94a3b8',
          callback(val) {
            const d = new Date(Number(this.getLabelForValue(val as number)));
            return d.toLocaleDateString('nl-NL', isNarrow() ? { month: '2-digit', year: '2-digit' } : { month: 'short', year: 'numeric' });
          },
        },
      },
      y: {
        beginAtZero: true,
        grid: { color: 'rgba(148, 163, 184, 0.2)' },
        ticks: {
          color: '#94a3b8',
          callback(val) {
            const value = val as number;
            if (isNarrow()) {
              if (value >= 1_000_000) return (value / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'm';
              if (value >= 1000) return (value / 1000).toFixed(0) + 'k';
            }
            return '€ ' + value.toLocaleString('nl-NL');
          },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) =>
            new Date(Number(items[0].label)).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }),
          label: (item) =>
            `${item.dataset.label}: ${(item.parsed.y ?? 0).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })}`,
        },
      },
    },
  };

  toggleSettings() {
    this.settingsCollapsed.update((v) => !v);
  }

  toggleScheduleView() {
    this.showFullSchedule.update((v) => !v);
  }

  ngOnInit() {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const value = formValueFromQueryParams(params);
      this.form.setValue(value, { emitEvent: false });
      this.apply();
    });

    this.form.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (this.apply()) this.updateUrl();
      });
  }

  /** Copies valid form values into the signal that drives all calculations. */
  private apply(): boolean {
    if (this.form.invalid) return false;
    this.value.set(this.form.getRawValue());
    return true;
  }

  private updateUrl() {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.form.getRawValue(),
      replaceUrl: true, // Don't clutter history with every keystroke
    });
  }
}
