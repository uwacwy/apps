import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { linkSchema } from '@urls/shared';
import { randomUUID } from 'node:crypto';

import { startStack, stopProcess } from './stack';

test.describe
  .serial('URLs separate listeners in one process', () => {
  let stack: Awaited<ReturnType<typeof startStack>>;
  test.beforeAll(async () => {
    stack = await startStack();
  });
  test.afterAll(async () => {
    await stack.close();
  });

  test('signs in, navigates the moved UI, and manages a QR link accessibly', async ({
    page,
  }) => {
    await page.goto(`${stack.adminOrigin}/urls`);
    await page
      .getByRole('button', { exact: true, name: 'Sign in' })
      .click();
    await expect(
      page.getByRole('heading', {
        exact: true,
        name: 'Short links',
      }),
    ).toBeVisible();
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
    ).toEqual([]);
    await page
      .getByRole('link', { exact: true, name: 'New short link' })
      .click();
    await expect(page).toHaveTitle(
      'Short link · United Way Tools',
    );
    await expect(page.locator('#main')).toBeFocused();
    await page
      .getByLabel('Destination', { exact: true })
      .fill('https://example.org/browser');
    await page
      .getByLabel('Title (optional)', { exact: true })
      .fill('Browser test link');
    await page
      .getByLabel('Short name', { exact: true })
      .fill(`e2e-${randomUUID()}`);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
    ).toEqual([]);
    await page
      .getByRole('button', { exact: true, name: 'Save' })
      .click();
    await expect(
      page.getByRole('heading', {
        exact: true,
        name: 'Browser test link',
      }),
    ).toBeVisible();
    const preview = page.getByAltText(/^QR code preview/);
    const margin = page.getByRole('spinbutton', {
      exact: true,
      name: 'Margin',
    });
    const svgDownload = page.getByRole('link', {
      exact: true,
      name: 'Download SVG',
    });
    await expect(preview).toBeVisible();
    await expect(margin).toHaveValue('4');
    await page
      .getByRole('button', { exact: true, name: 'None' })
      .click();
    await expect(margin).toHaveValue('0');
    await expect(preview).toHaveAttribute('src', /\?margin=0$/);
    await expect(svgDownload).toHaveAttribute(
      'href',
      /\?margin=0&dl=1$/,
    );
    await expect(page.getByLabel('Image address')).toHaveValue(
      /\?margin=0$/,
    );
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
    ).toEqual([]);
    const download = page.waitForEvent('download');
    await svgDownload.click();
    expect((await download).suggestedFilename()).toMatch(
      /\.svg$/,
    );
    await margin.fill('8');
    await expect(preview).toHaveAttribute('src', /\?margin=8$/);
    await margin.clear();
    await expect(margin).toHaveAttribute('aria-invalid', 'true');
    await expect(preview).toHaveAttribute('src', /\.qr\.svg$/);
    await page
      .getByRole('button', { exact: true, name: 'Recommended' })
      .click();
    await expect(margin).toHaveValue('4');
    await expect(margin).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(preview).toHaveAttribute('src', /\.qr\.svg$/);
    await page
      .getByRole('link', { exact: true, name: 'Edit' })
      .click();
    await expect(
      page.getByLabel('Title (optional)', { exact: true }),
    ).toHaveValue('Browser test link');
    await page
      .getByLabel('Title (optional)', { exact: true })
      .fill('Updated browser link');
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
    ).toEqual([]);
    await page
      .getByRole('button', { exact: true, name: 'Save' })
      .click();
    await expect(
      page.getByRole('heading', {
        exact: true,
        name: 'Updated browser link',
      }),
    ).toBeVisible();
    await page
      .getByRole('button', { exact: true, name: 'Delete' })
      .click();
    await page
      .getByRole('button', { exact: true, name: 'Yes, delete' })
      .click();
    await expect(
      page.getByRole('heading', {
        exact: true,
        name: 'Short links',
      }),
    ).toBeVisible();
  });

  test('isolates the public surface and shuts down both listeners together', async ({
    request,
  }) => {
    const slug = `offline-${randomUUID()}`;
    const result = await request.post(
      `${stack.adminOrigin}/api/links`,
      {
        data: { slug, targetUrl: 'https://example.org/offline' },
        headers: {
          authorization: `Bearer ${await stack.token()}`,
        },
      },
    );
    expect(result.status()).toBe(201);
    const link = linkSchema.parse(await result.json());
    const response = await request.get(
      `${stack.publicOrigin}/${link.slug}`,
      { maxRedirects: 0 },
    );
    expect(response.status()).toBe(302);
    expect(response.headers()['location']).toBe(
      'https://example.org/offline',
    );
    expect(
      (
        await request.get(
          `${stack.publicOrigin}/${link.slug}.qr.svg`,
        )
      ).status(),
    ).toBe(200);
    for (const path of [
      '/api/links',
      '/api/auth/config',
      '/OidcServiceWorker.js',
      '/urls',
    ]) {
      expect(
        (
          await request.get(`${stack.publicOrigin}${path}`)
        ).status(),
      ).toBe(404);
    }
    await stopProcess(stack.admin);
    await expect(
      fetch(`${stack.adminOrigin}/api/health`),
    ).rejects.toThrow();
    await expect(
      fetch(`${stack.publicOrigin}/health`),
    ).rejects.toThrow();
  });
});
