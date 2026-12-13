import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Database, Layers } from 'lucide-react';
import { ValidationResult } from '../types/warehouse';

interface StorageExplorerStageProps {
  onComplete: () => void;
  isCompleted: boolean;
}

const ALL_COLUMNS = [
  { name: 'sale_id', sizeGb: 4.2 },
  { name: 'order_date', sizeGb: 3.1 },
  { name: 'customer_key', sizeGb: 4.0 },
  { name: 'product_key', sizeGb: 4.0 },
  { name: 'store_key', sizeGb: 2.5 },
  { name: 'quantity', sizeGb: 3.2 },
  { name: 'net_revenue', sizeGb: 5.5 },
  { name: 'gross_profit', sizeGb: 5.5 },
];

const PARTITIONS = [
  { id: '2023', label: 'FY 2023 Partition', rowsM: 12 },
  { id: '2024', label: 'FY 2024 Partition', rowsM: 18 },
  { id: '2025', label: 'FY 2025 Partition', rowsM: 20 },
];

export const StorageExplorerStage: React.FC<StorageExplorerStageProps> = ({
  onComplete,
  isCompleted,
}) => {
  const [engine, setEngine] = useState<'bigquery' | 'postgres'>('bigquery');
  const [useSelectStar, setUseSelectStar] = useState<boolean>(true);
  const [selectedCols, setSelectedCols] = useState<string[]>(['order_date', 'net_revenue']);
  const [partitionFilter2025, setPartitionFilter2025] = useState<boolean>(false);
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  const totalTableGb = ALL_COLUMNS.reduce((acc, c) => acc + c.sizeGb, 0); // 32 GB
  const activeCols = useSelectStar ? ALL_COLUMNS.map((c) => c.name) : selectedCols;
  const activeColGb = ALL_COLUMNS.filter((c) => activeCols.includes(c.name)).reduce(
    (acc, c) => acc + c.sizeGb,
    0
  );

  const partitionRatio = partitionFilter2025 ? 0.4 : 1.0; // 2025 is 20M / 50M = 40%
  const bqScannedGb = Math.round(activeColGb * partitionRatio * 10) / 10;
  const bqScanPct = Math.round((bqScannedGb / totalTableGb) * 100);

  // PostgreSQL row-oriented heap reads full 8KB pages across all columns unless partition pruned
  const pgScannedGb = Math.round(totalTableGb * partitionRatio * 10) / 10;
  const pgScanPct = Math.round((pgScannedGb / totalTableGb) * 100);

  const toggleCol = (colName: string) => {
    if (useSelectStar) return;
    setSelectedCols((prev) =>
      prev.includes(colName) ? (prev.length > 1 ? prev.filter((c) => c !== colName) : prev) : [...prev, colName]
    );
  };

  const handleVerify = () => {
    const noStar = !useSelectStar;
    const prunedCols = activeCols.length <= 3;
    const prunedPart = partitionFilter2025;
    const under30 = bqScanPct <= 30;

    const checks = [
      {
        label: 'Avoided SELECT * projection',
        passed: noStar && prunedCols,
        detail: noStar && prunedCols ? `Selected ${activeCols.length} explicit columns.` : 'Disable SELECT * and keep 3 or fewer columns selected.',
      },
      {
        label: 'Enabled partition pruning (FY 2025)',
        passed: prunedPart,
        detail: prunedPart ? 'Eliminated 60% of historical partitions.' : 'Enable Fiscal Year = 2025 partition filter.',
      },
      {
        label: 'BigQuery scan footprint <= 30%',
        passed: under30,
        detail: `Current BigQuery scan: ${bqScanPct}% (${bqScannedGb} GB of ${totalTableGb} GB).`,
      },
    ];

    const passed = checks.every((c) => c.passed);
    setValidation({
      passed,
      feedback: passed
        ? 'Optimization verified. Columnar pruning plus partition filtering cut BigQuery scan bytes dramatically.'
        : 'Adjust your query controls above until BigQuery bytes scanned drops to 30% or below.',
      checks,
    });
    if (passed) onComplete();
  };

  const generatedPreviewSql = `SELECT ${useSelectStar ? '*' : activeCols.join(', ')}\nFROM fact_sales${
    partitionFilter2025 ? "\nWHERE order_date >= '2025-01-01'" : ''
  };`;

  return (
    <div className="space-y-6">
      {/* Top interactive controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white p-4 rounded-lg">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setEngine('bigquery')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              engine === 'bigquery'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            BigQuery Columnar (Capacitor)
          </button>
          <button
            type="button"
            onClick={() => setEngine('postgres')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              engine === 'postgres'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PostgreSQL Row Heap (8KB Pages)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useSelectStar}
              onChange={(e) => setUseSelectStar(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
            />
            <span>Use SELECT *</span>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={partitionFilter2025}
              onChange={(e) => setPartitionFilter2025(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
            />
            <span>Partition Filter (FY 2025)</span>
          </label>
        </div>
      </div>

      {/* Interactive Storage Block Visualizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {engine === 'bigquery'
                  ? 'Columnar Storage Blocks (Click columns to project)'
                  : 'Row-Oriented 8KB Heap Pages (Columns stored inline)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {engine === 'bigquery'
                  ? 'BigQuery reads only the highlighted column stripes inside active partitions.'
                  : 'PostgreSQL sequential scans load entire row pages regardless of how few columns are in SELECT.'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xl font-semibold text-slate-900 tabular-nums">
                {engine === 'bigquery' ? `${bqScannedGb} GB` : `${pgScannedGb} GB`}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {engine === 'bigquery' ? `${bqScanPct}% bytes scanned` : `${pgScanPct}% heap pages read`}
              </div>
            </div>
          </div>

          {/* Partitions x Columns Matrix */}
          <div className="space-y-3">
            {PARTITIONS.map((part) => {
              const partActive = !partitionFilter2025 || part.id === '2025';
              return (
                <div
                  key={part.id}
                  className={`border rounded-md p-3 transition-opacity ${
                    partActive ? 'border-slate-200 bg-slate-50/70' : 'border-slate-200/70 bg-slate-50/30 opacity-45'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-medium text-slate-800">{part.label}</span>
                    <span className="text-slate-500 tabular-nums">
                      {partActive ? `${part.rowsM}M rows active` : `${part.rowsM}M rows pruned`}
                    </span>
                  </div>

                  {engine === 'bigquery' ? (
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                      {ALL_COLUMNS.map((col) => {
                        const isColRead = partActive && activeCols.includes(col.name);
                        return (
                          <button
                            key={col.name}
                            type="button"
                            onClick={() => toggleCol(col.name)}
                            disabled={useSelectStar}
                            title={`Toggle ${col.name} (${col.sizeGb} GB)`}
                            className={`px-2 py-2.5 rounded text-left border transition-colors ${
                              isColRead
                                ? 'bg-sky-600 text-white border-sky-700'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            } ${useSelectStar ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <div className="font-mono text-[11px] font-medium truncate">{col.name}</div>
                            <div
                              className={`text-[10px] tabular-nums mt-0.5 ${
                                isColRead ? 'text-sky-100' : 'text-slate-400'
                              }`}
                            >
                              {col.sizeGb} GB
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {[1, 2].map((pageIdx) => (
                        <div
                          key={pageIdx}
                          className={`flex items-center justify-between px-3 py-2 rounded border font-mono text-xs ${
                            partActive
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          <span className="truncate">
                            8KB Page #{pageIdx}: [{ALL_COLUMNS.map((c) => c.name).join(' | ')}]
                          </span>
                          <span className="shrink-0 ml-2 tabular-nums">
                            {partActive ? 'READ ALL COLS' : 'PRUNED'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right summary & query preview */}
        <div className="lg:col-span-4 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              {engine === 'bigquery' ? (
                <Layers className="w-4 h-4 text-sky-600" />
              ) : (
                <Database className="w-4 h-4 text-sky-600" />
              )}
              <span>Live Query Impact</span>
            </div>

            <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-md font-mono text-xs overflow-x-auto leading-relaxed">
              {generatedPreviewSql}
            </pre>

            <div className="space-y-2.5 pt-1 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">BigQuery Bytes Scanned</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {bqScannedGb} GB ({bqScanPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">PostgreSQL Heap Pages</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {pgScannedGb} GB ({pgScanPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Power BI Import Tip</span>
                <span className="font-medium text-slate-700">Drop unused columns early</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleVerify}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap"
            >
              {isCompleted ? 'Re-Verify Optimization' : 'Verify Scan Optimization'}
            </button>

            {validation && (
              <div
                className={`p-3 rounded-md border text-xs space-y-2 ${
                  validation.passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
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
          </div>
        </div>
      </div>
    </div>
  );
};
