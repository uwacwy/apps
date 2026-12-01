import { suggestSlug } from './orgs/org-create';
import { slugFromInput } from './sign-in/admin-sign-in';

describe('slug helpers', () => {
  it.each([
    ['University of Wyoming', 'university-of-wyoming'],
    ['  Café Ñandú & Co. ', 'cafe-nandu-co'],
    ['---', ''],
    ['A'.repeat(80), 'a'.repeat(63)],
  ])('suggests a slug for %j', (name, slug) => {
    expect(suggestSlug(name)).toBe(slug);
  });

  it.each([
    ['uwyo', 'uwyo'],
    [' UWYO ', 'uwyo'],
    ['https://donate.example.org/uwyo/', 'uwyo'],
    ['donate.example.org/uwyo', 'uwyo'],
  ])('reads the slug from %j', (input, slug) => {
    expect(slugFromInput(input)).toBe(slug);
  });
});
