import test from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../../src/utils/pagination.ts';

test('affiche au plus 50 élèves par page sans en perdre', () => {
  const students = Array.from({ length: 121 }, (_, i) => i);
  const pages = [0, 1, 2].map(page => paginate(students, page, 50));
  assert.deepEqual(pages.map(page => page.items.length), [50, 50, 21]);
  assert.deepEqual(pages.flatMap(page => page.items), students);
  assert.equal(pages[0].pageCount, 3);
});

test('revient à une page existante lorsque les résultats diminuent', () => {
  assert.deepEqual(paginate([1, 2], 3, 50), { pageCount: 1, currentPage: 0, items: [1, 2] });
  assert.deepEqual(paginate([], 3, 50), { pageCount: 0, currentPage: 0, items: [] });
});
