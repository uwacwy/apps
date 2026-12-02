import { safeReturnTo } from './return-to';

describe('safeReturnTo', () => {
  it('keeps root-relative paths with queries and fragments', () => {
    expect(safeReturnTo('/admin/orgs/uwyo?tab=1#top')).toBe(
      '/admin/orgs/uwyo?tab=1#top',
    );
  });

  it.each([
    null,
    undefined,
    '',
    'admin',
    'https://evil.example/',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/ /evil.example',
    'javascript:alert(1)',
  ])('rejects %j', (value) => {
    expect(safeReturnTo(value, '/admin')).toBe('/admin');
  });
});
