import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { REFERENCE_MATRIX } from '../data/referenceData';
import { ReferenceItem } from '../types/warehouse';

interface ReferenceViewProps {
  onLoadInSqlLab: (sql: string) => void;
}

const CATEGORIES: Array<'All' | ReferenceItem['category']> = [
  'All',
  'Functions',
  'Data Types',
  'Modeling & DDL',
  'Power BI & DAX',
];

export const ReferenceView: React.FC<ReferenceViewProps> = ({ onLoadInSqlLab }) => {
  const [category, setCategory] = useState<'All' | ReferenceItem['category']>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filtered = REFERENCE_MATRIX.filter((item) => {
    const matchesCat = category === 'All' || item.category === category;
    const q = searchQuery.trim().toLowerCase();
    const matchesText =
      !q ||
      item.concept.toLowerCase().includes(q) ||
      item.bigQuerySyntax.toLowerCase().includes(q) ||
      item.postgresSyntax.toLowerCase().includes(q) ||
      item.powerBiNote.toLowerCase().includes(q);
    return matchesCat && matchesText;
  });

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
            BigQuery to PostgreSQL & Power BI Translation Matrix
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Look up syntax equivalents across cloud analytical SQL, PostgreSQL data warehousing, and Power BI DAX.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter syntax or concept..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>
      </div>

      {/* Interactive Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Reference Table */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                <th className="px-4 py-3 font-semibold">Concept</th>
                <th className="px-4 py-3 font-semibold">BigQuery Standard SQL</th>
                <th className="px-4 py-3 font-semibold">PostgreSQL Equivalent</th>
                <th className="px-4 py-3 font-semibold">Power BI Impact</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No matching patterns found. Try clearing the search filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-900">{item.concept}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.category}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                      {item.bigQuerySyntax}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-sky-900 font-medium">
                      {item.postgresSyntax}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 max-w-xs">
                      {item.powerBiNote}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onLoadInSqlLab(item.exampleSql)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 border border-slate-200 hover:border-sky-300 bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Try in SQL Lab</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
