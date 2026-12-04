import React, { useState, useEffect, useRef, useMemo } from 'react';
import { TestData, Group, Exam } from '../../types';
import {
  Trash2,
  Edit2,
  FileText,
  Calendar,
  Users,
  Eye,
  Search,
  Clock,
  MapPin,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Play,
  Layers,
  ClipboardList,
  Plus,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  deleteDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
  getDocs,
  where,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import * as XLSX from 'xlsx';
import { sendAutoNotification } from '../../lib/notificationSender';
import { useConfirm } from '../../contexts/ConfirmContext';
import toast from 'react-hot-toast';
import AdminSATBuilder from './AdminSATBuilder';
import AdminSATResultsModal from './AdminSATResultsModal';
import {
  SATExamModal,
  SATAssignTestModal,
  SATTestConfigModal,
  SATLessonAddModal,
  SATVocabModal,
  SATGroupChecklistModal,
} from './AdminSATModals';
import { useAuth } from '../../contexts/AuthContext';

const SAT_TYPE_LABELS: Record<string, string> = {
  'SAT Mavzulashtirilgan': 'Mavzulashtirilgan',
  'SAT Homework': 'Uyga vazifa',
  'SAT practice': 'Amaliyot',
  'SAT real EXAM': 'Real imtihon',
};

export default function AdminSATDatabase() {
  const { user } = useAuth();
  const { confirm } = useConfirm();

  const [tests, setTests] = useState<TestData[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [satExams, setSatExams] = useState<Exam[]>([]);
  const [lessons, setLessons] = useState<any[]>([]);

  const [loadingExams, setLoadingExams] = useState(true);
  const [loadingTests, setLoadingTests] = useState(true);
  const [loadingLessons, setLoadingLessons] = useState(true);

  const [activeTab, setActiveTab] = useState<'exams' | 'base' | 'lessons'>('exams');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [selectedTestTypeFilter, setSelectedTestTypeFilter] = useState<string>('all');

  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assigningTest, setAssigningTest] = useState<TestData | null>(null);
  const [assignForm, setAssignForm] = useState({
    groupId: '',
    date: '',
    startTime: '',
    duration: '60',
  });

  // SAT Lessons states
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [lessonForm, setLessonForm] = useState({ title: '', homeworkKeys: '', vocabulary: '' });

  const [isVocabModalOpen, setIsVocabModalOpen] = useState(false);
  const [vocabForm, setVocabForm] = useState({ id: '', pairs: [{ eng: '', uz: '' }] });
  const [isTemplateMode, setIsTemplateMode] = useState(false);
  const [templateText, setTemplateText] = useState('');
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const vocabContainerRef = useRef<HTMLDivElement>(null);

  const [isLessonAssignModalOpen, setIsLessonAssignModalOpen] = useState(false);
  const [assigningLesson, setAssigningLesson] = useState<any>(null);
  const [lessonAssignGroupIds, setLessonAssignGroupIds] = useState<string[]>([]);
  const [isBulkLessonAssignModalOpen, setIsBulkLessonAssignModalOpen] = useState(false);
  const [bulkAssignGroupIds, setBulkAssignGroupIds] = useState<string[]>([]);

  const [viewingLessonResults, setViewingLessonResults] = useState<any>(null);
  const [lessonResultsData, setLessonResultsData] = useState<any[]>([]);
  const [isLoadingResults, setIsLoadingResults] = useState(false);

  // SAT Exam form states
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [examEditingId, setExamEditingId] = useState<string | null>(null);
  const [examFormData, setExamFormData] = useState({
    title: '',
    subject: '',
    groupId: '',
    date: '',
    startTime: '',
    duration: '',
    location: '',
    description: '',
    testSources: [] as { testId: string; name: string; count: number }[],
  });

  // Test Builder states
  const [isTestBuilderOpen, setIsTestBuilderOpen] = useState(false);
  const [testConfig, setTestConfig] = useState<TestData>({
    title: '',
    questionCount: 10,
    variantCount: 4,
    testType: 'sat',
    satType: 'SAT Mavzulashtirilgan',
    isFastMode: false,
    questions: [],
    createdAt: '',
  });
  const [isTestConfigOpen, setIsTestConfigOpen] = useState(false);
  const [existingTests, setExistingTests] = useState<string[]>([]);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const snap = await getDocs(collection(db, 'groups'));
        const g: Group[] = [];
        snap.forEach((d) => g.push({ id: d.id, ...d.data() } as Group));
        setGroups(g);
      } catch (err) {
        console.error('Groups fetch error:', err);
      }
    };
    fetchGroups();

    const unsubSubjects = onSnapshot(collection(db, 'subjects'), (snap) => {
      setSubjects(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const unsubExams = onSnapshot(
      query(collection(db, 'exams'), orderBy('createdAt', 'desc')),
      (snap) => {
        const allExams = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Exam));
        setSatExams(allExams.filter((e) => e.examType === 'sat'));
        setLoadingExams(false);
      },
      () => setLoadingExams(false)
    );

    const unsubLessons = onSnapshot(
      query(collection(db, 'sat_lessons'), orderBy('createdAt', 'asc')),
      (snap) => {
        setLessons(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoadingLessons(false);
      },
      () => setLoadingLessons(false)
    );

    const unsubTests = onSnapshot(
      collection(db, 'tests'),
      (snap) => {
        const testsArr: TestData[] = [];
        const titles = new Set<string>();
        snap.docs.forEach((d) => {
          testsArr.push({ id: d.id, ...d.data() } as TestData);
          if (d.data().title) titles.add(d.data().title);
        });
        setExistingTests(Array.from(titles));
        testsArr.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setTests(testsArr.filter((t) => t.testType === 'sat'));
        setLoadingTests(false);
      },
      (err) => {
        console.error('Error fetching tests:', err);
        setLoadingTests(false);
      }
    );

    return () => {
      unsubSubjects();
      unsubExams();
      unsubLessons();
      unsubTests();
    };
  }, []);

  const teacherScopedGroups = useMemo(() => {
    return groups.filter((g) => user?.role !== 'teacher' || g.teacherName === user?.fullName);
  }, [groups, user]);

  const visibleExams = useMemo(() => {
    const base =
      user?.role === 'teacher'
        ? satExams.filter(
            (ex) =>
              !ex.groupId ||
              groups.some((g) => g.id === ex.groupId && g.teacherName === user.fullName)
          )
        : satExams;

    return base.filter((ex) => {
      if (selectedGroupFilter !== 'all') {
        const matchesSingle = ex.groupId === selectedGroupFilter;
        const matchesMulti = ex.groupIds?.includes(selectedGroupFilter);
        if (!matchesSingle && !matchesMulti) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (ex.title || '').toLowerCase().includes(q);
        const subjectMatch = (ex.subject || '').toLowerCase().includes(q);
        return titleMatch || subjectMatch;
      }
      return true;
    });
  }, [satExams, groups, user, selectedGroupFilter, searchQuery]);

  const visibleTests = useMemo(() => {
    return tests.filter((t) => {
      if (selectedTestTypeFilter !== 'all' && t.satType !== selectedTestTypeFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (t.title || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [tests, selectedTestTypeFilter, searchQuery]);

  const visibleLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (selectedGroupFilter !== 'all') {
        if (!l.assignedGroups?.includes(selectedGroupFilter)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (l.title || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [lessons, selectedGroupFilter, searchQuery]);

  const kpiStats = useMemo(() => {
    const totalExams =
      user?.role === 'teacher'
        ? satExams.filter(
            (ex) =>
              !ex.groupId ||
              groups.some((g) => g.id === ex.groupId && g.teacherName === user.fullName)
          ).length
        : satExams.length;

    const totalQuestions = tests.reduce(
      (sum, t) => sum + (t.questions?.length || t.questionCount || 0),
      0
    );

    const lessonsWithHomework = lessons.filter((l) => Boolean(l.homeworkTestId)).length;

    const activeGroupSet = new Set<string>();
    lessons.forEach((l) => {
      (l.assignedGroups || []).forEach((gId: string) => activeGroupSet.add(gId));
    });
    satExams.forEach((ex) => {
      if (ex.groupId) activeGroupSet.add(ex.groupId);
      (ex.groupIds || []).forEach((gId) => activeGroupSet.add(gId));
    });

    return {
      totalExams,
      totalTests: tests.length,
      totalQuestions,
      totalLessons: lessons.length,
      lessonsWithHomework,
      activeGroupsCount: activeGroupSet.size,
    };
  }, [satExams, tests, lessons, groups, user]);

  const getGroupsName = (exam: Exam) => {
    if (exam.groupIds && exam.groupIds.length > 0) {
      return exam.groupIds
        .map((id) => groups.find((g) => g.id === id)?.name)
        .filter(Boolean)
        .join(', ');
    }
    if (exam.groupId) {
      return groups.find((g) => g.id === exam.groupId)?.name || "Noma'lum guruh";
    }
    return 'Barcha guruhlar';
  };

  const handleViewResults = async (lesson: any) => {
    if (!lesson.assignedGroups || lesson.assignedGroups.length === 0) {
      toast.error('Ushbu darsga hech qanday guruh biriktirilmagan!');
      return;
    }
    if (!lesson.homeworkTestId) {
      toast.error("Ushbu darsda uyga vazifa yo'q!");
      return;
    }

    setViewingLessonResults(lesson);
    setIsLoadingResults(true);

    try {
      const usersSnap = await getDocs(query(collection(db, 'users')));
      const students: any[] = [];
      usersSnap.docs.forEach((d) => {
        const u = d.data();
        const uGroups = u.groups || (u.groupId ? [u.groupId] : []);
        if (lesson.assignedGroups.some((g: string) => uGroups.includes(g))) {
          students.push({ id: d.id, ...u, uGroups });
        }
      });

      const resultsSnap = await getDocs(
        query(collection(db, 'exam_results'), where('testId', '==', lesson.homeworkTestId))
      );
      const allResults = resultsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any));

      const data = students.map((student) => {
        const studentResults = allResults
          .filter((r) => r.studentId === student.id)
          .sort(
            (a, b) =>
              new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
          );

        return { student, results: studentResults };
      });

      setLessonResultsData(data);
    } catch (err) {
      console.error(err);
      toast.error('Xatolik yuz berdi');
    } finally {
      setIsLoadingResults(false);
    }
  };

  const handleDownloadResults = async (lesson: any) => {
    if (!lesson.assignedGroups || lesson.assignedGroups.length === 0) {
      toast.error('Ushbu darsga hech qanday guruh biriktirilmagan!');
      return;
    }

    const loadingToast = toast.loading('Natijalar yuklanmoqda...');
    try {
      const usersSnap = await getDocs(query(collection(db, 'users')));
      const students: any[] = [];
      usersSnap.docs.forEach((d) => {
        const u = d.data();
        const uGroups = u.groups || (u.groupId ? [u.groupId] : []);
        if (lesson.assignedGroups.some((g: string) => uGroups.includes(g))) {
          students.push({ id: d.id, ...u, uGroups });
        }
      });

      if (students.length === 0) {
        toast.dismiss(loadingToast);
        toast.error("Guruhlarda o'quvchilar topilmadi.");
        return;
      }

      const resultsSnap = await getDocs(collection(db, 'exam_results'));
      const allResults = resultsSnap.docs.map((d) => d.data());

      const sortedLessons = [...lessons].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeA - timeB;
      });

      const excelData = students.map((student) => {
        const row: any = {
          'Ism Familiya': student.fullName || "Noma'lum",
          'Guruh Nomi': student.uGroups
            .map((gId: string) => groups.find((g) => g.id === gId)?.name || gId)
            .join(', '),
        };

        sortedLessons.forEach((l) => {
          row[l.title] = '';
          if (l.homeworkTestId) {
            const result = allResults.find(
              (r) => r.studentId === student.id && r.testId === l.homeworkTestId
            );
            if (result) {
              row[l.title] = `${result.score} / ${result.total}`;
            }
          }
        });

        return row;
      });

      const worksheet = XLSX.utils.json_to_sheet(excelData);
      worksheet['!cols'] = [
        { wch: 30 },
        { wch: 20 },
        ...sortedLessons.map(() => ({ wch: 15 })),
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Natijalar');
      XLSX.writeFile(workbook, `SAT_Natijalar_${new Date().toLocaleDateString('uz-UZ')}.xlsx`);

      toast.dismiss(loadingToast);
      toast.success('Yuklab olindi!');
    } catch (err) {
      console.error('Export error:', err);
      toast.dismiss(loadingToast);
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleLessonSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title) {
      toast.error('Dars nomini kiriting');
      return;
    }
    try {
      const defaultGroupsStr = localStorage.getItem('satDefaultAssignedGroups');
      const defaultGroups = defaultGroupsStr ? JSON.parse(defaultGroupsStr) : [];

      const allExistingGroups = new Set<string>(defaultGroups);
      lessons.forEach((l) => {
        if (l.assignedGroups) {
          l.assignedGroups.forEach((gId: string) => allExistingGroups.add(gId));
        }
      });

      await addDoc(collection(db, 'sat_lessons'), {
        ...lessonForm,
        assignedGroups: Array.from(allExistingGroups),
        activeGroups: [],
        createdAt: new Date().toISOString(),
      });
      setIsLessonModalOpen(false);
      setLessonForm({ title: '', homeworkKeys: '', vocabulary: '' });
      toast.success("Dars qo'shildi");
    } catch (error) {
      console.error(error);
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleVocabSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vocabForm.id) return;
    try {
      const engs = vocabForm.pairs.map((p) => p.eng.trim());
      const uzs = vocabForm.pairs.map((p) => p.uz.trim());
      await updateDoc(doc(db, 'sat_lessons', vocabForm.id), {
        vocabularyEng: engs.join('\n'),
        vocabularyUz: uzs.join('\n'),
      });
      setIsVocabModalOpen(false);
      toast.success("Lug'atlar saqlandi");
    } catch {
      toast.error('Xatolik');
    }
  };

  const handleParseTemplate = () => {
    const regex = /\[#(.*?);\+(.*?)\]/g;
    let match;
    const newPairs = [];
    while ((match = regex.exec(templateText)) !== null) {
      newPairs.push({
        eng: match[1].trim(),
        uz: match[2].trim(),
      });
    }

    if (newPairs.length > 0) {
      const existing = vocabForm.pairs.filter((p) => p.eng.trim() !== '' || p.uz.trim() !== '');
      setVocabForm({ ...vocabForm, pairs: [...existing, ...newPairs] });
      setTemplateText('');
      setIsTemplateMode(false);
      toast.success(`${newPairs.length} ta so'z qo'shildi!`);
      setTimeout(() => {
        if (vocabContainerRef.current) {
          vocabContainerRef.current.scrollTop = vocabContainerRef.current.scrollHeight;
        }
      }, 50);
    } else {
      toast.error("Shablonga mos so'zlar topilmadi");
    }
  };

  const handleAddVocabPair = () => {
    setVocabForm({ ...vocabForm, pairs: [...vocabForm.pairs, { eng: '', uz: '' }] });
    setTimeout(() => {
      if (vocabContainerRef.current) {
        vocabContainerRef.current.scrollTop = vocabContainerRef.current.scrollHeight;
      }
    }, 50);
  };

  const handleUpdateVocabPair = (index: number, field: 'eng' | 'uz', value: string) => {
    const newPairs = [...vocabForm.pairs];
    newPairs[index][field] = value;
    setVocabForm({ ...vocabForm, pairs: newPairs });
  };

  const handleRemoveVocabPair = (index: number) => {
    const newPairs = vocabForm.pairs.filter((_, idx) => idx !== index);
    setVocabForm({ ...vocabForm, pairs: newPairs.length ? newPairs : [{ eng: '', uz: '' }] });
  };

  const handleHomeworkClick = (lesson: any) => {
    setEditingLessonId(lesson.id);
    if (lesson.homeworkTestId) {
      const test = tests.find((t) => t.id === lesson.homeworkTestId);
      if (test) {
        setTestConfig(test);
        setIsTestBuilderOpen(true);
      } else {
        toast.error("Test topilmadi, ehtimol o'chirilgan.");
      }
    } else {
      setTestConfig({
        title: `${lesson.title} - Uyga vazifa`,
        questionCount: 10,
        variantCount: 4,
        testType: 'sat',
        satType: 'SAT Homework',
        isFastMode: true,
        questions: [],
        createdAt: '',
      });
      setIsTestBuilderOpen(true);
    }
  };

  const handleLessonStartSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningLesson) return;
    try {
      await updateDoc(doc(db, 'sat_lessons', assigningLesson.id), {
        activeGroups: lessonAssignGroupIds,
      });
      setIsLessonAssignModalOpen(false);
      setAssigningLesson(null);
      setLessonAssignGroupIds([]);
      toast.success('Dars tanlangan guruhlar uchun faollashtirildi');
    } catch {
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleBulkAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bulkAssignGroupIds.length === 0) return;
    const loadingToast = toast.loading('Barcha darslar guruhlarga biriktirilmoqda...');
    try {
      for (const lesson of lessons) {
        const currentAssigned = lesson.assignedGroups || [];
        const newAssigned = [...new Set([...currentAssigned, ...bulkAssignGroupIds])];
        if (newAssigned.length !== currentAssigned.length) {
          await updateDoc(doc(db, 'sat_lessons', lesson.id), {
            assignedGroups: newAssigned,
          });
        }
      }

      localStorage.setItem('satDefaultAssignedGroups', JSON.stringify(bulkAssignGroupIds));
      toast.dismiss(loadingToast);
      toast.success('Barcha darslar muvaffaqiyatli biriktirildi');
      setIsBulkLessonAssignModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.dismiss(loadingToast);
      toast.error('Xatolik yuz berdi');
    }
  };

  const handleRemoveAssignedGroup = async (lesson: any, groupId: string) => {
    try {
      const assignedGroups = (lesson.assignedGroups || []).filter((id: string) => id !== groupId);
      const activeGroups = (lesson.activeGroups || []).filter((id: string) => id !== groupId);
      await updateDoc(doc(db, 'sat_lessons', lesson.id), { assignedGroups, activeGroups });
      toast.success("Guruh darsdan olib tashlandi");
    } catch {
      toast.error('Xatolik');
    }
  };

  const handleLessonDelete = async (id: string) => {
    if (await confirm({ title: "O'chirish", message: "Haqiqatan ham bu darsni o'chirmoqchimisiz?" })) {
      try {
        await deleteDoc(doc(db, 'sat_lessons', id));
        toast.success("Dars o'chirildi");
      } catch (error) {
        console.error(error);
        toast.error('Xatolik yuz berdi');
      }
    }
  };

  const handleAssignClick = (t: TestData) => {
    setAssigningTest(t);
    setAssignForm({ groupId: '', date: '', startTime: '', duration: '60' });
    setIsAssignModalOpen(true);
  };

  const handleAssignSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !assigningTest ||
      !assignForm.groupId ||
      !assignForm.date ||
      !assignForm.startTime ||
      !assignForm.duration
    ) {
      toast.error("Barcha maydonlarni to'ldiring");
      return;
    }

    try {
      await addDoc(collection(db, 'exams'), {
        title: assigningTest.title,
        subject: assigningTest.testType || 'Online Test',
        groupId: assignForm.groupId,
        date: assignForm.date,
        startTime: assignForm.startTime,
        duration: Number(assignForm.duration),
        location: 'Online',
        description: `${assigningTest.title} (Online)`,
        testId: assigningTest.id,
        isOnline: true,
        examType: 'sat',
        createdAt: new Date().toISOString(),
      });
      toast.success('Online test guruhga biriktirildi!');
      setIsAssignModalOpen(false);

      const notifRes = await sendAutoNotification({
        title: `Yangi SAT test: ${assigningTest.title}`,
        body: `${assigningTest.title} ishlashga tayyor!`,
        link: '/student/sat',
        target: 'group',
        targetId: assignForm.groupId,
      });

      if (notifRes?.success && notifRes.data?.sent !== undefined) {
        toast.success(
          `Xabarnoma ${notifRes.data.sent} ta kishiga yuborildi. (${notifRes.data.failed} ta xato)`
        );
      } else {
        toast.error(`Xabarnoma yuborilmadi: ${notifRes?.error || 'Xatolik'}`);
      }
    } catch (err) {
      console.error(err);
      toast.error('Xatolik yuz berdi');
    }
  };

  const openExamAdd = () => {
    setExamEditingId(null);
    setExamFormData({
      title: '',
      subject: '',
      groupId: '',
      date: '',
      startTime: '',
      duration: '',
      location: '',
      description: '',
      testSources: [],
    });
    setIsExamModalOpen(true);
  };

  const openExamEdit = (exam: Exam) => {
    setExamEditingId(exam.id);
    setExamFormData({
      title: exam.title || '',
      subject: exam.subject || '',
      groupId: exam.groupId || '',
      date: exam.date || '',
      startTime: exam.startTime || '',
      duration: exam.duration?.toString() || '',
      location: exam.location || '',
      description: exam.description || '',
      testSources: exam.testSources || [],
    });
    setIsExamModalOpen(true);
  };

  const handleExamDelete = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "Imtihonni o'chirishni tasdiqlaysizmi?" })) {
      try {
        await deleteDoc(doc(db, 'exams', id));
        toast.success("O'chirildi");
      } catch (err) {
        console.error('Kontekst:', err);
        const msg = err instanceof Error ? err.message : "Noma'lum xatolik";
        toast.error(msg);
      }
    }
  };

  const handleExamSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const dataToSave = {
        ...examFormData,
        duration: Number(examFormData.duration),
        examType: 'sat',
      };

      if (examEditingId) {
        await updateDoc(doc(db, 'exams', examEditingId), dataToSave);
        toast.success('Yangilandi');
      } else {
        await addDoc(collection(db, 'exams'), {
          ...dataToSave,
          createdAt: new Date().toISOString(),
        });
        toast.success('Yaratildi');

        const notifRes = await sendAutoNotification({
          title: `Yangi SAT Mock tayinlandi: ${examFormData.title}`,
          body: `${examFormData.title} ishlashga tayyor!`,
          link: '/student/sat',
          target: 'group',
          targetId: examFormData.groupId,
        });

        if (notifRes?.success && notifRes.data?.sent !== undefined) {
          toast.success(
            `Xabarnoma ${notifRes.data.sent} ta kishiga yuborildi. (${notifRes.data.failed} ta xato)`
          );
        } else {
          toast.error(`Xabarnoma yuborilmadi: ${notifRes?.error || 'Xatolik'}`);
        }
      }
      setIsExamModalOpen(false);
    } catch (err) {
      console.error(err);
      toast.error('Xatolik');
    }
  };

  const openNewTestConfig = () => {
    setEditingLessonId(null);
    setTestConfig({
      title: '',
      questionCount: 10,
      variantCount: 4,
      testType: 'sat',
      satType: 'SAT Mavzulashtirilgan',
      isFastMode: false,
      questions: [],
      createdAt: '',
    });
    setIsTestConfigOpen(true);
  };

  const handleDeleteTest = async (id: string) => {
    if (await confirm({ title: 'Diqqat', message: "Testni o'chirishni tasdiqlaysizmi?" })) {
      try {
        await deleteDoc(doc(db, 'tests', id));
        toast.success("O'chirildi");
      } catch (err) {
        console.error(err);
        toast.error('Xatolik yuz berdi');
      }
    }
  };

  const handleEditTest = (t: TestData) => {
    setEditingLessonId(null);
    setTestConfig(t);
    setIsTestBuilderOpen(true);
  };

  const openVocabEditor = (lesson: any) => {
    const engs = (lesson.vocabularyEng || '').split('\n').map((s: string) => s.trim());
    const uzs = (lesson.vocabularyUz || '').split('\n').map((s: string) => s.trim());
    const maxLen = Math.max(engs.length, uzs.length, 1);
    const pairs = [];
    for (let i = 0; i < maxLen; i++) {
      pairs.push({ eng: engs[i] || '', uz: uzs[i] || '' });
    }
    const nonEmpty = pairs.filter((p) => p.eng || p.uz);
    setVocabForm({
      id: lesson.id,
      pairs: nonEmpty.length ? nonEmpty : [{ eng: '', uz: '' }],
    });
    setIsTemplateMode(false);
    setTemplateText('');
    setIsVocabModalOpen(true);
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    (activeTab === 'base' ? selectedTestTypeFilter !== 'all' : selectedGroupFilter !== 'all');

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedGroupFilter('all');
    setSelectedTestTypeFilter('all');
  };

  const renderSkeletonGrid = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-[#141417] border border-white/10 rounded-2xl p-5 space-y-4 animate-pulse"
        >
          <div className="h-5 w-2/3 bg-white/10 rounded-lg" />
          <div className="h-3.5 w-1/2 bg-white/5 rounded-lg" />
          <div className="pt-3 border-t border-white/5 flex gap-2">
            <div className="h-9 flex-1 bg-white/5 rounded-xl" />
            <div className="h-9 w-24 bg-white/5 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header & Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            SAT Baza
          </h1>
          <p className="text-sm text-white/55 mt-1">
            Markazning ichki SAT imtihonlari, test to'plamlari va dars materiallari boshqaruvi
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {activeTab === 'lessons' && (
            <button
              type="button"
              onClick={() => {
                const saved = localStorage.getItem('satDefaultAssignedGroups');
                if (saved) {
                  setBulkAssignGroupIds(JSON.parse(saved));
                }
                setIsBulkLessonAssignModalOpen(true);
              }}
              className="h-11 px-4 rounded-xl bg-[#18181c] border border-white/10 text-white/85 hover:text-white hover:border-white/20 font-semibold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users size={16} />
              <span>Guruhlarga biriktirish</span>
            </button>
          )}

          {activeTab === 'exams' && (
            <button
              type="button"
              onClick={openExamAdd}
              className="h-11 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black font-bold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_20px_-6px_rgba(254,194,4,0.4)]"
            >
              <Plus size={18} />
              <span>Imtihon qo'shish</span>
            </button>
          )}

          {activeTab === 'base' && (
            <button
              type="button"
              onClick={openNewTestConfig}
              className="h-11 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black font-bold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_20px_-6px_rgba(254,194,4,0.4)]"
            >
              <Plus size={18} />
              <span>Test yaratish</span>
            </button>
          )}

          {activeTab === 'lessons' && (
            <button
              type="button"
              onClick={() => setIsLessonModalOpen(true)}
              className="h-11 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black font-bold text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_20px_-6px_rgba(254,194,4,0.4)]"
            >
              <Plus size={18} />
              <span>Dars qo'shish</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-[#141417] border border-white/10 rounded-2xl p-4 md:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-white/50">
            <span>Rejalashtirilgan imtihonlar</span>
            <ClipboardList size={15} className="text-[#FEC204]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl md:text-3xl font-bold text-white tabular-nums font-mono">
              {kpiStats.totalExams}
            </span>
            <span className="text-xs text-white/40">ta faol</span>
          </div>
        </div>

        <div className="bg-[#141417] border border-white/10 rounded-2xl p-4 md:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-white/50">
            <span>Testlar bazasi</span>
            <Layers size={15} className="text-[#FEC204]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl md:text-3xl font-bold text-white tabular-nums font-mono">
              {kpiStats.totalTests}
            </span>
            <span className="text-xs text-white/40 tabular-nums">
              · {kpiStats.totalQuestions} ta savol
            </span>
          </div>
        </div>

        <div className="bg-[#141417] border border-white/10 rounded-2xl p-4 md:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-white/50">
            <span>SAT darslari</span>
            <BookOpen size={15} className="text-[#FEC204]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl md:text-3xl font-bold text-white tabular-nums font-mono">
              {kpiStats.totalLessons}
            </span>
            <span className="text-xs text-white/40 tabular-nums">
              · {kpiStats.lessonsWithHomework} ta vazifali
            </span>
          </div>
        </div>

        <div className="bg-[#141417] border border-white/10 rounded-2xl p-4 md:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-white/50">
            <span>Faol guruhlar</span>
            <Users size={15} className="text-[#FEC204]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl md:text-3xl font-bold text-white tabular-nums font-mono">
              {kpiStats.activeGroupsCount}
            </span>
            <span className="text-xs text-white/40">ta guruh</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs + Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-1 p-1 bg-[#141417] border border-white/10 rounded-xl w-full sm:w-fit overflow-x-auto scrollbar-hide">
          <button
            type="button"
            onClick={() => setActiveTab('exams')}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
              activeTab === 'exams'
                ? 'bg-[#FEC204] text-black font-bold'
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>Imtihonlar</span>
            <span
              className={`text-xs tabular-nums font-mono ${
                activeTab === 'exams' ? 'text-black/75' : 'text-white/40'
              }`}
            >
              {kpiStats.totalExams}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('base')}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
              activeTab === 'base'
                ? 'bg-[#FEC204] text-black font-bold'
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>Testlar bazasi</span>
            <span
              className={`text-xs tabular-nums font-mono ${
                activeTab === 'base' ? 'text-black/75' : 'text-white/40'
              }`}
            >
              {kpiStats.totalTests}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lessons')}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer ${
              activeTab === 'lessons'
                ? 'bg-[#FEC204] text-black font-bold'
                : 'text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <span>Darslar</span>
            <span
              className={`text-xs tabular-nums font-mono ${
                activeTab === 'lessons' ? 'text-black/75' : 'text-white/40'
              }`}
            >
              {kpiStats.totalLessons}
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-lg justify-end">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'exams'
                  ? "Imtihon nomi yoki fan bo'yicha qidirish..."
                  : activeTab === 'base'
                  ? "Test nomi bo'yicha qidirish..."
                  : "Dars nomi bo'yicha qidirish..."
              }
              className="w-full h-10 bg-[#141417] border border-white/10 rounded-xl pl-9 pr-9 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#FEC204]/60 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Qidiruvni tozalash"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white p-1 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {activeTab === 'base' ? (
            <select
              value={selectedTestTypeFilter}
              onChange={(e) => setSelectedTestTypeFilter(e.target.value)}
              className="h-10 bg-[#141417] border border-white/10 rounded-xl px-3.5 text-sm text-white/85 outline-none focus:border-[#FEC204]/60 transition-colors shrink-0"
              style={{ colorScheme: 'dark' }}
            >
              <option value="all" className="bg-[#141417]">
                Barcha test turlari
              </option>
              <option value="SAT Mavzulashtirilgan" className="bg-[#141417]">
                Mavzulashtirilgan
              </option>
              <option value="SAT Homework" className="bg-[#141417]">
                Uyga vazifa
              </option>
              <option value="SAT practice" className="bg-[#141417]">
                Amaliyot
              </option>
              <option value="SAT real EXAM" className="bg-[#141417]">
                Real imtihon
              </option>
            </select>
          ) : (
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="h-10 bg-[#141417] border border-white/10 rounded-xl px-3.5 text-sm text-white/85 outline-none focus:border-[#FEC204]/60 transition-colors shrink-0"
              style={{ colorScheme: 'dark' }}
            >
              <option value="all" className="bg-[#141417]">
                Barcha guruhlar
              </option>
              {teacherScopedGroups.map((g) => (
                <option key={g.id} value={g.id} className="bg-[#141417]">
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div>
        {activeTab === 'exams' && (
          <>
            {loadingExams ? (
              renderSkeletonGrid()
            ) : visibleExams.length === 0 ? (
              <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl px-6 py-14 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#FEC204] mb-4">
                  <ClipboardList size={22} />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5">
                  {hasActiveFilters
                    ? 'Qidiruv natijasi topilmadi'
                    : "Hozircha SAT imtihonlar yo'q"}
                </h3>
                <p className="text-sm text-white/50 max-w-md mb-5">
                  {hasActiveFilters
                    ? "Tanlangan guruh yoki qidiruv so'zi bo'yicha rejalashtirilgan imtihonlar topilmadi."
                    : "Guruhlar uchun mo'ljallangan ichki yoki onlayn SAT imtihonlarini yarating va shu yerdan boshqaring."}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    Filtrlarni tozalash
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openExamAdd}
                    className="h-10 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>Birinchi imtihonni qo'shish</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleExams.map((exam) => {
                  const sourceCount = exam.testSources?.length || (exam.testId ? 1 : 0);
                  return (
                    <div
                      key={exam.id}
                      className="bg-[#141417] border border-white/10 hover:border-[#FEC204]/40 rounded-2xl p-5 flex flex-col justify-between transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <h3 className="text-base md:text-lg font-bold text-white leading-snug">
                            {exam.title}
                          </h3>
                          <span
                            className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                              exam.isOnline || exam.location?.toLowerCase() === 'online'
                                ? 'text-emerald-400'
                                : 'text-[#FEC204]'
                            }`}
                          >
                            <MapPin size={13} />
                            <span>{exam.location || 'Online'}</span>
                          </span>
                        </div>

                        {/* Unboxed metadata line */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-white/55 mb-4">
                          <span className="text-white/80 font-medium">
                            {exam.subject || 'SAT'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getGroupsName(exam)}</span>
                          {sourceCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {sourceCount} ta test manbasi
                              </span>
                            </>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 py-3 px-3.5 rounded-xl bg-[#1a1a1f] border border-white/5 text-xs">
                          <div className="flex items-center gap-2 text-white/75">
                            <Calendar size={14} className="text-[#FEC204] shrink-0" />
                            <span className="tabular-nums font-mono">
                              {exam.date
                                ? new Date(exam.date).toLocaleDateString('uz-UZ')
                                : "Sana yo'q"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-white/75">
                            <Clock size={14} className="text-[#FEC204] shrink-0" />
                            <span className="tabular-nums font-mono">
                              {exam.startTime || '--:--'} ({exam.duration} daq)
                            </span>
                          </div>
                        </div>

                        {exam.description && (
                          <p className="text-xs text-white/50 mt-3 line-clamp-2 leading-relaxed">
                            {exam.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openExamEdit(exam)}
                          className="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/85 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit2 size={13} />
                          <span>Tahrirlash</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExamDelete(exam.id)}
                          className="h-9 px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-xs font-semibold text-rose-400 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>O'chirish</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === 'base' && (
          <>
            {loadingTests ? (
              renderSkeletonGrid()
            ) : visibleTests.length === 0 ? (
              <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl px-6 py-14 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#FEC204] mb-4">
                  <Layers size={22} />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5">
                  {hasActiveFilters ? 'Mos testlar topilmadi' : "Testlar bazasi hozircha bo'sh"}
                </h3>
                <p className="text-sm text-white/50 max-w-md mb-5">
                  {hasActiveFilters
                    ? "Qidiruv yoki test turi filtri bo'yicha hech qanday test topilmadi."
                    : 'Mavzulashtirilgan, uyga vazifa yoki real imtihon formatidagi SAT testlarini tuzing.'}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    Filtrlarni tozalash
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openNewTestConfig}
                    className="h-10 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>Birinchi testni yaratish</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleTests.map((t) => {
                  const totalQ = t.questions?.length || t.questionCount || 0;
                  const answeredQ = (t.questions || []).filter(
                    (q) =>
                      q.correctOptionIndex >= 0 ||
                      (q.isOpenEnded && Boolean(q.correctAnswerText?.trim()))
                  ).length;
                  const isComplete = totalQ > 0 && answeredQ === totalQ;

                  return (
                    <div
                      key={t.id}
                      className="bg-[#141417] border border-white/10 hover:border-[#FEC204]/40 rounded-2xl p-5 flex flex-col justify-between transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <h3 className="text-base md:text-lg font-bold text-white leading-snug">
                            {t.title}
                          </h3>
                          <span
                            className={`text-xs font-semibold inline-flex items-center gap-1 shrink-0 ${
                              isComplete ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {isComplete ? (
                              <CheckCircle2 size={13} />
                            ) : (
                              <AlertCircle size={13} />
                            )}
                            <span className="tabular-nums">
                              {isComplete
                                ? 'Tayyor'
                                : `${answeredQ}/${totalQ} kalit`}
                            </span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-white/55 mb-4">
                          <span className="text-[#FEC204] font-medium">
                            {SAT_TYPE_LABELS[t.satType || ''] || t.satType || 'SAT Test'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{totalQ} ta savol</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{t.variantCount || 4} variant</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums font-mono">
                            {t.createdAt
                              ? new Date(t.createdAt).toLocaleDateString('uz-UZ')
                              : '-'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleAssignClick(t)}
                          className="h-9 px-3.5 rounded-xl bg-[#FEC204]/15 hover:bg-[#FEC204]/25 border border-[#FEC204]/30 text-xs font-bold text-[#FEC204] transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText size={14} />
                          <span>Test olish</span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleEditTest(t)}
                            className="h-9 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white/85 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit2 size={13} />
                            <span>Tahrirlash</span>
                          </button>
                          <button
                            type="button"
                            aria-label="Testni o'chirish"
                            onClick={() => handleDeleteTest(t.id!)}
                            className="h-9 w-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 transition-colors flex items-center justify-center cursor-pointer"
                            title="Testni o'chirish"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeTab === 'lessons' && (
          <>
            {loadingLessons ? (
              renderSkeletonGrid()
            ) : visibleLessons.length === 0 ? (
              <div className="bg-[#141417] border border-dashed border-white/15 rounded-2xl px-6 py-14 flex flex-col items-center justify-center text-center">
                <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#FEC204] mb-4">
                  <BookOpen size={22} />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5">
                  {hasActiveFilters
                    ? 'Mos darslar topilmadi'
                    : "Hozircha SAT darslari qo'shilmagan"}
                </h3>
                <p className="text-sm text-white/50 max-w-md mb-5">
                  {hasActiveFilters
                    ? "Qidiruv yoki guruh filtri bo'yicha darslar topilmadi."
                    : "Har bir dars uchun uyga vazifa testi, lug'atlar ro'yxati va guruhlarga ruxsatlarni shu bo'limdan boshqaring."}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    Filtrlarni tozalash
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsLessonModalOpen(true)}
                    className="h-10 px-5 rounded-xl bg-[#FEC204] hover:bg-[#e5ae03] text-black text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Plus size={16} />
                    <span>Birinchi darsni qo'shish</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleLessons.map((lesson, idx) => {
                  const hwTest = lesson.homeworkTestId
                    ? tests.find((t) => t.id === lesson.homeworkTestId)
                    : null;
                  const hwQuestionCount = hwTest
                    ? hwTest.questions?.length || hwTest.questionCount || 0
                    : 0;

                  const vocabWords = (lesson.vocabularyEng || '')
                    .split('\n')
                    .map((s: string) => s.trim())
                    .filter(Boolean);
                  const vocabCount = vocabWords.length;

                  const assignedIds: string[] = lesson.assignedGroups || [];
                  const activeIds: string[] = lesson.activeGroups || [];
                  const lessonNumber = String(idx + 1).padStart(2, '0');

                  return (
                    <div
                      key={lesson.id}
                      className="bg-[#141417] border border-white/10 hover:border-[#FEC204]/40 rounded-2xl p-5 flex flex-col justify-between transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <h3 className="text-base md:text-lg font-bold text-white leading-snug">
                            <span className="text-[#FEC204] font-mono mr-2 tabular-nums">
                              {lessonNumber}.
                            </span>
                            {lesson.title}
                          </h3>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-xs font-semibold inline-flex items-center gap-1 ${
                                activeIds.length > 0 ? 'text-emerald-400' : 'text-white/45'
                              }`}
                            >
                              {activeIds.length > 0 ? (
                                <CheckCircle2 size={13} />
                              ) : (
                                <Clock size={13} />
                              )}
                              <span className="tabular-nums">
                                {activeIds.length > 0
                                  ? `${activeIds.length} guruhda faol`
                                  : 'Boshlanmagan'}
                              </span>
                            </span>
                            <button
                              type="button"
                              aria-label="Darsni o'chirish"
                              onClick={() => handleLessonDelete(lesson.id)}
                              className="w-8 h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
                              title="Darsni o'chirish"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Homework & Vocabulary Status Indicators (Icon + Text, never hue-only) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
                          <div className="bg-[#1a1a1f] border border-white/5 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs text-white/55">Uyga vazifa</span>
                            {lesson.homeworkTestId ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 tabular-nums">
                                <CheckCircle2 size={13} />
                                {hwTest ? `${hwQuestionCount} ta savol` : 'Biriktirilgan'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/45">
                                <AlertCircle size={13} />
                                Kiritilmagan
                              </span>
                            )}
                          </div>

                          <div className="bg-[#1a1a1f] border border-white/5 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <span className="text-xs text-white/55">Lug'at</span>
                            {vocabCount > 0 ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FEC204] tabular-nums">
                                <BookOpen size={13} />
                                {vocabCount} ta so'z
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/45">
                                <AlertCircle size={13} />
                                Kiritilmagan
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Assigned groups quick management */}
                        <div className="text-xs text-white/50 flex flex-wrap items-center gap-1.5 mb-4">
                          <span className="text-white/40 mr-0.5">Biriktirilgan guruhlar:</span>
                          {assignedIds.length === 0 ? (
                            <span className="text-white/45">Biriktirilmagan</span>
                          ) : (
                            assignedIds.map((gId) => {
                              const gName = groups.find((g) => g.id === gId)?.name || gId;
                              const isActiveInGroup = activeIds.includes(gId);
                              return (
                                <span
                                  key={gId}
                                  className="inline-flex items-center gap-1 bg-white/5 border border-white/10 rounded-md px-2 py-0.5 text-white/80"
                                >
                                  <span>
                                    {gName}
                                    {isActiveInGroup ? ' (Faol)' : ''}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`${gName} guruhini olib tashlash`}
                                    onClick={() => handleRemoveAssignedGroup(lesson, gId)}
                                    className="text-white/40 hover:text-rose-400 transition-colors cursor-pointer"
                                    title="Guruhni olib tashlash"
                                  >
                                    <X size={11} />
                                  </button>
                                </span>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Always-Visible Lesson Action Bar */}
                      <div className="pt-3.5 border-t border-white/10 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleHomeworkClick(lesson)}
                          className="h-9 px-3 rounded-xl border border-[#FEC204]/30 bg-[#FEC204]/10 hover:bg-[#FEC204]/20 text-[#FEC204] font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText size={13} />
                          <span>
                            {lesson.homeworkTestId ? 'Vazifani tahrirlash' : 'Uyga vazifa'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openVocabEditor(lesson)}
                          className="h-9 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white/85 hover:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <BookOpen size={13} />
                          <span>{vocabCount > 0 ? "Lug'atni tahrirlash" : "Lug'at kiritish"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAssigningLesson(lesson);
                            setLessonAssignGroupIds(lesson.activeGroups || []);
                            setIsLessonAssignModalOpen(true);
                          }}
                          className="h-9 px-3 rounded-xl border border-white/10 bg-[#1a1a1f] hover:bg-white/10 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play size={13} className="text-emerald-400" />
                          <span>Darsni boshlash</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleViewResults(lesson)}
                          className="h-9 px-3 rounded-xl border border-white/10 bg-[#1a1a1f] hover:border-[#FEC204]/40 text-white/90 hover:text-[#FEC204] font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Natijalar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      <SATExamModal
        isOpen={isExamModalOpen}
        editingId={examEditingId}
        formData={examFormData}
        setFormData={setExamFormData}
        subjects={subjects}
        groups={groups}
        tests={tests}
        user={user}
        onClose={() => setIsExamModalOpen(false)}
        onSave={handleExamSave}
      />

      <SATAssignTestModal
        isOpen={isAssignModalOpen}
        assigningTest={assigningTest}
        assignForm={assignForm}
        setAssignForm={setAssignForm}
        groups={groups}
        user={user}
        onClose={() => setIsAssignModalOpen(false)}
        onSave={handleAssignSave}
      />

      <SATTestConfigModal
        isOpen={isTestConfigOpen}
        testConfig={testConfig}
        setTestConfig={setTestConfig}
        existingTests={existingTests}
        onClose={() => setIsTestConfigOpen(false)}
        onContinue={() => {
          if (!testConfig.title.trim()) {
            toast.error('Test nomini kiriting');
            return;
          }
          setIsTestConfigOpen(false);
          setIsTestBuilderOpen(true);
        }}
      />

      <SATLessonAddModal
        isOpen={isLessonModalOpen}
        title={lessonForm.title}
        onChangeTitle={(val) => setLessonForm({ ...lessonForm, title: val })}
        onClose={() => setIsLessonModalOpen(false)}
        onSave={handleLessonSave}
      />

      <SATVocabModal
        isOpen={isVocabModalOpen}
        vocabForm={vocabForm}
        setVocabForm={setVocabForm}
        isTemplateMode={isTemplateMode}
        setIsTemplateMode={setIsTemplateMode}
        templateText={templateText}
        setTemplateText={setTemplateText}
        vocabContainerRef={vocabContainerRef}
        onParseTemplate={handleParseTemplate}
        onAddPair={handleAddVocabPair}
        onUpdatePair={handleUpdateVocabPair}
        onRemovePair={handleRemoveVocabPair}
        onClose={() => setIsVocabModalOpen(false)}
        onSave={handleVocabSave}
      />

      <SATGroupChecklistModal
        isOpen={isLessonAssignModalOpen && Boolean(assigningLesson)}
        title="Darsni boshlash"
        description={
          assigningLesson
            ? `"${assigningLesson.title}" darsi qaysi guruhlar uchun ochilishini tanlang.`
            : undefined
        }
        submitLabel="Boshlash"
        groups={
          assigningLesson
            ? teacherScopedGroups.filter((g) => assigningLesson.assignedGroups?.includes(g.id))
            : []
        }
        selectedIds={lessonAssignGroupIds}
        onToggleId={(id) =>
          setLessonAssignGroupIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          )
        }
        onClose={() => setIsLessonAssignModalOpen(false)}
        onSubmit={handleLessonStartSave}
        emptyText="Ushbu darsga biriktirilgan guruhlar topilmadi"
      />

      <SATGroupChecklistModal
        isOpen={isBulkLessonAssignModalOpen}
        title="Barcha darslarni guruhlarga biriktirish"
        description="Ushbu bo'limdagi barcha darslar va vazifalar tanlangan guruhlarga bir vaqtda biriktiriladi."
        submitLabel="Biriktirish"
        groups={teacherScopedGroups}
        selectedIds={bulkAssignGroupIds}
        onToggleId={(id) =>
          setBulkAssignGroupIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
          )
        }
        onClose={() => setIsBulkLessonAssignModalOpen(false)}
        onSubmit={handleBulkAssignSave}
        disableEmptySubmit
        emptyText="Guruhlar topilmadi"
      />

      {viewingLessonResults && (
        <AdminSATResultsModal
          lesson={viewingLessonResults}
          groups={groups}
          resultsData={lessonResultsData}
          isLoading={isLoadingResults}
          onClose={() => setViewingLessonResults(null)}
          onDownloadExcel={handleDownloadResults}
        />
      )}

      {isTestBuilderOpen && (
        <AdminSATBuilder
          initialData={testConfig}
          onClose={() => setIsTestBuilderOpen(false)}
          onSave={async (savedTest) => {
            if (savedTest && savedTest.id && editingLessonId) {
              try {
                await updateDoc(doc(db, 'sat_lessons', editingLessonId), {
                  homeworkTestId: savedTest.id,
                });
                toast.success('Uyga vazifa darsga biriktirildi!');
              } catch (e) {
                console.error(e);
                toast.error('Darsni yangilashda xatolik');
              }
            }
          }}
        />
      )}
    </div>
  );
}
