import axe from 'axe-core';

/** Fails with readable messages when axe finds WCAG A/AA violations. */
export async function expectNoAxeViolations(
  element: Element,
): Promise<void> {
  const results = await axe.run(element, {
    // jsdom has no layout engine, so contrast is checked in Playwright.
    rules: { 'color-contrast': { enabled: false } },
    runOnly: [
      'wcag2a',
      'wcag2aa',
      'wcag21a',
      'wcag21aa',
      'best-practice',
    ],
  });
  const messages = results.violations.map(
    (v) =>
      `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  );
  expect(messages).toEqual([]);
}
