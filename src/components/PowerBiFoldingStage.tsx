import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, ArrowDown, Wrench } from 'lucide-react';
import { LessonDefinition } from '../types/warehouse';

interface PowerBiFoldingStageProps {
  lesson: LessonDefinition;
  onComplete: () => void;
}

export const PowerBiFoldingStage: React.FC<PowerBiFoldingStageProps> = ({ lesson, onComplete }) => {
  const [fixedStep3, setFixedStep3] = useState<boolean>(false);
  const [selectedMode, setSelectedMode] = useState<'Import' | 'DirectQuery' | 'Dual'>('DirectQuery');

  const steps = (lesson.foldingSteps ?? []).map((st) => {
    if (st.id === 'step-broken' && fixedStep3) {
      return {
        ...st,
        label: '3. Native SQL Margin Tier (Foldable)',
        mFormula: 'Table.AddColumn(Filtered, "MarginTier", each if [gross_profit] > 2000 then "High" else "Standard")',
        foldsToPostgres: true,
        reason: 'Simple conditional column compiles directly to SQL CASE WHEN inside PostgreSQL.',
        pgSqlSnippet: "CASE WHEN f.gross_profit > 2000 THEN 'High' ELSE 'Standard' END",
      };
    }
    return st;
  });

  const foldingBroken = !fixedStep3;

  const compiledSql = foldingBroken
    ? `-- Query Folding stopped at Step 3!\n-- Power BI pulls the entire filtered fact_sales table over the network:\nSELECT *\nFROM public.fact_sales f\nWHERE f.order_date >= DATE '2025-01-01';\n-- Step 4 (GROUP BY) now runs slowly in local Power BI memory.`
    : `-- 100% Query Folding Restored! Single native pushdown to PostgreSQL:\nSELECT\n  f.product_key,\n  CASE WHEN f.gross_profit > 2000 THEN 'High' ELSE 'Standard' END AS margin_tier,\n  SUM(f.net_revenue) AS total_rev\nFROM public.fact_sales f\nWHERE f.order_date >= DATE '2025-01-01'\nGROUP BY f.product_key, margin_tier;`;

  const handleRestoreFolding = () => {
    setFixedStep3(true);
    onComplete();
  };

  return (
    <div className="space-y-5">
      {/* Storage mode selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white rounded-lg p-4">
        <div>
          <div className="text-xs font-medium text-slate-500">Power BI Table Storage Mode</div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">
            {selectedMode === 'DirectQuery'
              ? 'DirectQuery: Live SQL pushed to PostgreSQL on every visual interaction'
              : selectedMode === 'Import'
                ? 'Import: Compressed in VertiPaq RAM; folding speeds up scheduled refresh'
                : 'Dual: Serves VertiPaq cache for Import visuals and DirectQuery for live facts'}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['Import', 'DirectQuery', 'Dual'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelectedMode(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                selectedMode === m
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Applied Steps Pipeline */}
        <div className="lg:col-span-7 border border-slate-200 bg-white rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Power Query Applied Steps</h3>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                foldingBroken ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {foldingBroken ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>{foldingBroken ? 'Folding Broken at Step 3' : '100% Folded to PostgreSQL'}</span>
            </span>
          </div>

          <div className="space-y-2.5">
            {steps.map((step, idx) => {
              const downstreamBlocked = foldingBroken && idx > 2;
              const isBroken = !step.foldsToPostgres;
              return (
                <div key={step.id}>
                  <div
                    className={`border rounded-md p-3.5 text-xs ${
                      isBroken
                        ? 'border-red-300 bg-red-50/50'
                        : downstreamBlocked
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{step.label}</span>
                      <span
                        className={`font-medium ${
                          isBroken
                            ? 'text-red-700'
                            : downstreamBlocked
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {isBroken
                          ? 'Breaks Folding'
                          : downstreamBlocked
                            ? 'Forced Local Eval'
                            : 'View Native Query'}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 mt-1.5 break-all">
                      {step.mFormula}
                    </div>
                    <p className="text-slate-600 mt-1.5">{step.reason}</p>

                    {isBroken && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={handleRestoreFolding}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded transition-colors whitespace-nowrap"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Replace with Foldable CASE Expression</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {idx < steps.length - 1 && (
                    <div className="flex justify-center py-1">
                      <ArrowDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Folded PostgreSQL SQL Inspector */}
        <div className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">PostgreSQL Pushdown Query</h3>
            <p className="text-xs text-slate-500">
              Equivalent SQL sent from Power BI to your PostgreSQL database during refresh or DirectQuery.
            </p>
            <pre className="bg-slate-900 text-slate-100 p-4 rounded-md font-mono text-xs leading-relaxed overflow-x-auto">
              {compiledSql}
            </pre>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Rows Transferred to Power BI</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {foldingBroken ? '12,400,000 rows' : '18 grouped rows'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Network Egress Payload</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {foldingBroken ? '1.84 GB' : '2.4 KB'}
              </span>
            </div>
            {!foldingBroken && (
              <div className="pt-2 flex items-center gap-2 text-emerald-700 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Query Folding restored and verified.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
