import React, { useMemo, useState } from 'react';
import { Play, Eye, CheckCircle2, AlertTriangle, Code2 } from 'lucide-react';
import { evaluateDax, PowerBiSlicers } from '../engine/daxEvaluator';
import { LessonDefinition, ValidationResult } from '../types/warehouse';

interface PowerBiDaxStageProps {
  lesson?: LessonDefinition;
  onComplete?: () => void;
  sandboxMode?: boolean;
}

const PRESET_MEASURES = [
  {
    label: 'Gross Margin %',
    dax: `Gross Margin % =\nDIVIDE(\n  SUM(fact_sales[gross_profit]),\n  SUM(fact_sales[net_revenue]),\n  0\n)`,
  },
  {
    label: 'Total Revenue',
    dax: `Total Revenue =\nSUM(fact_sales[net_revenue])`,
  },
  {
    label: 'Prior Year Revenue',
    dax: `Prior Year Revenue =\nCALCULATE([Total Revenue], SAMEPERIODLASTYEAR(dim_date[full_date]))`,
  },
  {
    label: 'Active Customers',
    dax: `Active Customers =\nDISTINCTCOUNT(fact_sales[customer_key])`,
  },
];

export const PowerBiDaxStage: React.FC<PowerBiDaxStageProps> = ({
  lesson,
  onComplete,
  sandboxMode = false,
}) => {
  const [daxInput, setDaxInput] = useState<string>(
    lesson?.daxStarter ?? PRESET_MEASURES[0].dax
  );
  const [activeDax, setActiveDax] = useState<string>(
    lesson?.daxStarter ?? PRESET_MEASURES[0].dax
  );
  const [slicers, setSlicers] = useState<PowerBiSlicers>({
    fiscalYear: 'All',
    region: 'All',
    category: 'All',
  });
  const [showFoldedSql, setShowFoldedSql] = useState<boolean>(true);
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  const daxResult = useMemo(() => evaluateDax(activeDax, slicers), [activeDax, slicers]);

  const handleRunDax = () => {
    setActiveDax(daxInput);
    const evaluated = evaluateDax(daxInput, slicers);
    if (lesson?.validateDax) {
      const val = lesson.validateDax(daxInput, evaluated.value);
      setValidation(val);
      if (val.passed && onComplete) onComplete();
    }
  };

  const maxCatVal = Math.max(1, ...daxResult.breakdownByCategory.map((b) => b.value));
  const maxMonthVal = Math.max(1, ...daxResult.breakdownByMonth.map((b) => b.value));
  const isPercent = /DIVIDE\s*\(|Margin|%/i.test(activeDax);

  return (
    <div className="space-y-5">
      {/* DAX Formula Bar */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-800">DAX Formula Bar</span>
            {sandboxMode && (
              <div className="flex flex-wrap items-center gap-1">
                {PRESET_MEASURES.map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => {
                      setDaxInput(m.dax);
                      setActiveDax(m.dax);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-200 hover:border-slate-300 rounded text-slate-700 whitespace-nowrap shrink-0"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {lesson?.daxSolution && (
              <button
                type="button"
                onClick={() => setDaxInput(lesson.daxSolution!)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-md whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Solution</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunDax}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{lesson ? 'Evaluate & Check DAX' : 'Run DAX'}</span>
            </button>
          </div>
        </div>

        <div className="bg-slate-900 p-3.5">
          <textarea
            value={daxInput}
            onChange={(e) => setDaxInput(e.target.value)}
            rows={4}
            spellCheck={false}
            aria-label="DAX Measure Formula Editor"
            className="w-full bg-transparent text-slate-100 font-mono text-xs sm:text-[13px] leading-relaxed focus:outline-none resize-y"
          />
        </div>
      </div>

      {validation && (
        <div
          className={`p-3.5 rounded-lg border text-xs space-y-2 ${
            validation.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            {validation.passed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{validation.feedback}</span>
          </div>
          <ul className="space-y-1 pl-5 list-disc">
            {validation.checks.map((c) => (
              <li key={c.label}>
                <span className="font-medium">{c.label}:</span> {c.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Interactive Power BI Report Canvas */}
      <div className="border border-slate-200 bg-white rounded-lg p-5 space-y-5">
        {/* Report Slicers Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Power BI Interactive Report Canvas</h3>
            <p className="text-xs text-slate-500">
              Slicers modify DAX filter context and regenerate PostgreSQL DirectQuery SQL.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">Year:</span>
              <select
                value={String(slicers.fiscalYear)}
                onChange={(e) =>
                  setSlicers((s) => ({
                    ...s,
                    fiscalYear: e.target.value === 'All' ? 'All' : (Number(e.target.value) as 2024 | 2025),
                  }))
                }
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-800 font-medium"
              >
                <option value="All">All Years</option>
                <option value="2024">FY 2024</option>
                <option value="2025">FY 2025</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">Region:</span>
              <select
                value={slicers.region}
                onChange={(e) =>
                  setSlicers((s) => ({
                    ...s,
                    region: e.target.value as PowerBiSlicers['region'],
                  }))
                }
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-800 font-medium"
              >
                <option value="All">All Regions</option>
                <option value="North America">North America</option>
                <option value="EMEA">EMEA</option>
                <option value="APAC">APAC</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span className="text-slate-500">Category:</span>
              <select
                value={slicers.category}
                onChange={(e) =>
                  setSlicers((s) => ({
                    ...s,
                    category: e.target.value as PowerBiSlicers['category'],
                  }))
                }
                className="px-2.5 py-1.5 border border-slate-200 rounded bg-white text-slate-800 font-medium"
              >
                <option value="All">All Categories</option>
                <option value="Cloud Hardware">Cloud Hardware</option>
                <option value="Analytics Software">Analytics Software</option>
                <option value="Edge Sensors">Edge Sensors</option>
              </select>
            </label>
          </div>
        </div>

        {/* Visuals Grid */}
        {!daxResult.ok ? (
          <div className="p-4 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
            {daxResult.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* KPI Card + Category Breakdown */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-5 border border-slate-200 rounded-md p-4 bg-slate-50/50">
              <div>
                <div className="text-xs text-slate-500 font-medium">Active Measure Readout</div>
                <div className="text-3xl font-semibold text-slate-900 tabular-nums mt-1">
                  {daxResult.formattedValue}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Context: {slicers.fiscalYear === 'All' ? 'FY 2024–2025' : `FY ${slicers.fiscalYear}`} ·{' '}
                  {slicers.region} · {slicers.category}
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-800">By Product Category</div>
                {daxResult.breakdownByCategory.map((item) => {
                  const widthPct = Math.max(4, Math.round((item.value / maxCatVal) * 100));
                  return (
                    <div key={item.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700">{item.label}</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {isPercent ? `${item.value}%` : `$${item.value.toLocaleString()}`}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-200 rounded-xs overflow-hidden">
                        <div
                          className="h-full bg-sky-600 transition-all duration-200"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Trend SVG Chart */}
            <div className="lg:col-span-7 border border-slate-200 rounded-md p-4 bg-white flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-semibold text-slate-800">Monthly Performance Visual</div>
                <button
                  type="button"
                  onClick={() => setShowFoldedSql((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>{showFoldedSql ? 'Hide PostgreSQL SQL' : 'View PostgreSQL SQL'}</span>
                </button>
              </div>

              <svg viewBox="0 0 420 175" className="w-full h-44" role="img" aria-label="Monthly DAX metric chart">
                {/* Horizontal gridlines */}
                {[0, 0.5, 1].map((t) => {
                  const y = 140 - t * 110;
                  return (
                    <line
                      key={t}
                      x1={32}
                      y1={y}
                      x2={405}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth={1}
                    />
                  );
                })}

                {daxResult.breakdownByMonth.map((pt, idx) => {
                  const barWidth = 36;
                  const gap = 24;
                  const x = 44 + idx * (barWidth + gap);
                  const barH = Math.max(4, (pt.value / maxMonthVal) * 110);
                  const y = 140 - barH;
                  return (
                    <g key={pt.label}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barH}
                        rx={3}
                        fill="#0284C7"
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fontSize={10}
                        fill="#334155"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {isPercent ? `${pt.value}%` : `$${Math.round(pt.value / 1000)}k`}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={160}
                        textAnchor="middle"
                        fontSize={11}
                        fill="#64748B"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {/* Generated PostgreSQL DirectQuery SQL */}
        {showFoldedSql && daxResult.ok && (
          <div className="pt-2">
            <div className="text-xs font-medium text-slate-600 mb-1.5">
              Generated PostgreSQL DirectQuery SQL (Sent by Power BI)
            </div>
            <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-md font-mono text-xs overflow-x-auto leading-relaxed">
              {daxResult.generatedPostgresSql}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
