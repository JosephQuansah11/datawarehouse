import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Gauge } from 'lucide-react';
import { ValidationResult } from '../types/warehouse';

interface IndexSimulatorStageProps {
  onComplete: () => void;
}

type IndexStrategy = 'seq_scan' | 'btree' | 'partition_brin' | 'bq_partition';

export const IndexSimulatorStage: React.FC<IndexSimulatorStageProps> = ({ onComplete }) => {
  const [rowsMillions, setRowsMillions] = useState<number>(25);
  const [selectivityPct, setSelectivityPct] = useState<number>(40);
  const [strategy, setStrategy] = useState<IndexStrategy>('seq_scan');
  const [indexSql, setIndexSql] = useState<string>(
    'CREATE INDEX idx_fact_sales_date ON fact_sales USING BRIN (order_date);'
  );
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  // Realistic cost physics
  const computeMetrics = () => {
    const baseMsPerM = 140;
    if (strategy === 'seq_scan') {
      const latency = Math.round(rowsMillions * baseMsPerM);
      return {
        latencyMs: latency,
        indexSizeMb: 0,
        scanRatioPct: 100,
        planLabel: 'Parallel Seq Scan on fact_sales',
      };
    }
    if (strategy === 'btree') {
      const latency = Math.round(
        selectivityPct > 25 ? rowsMillions * 55 : Math.max(45, rowsMillions * selectivityPct * 0.9)
      );
      return {
        latencyMs: latency,
        indexSizeMb: Math.round(rowsMillions * 21.4),
        scanRatioPct: selectivityPct,
        planLabel: selectivityPct > 25 ? 'Bitmap Heap Scan (Index Heavy)' : 'Index Scan using idx_btree_date',
      };
    }
    if (strategy === 'partition_brin') {
      const latency = Math.round(Math.max(24, rowsMillions * (selectivityPct / 100) * 18));
      return {
        latencyMs: latency,
        indexSizeMb: Math.max(1, Math.round(rowsMillions * 0.08 * 10) / 10),
        scanRatioPct: Math.min(100, selectivityPct + 2),
        planLabel: 'Partition Prune + BRIN Bitmap Heap Scan',
      };
    }
    // BigQuery Partition + Cluster
    const latency = Math.round(Math.max(190, 160 + rowsMillions * (selectivityPct / 100) * 9));
    return {
      latencyMs: latency,
      indexSizeMb: 0,
      scanRatioPct: selectivityPct,
      planLabel: 'Capacitor Partition Pruning + Cluster Filter',
    };
  };

  const metrics = computeMetrics();
  const isFast = metrics.latencyMs <= 250;

  const handleVerify = () => {
    const validScale = rowsMillions >= 10;
    const validSelectivity = selectivityPct <= 15;
    const usesBrinStrategy = strategy === 'partition_brin';
    const validSql = /CREATE\s+INDEX[\s\S]+USING\s+BRIN\s*\(\s*order_date\s*\)/i.test(indexSql);

    const checks = [
      {
        label: 'Tested at scale (>= 10M fact rows)',
        passed: validScale,
        detail: `Current volume: ${rowsMillions}M rows.`,
      },
      {
        label: 'Selected PostgreSQL Range Partition + BRIN',
        passed: usesBrinStrategy,
        detail: usesBrinStrategy
          ? `BRIN footprint is only ${metrics.indexSizeMb} MB.`
          : 'Switch strategy to PostgreSQL Range Partition + BRIN.',
      },
      {
        label: 'Selective Power BI Date Window (<= 15%)',
        passed: validSelectivity && isFast,
        detail: `Selectivity ${selectivityPct}% yields ${metrics.latencyMs} ms DirectQuery response.`,
      },
      {
        label: 'Valid PostgreSQL BRIN DDL',
        passed: validSql,
        detail: validSql
          ? 'USING BRIN (order_date) syntax verified.'
          : 'Write CREATE INDEX ... ON fact_sales USING BRIN (order_date);',
      },
    ];

    const passed = checks.every((c) => c.passed);
    setValidation({
      passed,
      feedback: passed
        ? 'Verified! Range partitioning plus BRIN achieves sub-250ms Power BI DirectQuery speed with minimal RAM overhead.'
        : 'Tune the scale, BRIN strategy, and date selectivity to reach optimal DirectQuery latency.',
      checks,
    });
    if (passed) onComplete();
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Controls */}
        <div className="lg:col-span-6 border border-slate-200 bg-white rounded-lg p-5 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Gauge className="w-4 h-4 text-sky-600" />
            <span>Warehouse Scale & Access Strategy</span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="rows-slider" className="font-medium text-slate-700">
                  Fact Table Volume
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {rowsMillions}M rows
                </span>
              </div>
              <input
                id="rows-slider"
                type="range"
                min={1}
                max={50}
                value={rowsMillions}
                onChange={(e) => setRowsMillions(Number(e.target.value))}
                className="w-full accent-sky-700"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums mt-0.5">
                <span>1M</span>
                <span>25M</span>
                <span>50M</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="selectivity-slider" className="font-medium text-slate-700">
                  Power BI Date Slicer Selectivity
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {selectivityPct}% of history
                </span>
              </div>
              <input
                id="selectivity-slider"
                type="range"
                min={5}
                max={100}
                step={5}
                value={selectivityPct}
                onChange={(e) => setSelectivityPct(Number(e.target.value))}
                className="w-full accent-sky-700"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums mt-0.5">
                <span>5% (1 month)</span>
                <span>50%</span>
                <span>100% (Full)</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-700">Storage & Indexing Mode</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    { id: 'seq_scan', label: 'PostgreSQL Seq Scan' },
                    { id: 'btree', label: 'PostgreSQL B-Tree Index' },
                    { id: 'partition_brin', label: 'Range Partition + BRIN' },
                    { id: 'bq_partition', label: 'BigQuery Partition + Cluster' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStrategy(opt.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap ${
                      strategy === opt.id
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Telemetry & DDL Check */}
        <div className="lg:col-span-6 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">Simulated Execution Plan</span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  isFast ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isFast ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                <span>{isFast ? 'Nominal (< 250ms)' : 'Slow DirectQuery'}</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100">
              <div>
                <div className="text-[11px] text-slate-500">Query Latency</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                  {metrics.latencyMs.toLocaleString()} ms
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Index RAM Size</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                  {metrics.indexSizeMb} MB
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Data Scanned</div>
                <div className="text-lg font-semibold text-slate-900 tabular-nums mt-0.5">
                  {metrics.scanRatioPct}%
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">Planner Node: </span>
              <span className="font-mono">{metrics.planLabel}</span>
            </div>

            <div>
              <label htmlFor="brin-ddl" className="block text-xs font-medium text-slate-700 mb-1.5">
                PostgreSQL BRIN Index Statement
              </label>
              <input
                id="brin-ddl"
                type="text"
                value={indexSql}
                onChange={(e) => setIndexSql(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 text-slate-100 font-mono text-xs rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleVerify}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap"
            >
              Verify Indexing & Latency Target
            </button>

            {validation && (
              <div
                className={`p-3 rounded-md border text-xs space-y-1.5 ${
                  validation.passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5">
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
