import { jsPDF } from 'jspdf';
import {
  ALL_CATEGORIES,
  computeMonthSummary,
  formatCOP,
  formatPercent,
  InvestmentEntry,
  MONTH_DEFINITIONS,
  MonthBudgetDataset,
  MonthId,
} from '../data/budgetData';

function pdfSafe(text: string): string {
  return text
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function addSectionHeading(doc: jsPDF, title: string, y: number): number {
  if (y > 265) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(pdfSafe(title), 14, y);
  doc.setDrawColor(226, 232, 240);
  doc.line(14, y + 2, 196, y + 2);
  return y + 8;
}

function checkPageBreak(doc: jsPDF, y: number, needed = 14): number {
  if (y + needed > 280) {
    doc.addPage();
    return 20;
  }
  return y;
}

export function exportMonthlyReportPDF(params: {
  dataset: MonthBudgetDataset;
  userName: string;
  userEmail: string;
  investments: InvestmentEntry[];
}) {
  const { dataset, userName, userEmail, investments } = params;
  const summary = computeMonthSummary(dataset, null);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  // Header Banner
  doc.setFillColor(14, 20, 29);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(pdfSafe(`Reporte Mensual · ${dataset.label}`), 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    pdfSafe(
      `Mi Presupuesto Mensual · Cuenta: ${userName} (${userEmail || 'Usuario'}) · Generado: ${new Date().toLocaleDateString('es-CO')}`
    ),
    14,
    22
  );

  let y = 42;

  // Financial Summary
  y = addSectionHeading(doc, 'Resumen financiero del mes', y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);

  const summaryRows = [
    ['Presupuesto / ingreso base del mes', formatCOP(summary.baseBudget)],
    ['Ingresos adicionales registrados', formatCOP(summary.totalIncome)],
    ['Presupuesto total disponible', formatCOP(summary.monthlyBudget)],
    ['Total gastado', formatCOP(summary.totalSpent)],
    [
      'Saldo disponible',
      `${formatCOP(summary.availableBalance)} (${
        summary.availableBalance >= 0 ? 'Balance positivo' : 'Balance negativo'
      })`,
    ],
    ['Porcentaje gastado', formatPercent(summary.spentPercentage)],
  ];

  for (const [label, value] of summaryRows) {
    y = checkPageBreak(doc, y, 7);
    doc.setFont('helvetica', 'normal');
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'bold');
    doc.text(value, 196, y, { align: 'right' });
    y += 6.5;
  }

  // Category Breakdown
  y += 4;
  y = addSectionHeading(doc, 'Gastos por categoría', y);
  const usedCategories = summary.categoryBreakdown.filter((c) => c.total > 0);
  if (usedCategories.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.text('No hay gastos registrados en este mes.', 14, y);
    y += 7;
  } else {
    for (const cat of usedCategories) {
      y = checkPageBreak(doc, y, 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(`${cat.category} (${cat.count})`, 14, y);
      doc.text(formatPercent(cat.percentageOfSpent), 145, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatCOP(cat.total), 196, y, { align: 'right' });
      y += 6;
    }
  }

  // Chronological Movements
  y += 4;
  y = addSectionHeading(doc, 'Movimientos del mes (Gastos e Ingresos)', y);
  if (summary.chronologicalMovements.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.text('Sin movimientos registrados.', 14, y);
    y += 7;
  } else {
    for (const mov of summary.chronologicalMovements) {
      y = checkPageBreak(doc, y, 7);
      const isIncome = mov.type === 'income';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(mov.dateLabel, 14, y);
      doc.setTextColor(15, 23, 42);
      const lineTitle = pdfSafe(
        `${isIncome ? '[Ingreso]' : '[Gasto]'} ${mov.description} (${mov.category})`
      );
      doc.text(lineTitle.slice(0, 62), 34, y);
      doc.setFont('helvetica', 'bold');
      doc.text(
        isIncome ? `+${formatCOP(mov.amount)}` : formatCOP(mov.amount),
        196,
        y,
        { align: 'right' }
      );
      y += 5.8;
    }
  }

  // Investments Summary
  y += 4;
  y = addSectionHeading(doc, 'Inversiones y ahorros programados', y);
  if (investments.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.text('Sin inversiones registradas.', 14, y);
  } else {
    for (const inv of investments) {
      y = checkPageBreak(doc, y, 8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(pdfSafe(`${inv.title} (${inv.type} · ${inv.status})`), 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(
        pdfSafe(
          `Invertido: ${formatCOP(inv.investedAmount)} | Aporte/mes: ${formatCOP(
            inv.monthlyContribution
          )} | Ganancia esperada: ${formatCOP(inv.expectedReturnAmount)} | Retorno: ${inv.returnDate}`
        ),
        14,
        y + 4.5
      );
      y += 10.5;
    }
  }

  doc.save(`reporte-mensual-${dataset.id}.pdf`);
}

export function exportAnnualReportPDF(params: {
  datasetsByMonth: Record<MonthId, MonthBudgetDataset>;
  year: number;
  userName: string;
  userEmail: string;
  investments: InvestmentEntry[];
}) {
  const { datasetsByMonth, year, userName, userEmail, investments } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  doc.setFillColor(14, 20, 29);
  doc.rect(0, 0, 210, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(pdfSafe(`Reporte Anual Consolidado · ${year}`), 14, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    pdfSafe(
      `Mi Presupuesto Mensual · Cuenta: ${userName} (${userEmail || 'Usuario'}) · Generado: ${new Date().toLocaleDateString('es-CO')}`
    ),
    14,
    22
  );

  let annualBaseBudget = 0;
  let annualIncomes = 0;
  let annualSpent = 0;
  const categoryTotals = new Map<string, number>();
  for (const cat of ALL_CATEGORIES) {
    categoryTotals.set(cat, 0);
  }

  const monthlyRows = MONTH_DEFINITIONS.map((def) => {
    const ds = datasetsByMonth[def.id];
    const summary = computeMonthSummary(ds, null);
    annualBaseBudget += summary.baseBudget;
    annualIncomes += summary.totalIncome;
    annualSpent += summary.totalSpent;
    for (const exp of ds.expenses) {
      categoryTotals.set(
        exp.category,
        (categoryTotals.get(exp.category) ?? 0) + exp.amount
      );
    }
    return {
      label: def.label,
      budget: summary.monthlyBudget,
      spent: summary.totalSpent,
      balance: summary.availableBalance,
      count: ds.expenses.length + ds.incomes.length,
    };
  });

  const annualTotalBudget = annualBaseBudget + annualIncomes;
  const annualBalance = annualTotalBudget - annualSpent;

  let y = 42;
  y = addSectionHeading(doc, `Totales del año ${year}`, y);
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);

  const annualSummaryRows = [
    ['Presupuestos base acumulados', formatCOP(annualBaseBudget)],
    ['Ingresos adicionales acumulados', formatCOP(annualIncomes)],
    ['Presupuesto anual total', formatCOP(annualTotalBudget)],
    ['Total gastado en el año', formatCOP(annualSpent)],
    ['Balance anual neto', formatCOP(annualBalance)],
  ];

  for (const [label, value] of annualSummaryRows) {
    y = checkPageBreak(doc, y, 7);
    doc.setFont('helvetica', 'normal');
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'bold');
    doc.text(value, 196, y, { align: 'right' });
    y += 6.5;
  }

  y += 4;
  y = addSectionHeading(doc, 'Desglose mes a mes', y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Mes', 14, y);
  doc.text('Movs.', 58, y, { align: 'right' });
  doc.text('Presupuesto', 104, y, { align: 'right' });
  doc.text('Gastado', 150, y, { align: 'right' });
  doc.text('Saldo', 196, y, { align: 'right' });
  y += 5;

  for (const row of monthlyRows) {
    y = checkPageBreak(doc, y, 6.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(pdfSafe(row.label), 14, y);
    doc.text(String(row.count), 58, y, { align: 'right' });
    doc.text(formatCOP(row.budget), 104, y, { align: 'right' });
    doc.text(formatCOP(row.spent), 150, y, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatCOP(row.balance), 196, y, { align: 'right' });
    y += 5.5;
  }

  y += 4;
  y = addSectionHeading(doc, 'Gastos anuales por categoría', y);
  const sortedAnnualCats = Array.from(categoryTotals.entries())
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1]);

  if (sortedAnnualCats.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.text('No hay gastos registrados en el año.', 14, y);
    y += 7;
  } else {
    for (const [cat, total] of sortedAnnualCats) {
      y = checkPageBreak(doc, y, 6.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text(pdfSafe(cat), 14, y);
      doc.setFont('helvetica', 'bold');
      doc.text(formatCOP(total), 196, y, { align: 'right' });
      y += 6;
    }
  }

  y += 4;
  y = addSectionHeading(doc, 'Resumen de inversiones y ahorros', y);
  if (investments.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.text('Sin inversiones registradas.', 14, y);
  } else {
    for (const inv of investments) {
      y = checkPageBreak(doc, y, 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(pdfSafe(`${inv.title} (${inv.type} · ${inv.status})`), 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(
        pdfSafe(
          `Invertido: ${formatCOP(inv.investedAmount)} | Aporte/mes: ${formatCOP(
            inv.monthlyContribution
          )} | A ganar: ${formatCOP(inv.expectedReturnAmount)} | Retorno: ${inv.returnDate}`
        ),
        14,
        y + 4.5
      );
      y += 10;
    }
  }

  doc.save(`reporte-anual-${year}.pdf`);
}
