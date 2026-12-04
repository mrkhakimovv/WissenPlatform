import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx-js-style';
import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';
import autoTable from 'jspdf-autotable';
import { Exam } from '../../types';
import { collection, query, where, getDocs, doc, deleteDoc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { computeRaschReport, dedupeBestAttempts, RaschResult, RaschReport, computeRaschWithReference } from '../../lib/rasch';
import { generateSyntheticMatrix, itemDifficultiesFromMatrix, seedFromString } from '../../lib/synthetic';
import { X, Download, Search, Trash2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useConfirm } from '../../contexts/ConfirmContext';
import RaschStatsPanel from '../../components/RaschStatsPanel';

interface Props {
  exam: Exam;
  onClose: () => void;
}

export default function AdminCertificateResults({ exam, onClose }: Props) {
  const [report, setReport] = useState<RaschReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyReal, setShowOnlyReal] = useState(false);
  const { confirm } = useConfirm();
  const isFrozen = exam.status === 'ended' && !!exam.raschReport;

  const handleDeleteResult = async (studentId: string, synthetic?: boolean) => {
    if (synthetic) return; // Cannot delete synthetic base students
    if (await confirm({ title: "O'chirish", message: "Haqiqatan ham bu o'quvchining natijasini o'chirib yubormoqchimisiz? O'chirilgach natijalar boshqadan hisoblanadi." })) {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'exam_results'), where('examId', '==', exam.id), where('studentId', '==', studentId)));
        for (const d of snap.docs) {
          await deleteDoc(doc(db, 'exam_results', d.id));
        }
        
        // Reload and recalculate
        const newSnap = await getDocs(query(collection(db, 'exam_results'), where('examId', '==', exam.id)));
        const all = newSnap.docs.map(d => d.data());
        const bestPerStudent = dedupeBestAttempts(
          all.filter(r => Array.isArray(r.raschItems) && r.raschItems.length > 0)
        );
        
        if (bestPerStudent.length > 0) {
          const numItems = bestPerStudent[0].raschItems.length;
          const validResults = bestPerStudent.filter(r => r.raschItems.length === numItems);
          const matrix = validResults.map(r => ({
            studentId: r.studentId,
            studentName: r.studentName,
            items: r.raschItems
          }));
          
          if (matrix.length > 0) {
            const synCount = exam.syntheticEnabled ? Math.max(0, Math.floor(exam.syntheticCount || 0)) : 0;
            if (synCount > 0) {
              const difficulties = itemDifficultiesFromMatrix(matrix);
              const syntheticData = generateSyntheticMatrix(difficulties, {
                count: synCount,
                seed: seedFromString(exam.id),
              });
              const newRep = computeRaschWithReference(matrix, syntheticData, true);
              setReport(newRep);
              await updateDoc(doc(db, "exams", exam.id), { raschReport: computeRaschWithReference(matrix, syntheticData, false), allowedRetakes: arrayUnion(studentId) });
            } else {
              const newRep = computeRaschReport(matrix);
              setReport(newRep);
              await updateDoc(doc(db, "exams", exam.id), { raschReport: newRep, allowedRetakes: arrayUnion(studentId) });
            }
          } else {
            setReport(null);
            await updateDoc(doc(db, "exams", exam.id), { raschReport: null, allowedRetakes: arrayUnion(studentId) });
          }
        } else {
          setReport(null);
          await updateDoc(doc(db, "exams", exam.id), { raschReport: null, allowedRetakes: arrayUnion(studentId) });
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const loadResults = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'exam_results'), where('examId', '==', exam.id)));
        const all = snap.docs.map(d => d.data());
        const bestPerStudent = dedupeBestAttempts(
          all.filter(r => Array.isArray(r.raschItems) && r.raschItems.length > 0)
        );
        
        if (bestPerStudent.length > 0) {
          // Use the number of items from the first valid result to filter others
          const numItems = bestPerStudent[0].raschItems.length;
          const validResults = bestPerStudent.filter(r => r.raschItems.length === numItems);

          const matrix = validResults.map(r => ({
            studentId: r.studentId,
            studentName: r.studentName,
            items: r.raschItems
          }));

          if (matrix.length > 0) {
            const synCount = exam.syntheticEnabled ? Math.max(0, Math.floor(exam.syntheticCount || 0)) : 0;
            if (synCount > 0) {
              const difficulties = itemDifficultiesFromMatrix(matrix);
              const synthetic = generateSyntheticMatrix(difficulties, {
                count: synCount,
                seed: seedFromString(exam.id),
              });
              // Modal uchun syntheticlarni ham qaytaramiz (true parametr)
              setReport(computeRaschWithReference(matrix, synthetic, true));
            } else {
              setReport(computeRaschReport(matrix));
            }
          }
        } else if (isFrozen) {
           // Fallback to frozen if no docs found for some reason
           setReport(exam.raschReport as RaschReport);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    
    loadResults();
  }, [exam]);

  const results: RaschResult[] = report?.results ?? [];

  const filteredResults = results.filter(r => {
    if (showOnlyReal && r.synthetic) return false;
    if (searchQuery && !r.studentName.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const exportPDF = async () => {
    const numItems = report?.stats?.numItems || 45;
    
    const doc = new jsPDF();
    
    // Try to capture the Rasch stats panel
    const statsPanel = document.getElementById('rasch-stats-panel-pdf');
    if (statsPanel) {
      try {
        const imgData = await toPng(statsPanel, {
          backgroundColor: '#111111',
          pixelRatio: 2,
        });
        
        // We need dimensions. html-to-image doesn't give us a canvas directly, 
        // so we can use the element's clientWidth and clientHeight.
        const elWidth = statsPanel.clientWidth;
        const elHeight = statsPanel.clientHeight;
        const canvasHeight = elHeight;
        const canvasWidth = elWidth;

        
        // Add header to first page as well
        doc.setFont("times", "normal");
        doc.setFontSize(16);
        doc.text(`${exam.title} - Rasch Natijalari (@wissen_edu telegram kanaliga obuna bo'ling!)`, 14, 20);
        
        const pdfWidth = doc.internal.pageSize.getWidth() - 28; // Add 14mm padding on each side
        const pdfHeight = (canvasHeight * pdfWidth) / canvasWidth;
        
        doc.addImage(imgData, 'PNG', 14, 30, pdfWidth, pdfHeight);
        doc.addPage();
      } catch (err) {
        console.error("Error generating stats image", err);
      }
    }
    
    // Attempt to set Times New Roman if available, fallback to times
    doc.setFont("times", "normal");
    
    doc.setFontSize(16);
    doc.text(`${exam.title} - Rasch Natijalari (@wissen_edu telegram kanaliga obuna bo'ling!)`, 14, 20);
    doc.setFontSize(12);
    doc.text(`${exam.subject} • ${exam.date}`, 14, 28);
    
    const tableData = filteredResults.map((r, i) => {
      const xato = numItems - r.correct;
      const foiz = ((r.correct / numItems) * 100).toFixed(1);
      return [
        i + 1,
        r.studentName,
        numItems,
        r.correct,
        xato,
        foiz,
        parseFloat(r.theta.toFixed(3)),
        r.ball,
        r.grade
      ];
    });

    autoTable(doc, {
      startY: 35,
      head: [["O'rin", "F.I.SH.", "Umumiy", "To'g'ri", "Noto'g'ri", "Foiz (%)", "Qobiliyat (θ)", "Ball", "Daraja"]],
      body: tableData,
      theme: 'grid',
      styles: {
        font: 'times',
        fontSize: 10,
        halign: 'center',
        valign: 'middle',
        lineColor: [0, 0, 0],
        lineWidth: 0.1,
        textColor: [0, 0, 0]
      },
      headStyles: {
        fillColor: [234, 234, 234],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        1: { halign: 'left' }
      }
    });

    doc.save(`sertifikat_${exam.title.replace(/\s+/g, '_')}_natijalar.pdf`);
  };

  const exportExcel = () => {
    const numItems = report?.stats?.numItems || 45; // Default to 45 if not found
    
    const data = filteredResults.map((r, i) => {
      const xato = numItems - r.correct;
      const foiz = ((r.correct / numItems) * 100).toFixed(1);
      
      return {
        "O'rin": i + 1,
        "F.I.SH.": r.studentName,
        "Umumiy savollar": numItems,
        "To'g'ri": r.correct,
        "Noto'g'ri": xato,
        "Foiz (%)": parseFloat(foiz),
        "Qobiliyat (θ)": parseFloat(r.theta.toFixed(3)),
        "Ball (T-shkala)": r.ball,
        "Daraja": r.grade
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    
    // Apply styles to all cells
    const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1:I1");
    
    for (let R = range.s.r; R <= range.e.r; ++R) {
      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
        if (!worksheet[cellAddress]) continue;
        
        const isHeader = R === 0;
        
        worksheet[cellAddress].s = {
          font: { 
            name: "Times New Roman", 
            sz: 12,
            bold: isHeader
          },
          alignment: { 
            vertical: "center", 
            horizontal: isHeader ? "center" : (C === 1 ? "left" : "center")
          },
          border: {
            top: { style: "thin", color: { rgb: "000000" } },
            bottom: { style: "thin", color: { rgb: "000000" } },
            left: { style: "thin", color: { rgb: "000000" } },
            right: { style: "thin", color: { rgb: "000000" } }
          }
        };
        
        if (isHeader) {
           worksheet[cellAddress].s.fill = {
             fgColor: { rgb: "EAEAEA" }
           };
        }
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Natijalar");
    
    worksheet['!cols'] = [
      { wch: 8 },  // O'rin
      { wch: 35 }, // F.I.SH.
      { wch: 18 }, // Umumiy
      { wch: 12 }, // To'g'ri
      { wch: 12 }, // Noto'g'ri
      { wch: 12 }, // Foiz
      { wch: 15 }, // Qobiliyat
      { wch: 18 }, // Ball
      { wch: 12 }, // Daraja
    ];

    XLSX.writeFile(workbook, `sertifikat_${exam.title.replace(/\s+/g, '_')}_natijalar.xlsx`);
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
      <div className="bg-[#141417] rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col border border-white/[0.08] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6 border-b border-white/[0.08] shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">{exam.title} — Rasch Natijalari</h2>
            <p className="text-white/50 text-xs sm:text-sm mt-0.5 tabular-nums">{exam.subject} · {exam.date}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={exportPDF} disabled={filteredResults.length === 0} className="px-3.5 h-9 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50">
              <Download size={15} /> PDF
            </button>
            <button onClick={exportExcel} disabled={filteredResults.length === 0} className="px-3.5 h-9 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50">
              <Download size={15} /> Excel
            </button>
            <button onClick={onClose} className="w-9 h-9 text-white/60 hover:text-white bg-white/[0.04] border border-white/[0.08] hover:bg-white/10 rounded-xl flex items-center justify-center transition-colors">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex-1 overflow-y-auto custom-scrollbar">
          {loading ? (
            <div className="flex justify-center items-center h-40 text-[#FEC204] font-semibold">Yuklanmoqda...</div>
          ) : filteredResults.length === 0 ? (
            <div className="text-center text-white/50 py-10 bg-black/30 rounded-xl border border-white/[0.08] text-sm">
              Hech qanday natija topilmadi (Topshirganlar yo'q yoki test formatiga to'g'ri kelmaydi).
            </div>
          ) : (
            <div className="space-y-6">
              <div className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border ${isFrozen ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-[#FEC204]/10 text-[#FEC204] border-[#FEC204]/20'}`}>
                {isFrozen
                  ? 'Yakunlangan — natijalar muzlatilgan (o\'zgarmaydi).'
                  : 'Jonli hisob (ko\'rib chiqish). Yakuniy natija imtihonni "Yakunlash" tugmasi bilan muzlatiladi.'}
              </div>

              {report && <div id="rasch-stats-panel-pdf" className="p-4 bg-[#09090b] border border-white/[0.06] rounded-xl"><RaschStatsPanel report={report} /></div>}

              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-1">
                <h3 className="text-white font-bold">Reyting jadvali</h3>
                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" size={16} />
                    <input
                      type="text"
                      placeholder="Ism bo'yicha qidirish..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-xl h-10 pl-9 pr-4 text-white text-sm placeholder:text-white/30 focus:outline-none focus:border-[#FEC204]"
                    />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={showOnlyReal}
                      onChange={(e) => setShowOnlyReal(e.target.checked)}
                      className="w-4 h-4 accent-[#FEC204]"
                    />
                    <span className="text-xs font-semibold text-white/70">Faqat real o'quvchilar</span>
                  </label>
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-black/20">
                <table className="w-full text-left text-sm text-white/80">
                  <thead className="bg-[#111114] text-white/50 border-b border-white/[0.08] text-xs uppercase tracking-wider">
                    <tr>
                      <th className="p-3.5 font-semibold">O'rin</th>
                      <th className="p-3.5 font-semibold">F.I.SH.</th>
                      <th className="p-3.5 font-semibold">To'g'ri (55)</th>
                      <th className="p-3.5 font-semibold">Qobiliyat (θ)</th>
                      <th className="p-3.5 font-semibold">Ball (T-shkala)</th>
                      <th className="p-3.5 font-semibold text-center">Daraja</th>
                      <th className="p-3.5 font-semibold text-center">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] tabular-nums">
                    {filteredResults.map((r, i) => (
                      <tr key={r.studentId} className={`hover:bg-white/[0.03] transition-colors ${r.synthetic ? 'opacity-50 bg-sky-500/[0.04]' : ''}`}>
                        <td className="p-3.5 font-semibold text-white/50">{r.rank ?? (i + 1)}</td>
                        <td className="p-3.5 font-semibold text-white">
                          {r.studentName}
                          {r.synthetic && <span className="ml-2 text-[10px] bg-sky-500/15 text-sky-400 px-2 py-0.5 rounded-md font-semibold">Tayanch</span>}
                        </td>
                        <td className="p-3.5">{r.correct} / 55</td>
                        <td className="p-3.5 font-mono text-[#FEC204]">{r.theta.toFixed(3)}</td>
                        <td className="p-3.5 font-bold text-white text-base">{r.ball.toFixed(1)}</td>
                        <td className="p-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                            ['A+', 'A', 'B+'].includes(r.grade) ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                            r.grade === 'NC' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-[#FEC204]/10 text-[#FEC204] border-[#FEC204]/20'
                          }`}>
                            {r.grade}
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          {!r.synthetic && <button onClick={() => handleDeleteResult(r.studentId, r.synthetic)} className="p-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors" title="Natijani o'chirish"><Trash2 size={15} /></button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}