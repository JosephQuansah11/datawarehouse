export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type LessonStageKind =
  | 'storage-explorer'
  | 'sql-lab'
  | 'schema-builder'
  | 'index-simulator'
  | 'powerbi-folding'
  | 'powerbi-dax';

export type TableName =
  | 'bq_orders_raw'
  | 'fact_sales'
  | 'dim_customer'
  | 'dim_product'
  | 'dim_date'
  | 'dim_store';

export interface ColumnSchema {
  name: string;
  bqType: string;
  pgType: string;
  role: 'PK' | 'FK' | 'Measure' | 'Attribute' | 'Nested';
  description: string;
}

export interface TableSchema {
  name: TableName;
  layer: 'BigQuery Raw' | 'Star Dimension' | 'Star Fact';
  grain: string;
  columns: ColumnSchema[];
}

export interface SqlEvalResult {
  ok: boolean;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
  rowCount: number;
  executionMs: number;
  bytesScannedEstimate: string;
  dialectNotes: string[];
  error?: string;
  statementType: 'SELECT' | 'DML' | 'DDL';
  summaryMessage?: string;
}

export interface ValidationResult {
  passed: boolean;
  feedback: string;
  checks: {
    label: string;
    passed: boolean;
    detail: string;
  }[];
}

export interface SchemaRelation {
  id: string;
  fromTable: TableName;
  fromColumn: string;
  toTable: TableName;
  toColumn: string;
  cardinality: 'Many-to-One (*:1)' | 'One-to-Many (1:*)' | 'One-to-One (1:1)';
  filterDirection: 'Single' | 'Both';
}

export interface LessonStep {
  title: string;
  instruction: string;
}

export interface LessonDefinition {
  id: string;
  number: string;
  level: DifficultyLevel;
  title: string;
  subtitle: string;
  durationMinutes: number;
  pipelineFocus: string;
  stageKind: LessonStageKind;
  conceptSummary: string;
  bqComparisonNote: string;
  pgComparisonNote: string;
  pbiConnectionNote: string;
  steps: LessonStep[];
  starterCode?: string;
  solutionCode?: string;
  hints: string[];
  expectedTaskSummary: string;
  validateSql?: (query: string, result: SqlEvalResult) => ValidationResult;
  requiredRelations?: SchemaRelation[];
  foldingSteps?: {
    id: string;
    label: string;
    mFormula: string;
    foldsToPostgres: boolean;
    reason: string;
    pgSqlSnippet: string;
  }[];
  daxStarter?: string;
  daxSolution?: string;
  daxMeasureName?: string;
  validateDax?: (dax: string, computedValue: number | null) => ValidationResult;
}

export interface ReferenceItem {
  id: string;
  category: 'Functions' | 'Data Types' | 'Modeling & DDL' | 'Power BI & DAX';
  concept: string;
  bigQuerySyntax: string;
  postgresSyntax: string;
  powerBiNote: string;
  exampleSql: string;
}
