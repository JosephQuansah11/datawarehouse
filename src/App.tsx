import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Lightbulb,
  Menu,
  RotateCcw,
  X,
} from 'lucide-react';
import { CURRICULUM_LESSONS } from './data/curriculum';
import { DifficultyLevel, LessonDefinition } from './types/warehouse';
import { StorageExplorerStage } from './components/StorageExplorerStage';
import { SqlWorkbenchStage } from './components/SqlWorkbenchStage';
import { SchemaBuilderStage } from './components/SchemaBuilderStage';
import { IndexSimulatorStage } from './components/IndexSimulatorStage';
import { PowerBiFoldingStage } from './components/PowerBiFoldingStage';
import { PowerBiDaxStage } from './components/PowerBiDaxStage';
import { ReferenceView } from './components/ReferenceView';

type ActiveTab = 'curriculum' | 'sql-lab' | 'powerbi-studio' | 'reference';

const STORAGE_COMPLETED_KEY = 'schemacraft_completed_lessons_v1';
const STORAGE_ACTIVE_KEY = 'schemacraft_active_lesson_v1';

const LEVELS: DifficultyLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

const FREEFORM_SQL_PRESETS = [
  {
    label: 'Monthly Revenue by Region',
    sql: `SELECT
  DATE_TRUNC('month', f.order_date) AS order_month,
  s.region,
  SUM(f.net_revenue) AS total_revenue,
  ROUND(SUM(f.gross_profit) / NULLIF(SUM(f.net_revenue), 0) * 100, 1) AS margin_pct
FROM fact_sales f
INNER JOIN dim_store s ON f.store_key = s.store_key
GROUP BY DATE_TRUNC('month', f.order_date), s.region
ORDER BY order_month DESC, total_revenue DESC;`,
  },
  {
    label: 'Flatten BigQuery JSONB Orders',
    sql: `SELECT
  o.order_id,
  o.customer_name,
  o.region,
  item->>'sku' AS sku,
  (item->>'qty')::INTEGER AS qty,
  (item->>'unit_price')::NUMERIC AS unit_price
FROM bq_orders_raw o
CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item
ORDER BY o.order_id, sku;`,
  },
  {
    label: 'SCD Type 2 Customer History',
    sql: `SELECT
  c.customer_id,
  c.full_name,
  c.segment,
  c.is_current,
  SUM(f.net_revenue) AS lifetime_revenue
FROM fact_sales f
INNER JOIN dim_customer c ON f.customer_key = c.customer_key
GROUP BY c.customer_id, c.full_name, c.segment, c.is_current
ORDER BY lifetime_revenue DESC;`,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('curriculum');
  const [activeLessonId, setActiveLessonId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_KEY) || CURRICULUM_LESSONS[0].id;
    } catch {
      return CURRICULUM_LESSONS[0].id;
    }
  });
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COMPLETED_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [freeformSql, setFreeformSql] = useState<string>(FREEFORM_SQL_PRESETS[0].sql);
  const [studioMode, setStudioMode] = useState<'dax-canvas' | 'star-schema'>('dax-canvas');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COMPLETED_KEY, JSON.stringify(completedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [completedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, activeLessonId);
    } catch {
      // Ignore storage quota errors
    }
    setRevealedHints(0);
  }, [activeLessonId]);

  const activeIndex = Math.max(
    0,
    CURRICULUM_LESSONS.findIndex((l) => l.id === activeLessonId)
  );
  const activeLesson: LessonDefinition = CURRICULUM_LESSONS[activeIndex];
  const nextLesson = CURRICULUM_LESSONS[activeIndex + 1] ?? null;

  const markLessonComplete = (lessonId: string) => {
    setCompletedIds((prev) => (prev.includes(lessonId) ? prev : [...prev, lessonId]));
  };

  const handleSelectLesson = (id: string) => {
    setActiveLessonId(id);
    setActiveTab('curriculum');
    setMobileSidebarOpen(false);
  };

  const handlePrimaryHeaderAction = () => {
    if (activeTab !== 'curriculum') {
      setActiveTab('curriculum');
      return;
    }
    if (nextLesson) {
      setActiveLessonId(nextLesson.id);
    } else {
      setActiveTab('powerbi-studio');
    }
  };

  const handleResetProgress = () => {
    setCompletedIds([]);
    setCheckedSteps({});
    setActiveLessonId(CURRICULUM_LESSONS[0].id);
  };

  const toggleStepDone = (idx: number) => {
    const key = `${activeLesson.id}-${idx}`;
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLoadReferenceSql = (sql: string) => {
    setFreeformSql(sql);
    setActiveTab('sql-lab');
  };

  const completionPct = Math.round((completedIds.length / CURRICULUM_LESSONS.length) * 100);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          {activeTab === 'curriculum' && (
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle curriculum menu"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('curriculum');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SchemaCraft
          </a>
        </div>

        {/* Zone 2: 4 clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {(
            [
              { id: 'curriculum', label: 'Curriculum' },
              { id: 'sql-lab', label: 'SQL Lab' },
              { id: 'powerbi-studio', label: 'Power BI Studio' },
              { id: 'reference', label: 'Reference' },
            ] as const
          ).map((nav) => {
            const isActive = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-sky-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {nav.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handlePrimaryHeaderAction}
            className="px-4 py-2 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {activeTab !== 'curriculum'
              ? 'Resume Curriculum'
              : nextLesson
                ? 'Next Lesson'
                : 'Open BI Studio'}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Strip (visible below md) */}
      <div className="md:hidden border-b border-slate-200 bg-white px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
        {(
          [
            { id: 'curriculum', label: 'Curriculum' },
            { id: 'sql-lab', label: 'SQL Lab' },
            { id: 'powerbi-studio', label: 'Power BI Studio' },
            { id: 'reference', label: 'Reference' },
          ] as const
        ).map((nav) => (
          <button
            key={nav.id}
            type="button"
            onClick={() => setActiveTab(nav.id)}
            className={`py-1 whitespace-nowrap shrink-0 ${
              activeTab === nav.id ? 'text-sky-700 font-semibold' : 'text-slate-600'
            }`}
          >
            {nav.label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      {activeTab === 'curriculum' && (
        <div className="flex-1 flex relative max-w-[1440px] w-full mx-auto">
          {/* Curriculum Sidebar */}
          <aside
            className={`${
              mobileSidebarOpen ? 'block fixed inset-y-14 left-0 z-20 shadow-lg' : 'hidden'
            } lg:block lg:static w-72 shrink-0 border-r border-slate-200 bg-white overflow-y-auto`}
          >
            <div className="p-5 border-b border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">Learning Path Progress</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {completedIds.length}/{CURRICULUM_LESSONS.length}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                <div
                  className="h-full bg-sky-700 transition-all duration-200"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>BigQuery → PostgreSQL → Power BI</span>
                {completedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetProgress}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 space-y-6">
              {LEVELS.map((level) => {
                const levelLessons = CURRICULUM_LESSONS.filter((l) => l.level === level);
                return (
                  <div key={level} className="space-y-1.5">
                    <div className="px-2 text-xs font-semibold text-slate-500">{level} Track</div>
                    <div className="space-y-1">
                      {levelLessons.map((lesson) => {
                        const isActive = lesson.id === activeLesson.id;
                        const isDone = completedIds.includes(lesson.id);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => handleSelectLesson(lesson.id)}
                            className={`w-full text-left px-2.5 py-2 rounded-md transition-colors flex items-start gap-2.5 ${
                              isActive
                                ? 'bg-sky-50 text-sky-950'
                                : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isActive ? 'text-sky-700' : 'text-slate-300'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-medium leading-snug">
                                {lesson.number}. {lesson.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {lesson.pipelineFocus} · {lesson.durationMinutes} min
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Main Interactive Learning Stage */}
          <main className="flex-1 min-w-0 p-5 sm:p-7 space-y-6">
            {/* Lesson Header */}
            <div className="space-y-2 border-b border-slate-200 pb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sky-800">{activeLesson.level}</span>
                  <span aria-hidden="true">·</span>
                  <span>Lesson {activeLesson.number} of {CURRICULUM_LESSONS.length}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLesson.pipelineFocus}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeLesson.durationMinutes} min</span>
                </div>

                {completedIds.includes(activeLesson.id) && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Completed</span>
                  </div>
                )}
              </div>

              <h1 className="text-2xl sm:text-[26px] font-semibold text-slate-900 tracking-tight text-balance max-w-3xl">
                {activeLesson.number}. {activeLesson.title}
              </h1>
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                {activeLesson.subtitle}
              </p>
            </div>

            {/* Interactive Exercise Stage */}
            <section aria-label="Interactive Warehouse Workbench">
              {activeLesson.stageKind === 'storage-explorer' && (
                <StorageExplorerStage
                  isCompleted={completedIds.includes(activeLesson.id)}
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
              {activeLesson.stageKind === 'sql-lab' && (
                <SqlWorkbenchStage
                  lesson={activeLesson}
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
              {activeLesson.stageKind === 'schema-builder' && (
                <SchemaBuilderStage
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
              {activeLesson.stageKind === 'index-simulator' && (
                <IndexSimulatorStage
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
              {activeLesson.stageKind === 'powerbi-folding' && (
                <PowerBiFoldingStage
                  lesson={activeLesson}
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
              {activeLesson.stageKind === 'powerbi-dax' && (
                <PowerBiDaxStage
                  lesson={activeLesson}
                  onComplete={() => markLessonComplete(activeLesson.id)}
                />
              )}
            </section>

            {/* Step-by-Step Guide & Hints Deck */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              {/* Guided Steps */}
              <div className="lg:col-span-7 border border-slate-200 bg-white rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">Step-by-Step Guidance</h2>
                  <span className="text-xs text-slate-500">Click steps to mark as read</span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeLesson.conceptSummary}
                </p>

                <div className="divide-y divide-slate-100">
                  {activeLesson.steps.map((step, idx) => {
                    const stepDone = Boolean(checkedSteps[`${activeLesson.id}-${idx}`]);
                    return (
                      <button
                        key={step.title}
                        type="button"
                        onClick={() => toggleStepDone(idx)}
                        className="w-full text-left py-3 first:pt-1 last:pb-1 flex items-start gap-3 group"
                      >
                        <span
                          className={`w-5 h-5 rounded-full text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 mt-0.5 border ${
                            stepDone
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-slate-50 border-slate-300 text-slate-700 group-hover:border-sky-600'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-slate-900">{step.title}</div>
                          <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            {step.instruction}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exercise Goal, Progressive Hints & Next Step */}
              <div className="lg:col-span-5 border border-slate-200 bg-white rounded-lg p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Exercise Goal</h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {activeLesson.expectedTaskSummary}
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                        <span>Hints ({revealedHints}/{activeLesson.hints.length})</span>
                      </span>
                      {revealedHints < activeLesson.hints.length && (
                        <button
                          type="button"
                          onClick={() => setRevealedHints((h) => h + 1)}
                          className="text-xs font-medium text-sky-700 hover:text-sky-900"
                        >
                          Reveal Next Hint
                        </button>
                      )}
                    </div>

                    {revealedHints > 0 && (
                      <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                        {activeLesson.hints.slice(0, revealedHints).map((hint, i) => (
                          <li key={i} className="leading-relaxed">
                            {hint}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {nextLesson && (
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 truncate">
                      Up next: <span className="font-medium text-slate-800">{nextLesson.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectLesson(nextLesson.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-200 hover:border-slate-300 bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Continue</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Flat 3-Engine Architecture Comparison Strip */}
            <section className="border border-slate-200 bg-white rounded-lg grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              <div className="p-4 space-y-1">
                <div className="text-xs font-semibold text-slate-900">BigQuery Pattern</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeLesson.bqComparisonNote}
                </p>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-xs font-semibold text-slate-900">PostgreSQL Pattern</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeLesson.pgComparisonNote}
                </p>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-xs font-semibold text-slate-900">Power BI Impact</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeLesson.pbiConnectionNote}
                </p>
              </div>
            </section>
          </main>
        </div>
      )}

      {/* Freeform SQL Lab View */}
      {activeTab === 'sql-lab' && (
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
                Interactive Warehouse SQL Lab
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Query the pre-loaded BigQuery raw table and PostgreSQL Star Schema tables directly in your browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {FREEFORM_SQL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setFreeformSql(p.sql)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white hover:border-slate-300 rounded-md text-slate-700 whitespace-nowrap shrink-0"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <SqlWorkbenchStage initialSql={freeformSql} isFreeform />
        </main>
      )}

      {/* Power BI Studio & Full Star Schema View */}
      {activeTab === 'powerbi-studio' && (
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
                Power BI Semantic Layer & Star Schema Studio
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Test DAX measures with live slicers and inspect the PostgreSQL DirectQuery SQL and Star Schema model.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setStudioMode('dax-canvas')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  studioMode === 'dax-canvas'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Report & DAX Canvas
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('star-schema')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  studioMode === 'star-schema'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Star Schema Diagram
              </button>
            </div>
          </div>

          {studioMode === 'dax-canvas' ? (
            <PowerBiDaxStage sandboxMode />
          ) : (
            <SchemaBuilderStage readOnlyMode />
          )}
        </main>
      )}

      {/* Reference Matrix View */}
      {activeTab === 'reference' && <ReferenceView onLoadInSqlLab={handleLoadReferenceSql} />}
    </div>
  );
}
