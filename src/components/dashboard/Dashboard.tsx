import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, BookOpen, Cake, CalendarDays, GraduationCap, LayoutGrid,
  RefreshCw, TrendingUp, UserPlus, Users, type LucideIcon,
} from 'lucide-react';
import { useAuthContext } from '../../contexts/AuthContext';
import { useNavigation } from '../../contexts/NavigationContext';
import { SCHOOLS, useSchool } from '../../contexts/SchoolContext';
import { useSchoolYear } from '../../contexts/SchoolYearContext';
import { studentApi } from '../../services/api';
import type { StudentOverview } from '../../services/api/studentApi';
import type { ClassLevel, Cycle, Student } from '../../types/student';
import { ANNEXE_CYCLES, CYCLES } from '../../utils/cycles';
import { StudentDetailsModal } from '../students/StudentDetailsModal';
import { dashboardData } from './dashboardData';

const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const button = 'rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600';

function Stat({ icon: Icon, label, value, note, color }: {
  icon: LucideIcon; label: string; value: string | number; note: string; color: string;
}) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`rounded-xl p-2.5 ${color}`}><Icon size={19} /></span>
      </div>
      <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function monthLabel(month: string) {
  const [year, value] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, value - 1, 1)));
}

export function Dashboard() {
  const { hasPermission, session } = useAuthContext();
  const { currentSchool } = useSchool();
  const { currentYear } = useSchoolYear();
  const { navigate } = useNavigation();
  const canViewStudents = hasPermission('students:view') && (session?.isSuperAdmin || session?.roleId !== 'parent');
  const canViewClasses = hasPermission('classes:view');
  const [students, setStudents] = useState<StudentOverview[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<ClassLevel | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [studentError, setStudentError] = useState<string | null>(null);
  const [today, setToday] = useState(() => new Date());
  const generation = useRef(0);

  const load = useCallback(async () => {
    const current = ++generation.current;
    setOpeningId(null);
    setRefreshing(true);
    setError(false);
    try {
      const result = await studentApi.getOverview(currentYear, currentSchool);
      if (current === generation.current) setStudents(result);
    } catch {
      if (current === generation.current) {
        setStudents(null);
        setError(true);
      }
    } finally {
      if (current === generation.current) setRefreshing(false);
    }
  }, [currentSchool, currentYear]);
  const loadAllStudents = useCallback(
    () => studentApi.getAll(currentYear, currentSchool),
    [currentYear, currentSchool],
  );

  useEffect(() => {
    setStudents(null);
    setSelectedGrade(null);
    setSelectedStudent(null);
    setStudentError(null);
    setOpeningId(null);
    if (canViewStudents) void load();
    return () => { generation.current += 1; };
  }, [load, canViewStudents]);

  useEffect(() => {
    const next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), next.getTime() - Date.now() + 50);
    return () => window.clearTimeout(timer);
  }, [today]);

  const summary = useMemo(() => dashboardData(students ?? [], today), [students, today]);
  const cycles: Record<Cycle, { name: string; grades: ClassLevel[] }> =
    currentSchool === 'sully-annexe' ? ANNEXE_CYCLES : CYCLES;
  const grades = Object.values(cycles).flatMap(cycle => cycle.grades);
  const classCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const student of students ?? []) counts.set(student.grade, (counts.get(student.grade) ?? 0) + 1);
    return counts;
  }, [students]);
  const classStudents = students?.filter(student => student.grade === selectedGrade) ?? [];
  const maximum = Math.max(1, ...summary.enrollments.map(item => item.count));

  const openStudent = async (id: string) => {
    if (openingId) return;
    const current = generation.current;
    setOpeningId(id);
    setStudentError(null);
    try {
      const student = await studentApi.getById(id);
      if (current === generation.current) setSelectedStudent(student);
    } catch (err) {
      if (current === generation.current) setStudentError(err instanceof Error ? err.message : 'Impossible de charger la fiche élève.');
    } finally {
      if (current === generation.current) setOpeningId(null);
    }
  };

  const shortcuts: { label: string; description: string; path: string; icon: LucideIcon; visible: boolean }[] = [
    { label: 'Nouvelle inscription', description: 'Ajouter un élève', path: '/students?inscription=1', icon: UserPlus, visible: !!canViewStudents && hasPermission('students:create') },
    { label: 'Élèves', description: 'Consulter les dossiers', path: '/students', icon: Users, visible: !!canViewStudents },
    { label: 'Classes', description: 'Gérer les classes', path: '/classes', icon: LayoutGrid, visible: canViewClasses },
    { label: 'Professeurs', description: 'Matières et enseignants', path: '/teachers', icon: BookOpen, visible: hasPermission('teachers:view') },
  ];

  return (
    <div className="space-y-6 pb-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-violet-800 px-6 py-7 text-white sm:px-8 sm:py-9">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">Votre espace de gestion</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Tableau de bord</h1>
            <p className="mt-2 text-sm text-indigo-100">{SCHOOLS[currentSchool].name} · Année scolaire {currentYear}</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm text-indigo-50">
            <CalendarDays size={16} />
            <span className="capitalize">{today.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
        </div>
        <div aria-hidden="true" className="absolute -right-10 -top-20 h-56 w-56 rounded-full border border-white/10 bg-white/5" />
      </section>

      {canViewStudents && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>Effectifs de l’année et de l’établissement sélectionnés</span>
          <button type="button" onClick={() => void load()} disabled={refreshing} className={`${button} flex items-center gap-2 px-2 py-1 font-medium text-indigo-700 disabled:opacity-50`}>
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Actualiser
          </button>
        </div>
      )}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger les données des élèves. <button className="font-semibold underline" onClick={() => void load()}>Réessayer</button></div>}
      {studentError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{studentError}</div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {canViewStudents && <Stat icon={Users} label="Élèves" value={students ? students.length : '—'} note={refreshing ? 'Chargement…' : 'Fiches de l’année sélectionnée'} color="bg-indigo-50 text-indigo-600" />}
        {canViewClasses && <Stat icon={GraduationCap} label="Classes" value={grades.length} note="Classes configurées dans l’application" color="bg-sky-50 text-sky-600" />}
        {hasPermission('teachers:view') && <Stat icon={BookOpen} label="Personnel" value="—" note="Registre du personnel indisponible" color="bg-amber-50 text-amber-600" />}
      </div>

      <section className={`${card} p-5 sm:p-6`}>
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900">Accès rapides</h2>
          <p className="mt-1 text-sm text-slate-500">Retrouvez vos actions habituelles en un clic.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {shortcuts.filter(item => item.visible).map(({ label, description, path, icon: Icon }) => (
            <button type="button" key={path} onClick={() => navigate(path)} className={`${button} group flex items-center gap-3 border border-slate-200 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/50`}>
              <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><Icon size={19} /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{label}</span><span className="block text-xs text-slate-500">{description}</span></span>
              <ArrowRight size={16} className="text-slate-400 group-hover:text-indigo-600" />
            </button>
          ))}
          {!shortcuts.some(item => item.visible) && <p className="text-sm text-slate-500">Aucun accès rapide disponible pour votre compte.</p>}
        </div>
      </section>

      {canViewClasses && (
        <section className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-lg font-bold text-slate-900">Vue d’ensemble des classes</h2><p className="mt-1 text-sm text-slate-500">{canViewStudents ? 'Sélectionnez une classe pour consulter ses élèves.' : 'La consultation des élèves nécessite une autorisation supplémentaire.'}</p></div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{grades.length} classes</span>
          </div>
          <div className="mt-5 space-y-5">
            {Object.entries(cycles).map(([cycle, info]) => (
              <div key={cycle}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{info.name}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                  {info.grades.map(grade => (
                    <button key={grade} type="button" disabled={!canViewStudents || !students} onClick={() => setSelectedGrade(grade)} aria-pressed={selectedGrade === grade} className={`${button} border p-3 text-left transition disabled:cursor-default ${selectedGrade === grade ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:border-indigo-200 hover:bg-slate-50'}`}>
                      <span className="block font-bold text-slate-800">{grade}</span>
                      <span className="text-xs text-slate-500">{students ? `${classCounts.get(grade) ?? 0} élève(s)` : 'Effectif indisponible'}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {selectedGrade && students && (
            <div className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Classe {selectedGrade} <span className="text-sm font-normal text-slate-500">· {classStudents.length} élève(s)</span></h3><button onClick={() => setSelectedGrade(null)} className={`${button} text-sm font-medium text-indigo-700`}>Fermer</button></div>
              {classStudents.length ? (
                <ul className="mt-3 max-h-80 divide-y divide-indigo-100 overflow-y-auto rounded-xl border border-indigo-100 bg-white">
                  {classStudents.map(student => (
                    <li key={student.id}><button type="button" disabled={!!openingId} onClick={() => void openStudent(student.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-indigo-50 disabled:opacity-60"><span className="font-medium text-slate-800">{student.lastName} {student.firstName}</span><span className="text-xs text-slate-500">{student.matricule || 'Sans matricule'} <ArrowRight size={14} className="ml-1 inline" /></span></button></li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-sm text-slate-500">Aucun élève dans cette classe pour l’année sélectionnée.</p>}
            </div>
          )}
        </section>
      )}

      {canViewStudents && (
        <div className="grid gap-6 lg:grid-cols-3">
          <section className={`${card} p-5 sm:p-6 lg:col-span-2`}>
            <div className="flex items-start gap-3"><span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600"><TrendingUp size={19} /></span><div><h2 className="text-lg font-bold text-slate-900">Suivi des inscriptions</h2><p className="mt-1 text-sm text-slate-500">Dates d’entrée des élèves présents dans l’année sélectionnée.</p></div></div>
            {students ? <>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Dates exploitables</p><p className="mt-1 text-xl font-bold text-slate-800">{students.length - summary.undated} <span className="text-xs font-normal text-slate-500">/ {students.length}</span></p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Dates absentes ou invalides</p><p className="mt-1 text-xl font-bold text-slate-800">{summary.undated}</p></div>
              </div>
              {summary.enrollments.length ? <div className="mt-5 max-h-80 space-y-3 overflow-y-auto pr-1" aria-label="Inscriptions par mois">
                {summary.enrollments.map(item => <div key={item.month} className="grid grid-cols-[6rem_1fr_auto] items-center gap-2 text-xs sm:grid-cols-[7rem_1fr_auto]">
                  <span className="capitalize text-slate-600">{monthLabel(item.month)}</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${item.count / maximum * 100}%` }} /></div>
                  <span className="whitespace-nowrap font-medium text-slate-700">{item.count} <span className="font-normal text-slate-400">· cumul {item.cumulative}</span></span>
                </div>)}
              </div> : <p className="mt-5 text-sm text-slate-500">Aucune date d’entrée exploitable à afficher.</p>}
              <p className="mt-4 text-xs leading-relaxed text-slate-400">Les promotions conservent la date d’entrée initiale. Ce graphique ne représente ni un objectif ni l’historique complet des inscriptions.</p>
            </> : <p className="mt-5 text-sm text-slate-500">{error ? 'Données indisponibles.' : 'Chargement…'}</p>}
          </section>
          <section className={`${card} p-5 sm:p-6`}>
            <div className="flex items-start gap-3"><span className="rounded-xl bg-rose-50 p-2.5 text-rose-600"><Cake size={19} /></span><div><h2 className="text-lg font-bold text-slate-900">Anniversaires du jour</h2><p className="mt-1 text-sm text-slate-500">Élèves de l’année sélectionnée</p></div></div>
            {students ? summary.birthdays.length ? <ul className="mt-5 max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {summary.birthdays.map(student => <li key={student.id}><button type="button" disabled={!!openingId} onClick={() => void openStudent(student.id)} className="flex w-full items-center gap-3 py-3 text-left hover:text-indigo-700 disabled:opacity-60"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-xs font-bold text-rose-600">{student.firstName.charAt(0)}{student.lastName.charAt(0)}</span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{student.firstName} {student.lastName}</span><span className="text-xs text-slate-500">{student.grade}</span></span><ArrowRight size={15} /></button></li>)}
            </ul> : <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Aucun anniversaire élève aujourd’hui.</p> : <p className="mt-5 text-sm text-slate-500">{error ? 'Données indisponibles.' : 'Chargement…'}</p>}
            <p className="mt-4 text-xs leading-relaxed text-slate-400">Anniversaires du personnel indisponibles : aucun registre du personnel n’est renseigné dans l’application.</p>
          </section>
        </div>
      )}
      {openingId && <p role="status" className="text-sm text-slate-500">Chargement de la fiche élève…</p>}
      {selectedStudent && (
        <StudentDetailsModal
          key={selectedStudent.id}
          student={selectedStudent}
          loadAllStudents={loadAllStudents}
          onEdit={setSelectedStudent}
          onClose={() => { setSelectedStudent(null); void load(); }}
        />
      )}
    </div>
  );
}
