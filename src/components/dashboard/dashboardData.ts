interface DatedStudent {
  dateOfBirth: string | null;
  enrollmentDate: string | null;
}

function dateParts(value: string | null): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  const french = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!iso && !french) return null;
  const year = Number(iso ? iso[1] : french![3]);
  const month = Number(iso ? iso[2] : french![2]);
  const day = Number(iso ? iso[3] : french![1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function dashboardData<T extends DatedStudent>(students: T[], today: Date) {
  const months = new Map<string, number>();
  const birthdays: T[] = [];
  let undated = 0;
  for (const student of students) {
    const birth = dateParts(student.dateOfBirth);
    if (birth && birth.month === today.getMonth() + 1 && birth.day === today.getDate()) birthdays.push(student);
    const enrollment = dateParts(student.enrollmentDate);
    if (!enrollment) {
      undated += 1;
    } else {
      const month = `${enrollment.year}-${String(enrollment.month).padStart(2, '0')}`;
      months.set(month, (months.get(month) ?? 0) + 1);
    }
  }
  let cumulative = 0;
  const enrollments = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => {
    cumulative += count;
    return { month, count, cumulative };
  });
  return { birthdays, enrollments, undated };
}
