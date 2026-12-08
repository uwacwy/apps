import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
  Signal,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

import { UrlsApiClient } from '../../services/urls-api-client';

Chart.register([
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
]);

/** Daily clicks and scans as a themed stacked bar chart plus a table. */
@Component({
  selector: 'app-link-stats',
  styles: `
    .chart {
      height: 18rem;
      position: relative;
    }
    .bars-scroll {
      overflow-x: auto;
    }
    .bars {
      border-collapse: collapse;
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
      width: 100%;
    }
    .bars th,
    .bars td {
      border-bottom: 1px solid var(--color-border);
      padding: var(--space-1) var(--space-2);
      text-align: end;
    }
    .bars th[scope='row'] {
      text-align: start;
      white-space: nowrap;
    }
    .visually-hidden {
      clip-path: inset(50%);
      height: 1px;
      overflow: hidden;
      position: absolute;
      width: 1px;
    }
  `,
  template: `
    <section aria-labelledby="stats-h" class="stack">
      <h2 id="stats-h">Visits, last {{ days() }} days</h2>
      <div class="chart">
        <canvas
          #chart
          aria-label="Stacked bar chart of daily link clicks and QR scans. The same data is in the table below."
          role="img"
        ></canvas>
      </div>
      @if (stats.hasValue()) {
        <p>
          {{ stats.value().totals.link }} link clicks,
          {{ stats.value().totals.qr }} QR scans. Visitor details
          are never recorded.
        </p>
        <div class="bars-scroll">
          <table class="bars">
            <caption class="visually-hidden">
              Daily visits, oldest first
            </caption>
            <thead>
              <tr>
                <td></td>
                @for (d of daily(); track d.day) {
                  <th scope="col">{{ d.day.slice(5) }}</th>
                }
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Clicks</th>
                @for (d of daily(); track d.day) {
                  <td>{{ d.link }}</td>
                }
              </tr>
              <tr>
                <th scope="row">Scans</th>
                @for (d of daily(); track d.day) {
                  <td>{{ d.qr }}</td>
                }
              </tr>
            </tbody>
          </table>
        </div>
      } @else if (stats.error()) {
        <p role="alert">We couldn't load the statistics.</p>
      }
    </section>
  `,
})
export class LinkStats {
  /** ISO timestamp; days before it are left out of the table. */
  readonly createdAt = input.required<string>();
  readonly days = input(30);
  readonly linkId = input.required<number>();

  protected readonly stats = rxResource({
    params: () => ({ days: this.days(), id: this.linkId() }),
    stream: ({ params }) =>
      this.#api.getStats(params.id, params.days),
  });

  /** Oldest first, and nothing from before the link existed. */
  protected readonly daily = computed(() => {
    if (!this.stats.hasValue()) {
      return [];
    }
    const created = this.createdAt().slice(0, 10);
    return this.stats
      .value()
      .daily.filter((d) => d.day >= created);
  });

  readonly #api = inject(UrlsApiClient);

  // Re-read theme tokens when the OS scheme flips.
  readonly #darkMode = mediaQuery(
    '(prefers-color-scheme: dark)',
  );

  readonly #document = inject(DOCUMENT);

  readonly #reducedMotion = mediaQuery(
    '(prefers-reduced-motion: reduce)',
  );

  private readonly canvas =
    viewChild<ElementRef<HTMLCanvasElement>>('chart');

  constructor() {
    effect((onCleanup) => {
      const el = this.canvas()?.nativeElement;
      const win = this.#document.defaultView;
      this.#darkMode();
      const animate = !this.#reducedMotion();

      if (!win || !el || !this.stats.hasValue()) {
        return;
      }
      const daily = this.daily();

      const s = win.getComputedStyle(el);
      const token = (name: string) =>
        s.getPropertyValue(name).trim();

      const theme = {
        border: token('--color-border'),
        clicks: token('--color-link'),
        family: token('--font-body'),
        scans: token('--color-danger'),
        surface: token('--color-surface'),
        text: token('--color-text'),
        textMuted: token('--color-text-muted'),
      };
      const font = { family: theme.family, size: 13 };

      const chart = new Chart(el, {
        data: {
          datasets: [
            {
              backgroundColor: theme.clicks,
              data: daily.map((day) => day.link),
              label: 'Clicks',
            },
            {
              backgroundColor: theme.scans,
              data: daily.map((day) => day.qr),
              label: 'Scans',
            },
          ].map((dataset) => ({
            ...dataset,
            // A surface-colored edge separates the stacked segments.
            borderColor: theme.surface,
            borderSkipped: false,
            borderWidth: { top: 1 },
            hoverBackgroundColor: dataset.backgroundColor,
            maxBarThickness: 32,
          })),
          labels: daily.map((day) => day.day),
        },
        options: {
          animation: animate ? undefined : false,
          color: theme.text,
          font,
          interaction: { intersect: false, mode: 'index' },
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: {
                boxHeight: 12,
                boxWidth: 12,
                color: theme.text,
                font,
              },
              position: 'bottom',
            },
            tooltip: {
              backgroundColor: theme.surface,
              bodyColor: theme.text,
              bodyFont: font,
              borderColor: theme.border,
              borderWidth: 1,
              boxPadding: 4,
              callbacks: {
                footer: (items) =>
                  `Total: ${items.reduce((sum, item) => sum + (item.parsed.y ?? 0), 0)}`,
              },
              footerColor: theme.text,
              footerFont: { ...font, weight: 'bold' },
              padding: 10,
              titleColor: theme.text,
              titleFont: { ...font, weight: 'bold' },
              usePointStyle: true,
            },
          },
          responsive: true,
          scales: {
            x: {
              border: { color: theme.border },
              grid: { display: false },
              stacked: true,
              ticks: {
                autoSkipPadding: 12,
                color: theme.textMuted,
                font,
                maxRotation: 0,
              },
            },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: withAlpha(theme.border, 0.25) },
              stacked: true,
              suggestedMax: 5,
              ticks: {
                color: theme.textMuted,
                font,
                precision: 0,
              },
            },
          },
        },
        type: 'bar',
      });

      onCleanup(() => chart.destroy());
    });
  }
}

/** Tracks a media query as a signal for the lifetime of the injector. */
function mediaQuery(query: string): Signal<boolean> {
  const win = inject(DOCUMENT).defaultView;
  const list = win?.matchMedia?.(query);
  const matches = signal(list?.matches ?? false);
  if (list) {
    const onChange = (event: MediaQueryListEvent) =>
      matches.set(event.matches);
    list.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() =>
      list.removeEventListener('change', onChange),
    );
  }
  return matches.asReadonly();
}

/** Adds alpha to `#rrggbb` tokens; other color syntaxes pass through. */
function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) {
    return color;
  }
  const hex = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');
  return `${color}${hex}`;
}
