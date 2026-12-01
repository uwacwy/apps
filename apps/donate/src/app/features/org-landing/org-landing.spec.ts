import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { type OrgLanding } from '@donate/shared/org';

import { expectNoAxeViolations } from '../../../testing/axe';
import { OrgLandingPage } from './org-landing';

const landing: OrgLanding = {
  appealHtml: '<h2>Together</h2><p>Give where you live.</p>',
  locale: 'en-US',
  logoSvg: null,
  manifest: {
    assets: {
      logo: {
        alt: 'University of Wyoming',
        height: 160,
        includesName: false,
        raster: '/orgs/uwyo/logo.png?v=1',
        src: '/orgs/uwyo/logo.png?v=1',
        type: 'image/png',
        webp: '/orgs/uwyo/logo.webp?v=1',
        width: 480,
      },
      styles: '/orgs/uwyo/styles.css?v=1',
    },
    name: 'University of Wyoming',
    slug: 'uwyo',
  },
  seo: { description: null, title: null },
  signIn: {
    connectorId: 'org-uwyo',
    displayName: 'UW Login',
    label: null,
  },
  updatedAt: '2026-01-01T00:00:00.000Z',
};

async function render(value: null | OrgLanding) {
  TestBed.configureTestingModule({
    providers: [provideRouter([])],
  });
  const fixture = TestBed.createComponent(OrgLandingPage);
  fixture.componentRef.setInput('landing', value);
  await fixture.whenStable();
  return fixture;
}

describe('OrgLandingPage', () => {
  afterEach(() => {
    document.head
      .querySelectorAll(
        'link[data-theme], link[rel="canonical"]',
      )
      .forEach((el) => {
        el.remove();
      });
  });

  it('names the organization in the heading and title', async () => {
    const fixture = await render(landing);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain(
      'University of Wyoming',
    );
    expect(root.querySelector('img')?.getAttribute('alt')).toBe(
      'University of Wyoming',
    );
    expect(TestBed.inject(Title).getTitle()).toContain(
      'University of Wyoming',
    );
    const cta = root.querySelector('a.button');
    expect(cta?.getAttribute('href')).toBe('/uwyo/enroll');
    expect(cta?.textContent).toContain('Sign in with UW Login');
  });

  it('explains when online sign-in is unavailable', async () => {
    const fixture = await render({ ...landing, signIn: null });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('a.button')).toBeNull();
    expect(root.textContent).toContain(
      "Online sign-in isn't available",
    );
  });

  it('applies and removes the organization stylesheet', async () => {
    const fixture = await render(landing);
    const link = () =>
      document.head.querySelector('link[data-theme="org"]');
    expect(link()?.getAttribute('href')).toBe(
      '/orgs/uwyo/styles.css?v=1',
    );
    fixture.destroy();
    expect(link()).toBeNull();
  });

  it('renders the not-found page for unknown organizations', async () => {
    const fixture = await render(null);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain(
      'Page not found',
    );
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content'),
    ).toContain('noindex');
  });

  const svgLanding: OrgLanding = {
    ...landing,
    logoSvg:
      '<svg id="org-logo" aria-hidden="true" focusable="false" viewBox="0 0 10 10"><rect width="10" height="10" fill="currentColor"></rect></svg>',
    manifest: {
      ...landing.manifest,
      assets: {
        ...landing.manifest.assets,
        logo: {
          alt: 'University of Wyoming',
          height: 100,
          includesName: false,
          raster: '/orgs/uwyo/logo.png?v=2',
          src: '/orgs/uwyo/logo.svg?v=2',
          type: 'image/svg+xml',
          webp: null,
          width: 300,
        },
      },
    },
  };

  it('inlines SVG logos as a named image', async () => {
    const fixture = await render(svgLanding);
    const root = fixture.nativeElement as HTMLElement;
    const logo = root.querySelector<HTMLElement>(
      '.org-hero__logo--inline',
    );
    expect(root.querySelector('img')).toBeNull();
    expect(logo?.getAttribute('role')).toBe('img');
    expect(logo?.getAttribute('aria-label')).toBe(
      'University of Wyoming',
    );
    expect(logo?.style.aspectRatio).toBe('300 / 100');
    expect(
      logo?.querySelector('svg rect')?.getAttribute('fill'),
    ).toBe('currentColor');
    await expectNoAxeViolations(root);
  });

  it('hides decorative inline logos', async () => {
    const logo = svgLanding.manifest.assets.logo;
    if (!logo) throw new Error('missing logo');
    const fixture = await render({
      ...svgLanding,
      manifest: {
        ...svgLanding.manifest,
        assets: {
          ...svgLanding.manifest.assets,
          logo: { ...logo, alt: '' },
        },
      },
    });
    const el = (
      fixture.nativeElement as HTMLElement
    ).querySelector('.org-hero__logo--inline');
    expect(el?.getAttribute('aria-hidden')).toBe('true');
    expect(el?.hasAttribute('role')).toBe(false);
  });

  it('visually hides the name when the logo shows it', async () => {
    const logo = landing.manifest.assets.logo;
    if (!logo) throw new Error('missing logo');
    const shown = await render(landing);
    const heading = () =>
      (shown.nativeElement as HTMLElement).querySelector('h1');
    expect(heading()?.classList).not.toContain(
      'visually-hidden',
    );

    shown.componentRef.setInput('landing', {
      ...landing,
      manifest: {
        ...landing.manifest,
        assets: {
          ...landing.manifest.assets,
          logo: { ...logo, includesName: true },
        },
      },
    });
    await shown.whenStable();
    expect(heading()?.classList).toContain('visually-hidden');
    expect(heading()?.textContent.trim()).toBe(
      'University of Wyoming',
    );
    await expectNoAxeViolations(
      shown.nativeElement as HTMLElement,
    );
  });

  it('has no axe violations', async () => {
    const fixture = await render(landing);
    await expectNoAxeViolations(
      fixture.nativeElement as HTMLElement,
    );
  });
});
