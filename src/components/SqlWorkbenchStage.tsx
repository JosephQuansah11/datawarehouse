import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, Eye, CheckCircle2, AlertTriangle, Table2 } from 'lucide-react';
import { TABLE_SCHEMAS } from '../data/warehouseData';
import { evaluateSql } from '../engine/sqlEvaluator';
import { LessonDefinition, SqlEvalResult, TableName, ValidationResult } from '../types/warehouse';

interface SqlWorkbenchStageProps {
  lesson?: LessonDefinition;
  initialSql?: string;
  onComplete?: () => void;
  isFreeform?: boolean;
}

const ALL_TABLES: TableName[] = [
  'fact_sales',
  'dim_customer',
  'dim_product',
  'dim_date',
  'dim_store',
  'bq_orders_raw',
];

export const SqlWorkbenchStage: React.FC<SqlWorkbenchStageProps> = ({
  lesson,
  initialSql,
  onComplete,
  isFreeform = false,
}) => {
  const defaultQuery =
    initialSql ??
    lesson?.starterCode ??
    `SELECT
  p.category,
  SUM(f.quantity) AS units_sold,
  SUM(f.net_revenue) AS total_revenue,
  ROUND(SUM(f.gross_profit) / NULLIF(SUM(f.net_revenue), 0) * 100, 1) AS margin_pct
FROM fact_sales f
INNER JOIN dim_product p ON f.product_key = p.product_key
GROUP BY p.category
ORDER BY total_revenue DESC;`;

  const [sql, setSql] = useState<string>(defaultQuery);
  const [dialect, setDialect] = useState<'postgresql' | 'bigquery'>('postgresql');
  const [result, setResult] = useState<SqlEvalResult | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [showSchemaDrawer, setShowSchemaDrawer] = useState<boolean>(false);
  const [selectedSchemaTable, setSelectedSchemaTable] = useState<TableName>('fact_sales');

  useEffect(() => {
    setSql(defaultQuery);
    setResult(null);
    setValidation(null);
  }, [lesson?.id, initialSql]);

  const handleRun = () => {
    const res = evaluateSql(sql, dialect);
    setResult(res);

    if (lesson?.validateSql) {
      const val = lesson.validateSql(sql, res);
      setValidation(val);
      if (val.passed && onComplete) {
        onComplete();
      }
    } else {
      setValidation(null);
    }
  };

  const handleReset = () => {
    setSql(defaultQuery);
    setResult(null);
    setValidation(null);
  };

  const handleShowSolution = () => {
    if (!lesson?.solutionCode) return;
    setSql(lesson.solutionCode);
  };

  const activeSchema = TABLE_SCHEMAS[selectedSchemaTable];

  return (
    <div className="space-y-4">
      {/* Editor Toolbar */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setDialect('postgresql')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  dialect === 'postgresql'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Target: PostgreSQL
              </button>
              {isFreeform && (
                <button
                  type="button"
                  onClick={() => setDialect('bigquery')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    dialect === 'bigquery'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  BigQuery Mode
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSchemaDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Table2 className="w-3.5 h-3.5 text-slate-500" />
              <span>{showSchemaDrawer ? 'Hide Tables' : 'Inspect Tables'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            {lesson?.solutionCode && (
              <button
                type="button"
                onClick={handleShowSolution}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Solution</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRun}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{lesson ? 'Run & Check' : 'Run Query'}</span>
            </button>
          </div>
        </div>

        {/* Optional Schema Inspector Strip */}
        {showSchemaDrawer && (
          <div className="border-b border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {ALL_TABLES.map((tbl) => (
                <button
                  key={tbl}
                  type="button"
                  onClick={() => setSelectedSchemaTable(tbl)}
                  className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors whitespace-nowrap shrink-0 ${
                    selectedSchemaTable === tbl
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {tbl}
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-500">
              <span className="font-medium text-slate-700">{activeSchema.layer}</span> · Grain: {activeSchema.grain}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {activeSchema.columns.map((c) => (
                <div key={c.name} className="bg-white border border-slate-200 rounded px-2.5 py-1.5 text-xs">
                  <div className="font-mono font-medium text-slate-900 truncate">{c.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {c.pgType} <span aria-hidden="true">·</span> {c.role}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Code Textarea */}
        <div className="bg-slate-900 p-4">
          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleRun();
              }
            }}
            spellCheck={false}
            rows={10}
            aria-label="SQL Query Editor"
            className="w-full bg-transparent text-slate-100 font-mono text-xs sm:text-[13px] leading-relaxed focus:outline-none resize-y"
          />
        </div>
      </div>

      {/* Exercise Validation Feedback */}
      {validation && (
        <div
          className={`p-4 rounded-lg border text-sm space-y-2.5 ${
            validation.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {validation.passed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{validation.feedback}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {validation.checks.map((chk) => (
              <div key={chk.label} className="flex items-start gap-2">
                <span className={`font-semibold shrink-0 ${chk.passed ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {chk.passed ? 'PASS' : 'TODO'}
                </span>
                <div>
                  <div className="font-medium">{chk.label}</div>
                  <div className="text-slate-600">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dialect Diagnostic Notes */}
      {result && result.dialectNotes.length > 0 && (
        <div className="border border-amber-200 bg-amber-50/70 rounded-lg p-3.5 text-xs text-amber-900 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>BigQuery → PostgreSQL Dialect Notes</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {result.dialectNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Query Execution Output */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs">
          <span className="font-semibold text-slate-800">Query Output</span>
          {result && (
            <div className="flex items-center gap-3 text-slate-500 tabular-nums">
              <span>{result.rowCount} rows</span>
              <span aria-hidden="true">·</span>
              <span>{result.executionMs} ms</span>
              <span aria-hidden="true">·</span>
              <span>Est. {result.bytesScannedEstimate}</span>
            </div>
          )}
        </div>

        {!result ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Click <span className="font-medium text-slate-800">Run {lesson ? '& Check' : 'Query'}</span> (or press Ctrl/Cmd + Enter) to execute against the warehouse dataset.
          </div>
        ) : !result.ok ? (
          <div className="p-4 text-sm text-red-700 bg-red-50/60 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">PostgreSQL Execution Error</div>
              <div className="font-mono text-xs mt-1">{result.error}</div>
            </div>
          </div>
        ) : (
          <div>
            {result.summaryMessage && (
              <div className="px-4 py-2.5 bg-sky-50 border-b border-sky-100 text-xs font-medium text-sky-900">
                {result.summaryMessage}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50">
                    {result.columns.map((col) => (
                      <th
                        key={col}
                        className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.rows.length === 0 ? (
                    <tr>
                      <td colSpan={result.columns.length || 1} className="px-4 py-6 text-center text-slate-500">
                        Query succeeded with 0 matching rows.
                      </td>
                    </tr>
                  ) : (
                    result.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80">
                        {result.columns.map((col) => {
                          const val = row[col];
                          const isNum = typeof val === 'number';
                          return (
                            <td
                              key={col}
                              className={`px-4 py-2 font-mono whitespace-nowrap ${
                                isNum ? 'text-right tabular-nums text-slate-900' : 'text-slate-700'
                              }`}
                            >
                              {val === null ? (
                                <span className="text-slate-400 italic">NULL</span>
                              ) : typeof val === 'boolean' ? (
                                val ? 'true' : 'false'
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
