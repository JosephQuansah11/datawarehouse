import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Link2 } from 'lucide-react';
import { TABLE_SCHEMAS } from '../data/warehouseData';
import { SchemaRelation, TableName, ValidationResult } from '../types/warehouse';

interface SchemaBuilderStageProps {
  onComplete?: () => void;
  readOnlyMode?: boolean;
}

const DIM_TABLES: TableName[] = ['dim_customer', 'dim_product', 'dim_date', 'dim_store'];

const INITIAL_RELATIONS: SchemaRelation[] = [
  {
    id: 'rel-customer',
    fromTable: 'fact_sales',
    fromColumn: 'customer_key',
    toTable: 'dim_customer',
    toColumn: 'customer_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
  {
    id: 'rel-product',
    fromTable: 'fact_sales',
    fromColumn: 'product_key',
    toTable: 'dim_product',
    toColumn: 'product_key',
    cardinality: 'One-to-Many (1:*)', // Intentionally wrong for user to fix in lesson 04!
    filterDirection: 'Both',
  },
  {
    id: 'rel-date',
    fromTable: 'fact_sales',
    fromColumn: 'order_date', // Wrong column (natural date vs surrogate date_key)
    toTable: 'dim_date',
    toColumn: 'date_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
  {
    id: 'rel-store',
    fromTable: 'fact_sales',
    fromColumn: 'store_key',
    toTable: 'dim_store',
    toColumn: 'store_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Both',
  },
];

const IDEAL_RELATIONS: SchemaRelation[] = [
  {
    id: 'rel-customer',
    fromTable: 'fact_sales',
    fromColumn: 'customer_key',
    toTable: 'dim_customer',
    toColumn: 'customer_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
  {
    id: 'rel-product',
    fromTable: 'fact_sales',
    fromColumn: 'product_key',
    toTable: 'dim_product',
    toColumn: 'product_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
  {
    id: 'rel-date',
    fromTable: 'fact_sales',
    fromColumn: 'date_key',
    toTable: 'dim_date',
    toColumn: 'date_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
  {
    id: 'rel-store',
    fromTable: 'fact_sales',
    fromColumn: 'store_key',
    toTable: 'dim_store',
    toColumn: 'store_key',
    cardinality: 'Many-to-One (*:1)',
    filterDirection: 'Single',
  },
];

export const SchemaBuilderStage: React.FC<SchemaBuilderStageProps> = ({
  onComplete,
  readOnlyMode = false,
}) => {
  const [relations, setRelations] = useState<SchemaRelation[]>(
    readOnlyMode ? IDEAL_RELATIONS : INITIAL_RELATIONS
  );
  const [selectedDim, setSelectedDim] = useState<TableName>('dim_product');
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  const activeRel = relations.find((r) => r.toTable === selectedDim)!;

  const updateRel = (patch: Partial<SchemaRelation>) => {
    if (readOnlyMode) return;
    setRelations((prev) =>
      prev.map((r) => (r.toTable === selectedDim ? { ...r, ...patch } : r))
    );
  };

  const isRelValid = (rel: SchemaRelation): boolean => {
    const expectedFk: Record<string, string> = {
      dim_customer: 'customer_key',
      dim_product: 'product_key',
      dim_date: 'date_key',
      dim_store: 'store_key',
    };
    return (
      rel.fromColumn === expectedFk[rel.toTable] &&
      rel.toColumn === expectedFk[rel.toTable] &&
      rel.cardinality === 'Many-to-One (*:1)' &&
      rel.filterDirection === 'Single'
    );
  };

  const handleValidate = () => {
    const checks = relations.map((rel) => {
      const ok = isRelValid(rel);
      return {
        label: `fact_sales → ${rel.toTable}`,
        passed: ok,
        detail: ok
          ? `${rel.fromColumn} = ${rel.toColumn} (*:1, Single)`
          : `Check FK (${rel.fromColumn}), Cardinality (${rel.cardinality}), and Filter (${rel.filterDirection}).`,
      };
    });
    const passed = checks.every((c) => c.passed);
    setValidation({
      passed,
      feedback: passed
        ? 'Star Schema verified! Every dimension filters fact_sales cleanly via surrogate keys with zero bi-directional ambiguity.'
        : 'One or more relationships have incorrect keys, cardinality, or bi-directional cross-filtering.',
      checks,
    });
    if (passed && onComplete) onComplete();
  };

  const factCols = TABLE_SCHEMAS.fact_sales.columns.map((c) => c.name);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Visual Star Schema Canvas */}
        <div className="lg:col-span-7 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">PostgreSQL & Power BI Star Schema</h3>
              <p className="text-xs text-slate-500">
                Click any dimension node to inspect or fix its relationship with fact_sales.
              </p>
            </div>
          </div>

          {/* Clean architectural Star Schema grid with SVG connectors */}
          <div className="relative bg-slate-50 border border-slate-200 rounded-md p-5">
            <div className="grid grid-cols-3 gap-4 items-center">
              {/* Left Dimensions */}
              <div className="space-y-4">
                {(['dim_customer', 'dim_date'] as TableName[]).map((dim) => {
                  const rel = relations.find((r) => r.toTable === dim)!;
                  const valid = isRelValid(rel);
                  const selected = selectedDim === dim;
                  return (
                    <button
                      key={dim}
                      type="button"
                      onClick={() => setSelectedDim(dim)}
                      className={`w-full text-left p-3 rounded-md border transition-colors ${
                        selected
                          ? 'border-sky-600 bg-white ring-2 ring-sky-100'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">{dim}</span>
                        <span
                          className={`text-[11px] font-medium ${
                            valid ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {valid ? 'Valid' : 'Needs Fix'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">
                        PK: {rel.toColumn}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {rel.cardinality === 'Many-to-One (*:1)' ? '1 → *' : '* → 1'} · {rel.filterDirection}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Center Fact Table */}
              <div className="border border-slate-800 bg-slate-900 text-white rounded-md p-3.5">
                <div className="text-[11px] text-sky-300 font-medium">Central Fact Table</div>
                <div className="font-mono text-sm font-semibold mt-0.5">fact_sales</div>
                <div className="mt-2.5 pt-2.5 border-t border-slate-700 space-y-1 font-mono text-[11px] text-slate-300">
                  <div>sale_id (PK)</div>
                  <div className="text-sky-300">customer_key (FK)</div>
                  <div className="text-sky-300">product_key (FK)</div>
                  <div className="text-sky-300">date_key (FK)</div>
                  <div className="text-sky-300">store_key (FK)</div>
                  <div className="pt-1 text-slate-400">net_revenue, gross_profit</div>
                </div>
              </div>

              {/* Right Dimensions */}
              <div className="space-y-4">
                {(['dim_product', 'dim_store'] as TableName[]).map((dim) => {
                  const rel = relations.find((r) => r.toTable === dim)!;
                  const valid = isRelValid(rel);
                  const selected = selectedDim === dim;
                  return (
                    <button
                      key={dim}
                      type="button"
                      onClick={() => setSelectedDim(dim)}
                      className={`w-full text-left p-3 rounded-md border transition-colors ${
                        selected
                          ? 'border-sky-600 bg-white ring-2 ring-sky-100'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">{dim}</span>
                        <span
                          className={`text-[11px] font-medium ${
                            valid ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {valid ? 'Valid' : 'Needs Fix'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono">
                        PK: {rel.toColumn}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {rel.cardinality === 'Many-to-One (*:1)' ? '1 → *' : '* → 1'} · {rel.filterDirection}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Relationship Property Inspector */}
        <div className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Link2 className="w-4 h-4 text-sky-600" />
                <span>Relationship Inspector</span>
              </div>
              <span className="font-mono text-xs text-slate-500">{selectedDim}</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Fact Table Foreign Key (fact_sales)
                </label>
                <select
                  value={activeRel.fromColumn}
                  disabled={readOnlyMode}
                  onChange={(e) => updateRel({ fromColumn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                >
                  {factCols.map((c) => (
                    <option key={c} value={c}>
                      fact_sales.{c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Dimension Primary Key ({selectedDim})
                </label>
                <select
                  value={activeRel.toColumn}
                  disabled={readOnlyMode}
                  onChange={(e) => updateRel({ toColumn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
                >
                  {TABLE_SCHEMAS[selectedDim].columns.map((c) => (
                    <option key={c.name} value={c.name}>
                      {selectedDim}.{c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Cardinality</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Many-to-One (*:1)', 'One-to-Many (1:*)'] as const).map((card) => (
                    <button
                      key={card}
                      type="button"
                      disabled={readOnlyMode}
                      onClick={() => updateRel({ cardinality: card })}
                      className={`px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                        activeRel.cardinality === card
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {card}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Power BI Cross-Filter Direction
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Single', 'Both'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      disabled={readOnlyMode}
                      onClick={() => updateRel({ filterDirection: dir })}
                      className={`px-3 py-2 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                        activeRel.filterDirection === dir
                          ? 'bg-sky-700 text-white border-sky-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="font-medium text-slate-800">PostgreSQL DDL Equivalent:</span>
              <pre className="mt-1.5 bg-slate-900 text-slate-100 p-2.5 rounded font-mono text-[11px] overflow-x-auto">
                {`FOREIGN KEY (${activeRel.fromColumn})\n  REFERENCES ${selectedDim}(${activeRel.toColumn})`}
              </pre>
            </div>
          </div>

          {!readOnlyMode && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleValidate}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap"
              >
                Validate Star Schema Model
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
                  <ul className="space-y-1">
                    {validation.checks.map((c) => (
                      <li key={c.label}>
                        <span className="font-semibold">{c.passed ? 'PASS' : 'FIX'}</span> · {c.label}: {c.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
