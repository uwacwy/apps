import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { type OrgLanding } from '@donate/shared/org';

import { expectNoAxeViolations } from '../../../testing/axe';
import { OrgLandingPage } from './org-landing';

const landing: OrgLanding = {
  appealHtml: '<h2>Together</h2><p>Give where you live.</p>',
  locale: 'en-US',
  manifest: {
    assets: {
      logo: {
        alt: 'University of Wyoming',
        height: 160,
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
    expect(
      root.querySelector('a.button')?.getAttribute('href'),
    ).toBe('/uwyo/enroll');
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

  it('has no axe violations', async () => {
    const fixture = await render(landing);
    await expectNoAxeViolations(
      fixture.nativeElement as HTMLElement,
    );
  });
});
