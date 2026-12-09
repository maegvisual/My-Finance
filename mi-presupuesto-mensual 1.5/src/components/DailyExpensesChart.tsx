import { BarChart3, Plus, X } from 'lucide-react';
import { useState } from 'react';
import {
  CATEGORY_META,
  ComputedMonthSummary,
  DailyPoint,
  ExpenseCategory,
  formatCOP,
  formatCOPAxis,
  formatCOPShort,
} from '../data/budgetData';

interface DailyExpensesChartProps {
  summary: ComputedMonthSummary;
  monthLabel: string;
  currentDay: number;
  hasExpenses: boolean;
  highlightedCategory: ExpenseCategory | null;
  theme: 'dark' | 'light';
  onClearHighlight: () => void;
  onRegisterFirstExpense: () => void;
}

type ChartMode = 'bar' | 'line';

export function DailyExpensesChart({
  summary,
  monthLabel,
  currentDay,
  hasExpenses,
  highlightedCategory,
  theme,
  onClearHighlight,
  onRegisterFirstExpense,
}: DailyExpensesChartProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  if (!hasExpenses) {
    return (
      <section
        aria-labelledby="dashboard-vacio-heading"
        className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:px-8 sm:py-12"
      >
        <div className="mx-auto flex max-w-md flex-col items-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/15 text-violet-600 dark:text-violet-300"
            aria-hidden="true"
          >
            <BarChart3 className="h-6 w-6" />
          </div>
          <h2
            id="dashboard-vacio-heading"
            className="mt-4 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Aún no hay gastos este mes
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Registra el primero y empieza a ver en qué se va la plata
          </p>
          <button
            type="button"
            onClick={onRegisterFirstExpense}
            className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-violet-500"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Registrar tu primer gasto</span>
          </button>
        </div>
      </section>
    );
  }

  const isLight = theme === 'light';
  const series = summary.dailySeries;
  const maxRaw = Math.max(...series.map((d) => d.amount), 150000);
  const yMax = Math.ceil(maxRaw / 50000) * 50000;
  const yTicks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];

  const width = 920;
  const height = 290;
  const padLeft = 60;
  const padRight = 60;
  const padTop = 78;
  const padBottom = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const slotW = plotW / series.length;
  const barW = Math.max(10, Math.min(18, slotW * 0.58));

  const getXCenter = (index: number) => padLeft + index * slotW + slotW / 2;
  const getY = (amount: number) =>
    padTop + plotH - (Math.min(amount, yMax) / yMax) * plotH;

  const recordedPoints = series
    .map((point, index) => ({ point, index }))
    .filter(({ point }) => point.isRecordedDay);

  const linePath = recordedPoints
    .map(({ point, index }, idx) => {
      const x = getXCenter(index);
      const y = getY(point.amount);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    recordedPoints.length > 0
      ? `${linePath} L ${getXCenter(
          recordedPoints[recordedPoints.length - 1].index
        ).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getXCenter(
          recordedPoints[0].index
        ).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const avgY = getY(summary.dailyAverage);

  const focusDay =
    hoveredDay !== null ? hoveredDay : summary.highestDay?.day ?? null;

  const inspectedPoint: DailyPoint | null =
    focusDay !== null ? series.find((p) => p.day === focusDay) ?? null : null;

  const inspectedIndex =
    inspectedPoint !== null ? inspectedPoint.day - 1 : -1;

  const accentColor = highlightedCategory
    ? CATEGORY_META[highlightedCategory]?.color ?? '#F97316'
    : '#F97316';

  const xAxisLabelDays = new Set([1, 5, 10, 15, 20, 25, series.length]);

  const calloutWidth = 240;
  const calloutHeight = 64;
  const rawCalloutX =
    inspectedIndex >= 0 ? getXCenter(inspectedIndex) - calloutWidth / 2 : padLeft;
  const calloutX = Math.max(
    padLeft,
    Math.min(width - padRight - calloutWidth, rawCalloutX)
  );
  const calloutY = 6;

  return (
    <section
      aria-labelledby="gastos-diarios-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      {/* Header row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="gastos-diarios-heading"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl"
            >
              Gastos diarios del mes
            </h2>

            {highlightedCategory && (
              <button
                type="button"
                onClick={onClearHighlight}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <span>Filtro: {highlightedCategory}</span>
                <X className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Comportamiento diario en {monthLabel} · Promedio diario:{' '}
            <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
              {formatCOP(summary.dailyAverage)}
            </span>
          </p>
        </div>

        {/* Segmented Barras | Líneas toggle */}
        <div
          className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-white/[0.07] dark:bg-[#141C27]"
          role="group"
          aria-label="Tipo de gráfico"
        >
          <button
            type="button"
            onClick={() => setChartMode('bar')}
            aria-pressed={chartMode === 'bar'}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              chartMode === 'bar'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Barras
          </button>
          <button
            type="button"
            onClick={() => setChartMode('line')}
            aria-pressed={chartMode === 'line'}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              chartMode === 'line'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            Líneas
          </button>
        </div>
      </div>

      {/* Mobile readable detail strip */}
      {inspectedPoint && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-50 px-3.5 py-2.5 text-xs dark:border-amber-500/25 dark:bg-amber-950/35 sm:hidden">
          <div className="min-w-0">
            <p className="font-semibold text-amber-900 dark:text-amber-100">
              {inspectedPoint.fullDateLabel}
            </p>
            <p className="truncate text-amber-800/80 dark:text-amber-200/75">
              {inspectedPoint.entries.length > 1
                ? `${inspectedPoint.entries.length} gastos registrados`
                : inspectedPoint.primaryEntry && inspectedPoint.amount > 0
                  ? `${inspectedPoint.primaryEntry.category} · ${inspectedPoint.primaryEntry.description}`
                  : 'Sin gastos registrados'}
            </p>
          </div>
          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap shrink-0">
            {formatCOP(inspectedPoint.amount)}
          </span>
        </div>
      )}

      {/* Responsive SVG Chart */}
      <div className="mt-3 w-full overflow-x-auto pb-1">
        <div className="min-w-[620px]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={`Gráfico de gastos diarios en ${monthLabel}`}
            onMouseLeave={() => setHoveredDay(null)}
          >
            <defs>
              <linearGradient id="amberBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FB923C" />
                <stop offset="100%" stopColor="#C2410C" />
              </linearGradient>
              <linearGradient id="amberPeakGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="55%" stopColor="#FB923C" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
              <linearGradient id="dailyAreaDarkGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + Y-axis labels */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke={
                      isLight
                        ? tick === 0
                          ? '#CBD5E1'
                          : '#E2E8F0'
                        : tick === 0
                          ? '#273244'
                          : '#18212E'
                    }
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]"
                  >
                    {formatCOPAxis(tick)}
                  </text>
                </g>
              );
            })}

            {/* Daily average dashed reference line */}
            {summary.dailyAverage > 0 && (
              <g>
                <line
                  x1={padLeft}
                  y1={avgY}
                  x2={width - padRight}
                  y2={avgY}
                  stroke={isLight ? '#94A3B8' : '#475569'}
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                />
                <text
                  x={width - padRight + 6}
                  y={avgY + 3.5}
                  textAnchor="start"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[10.5px]"
                >
                  {formatCOPShort(summary.dailyAverage)}
                </text>
              </g>
            )}

            {/* Bar Chart View */}
            {chartMode === 'bar' &&
              series.map((point, index) => {
                const cx = getXCenter(index);
                const x = cx - barW / 2;
                const barH = (point.amount / yMax) * plotH;
                const y = padTop + plotH - barH;
                const isFocused = focusDay === point.day;
                const isDimmed =
                  highlightedCategory &&
                  point.entries.length === 0 &&
                  point.amount === 0;

                return (
                  <g
                    key={point.day}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredDay(point.day)}
                    onClick={() =>
                      setHoveredDay((prev) =>
                        prev === point.day ? null : point.day
                      )
                    }
                  >
                    <rect
                      x={padLeft + index * slotW}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill="transparent"
                    />

                    {isFocused && (
                      <line
                        x1={cx}
                        y1={padTop}
                        x2={cx}
                        y2={padTop + plotH}
                        stroke="#F59E0B"
                        strokeOpacity="0.35"
                        strokeWidth={1}
                      />
                    )}

                    {point.amount > 0 ? (
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={Math.max(4, barH)}
                        rx={4}
                        fill={
                          isFocused
                            ? 'url(#amberPeakGrad)'
                            : highlightedCategory
                              ? CATEGORY_META[highlightedCategory].color
                              : 'url(#amberBarGrad)'
                        }
                        fillOpacity={isDimmed ? 0.25 : isFocused ? 1 : 0.88}
                      />
                    ) : (
                      <line
                        x1={x + 2}
                        y1={padTop + plotH - 1}
                        x2={x + barW - 2}
                        y2={padTop + plotH - 1}
                        stroke={
                          isFocused
                            ? '#F59E0B'
                            : isLight
                              ? point.isRecordedDay
                                ? '#CBD5E1'
                                : '#E2E8F0'
                              : point.isRecordedDay
                                ? '#2A3546'
                                : '#18212E'
                        }
                        strokeWidth={isFocused ? 2.5 : 2}
                      />
                    )}
                  </g>
                );
              })}

            {/* Line Chart View */}
            {chartMode === 'line' && (
              <g>
                {areaPath && (
                  <path d={areaPath} fill="url(#dailyAreaDarkGrad)" />
                )}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={accentColor}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {series.map((point, index) => {
                  const cx = getXCenter(index);
                  const cy = getY(point.amount);
                  const isFocused = focusDay === point.day;

                  return (
                    <g
                      key={point.day}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredDay(point.day)}
                      onClick={() =>
                        setHoveredDay((prev) =>
                          prev === point.day ? null : point.day
                        )
                      }
                    >
                      <rect
                        x={padLeft + index * slotW}
                        y={padTop}
                        width={slotW}
                        height={plotH}
                        fill="transparent"
                      />

                      {isFocused && (
                        <line
                          x1={cx}
                          y1={padTop}
                          x2={cx}
                          y2={padTop + plotH}
                          stroke="#F59E0B"
                          strokeOpacity="0.45"
                          strokeWidth={1}
                        />
                      )}

                      {point.isRecordedDay && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isFocused ? 5.5 : point.amount > 0 ? 3.5 : 2.5}
                          fill={
                            isFocused
                              ? '#FDE047'
                              : isLight
                                ? '#FFFFFF'
                                : '#0E141D'
                          }
                          stroke={isFocused ? '#F97316' : accentColor}
                          strokeWidth={2}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Floating hover/focus tooltip */}
            {inspectedPoint && (hoveredDay !== null || inspectedPoint.amount > 0) && (
              <g pointerEvents="none">
                <rect
                  x={calloutX}
                  y={calloutY}
                  width={calloutWidth}
                  height={calloutHeight}
                  rx={8}
                  fill={isLight ? '#FFFBEB' : '#29150A'}
                  fillOpacity="0.98"
                  stroke="#F59E0B"
                  strokeOpacity="0.65"
                  strokeWidth={1}
                />
                <text
                  x={calloutX + 12}
                  y={calloutY + 18}
                  className="fill-amber-900 dark:fill-amber-200 text-[11px] font-semibold"
                >
                  {inspectedPoint.fullDateLabel}
                </text>
                <text
                  x={calloutX + 12}
                  y={calloutY + 34}
                  className="fill-amber-800/80 dark:fill-amber-100/80 text-[10.5px]"
                >
                  {inspectedPoint.entries.length > 1
                    ? `${inspectedPoint.entries.length} gastos registrados`
                    : inspectedPoint.primaryEntry && inspectedPoint.amount > 0
                      ? inspectedPoint.primaryEntry.category
                      : inspectedPoint.isRecordedDay
                        ? 'Sin gastos registrados'
                        : 'Día próximo del mes'}
                </text>
                <text
                  x={calloutX + 12}
                  y={calloutY + 52}
                  className="fill-slate-900 dark:fill-white font-mono text-[12px] font-bold"
                >
                  {formatCOP(inspectedPoint.amount)}
                </text>
              </g>
            )}

            {/* X-axis day ticks */}
            {series.map((point, index) => {
              const isSelected = focusDay === point.day;
              const isNearFocused =
                focusDay !== null &&
                !isSelected &&
                Math.abs(point.day - focusDay) <= 1;
              const showLabel =
                isSelected || (xAxisLabelDays.has(point.day) && !isNearFocused);
              if (!showLabel) return null;
              const cx = getXCenter(index);

              return (
                <text
                  key={`x-${point.day}`}
                  x={cx}
                  y={padTop + plotH + 18}
                  textAnchor="middle"
                  className={`font-mono text-[11px] ${
                    isSelected
                      ? 'fill-amber-600 dark:fill-amber-300 font-semibold'
                      : point.day <= currentDay
                        ? 'fill-slate-600 dark:fill-slate-400'
                        : 'fill-slate-400 dark:fill-slate-600'
                  }`}
                >
                  {point.day}
                </text>
              );
            })}

            {/* Always-visible X-axis label */}
            <text
              x={padLeft + plotW / 2}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 text-[11.5px] font-medium"
            >
              Día del mes ({monthLabel})
            </text>
          </svg>
        </div>
      </div>
    </section>
  );
}
