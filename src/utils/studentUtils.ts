export { generateMatricule, formatMatricule } from './matricule';

// Generate a student number within their class
export function generateStudentNumber(existingNumbers: number[]): number {
  if (existingNumbers.length === 0) return 1;
  return Math.max(...existingNumbers) + 1;
}
