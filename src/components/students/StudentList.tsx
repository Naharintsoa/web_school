/**
 * Liste principale des élèves avec recherche, ajout, édition et suppression.
 * La suppression archive d'abord l'élève avant de le retirer de la liste active.
 */
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Search, Plus, Edit2, Trash2, Hash, Archive, Loader2 } from 'lucide-react';
import type { Student, ClassLevel } from '../../types';
import type { ArchivedStudent } from '../../types/archive';
import { ClassSelectionModal } from './ClassSelectionModal';
import { StudentDetailsModal } from './StudentDetailsModal';
import { StudentForm } from './StudentForm';
import { ArchivedStudentsList } from '../archive/ArchivedStudentsList';
import { formatMatricule } from '../../utils/matricule';
import { paginate } from '../../utils/pagination';
import { studentApi } from '../../services/api';
import type { StudentOverview } from '../../services/api/studentApi';
import { archiveApi } from '../../services/archiveApi';
import { useToast } from '../../contexts/ToastContext';
import { useAuthContext } from '../../contexts/AuthContext';
import { useSchoolYear } from '../../contexts/SchoolYearContext';
import { useSchool } from '../../contexts/SchoolContext';
import { FR } from '../../constants/translations';
import { useSearchParams } from 'react-router-dom';

const PAGE_SIZE = 50;

export function StudentList() {
  const { showToast } = useToast();
  const { hasPermission } = useAuthContext();
  const { currentYear } = useSchoolYear();
  const { currentSchool } = useSchool();
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState<StudentOverview[]>([]);
  const [archivedStudents, setArchivedStudents] = useState<ArchivedStudent[]>([]);
  const [archiveCount, setArchiveCount] = useState<number | null>(null);
  const [openingArchive, setOpeningArchive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showClassSelection, setShowClassSelection] = useState(false);
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<ClassLevel | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(0);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [openingStudent, setOpeningStudent] = useState(false);
  const loadGeneration = useRef(0);

  useEffect(() => {
    if (searchParams.get('inscription') !== '1') return;
    if (hasPermission('students:create')) setShowClassSelection(true);
    setSearchParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete('inscription');
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams, hasPermission]);

  useEffect(() => {
    setPage(0);
    loadStudents();
    return () => { loadGeneration.current += 1; };
  }, [currentYear, currentSchool]);

  useEffect(() => {
    if (!hasPermission('archive:view')) return;
    let active = true;
    archiveApi.getCount().then(count => {
      if (active) setArchiveCount(count);
    }).catch(() => {
      if (active) showToast('Erreur lors du chargement du nombre d’archives', 'error');
    });
    return () => { active = false; };
  }, [hasPermission, showToast]);

  const loadStudents = async () => {
    const generation = ++loadGeneration.current;
    setIsLoading(true);
    setLoadError(false);
    try {
      const data = await studentApi.getOverview(currentYear, currentSchool);
      if (generation === loadGeneration.current) setStudents(data);
    } catch {
      if (generation === loadGeneration.current) {
        setStudents([]);
        setLoadError(true);
        showToast('Erreur lors du chargement des élèves', 'error');
      }
    } finally {
      if (generation === loadGeneration.current) setIsLoading(false);
    }
  };

  const loadStudentsForSiblings = useCallback(
    async () => {
      const list = await studentApi.getOverview(currentYear, currentSchool);
      return list.map(s => ({ ...s, photoUrl: s.hasInlinePhoto ? studentApi.photoUrl(s.id) : s.photoUrl })) as unknown as Student[];
    },
    [currentYear, currentSchool]
  );

  const openArchive = async () => {
    if (openingArchive) return;
    setOpeningArchive(true);
    try {
      const data = await archiveApi.getAll();
      setArchivedStudents(data);
      setArchiveCount(data.length);
      setShowArchive(true);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erreur lors du chargement des archives', 'error');
    } finally {
      setOpeningArchive(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return students.filter(student =>
      student.firstName.toLowerCase().includes(search) ||
      student.lastName.toLowerCase().includes(search) ||
      (student.matricule && student.matricule.includes(searchTerm))
    );
  }, [students, searchTerm]);
  const { pageCount, currentPage, items: visibleStudents } = paginate(filteredStudents, page, PAGE_SIZE);

  const handleAddStudent = () => setShowClassSelection(true);

  const handleClassSelect = (grade: ClassLevel) => {
    setSelectedGrade(grade);
    setShowClassSelection(false);
    setShowStudentForm(true);
  };

  const handleStudentSubmit = async (studentData: Omit<Student, 'id'>) => {
    try {
      await studentApi.create({ ...studentData, school: currentSchool });
      await loadStudents();
      setShowStudentForm(false);
      setSelectedGrade(null);
      showToast('Élève ajouté avec succès', 'success');
    } catch {
      showToast("Erreur lors de la création de l'élève", 'error');
    }
  };

  const handleEditStudent = (student: Student) => {
    setSelectedStudent(student);
  };

  const openStudent = async (student: StudentOverview) => {
    if (openingStudent) return;
    const generation = loadGeneration.current;
    setOpeningStudent(true);
    try {
      const fullStudent = await studentApi.getById(student.id);
      if (generation === loadGeneration.current) setSelectedStudent(fullStudent);
    } catch (error) {
      if (generation === loadGeneration.current) {
        showToast(error instanceof Error ? error.message : "Erreur lors du chargement de la fiche élève", 'error');
      }
    } finally {
      setOpeningStudent(false);
    }
  };

  /**
   * Suppression avec archivage préalable.
   * Accepte un objet Student complet (compatible avec StudentDetailsModal.onDelete).
   */
  const handleDeleteStudent = async (student: Pick<Student, 'id' | 'version'>) => {
    if (!window.confirm(FR.archive.confirmDelete)) return;

    try {
      await studentApi.delete(student.id, student.version, 'Supprimé depuis la liste');
      await loadStudents();
      if (hasPermission('archive:view')) {
        archiveApi.getCount().then(setArchiveCount).catch(() => {
          setArchiveCount(null);
          showToast('Élève archivé, mais le nombre d’archives n’a pas pu être actualisé.', 'error');
        });
      }
      // Fermer le modal de détails si ouvert
      if (selectedStudent?.id === student.id) setSelectedStudent(null);
      showToast(FR.archive.deleteSuccess, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Erreur lors de la suppression de l'élève", 'error');
    }
  };

  const handleRestoreStudent = async (archived: ArchivedStudent) => {
    if (!window.confirm(FR.archive.confirmRestore)) return;
    try {
      await archiveApi.restoreStudent(archived);
      await loadStudents();
      try {
        const archive = await archiveApi.getAll();
        setArchivedStudents(archive);
        setArchiveCount(archive.length);
      } catch {
        setShowArchive(false);
        setArchiveCount(null);
        showToast('Élève restauré, mais les archives n’ont pas pu être actualisées.', 'error');
      }
      showToast(FR.archive.restoreSuccess, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Erreur lors de la restauration", 'error');
    }
  };

  const handleCloseDetails = () => {
    setSelectedStudent(null);
    loadStudents();
  };

  // Affichage du formulaire d'ajout (pleine page)
  if (showStudentForm && selectedGrade) {
    return (
      <StudentForm
        initialGrade={selectedGrade}
        onSubmit={handleStudentSubmit}
        onCancel={() => {
          setShowStudentForm(false);
          setSelectedGrade(null);
        }}
      />
    );
  }

  return (
    <div className="bg-white rounded-lg shadow">
      {/* En-tête */}
      <div className="p-4 sm:p-6 border-b border-gray-200">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <h2 className="text-xl font-semibold text-gray-800">{FR.students.title}</h2>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Bouton archives avec badge compteur */}
            <button
              onClick={() => { void openArchive(); }}
              disabled={openingArchive}
              className="relative flex items-center space-x-2 px-3 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              title="Voir les archives"
            >
              <Archive size={18} />
              <span className="hidden sm:inline text-sm">Archives</span>
              {archiveCount !== null && archiveCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-amber-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                  {archiveCount}
                </span>
              )}
            </button>
            <button
              onClick={handleAddStudent}
              className="flex-1 sm:flex-none bg-indigo-600 text-white px-4 py-2 rounded-lg flex items-center justify-center space-x-2 hover:bg-indigo-700 transition-colors"
            >
              <Plus size={20} />
              <span>{FR.students.addStudent}</span>
            </button>
          </div>
        </div>

        {/* Barre de recherche */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder={FR.students.searchStudents}
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setPage(0); }}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
        </div>
        {openingStudent && <p role="status" className="mt-2 text-sm text-gray-500">Chargement de la fiche élève…</p>}
      </div>

      {/* Tableau des élèves */}
      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 size={32} className="animate-spin mr-3" />
            <span>Chargement des élèves…</span>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-500">
            <p>Impossible de charger les élèves.</p>
            <button onClick={() => { void loadStudents(); }} className="mt-2 text-sm text-indigo-600 underline">
              Réessayer
            </button>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <Search size={48} className="mb-4 opacity-30" />
            <p className="text-lg">{FR.common.noResults}</p>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="mt-2 text-sm text-indigo-600 hover:underline"
              >
                Effacer la recherche
              </button>
            )}
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">N°</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{FR.students.matricule}</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{FR.students.name}</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{FR.students.grade}</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{FR.students.parent}</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{FR.students.actions}</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {visibleStudents.map((student) => (
                <tr
                  key={student.id}
                  className="hover:bg-gray-50 cursor-pointer"
                  onClick={() => { void openStudent(student); }}
                >
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {student.studentNumber}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <Hash size={16} className="text-gray-400 mr-2" />
                      <span className="text-sm font-medium text-gray-900">
                        {student.matricule ? formatMatricule(student.matricule) : '-'}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center space-x-3">
                      {/* Avatar avec initiales */}
                      {student.photoUrl || student.hasInlinePhoto ? (
                        <img src={student.photoUrl || studentApi.photoUrl(student.id)} alt="" loading="lazy" decoding="async" className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 text-xs font-semibold">
                          {student.firstName[0]}{student.lastName[0]}
                        </div>
                      )}
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {student.firstName} {student.lastName}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(student.dateOfBirth).toLocaleDateString('fr-FR')}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                      {student.grade}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {student.fatherName}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => { void openStudent(student); }}
                      disabled={openingStudent}
                      className="text-indigo-600 hover:text-indigo-900 mr-3 p-1 rounded hover:bg-indigo-50"
                      title="Modifier"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      onClick={() => handleDeleteStudent(student)}
                      className="text-red-600 hover:text-red-900 p-1 rounded hover:bg-red-50"
                      title="Supprimer (archivé)"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Compteur en bas de tableau */}
      {!isLoading && filteredStudents.length > 0 && (
        <div className="px-6 py-3 border-t border-gray-100 text-sm text-gray-500">
          {filteredStudents.length} élève{filteredStudents.length > 1 ? 's' : ''}
          {searchTerm && ` trouvé${filteredStudents.length > 1 ? 's' : ''}`}
          {pageCount > 1 && (
            <div className="flex items-center gap-3 mt-2">
              <button
                type="button"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 0}
                className="text-indigo-600 disabled:text-gray-400"
              >
                Précédent
              </button>
              <span>Page {currentPage + 1} sur {pageCount}</span>
              <button
                type="button"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount - 1}
                className="text-indigo-600 disabled:text-gray-400"
              >
                Suivant
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showClassSelection && (
        <ClassSelectionModal
          onSelect={handleClassSelect}
          onClose={() => setShowClassSelection(false)}
        />
      )}

      {selectedStudent && (
        <StudentDetailsModal
          student={selectedStudent}
          loadAllStudents={loadStudentsForSiblings}
          onClose={handleCloseDetails}
          onEdit={handleEditStudent}
          onDelete={handleDeleteStudent}
        />
      )}

      {showArchive && (
        <ArchivedStudentsList
          archivedStudents={archivedStudents}
          onRestore={handleRestoreStudent}
          onClose={() => setShowArchive(false)}
        />
      )}
    </div>
  );
}
