import {
  CATEGORY_META,
  CategorySummary,
  ExpenseCategory,
  formatCOPCompact,
  formatPercent,
} from '../data/budgetData';

interface CategoryBreakdownProps {
  categories: CategorySummary[];
  highlightedCategory: ExpenseCategory | null;
  onSelectCategory: (category: ExpenseCategory) => void;
}

export function CategoryBreakdown({
  categories,
  highlightedCategory,
  onSelectCategory,
}: CategoryBreakdownProps) {
  const maxTotal = Math.max(...categories.map((c) => c.total), 1);

  return (
    <section
      aria-labelledby="distribucion-categorias-heading"
      className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          id="distribucion-categorias-heading"
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
        >
          Gastos por categoría
        </h2>
        {highlightedCategory && (
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
            Filtrado
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col justify-start gap-2">
        {categories.map((item) => {
          const meta = CATEGORY_META[item.category] ?? CATEGORY_META['Alimentación'];
          const isSelected = highlightedCategory === item.category;
          const isDimmed = highlightedCategory !== null && !isSelected;
          const widthRatio =
            item.total > 0 ? Math.max(8, (item.total / maxTotal) * 100) : 0;

          return (
            <button
              key={item.category}
              type="button"
              onClick={() => onSelectCategory(item.category)}
              aria-pressed={isSelected}
              className={`grid w-full grid-cols-12 items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-all duration-150 ${
                isSelected
                  ? 'bg-amber-50 ring-1 ring-amber-500/50 dark:bg-white/[0.07] dark:ring-amber-500/40'
                  : 'hover:bg-slate-100/80 dark:hover:bg-white/[0.04]'
              } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
            >
              <span className="col-span-5 truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                {item.category}
              </span>

              <div className="col-span-4 h-3.5 overflow-hidden rounded-md bg-slate-200/80 dark:bg-[#141D29]">
                {widthRatio > 0 && (
                  <div
                    className="h-full rounded-md transition-all duration-300"
                    style={{
                      width: `${widthRatio}%`,
                      backgroundImage: `linear-gradient(90deg, ${meta.gradientFrom}, ${meta.gradientTo})`,
                    }}
                  />
                )}
              </div>

              <div className="col-span-3 flex items-center justify-end gap-2.5 whitespace-nowrap tabular-nums">
                <span
                  className={`font-mono text-xs font-medium ${
                    meta.tone === 'amber'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-teal-600 dark:text-teal-400'
                  }`}
                >
                  {formatPercent(item.percentageOfSpent)}
                </span>
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                  {formatCOPCompact(item.total)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
