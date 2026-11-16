import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { expectNoAxeViolations } from '../testing/axe';
import { App } from './app';
import { BrandService } from './core/brand.service';

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    TestBed.inject(BrandService).brand.set({
      footerHtml: '<p>Thank you for giving.</p>',
      legalName: 'United Way of Albany County',
      name: 'United Way of Albany County',
      privacyUrl: 'https://example.org/privacy',
      seo: {},
      shortName: 'United Way',
      styles: null,
      taxId: '00-0000000',
    });
  });

  it('renders landmarks and the configured brand', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('header')?.textContent).toContain(
      'United Way of Albany County',
    );
    expect(root.querySelector('main#main')).not.toBeNull();
    expect(root.querySelector('footer')?.textContent).toContain(
      'EIN 00-0000000',
    );
  });

  it('moves focus to main content from the skip link', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const skip =
      root.querySelector<HTMLAnchorElement>('.skip-link');
    expect(root.firstElementChild).toBe(skip);
    skip?.click();
    expect(document.activeElement?.id).toBe('main');
  });

  it('has no axe violations', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    await expectNoAxeViolations(
      fixture.nativeElement as HTMLElement,
    );
  });
});
