import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { expectNoAxeViolations } from '../../../../testing/axe';
import { ColorEditor } from './color-editor';

@Component({
  imports: [ColorEditor],
  template: `
    <app-color-editor
      defaultValue="#0044b5"
      inputId="theme--color-primary"
      label="Primary"
      [(value)]="value"
    />
  `,
})
class Host {
  readonly value = signal('#0044b5');
}

async function render(value: string) {
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.value.set(value);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const [darken, lighten] = Array.from(
    root.querySelectorAll<HTMLButtonElement>('button'),
  );
  if (!darken || !lighten) throw new Error('missing buttons');
  return { darken, fixture, lighten, root };
}

describe('ColorEditor', () => {
  it('darkens and lightens by #111111 and announces it', async () => {
    const { darken, fixture, lighten, root } =
      await render('#0044b5');
    darken.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('#0033a4');
    expect(
      root.querySelector('[aria-live]')?.textContent.trim(),
    ).toBe('Primary: #0033a4');

    // Red was clamped at 00, so two steps up land on 22.
    lighten.click();
    lighten.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('#2255c6');
    expect(
      root.querySelector<HTMLInputElement>(
        '#theme--color-primary',
      )?.value,
    ).toBe('#2255c6');
  });

  it('names the buttons after the color', async () => {
    const { darken, lighten } = await render('#0044b5');
    expect(darken.textContent).toContain('Darken Primary');
    expect(lighten.textContent).toContain('Lighten Primary');
  });

  it('disables darken at black and lighten at white', async () => {
    const black = await render('#000000');
    expect(black.darken.getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(black.lighten.getAttribute('aria-disabled')).toBe(
      'false',
    );
    black.darken.click();
    await black.fixture.whenStable();
    expect(black.fixture.componentInstance.value()).toBe(
      '#000000',
    );

    const white = await render('#FFF');
    expect(white.lighten.getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(white.darken.getAttribute('aria-disabled')).toBe(
      'false',
    );
  });

  it('disables both steps and flags invalid values', async () => {
    const { darken, lighten, root } = await render('nope');
    expect(darken.getAttribute('aria-disabled')).toBe('true');
    expect(lighten.getAttribute('aria-disabled')).toBe('true');
    const input = root.querySelector('#theme--color-primary');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.getAttribute('aria-describedby')).toBe(
      'theme--color-primary-hint theme--color-primary-error',
    );
  });

  it('has no axe violations', async () => {
    const { root } = await render('#000000');
    await expectNoAxeViolations(root);
  });
});
