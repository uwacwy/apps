import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const WCAG_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
];

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    .analyze();
  expect(
    violations.map(
      (v) => `${v.id}: ${v.nodes.length.toString()} node(s)`,
    ),
  ).toEqual([]);
}

test.describe('organization landing page', () => {
  test('is server-rendered with SEO metadata', async ({
    request,
  }) => {
    const response = await request.get('/example-university');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('<h1');
    expect(html).toContain('Example University');
    expect(html).toMatch(
      /<link rel="canonical"[^>]*example-university/,
    );
    expect(html).toContain('application/ld+json');
  });

  test('is accessible', async ({ page }) => {
    await page.goto('/example-university');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Example University',
      }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('skip link moves keyboard focus to main content', async ({
    page,
  }) => {
    await page.goto('/example-university');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', {
      name: 'Skip to main content',
    });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('client navigation focuses main and updates the title', async ({
    page,
  }) => {
    await page.goto('/example-university/enroll');
    await expect(page).toHaveTitle(/Enroll/);
    await page
      .getByRole('link', {
        name: "Back to your organization's giving page",
      })
      .click();
    await expect(page).toHaveTitle(/Example University/);
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('offers workplace sign-in on the giving page', async ({
    page,
  }) => {
    await page.goto('/example-university');
    await expect(
      page.getByRole('link', {
        name: 'Sign in with ExampleU Login',
      }),
    ).toHaveAttribute('href', '/example-university/enroll');
  });
});

test.describe('home and errors', () => {
  test('home page is accessible', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole('heading', { level: 1 }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('unknown organizations return 404 and noindex', async ({
    page,
  }) => {
    const response = await page.goto('/no-such-organization');
    expect(response?.status()).toBe(404);
    await expect(
      page.locator('meta[name="robots"]'),
    ).toHaveAttribute('content', /noindex/);
    await expectAccessible(page);
  });
});
