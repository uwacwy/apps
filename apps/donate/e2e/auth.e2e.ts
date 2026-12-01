import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * Sign-in flows through the development Dex broker (compose.yml).
 * Requires `npm run db:seed`, which configures the example
 * university's workplace sign-in (partner Dex) and invites
 * jane.doe@example.edu as its administrator.
 */

const SLUG = 'example-university';
const PASSWORD = 'password';

/** Fills Dex's password form (broker "local" or the partner IdP). */
async function dexLogin(
  page: Page,
  email: string,
): Promise<void> {
  await page.waitForURL(/localhost:55(56|60)\/dex\/auth/);
  await page.locator('#login').fill(email);
  await page.locator('#password').fill(PASSWORD);
  await page.locator('#submit-login').click();
}

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags([
      'wcag2a',
      'wcag2aa',
      'wcag21a',
      'wcag21aa',
      'wcag22aa',
    ])
    .analyze();
  expect(
    violations.map(
      (v) => `${v.id}: ${v.nodes.length.toString()} node(s)`,
    ),
  ).toEqual([]);
}

test.describe('administrator sign-in', () => {
  test('platform admin signs in and manages organizations', async ({
    page,
  }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/sign-in\?returnTo=/);
    await expect(
      page.getByRole('heading', { level: 1 }),
    ).toHaveText('Administrator sign-in');
    await expectAccessible(page);

    await page
      .getByRole('button', { name: 'Staff sign-in' })
      .click();
    await dexLogin(page, 'admin@example.org');

    await expect(page).toHaveURL(/\/admin$/);
    await expect(
      page.getByRole('table', { name: 'Organizations' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', {
        name: 'Platform administrators',
      }),
    ).toBeVisible();
    await expectAccessible(page);

    await page
      .getByRole('link', { name: 'Example University' })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/orgs/${SLUG}$`),
    );
    await expectAccessible(page);

    for (const name of [
      'Page content',
      'Logo',
      'Colors',
      'Workplace sign-in',
      'Administrators',
    ]) {
      await page
        .getByRole('navigation', {
          name: 'Organization settings',
        })
        .getByRole('link', { name })
        .click();
      await expect(
        page.getByRole('heading', { level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expectAccessible(page);
    }

    await page
      .getByRole('link', { name: 'Site branding' })
      .click();
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Site branding',
      }),
    ).toBeVisible();
    await expectAccessible(page);

    await page
      .getByRole('link', { name: 'Site colors' })
      .click();
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Site colors',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('figure', { name: 'Preview' }),
    ).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in/);
  });

  test('org editors validate and report results accessibly', async ({
    page,
  }) => {
    await page.goto(`/admin/orgs/${SLUG}/theme`);
    await page
      .getByRole('button', { name: 'Staff sign-in' })
      .click();
    await dexLogin(page, 'admin@example.org');
    await expect(page).toHaveURL(
      new RegExp(`/admin/orgs/${SLUG}/theme$`),
    );

    // A low-contrast color is caught before saving.
    await page
      .getByLabel('Text', { exact: true })
      .fill('#eeeeee');
    await expect(
      page.getByRole('cell', { name: '✗ Fails' }).first(),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Save colors' })
      .click();
    const summary = page.locator('.error-summary');
    await expect(summary).toBeFocused();
    await expect(summary).toContainText(
      "don't have enough contrast",
    );

    await page
      .getByRole('navigation', { name: 'Organization settings' })
      .getByRole('link', { name: 'Workplace sign-in' })
      .click();
    await page
      .getByRole('button', { name: 'Test connection' })
      .click();
    await expect(
      page.getByText('Connection works.'),
    ).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Organization settings' })
      .getByRole('link', { name: 'Page content' })
      .click();
    await page.getByRole('button', { name: /^Save/ }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'saved' }),
    ).toBeVisible();
  });

  test('invited org admin only sees their organization', async ({
    page,
  }) => {
    await page.goto('/admin/sign-in');
    await page.getByLabel('Organization web address').fill(SLUG);
    await page
      .getByRole('button', {
        name: 'Continue to workplace sign-in',
      })
      .click();
    await dexLogin(page, 'jane.doe@example.edu');

    await expect(page).toHaveURL(
      new RegExp(`/admin/orgs/${SLUG}$`),
    );
    await expect(
      page.getByRole('link', {
        name: 'Platform administrators',
      }),
    ).toHaveCount(0);
    await page.goto('/admin/brand');
    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe('employee sign-in', () => {
  test('employee signs in from the giving page', async ({
    page,
  }) => {
    await page.goto(`/${SLUG}`);
    await page
      .getByRole('link', { name: 'Sign in with ExampleU Login' })
      .click();
    await dexLogin(page, 'john.smith@example.edu');

    await expect(page).toHaveURL(new RegExp(`/${SLUG}/enroll$`));
    await expect(page.getByText('Signed in as')).toBeVisible();
    await expect(
      page.getByText('john.smith@example.edu'),
    ).toBeVisible();
    await expectAccessible(page);

    // Employees are not administrators.
    await page.goto('/admin');
    await expect(page).toHaveURL(/error=no-access/);
    await expect(
      page.getByText("doesn't manage any organizations", {
        exact: false,
      }),
    ).toBeVisible();
  });
});
