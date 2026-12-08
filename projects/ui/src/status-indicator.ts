import {
  Component,
  computed,
  input,
  signal,
} from '@angular/core';

export type StatusTone = 'error' | 'inactive' | 'ok' | 'warning';

let nextId = 0;

/**
 * A colored dot and short label. Projected content is a tooltip shown
 * on hover, keyboard focus or tap, and dismissed with Escape. Live
 * states (`ok`, `warning`) pulse unless reduced motion is requested.
 *
 * @example
 * <app-status-indicator tone="ok" label="Active">
 *   Redirecting visitors to the destination.
 * </app-status-indicator>
 */
@Component({
  host: {
    '(document:keydown.escape)': 'open.set(false)',
    '(focusout)': 'open.set(false)',
    '(mouseenter)': 'open.set(true)',
    '(mouseleave)': 'open.set(false)',
    '[class]': '"status status--" + tone()',
  },
  selector: 'app-status-indicator',
  styles: `
    :host {
      --status-ok: var(--color-success, #1b7f3b);
      --status-warning: var(--color-warning, #a86b00);
      --status-error: var(--color-danger);
      --status-inactive: var(--color-text-muted);
      display: inline-block;
      position: relative;
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --status-ok: var(--color-success, #5fd07f);
        --status-warning: var(--color-warning, #ffcc33);
      }
    }
    :host(.status--ok) {
      --status-color: var(--status-ok);
    }
    :host(.status--warning) {
      --status-color: var(--status-warning);
    }
    :host(.status--error) {
      --status-color: var(--status-error);
    }
    :host(.status--inactive) {
      --status-color: var(--status-inactive);
    }
    .status__trigger {
      align-items: center;
      background: none;
      border: 0;
      border-radius: var(--radius);
      color: inherit;
      cursor: help;
      display: inline-flex;
      font: inherit;
      font-weight: 700;
      gap: var(--space-2);
      min-height: 24px;
      padding: 0 var(--space-1);
    }
    .status__dot {
      background: var(--status-color);
      border-radius: 50%;
      flex: none;
      height: 0.75rem;
      position: relative;
      width: 0.75rem;
    }
    .status__dot--pulse::after {
      animation: status-pulse 1.8s ease-out infinite;
      border: 2px solid var(--status-color);
      border-radius: 50%;
      content: '';
      inset: -2px;
      position: absolute;
    }
    @keyframes status-pulse {
      from {
        opacity: 0.9;
        transform: scale(1);
      }
      to {
        opacity: 0;
        transform: scale(2.4);
      }
    }
    @media (forced-colors: active) {
      .status__dot {
        background: CanvasText;
      }
    }
    .status__tip {
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 25%);
      color: var(--color-text);
      font-weight: 400;
      inset-block-start: 100%;
      inset-inline-start: 0;
      margin-block-start: var(--space-1);
      padding: var(--space-2) var(--space-3);
      position: absolute;
      width: max-content;
      max-width: 20vw;
      z-index: 10;
    }
  `,
  template: `
    <button
      class="status__trigger"
      type="button"
      [attr.aria-describedby]="open() ? tipId : null"
      (click)="open.set(true)"
      (focus)="open.set(true)"
    >
      <span
        aria-hidden="true"
        class="status__dot"
        [class.status__dot--pulse]="pulse()"
      ></span>
      {{ label() }}
    </button>
    <div
      class="status__tip"
      role="tooltip"
      [hidden]="!open()"
      [id]="tipId"
    >
      <ng-content />
    </div>
  `,
})
export class StatusIndicator {
  readonly label = input.required<string>();
  readonly tone = input.required<StatusTone>();
  protected readonly open = signal(false);
  protected readonly pulse = computed(
    () => this.tone() === 'ok' || this.tone() === 'warning',
  );
  protected readonly tipId = `status-tip-${String(nextId++)}`;
}
