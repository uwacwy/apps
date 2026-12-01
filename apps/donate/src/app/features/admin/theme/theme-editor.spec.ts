import { TestBed } from '@angular/core/testing';
import { DEFAULT_THEME } from '@donate/shared/theme';

import { expectNoAxeViolations } from '../../../../testing/axe';
import { ThemeEditor } from './theme-editor';

const BASE = {
  ...DEFAULT_THEME,
  '--color-primary': '#492f24',
};

async function render(css: null | string = null) {
  const saved: (null | string)[] = [];
  const fixture = TestBed.createComponent(ThemeEditor);
  fixture.componentRef.setInput('base', BASE);
  fixture.componentRef.setInput('css', css);
  fixture.componentRef.setInput(
    'persist',
    (value: null | string) => {
      saved.push(value);
      return Promise.resolve();
    },
  );
  fixture.componentRef.setInput('resetMessage', 'Reset?');
  fixture.componentRef.setInput('siteName', 'United Way');
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const preview = root.querySelector<HTMLElement>(
    'app-theme-preview',
  );
  if (!preview) throw new Error('missing preview');
  return { fixture, preview, root, saved };
}

async function settle(fixture: {
  whenStable(): Promise<unknown>;
}): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

function submit(root: HTMLElement): void {
  root
    .querySelector<HTMLButtonElement>('form button[type=submit]')
    ?.click();
}

function type(root: HTMLElement, token: string, value: string) {
  const input = root.querySelector<HTMLInputElement>(
    `[id="theme${token}"]`,
  );
  if (!input) throw new Error(`missing ${token} input`);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('ThemeEditor', () => {
  it('previews stored colors over the inherited base', async () => {
    const { preview } = await render(
      ':root { --color-accent: #ffcc00; }',
    );
    expect(
      preview.style.getPropertyValue('--color-primary'),
    ).toBe('#492f24');
    expect(
      preview.style.getPropertyValue('--color-accent'),
    ).toBe('#ffcc00');
    expect(preview.textContent).toContain('United Way');
  });

  it('updates the preview live and ignores invalid colors', async () => {
    const { fixture, preview, root } = await render();
    type(root, '--color-primary', '#123456');
    await fixture.whenStable();
    expect(
      preview.style.getPropertyValue('--color-primary'),
    ).toBe('#123456');

    type(root, '--color-primary', 'url(x)');
    await fixture.whenStable();
    expect(
      preview.style.getPropertyValue('--color-primary'),
    ).toBe('#492f24');
  });

  it('keeps the sample out of the accessibility tree and tab order', async () => {
    const { preview } = await render();
    const sample = preview.querySelector('.page-wrap');
    expect(sample?.getAttribute('aria-hidden')).toBe('true');
    expect(sample?.hasAttribute('inert')).toBe(true);
    expect(
      sample?.querySelectorAll('a, button, input, [tabindex]'),
    ).toHaveLength(0);
    expect(
      preview.querySelector('figcaption')?.textContent.trim(),
    ).toBe('Preview');
  });

  it('saves only colors that differ from the base', async () => {
    const { fixture, root, saved } = await render();
    type(root, '--color-link', '#123456');
    submit(root);
    await settle(fixture);
    expect(saved).toEqual([
      ':root {\n  --color-link: #123456;\n}\n',
    ]);
    expect(root.textContent).toContain('Colors saved.');
  });

  it('blocks low-contrast colors with a focused summary', async () => {
    const { fixture, root, saved } = await render();
    type(root, '--color-text', '#ffffff');
    submit(root);
    await settle(fixture);
    const summary = root.querySelector('.error-summary');
    expect(summary?.textContent).toContain('enough contrast');
    expect(document.activeElement).toBe(summary);
    expect(saved).toEqual([]);
  });

  it('has exactly one labelled field per color token', async () => {
    const { root } = await render();
    for (const token of Object.keys(DEFAULT_THEME)) {
      const inputs = root.querySelectorAll(
        `[id="theme${token}"]`,
      );
      expect(inputs, token).toHaveLength(1);
      expect(
        root.querySelectorAll(`label[for="theme${token}"]`),
        token,
      ).toHaveLength(1);
    }
  });

  it('lays out button colors in a headed table', async () => {
    const { root } = await render();
    const table = root.querySelector('.button-table');
    const cols = Array.from(
      table?.querySelectorAll('th[scope=col]') ?? [],
      (th) => th.textContent.trim(),
    );
    const rows = Array.from(
      table?.querySelectorAll('th[scope=row]') ?? [],
      (th) => th.textContent.trim(),
    );
    expect(cols).toEqual(['Primary', 'Danger', 'Accent']);
    expect(rows).toEqual([
      'Background',
      'Text',
      'Background (hover)',
    ]);
    expect(
      table?.querySelector('#theme--color-accent-strong'),
    ).not.toBeNull();
  });

  it('darkens a color through its button group', async () => {
    const { fixture, preview, root } = await render();
    const field = root
      .querySelector('#theme--color-link')
      ?.closest('app-color-editor');
    field?.querySelector<HTMLButtonElement>('button')?.click();
    await fixture.whenStable();
    expect(preview.style.getPropertyValue('--color-link')).toBe(
      '#0033a4',
    );
  });

  it('has no axe violations', async () => {
    const { root } = await render();
    await expectNoAxeViolations(root);
  });
});
