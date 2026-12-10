import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardData } from '../../src/components/dashboard/dashboardData.ts';

test('regroupe les dates d’entrée valides et conserve leur cumul chronologique', () => {
  const result = dashboardData([
    { dateOfBirth: '', enrollmentDate: '2026-10-12' },
    { dateOfBirth: '', enrollmentDate: '2026-09-01' },
    { dateOfBirth: '', enrollmentDate: '15/09/2026' },
    { dateOfBirth: '', enrollmentDate: '2026-02-30' },
    { dateOfBirth: '', enrollmentDate: null },
  ], new Date(2026, 11, 10));
  assert.deepEqual(result.enrollments, [
    { month: '2026-09', count: 2, cumulative: 2 },
    { month: '2026-10', count: 1, cumulative: 3 },
  ]);
  assert.equal(result.undated, 2);
});

test('trouve les anniversaires du jour sans décalage de fuseau ni date invalide', () => {
  const students = [
    { id: 'iso', dateOfBirth: '2012-02-29', enrollmentDate: null },
    { id: 'fr', dateOfBirth: '29/02/2016', enrollmentDate: null },
    { id: 'invalid', dateOfBirth: '2013-02-29', enrollmentDate: null },
    { id: 'other', dateOfBirth: '2012-02-28', enrollmentDate: null },
  ];
  assert.deepEqual(dashboardData(students, new Date(2024, 1, 29)).birthdays.map(s => s.id), ['iso', 'fr']);
  assert.deepEqual(dashboardData(students, new Date(2025, 1, 28)).birthdays.map(s => s.id), ['other']);
});
