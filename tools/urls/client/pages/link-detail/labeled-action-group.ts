import { Component, computed, input } from '@angular/core';

export type AsyncAction = (cts: {
  reset: () => void;
  setLabel: SetLabelFnAsync;
  statuses: StatusesFn;
  tap: TapFn;
  waitAtLeast: WaitAtLeastFn;
}) => Awaited<void>;

type SetLabelFnAsync = (text: string) => Promise<void>;

type StatusesFn = <T>(
  fn: () => T,
  labels?: Record<'busy' | 'done', string>,
  duration?: number,
) => Promise<Awaited<T>>;

// <T>(fn: () => unknown): (value: T) => Promise<T>;
type TapFn = <T, Args extends unknown[]>(
  fn: (...args: Args) => unknown,
  ...args: Args
) => (value: T) => Promise<T>;

type WaitAtLeastFn = <T>(
  ms: number,
  fn: () => T,
) => Promise<Awaited<T>>;

const tap: TapFn =
  (fn, ...args) =>
  async <V>(value: V): Promise<V> => {
    await fn(...args);
    return value;
  };

@Component({
  selector: 'app-labeled-action-group',
  styles: [
    `
      :host {
        display: flex;
        gap: var(--space-2);
      }
      .group__actions {
      }
      .group__label {
        font-weight: 700;
      }
      .group__actions button {
        cursor: pointer;
      }
      /* non-start/non-end buttons should have border-radius zeroed */
      .group__actions button:not(:first-child):not(:last-child) {
        border-radius: 0;
        border-right: 0;
        border-left: 0;
      }
      .group__actions button:first-child {
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }
      .group__actions button:last-child {
        border-top-left-radius: 0;
        border-bottom-left-radius: 0;
      }
      .group__actions > button + button {
        border-left: 1px solid var(--color-primary) !important;
      }
    `,
  ],
  template: `
    @if (actions(); as actions) {
      <div class="group__label">{{ label() }}</div>
      <div class="group__actions">
        @for (entry of actionEntries(); track $index) {
          @let label = entry[0];
          @let fn = entry[1];
          <button
            #btn
            class="button button--small"
            [class.button--secondary]="$index > 0"
            (click)="run(btn, fn)"
          >
            {{ label }}
          </button>
        }
      </div>
    }
  `,
})
export class LabeledButtonGroup {
  readonly actions = input.required<Record<string, AsyncAction>>(
    {},
  );
  readonly actionEntries = computed(() =>
    Object.entries(this.actions()),
  );
  readonly busyLabel = input<string>('...');

  readonly doneDelay = input<number>(1000);
  readonly doneLabel = input<string>('Done');
  readonly label = input.required<string>();

  run(button: HTMLButtonElement, fn: AsyncAction) {
    const originalText = button.textContent;

    const setLabel = (text: string) =>
      new Promise<void>((resolve) => {
        button.textContent = text;
        resolve();
      });

    const reset = () => setLabel(originalText);

    const wait = (ms: number) =>
      new Promise((r) => setTimeout(r, ms));

    const waitAtLeast = <T>(ms: number, fn: () => T) =>
      Promise.all([fn(), wait(ms)]).then(([res]) => res);

    // On success, show the busy label for at least duration before showing done.
    const statuses: StatusesFn = (
      fn,
      labels,
      duration = 1000,
      resetDuration = duration * 5,
    ) => {
      const { busy, done } = Object.assign(
        { busy: 'Busy', done: 'Done' },
        labels,
      );
      return setLabel(busy)
        .then(() => waitAtLeast(duration, fn))
        .then(tap(setLabel, done))
        .then(tap(wait, resetDuration))
        .then(tap(reset));
    };

    return Promise.resolve()
      .then(() =>
        fn({ reset, setLabel, statuses, tap, waitAtLeast }),
      )
      .then(
        () =>
          new Promise((r) => setTimeout(r, this.doneDelay())),
      )
      .then(() => setLabel(originalText));
  }
}
