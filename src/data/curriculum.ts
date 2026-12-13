import { LessonDefinition } from '../types/warehouse';

export const CURRICULUM_LESSONS: LessonDefinition[] = [
  {
    id: 'beg-storage-architecture',
    number: '01',
    level: 'Beginner',
    title: 'Columnar BigQuery vs. Row-Oriented PostgreSQL',
    subtitle: 'Understand why SELECT * hurts BigQuery billing and how PostgreSQL 8KB heap pages behave.',
    durationMinutes: 10,
    pipelineFocus: 'Storage & Scan Cost',
    stageKind: 'storage-explorer',
    conceptSummary:
      'BigQuery stores columns separately in Capacitor files, charging per byte scanned across selected columns. PostgreSQL stores entire rows together in 8KB heap pages, making selective indexes and narrow tables critical for analytical speed.',
    bqComparisonNote:
      'Selecting 2 of 8 columns in BigQuery scans only ~25% of table bytes—provided you avoid SELECT * and filter on a partition column.',
    pgComparisonNote:
      'PostgreSQL reads full 8KB pages containing all columns of a row unless an Index-Only Scan covers your query.',
    pbiConnectionNote:
      'Power BI Import mode loads compressed columnar segments into VertiPaq memory, mimicking BigQuery column pruning.',
    expectedTaskSummary:
      'Reduce the simulated BigQuery scan below 30% by disabling SELECT * and enabling date partition pruning.',
    steps: [
      {
        title: 'Compare Columnar vs. Heap Storage',
        instruction:
          'Toggle between BigQuery Columnar and PostgreSQL Heap modes in the stage to observe which blocks get read during an analytical query.',
      },
      {
        title: 'Prune Unused Columns',
        instruction:
          'Turn off SELECT * and select only order_date and net_revenue to watch BigQuery bytes scanned drop dramatically.',
      },
      {
        title: 'Apply Partition Pruning',
        instruction:
          'Enable the Fiscal Year = 2025 partition filter to eliminate historical partitions before any scan occurs.',
      },
    ],
    hints: [
      'Start by unchecking "Use SELECT *" in the query simulation controls.',
      'Select 3 or fewer columns (such as order_date and net_revenue) and enable Partition Filter.',
    ],
  },
  {
    id: 'beg-dialect-translation',
    number: '02',
    level: 'Beginner',
    title: 'Translating BigQuery SQL to PostgreSQL',
    subtitle: 'Convert backticks, SAFE_DIVIDE, IFNULL, and reversed DATE_TRUNC arguments into ANSI PostgreSQL.',
    durationMinutes: 15,
    pipelineFocus: 'BigQuery → PostgreSQL',
    stageKind: 'sql-lab',
    conceptSummary:
      'Migrating analytics queries from BigQuery Standard SQL to PostgreSQL requires updating identifier quoting, null-safe division, and date truncation argument ordering.',
    bqComparisonNote:
      'BigQuery uses backticks (`table`), SAFE_DIVIDE(num, den), IFNULL(a, b), and DATE_TRUNC(date_col, MONTH).',
    pgComparisonNote:
      'PostgreSQL uses unquoted lowercase or double quotes ("table"), num / NULLIF(den, 0), COALESCE(a, b), and DATE_TRUNC(\'month\', date_col).',
    pbiConnectionNote:
      'Power BI native PostgreSQL queries fail immediately if BigQuery-specific functions remain in SQL views.',
    expectedTaskSummary:
      'Fix the starter BigQuery query so it runs in PostgreSQL and returns monthly net revenue and gross margin % by region.',
    starterCode: `-- Broken BigQuery syntax pasted into PostgreSQL:
-- Fix backticks, DATE_TRUNC argument order, and SAFE_DIVIDE!
SELECT
  DATE_TRUNC(f.order_date, MONTH) AS order_month,
  s.region,
  SUM(f.net_revenue) AS total_revenue,
  ROUND(SAFE_DIVIDE(SUM(f.gross_profit), SUM(f.net_revenue)) * 100, 1) AS margin_pct
FROM \`fact_sales\` f
INNER JOIN \`dim_store\` s ON f.store_key = s.store_key
GROUP BY 1, 2
ORDER BY order_month DESC, total_revenue DESC;`,
    solutionCode: `SELECT
  DATE_TRUNC('month', f.order_date) AS order_month,
  s.region,
  SUM(f.net_revenue) AS total_revenue,
  ROUND(SUM(f.gross_profit) / NULLIF(SUM(f.net_revenue), 0) * 100, 1) AS margin_pct
FROM fact_sales f
INNER JOIN dim_store s ON f.store_key = s.store_key
GROUP BY DATE_TRUNC('month', f.order_date), s.region
ORDER BY order_month DESC, total_revenue DESC;`,
    steps: [
      {
        title: 'Remove BigQuery Backticks',
        instruction: 'Replace `fact_sales` and `dim_store` with unquoted table names.',
      },
      {
        title: 'Flip DATE_TRUNC Arguments',
        instruction: "Change DATE_TRUNC(f.order_date, MONTH) to PostgreSQL's DATE_TRUNC('month', f.order_date).",
      },
      {
        title: 'Replace SAFE_DIVIDE with NULLIF',
        instruction:
          'Rewrite SAFE_DIVIDE(SUM(f.gross_profit), SUM(f.net_revenue)) using SUM(f.gross_profit) / NULLIF(SUM(f.net_revenue), 0) and group by explicit columns.',
      },
    ],
    hints: [
      "In PostgreSQL, single quotes enclose date unit strings: DATE_TRUNC('month', f.order_date).",
      'Use explicit column expressions in GROUP BY (DATE_TRUNC(\'month\', f.order_date), s.region) for clean portability.',
    ],
    validateSql: (query, result) => {
      const hasBackticks = /`/.test(query);
      const hasSafeDivide = /\bSAFE_DIVIDE\b/i.test(query);
      const hasNullIf = /\bNULLIF\s*\(/i.test(query);
      const hasPgDateTrunc = /\bDATE_TRUNC\s*\(\s*'month'/i.test(query);
      const hasMarginCol = result.columns.some((c) => /margin/i.test(c));

      const checks = [
        {
          label: 'Valid PostgreSQL execution',
          passed: result.ok,
          detail: result.ok ? `Returned ${result.rowCount} grouped rows.` : result.error ?? 'Query failed.',
        },
        {
          label: 'No BigQuery backticks or SAFE_DIVIDE',
          passed: !hasBackticks && !hasSafeDivide,
          detail: !hasBackticks && !hasSafeDivide ? 'PostgreSQL identifiers and operators verified.' : 'Remove `backticks` and SAFE_DIVIDE.',
        },
        {
          label: "PostgreSQL DATE_TRUNC('month', ...) & NULLIF",
          passed: hasPgDateTrunc && hasNullIf && hasMarginCol,
          detail:
            hasPgDateTrunc && hasNullIf
              ? 'Date truncation and zero-safe division translated cleanly.'
              : "Ensure DATE_TRUNC('month', ...) and NULLIF(..., 0) are used.",
        },
      ];
      return {
        passed: checks.every((c) => c.passed),
        feedback: checks.every((c) => c.passed)
          ? 'Clean translation. This query executes natively in PostgreSQL and is safe for zero-revenue edge cases.'
          : 'Check the diagnostic items below to finish translating the BigQuery syntax.',
        checks,
      };
    },
  },
  {
    id: 'beg-unnest-json',
    number: '03',
    level: 'Beginner',
    title: 'Flattening Nested BigQuery Arrays in PostgreSQL',
    subtitle: 'Unnest ARRAY<STRUCT> order lines into normalized rows ready for fact tables.',
    durationMinutes: 15,
    pipelineFocus: 'ETL Staging',
    stageKind: 'sql-lab',
    conceptSummary:
      'BigQuery frequently stores line items inside repeated ARRAY<STRUCT> columns to avoid joins. When migrating to a PostgreSQL data warehouse, you flatten nested arrays into atomic grain rows.',
    bqComparisonNote:
      'BigQuery uses CROSS JOIN UNNEST(items) AS item and accesses fields via dot notation (item.sku).',
    pgComparisonNote:
      'PostgreSQL lands nested exports in JSONB and flattens them with CROSS JOIN LATERAL jsonb_array_elements(items) AS item, extracting fields via item->>\'sku\'.',
    pbiConnectionNote:
      'Power BI requires atomic, flat rows for fact tables; nested JSON arrays cannot participate in Star Schema relationships.',
    expectedTaskSummary:
      'Flatten bq_orders_raw using CROSS JOIN LATERAL jsonb_array_elements(items) AS item and project order_id, region, sku, and qty.',
    starterCode: `-- Flatten nested BigQuery order line items into atomic rows
SELECT
  o.order_id,
  o.region,
  item->>'sku' AS sku,
  (item->>'qty')::INTEGER AS qty,
  (item->>'unit_price')::NUMERIC AS unit_price
FROM bq_orders_raw o
-- Add CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item below
;`,
    solutionCode: `SELECT
  o.order_id,
  o.region,
  item->>'sku' AS sku,
  (item->>'qty')::INTEGER AS qty,
  (item->>'unit_price')::NUMERIC AS unit_price
FROM bq_orders_raw o
CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item
ORDER BY o.order_id, sku;`,
    steps: [
      {
        title: 'Inspect Raw Nested Orders',
        instruction: 'Notice in Schema Reference that bq_orders_raw.items holds an array of SKU objects.',
      },
      {
        title: 'Add Lateral JSONB Expansion',
        instruction: 'Append CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item after FROM bq_orders_raw o.',
      },
      {
        title: 'Verify Row Expansion',
        instruction: 'Run the query: 5 raw orders expand into 6 atomic line-item rows (ORD-9101 has 2 SKUs).',
      },
    ],
    hints: [
      'LATERAL allows the right-hand table function to reference columns from the preceding table alias o.',
      'Exact syntax: CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item',
    ],
    validateSql: (query, result) => {
      const hasLateral = /\bCROSS\s+JOIN\s+LATERAL\s+jsonb_array_elements\s*\(/i.test(query);
      const hasSku = result.columns.includes('sku');
      const expanded = result.ok && result.rowCount === 6;
      const checks = [
        {
          label: 'Uses CROSS JOIN LATERAL jsonb_array_elements',
          passed: hasLateral,
          detail: hasLateral ? 'Lateral JSONB expansion detected.' : 'Add CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item.',
        },
        {
          label: 'Flattens 5 orders into 6 SKU rows',
          passed: expanded && hasSku,
          detail: expanded ? 'Produced all 6 atomic line-item rows.' : `Expected 6 flattened rows, got ${result.rowCount}.`,
        },
      ];
      return {
        passed: checks.every((c) => c.passed),
        feedback: checks.every((c) => c.passed)
          ? 'Line items are now flattened to atomic grain, ready for loading into fact_sales.'
          : 'Complete the lateral join to expand the nested JSONB items array.',
        checks,
      };
    },
  },
  {
    id: 'int-star-schema',
    number: '04',
    level: 'Intermediate',
    title: 'Designing the PostgreSQL Star Schema',
    subtitle: 'Wire fact_sales to dimension tables with proper surrogate keys, cardinality, and filter direction.',
    durationMinutes: 15,
    pipelineFocus: 'Data Modeling',
    stageKind: 'schema-builder',
    conceptSummary:
      'While BigQuery favors wide denormalized tables, PostgreSQL + Power BI performs dramatically better with a Kimball Star Schema: a narrow central fact table linked to clean conformed dimensions.',
    bqComparisonNote:
      'Denormalized BigQuery tables repeat customer_name and product_category on every row to avoid shuffle-heavy joins.',
    pgComparisonNote:
      'PostgreSQL avoids redundant text bloat and update anomalies by storing integer foreign keys (customer_key, product_key) in fact_sales.',
    pbiConnectionNote:
      'Power BI VertiPaq compression and DAX CALCULATE rely on 1-to-Many (*:1 from Fact to Dim) single-direction relationships.',
    expectedTaskSummary:
      'Connect all 4 dimensions (dim_customer, dim_product, dim_date, dim_store) to fact_sales with *:1 cardinality and Single filter direction.',
    requiredRelations: [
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
    ],
    steps: [
      {
        title: 'Bind Surrogate Keys',
        instruction: 'Select each dimension table in the modeler and link its primary key to the matching foreign key on fact_sales.',
      },
      {
        title: 'Set Many-to-One Cardinality',
        instruction: 'Ensure every Fact → Dimension link uses Many-to-One (*:1) so dimension filters propagate cleanly down to sales rows.',
      },
      {
        title: 'Enforce Single Filter Direction',
        instruction: 'Keep Cross-Filter Direction set to Single (avoid Bi-Directional traps) to prevent ambiguous filter paths in Power BI.',
      },
    ],
    hints: [
      'Each dimension joins on its *_key surrogate integer column (e.g., fact_sales.date_key → dim_date.date_key).',
      'Never set filter direction to Both unless solving a specific many-to-many bridge table.',
    ],
  },
  {
    id: 'int-upserts-scd2',
    number: '05',
    level: 'Intermediate',
    title: 'Incremental Upserts & SCD Type 2 Tracking',
    subtitle: 'Replace BigQuery MERGE pipelines with PostgreSQL ON CONFLICT and query historical customer versions.',
    durationMinutes: 15,
    pipelineFocus: 'Incremental ETL',
    stageKind: 'sql-lab',
    conceptSummary:
      'Analytics warehouses must handle changing customer attributes (like Harborline Retail upgrading from Mid-Market to Enterprise) without overwriting historical revenue attribution.',
    bqComparisonNote:
      'BigQuery pipelines commonly run MERGE INTO target USING source ON key WHEN MATCHED THEN UPDATE...',
    pgComparisonNote:
      'PostgreSQL achieves fast atomic upserts with INSERT INTO ... ON CONFLICT (key) DO UPDATE SET ... and supports querying SCD2 active/historical rows.',
    pbiConnectionNote:
      'Joining fact_sales on surrogate customer_key lets Power BI automatically preserve historical segment revenue without extra DAX.',
    expectedTaskSummary:
      'Write a PostgreSQL query joining fact_sales to dim_customer and dim_date to compare historical vs. current segment revenue for Harborline Retail (CUST-03).',
    starterCode: `-- Verify SCD Type 2 integrity: Notice CUST-03 has two customer_key rows in dim_customer!
-- Join fact_sales -> dim_customer (on customer_key) and show:
-- customer_id, segment, is_current, and SUM(net_revenue) AS revenue
SELECT
  c.customer_id,
  c.segment,
  c.is_current,
  SUM(f.net_revenue) AS revenue
FROM fact_sales f
-- Add INNER JOIN dim_customer c ...
WHERE c.customer_id = 'CUST-03'
GROUP BY c.customer_id, c.segment, c.is_current
ORDER BY c.is_current ASC;`,
    solutionCode: `SELECT
  c.customer_id,
  c.segment,
  c.is_current,
  SUM(f.net_revenue) AS revenue
FROM fact_sales f
INNER JOIN dim_customer c ON f.customer_key = c.customer_key
WHERE c.customer_id = 'CUST-03'
GROUP BY c.customer_id, c.segment, c.is_current
ORDER BY c.is_current ASC;`,
    steps: [
      {
        title: 'Join on Surrogate Key, Not Natural ID',
        instruction: 'Join fact_sales f to dim_customer c using f.customer_key = c.customer_key (never c.customer_id).',
      },
      {
        title: 'Inspect Multi-Version Revenue Split',
        instruction: 'Run the query and observe $3,000 attributed to Mid-Market (is_current = false) and $12,300 to Enterprise (is_current = true).',
      },
    ],
    hints: [
      'Joining on natural customer_id would duplicate every sale across both SCD2 versions!',
      'Write: INNER JOIN dim_customer c ON f.customer_key = c.customer_key',
    ],
    validateSql: (query, result) => {
      const joinsOnSurrogate = /f\.customer_key\s*=\s*c\.customer_key|c\.customer_key\s*=\s*f\.customer_key/i.test(query);
      const hasTwoVersions = result.ok && result.rowCount === 2;
      const checks = [
        {
          label: 'Joins on surrogate customer_key',
          passed: joinsOnSurrogate,
          detail: joinsOnSurrogate ? 'Surrogate key join prevents fan-out duplication.' : 'Join on f.customer_key = c.customer_key.',
        },
        {
          label: 'Preserves both SCD Type 2 segment rows',
          passed: hasTwoVersions,
          detail: hasTwoVersions
            ? 'Correctly split $3,000 Mid-Market and $12,300 Enterprise revenue.'
            : 'Expected 2 rows for CUST-03 (Mid-Market & Enterprise).',
        },
      ];
      return {
        passed: checks.every((c) => c.passed),
        feedback: checks.every((c) => c.passed)
          ? 'Exact SCD Type 2 accuracy verified. Historical reports stay truthful even after CRM upgrades.'
          : 'Fix the join condition so each sale links strictly to its historical customer_key version.',
        checks,
      };
    },
  },
  {
    id: 'int-partition-brin',
    number: '06',
    level: 'Intermediate',
    title: 'Partitioning & BRIN Indexes for Large Facts',
    subtitle: 'Simulate BigQuery partition/cluster pruning against PostgreSQL range partitions and BRIN indexes.',
    durationMinutes: 15,
    pipelineFocus: 'Query Performance',
    stageKind: 'index-simulator',
    conceptSummary:
      'At 50M+ fact rows, a standard PostgreSQL B-Tree index on order_date consumes gigabytes of RAM. Because warehouse timestamps arrive chronologically, a BRIN (Block Range Index) delivers similar pruning at <1% of the size.',
    bqComparisonNote:
      'BigQuery uses PARTITION BY DATE(order_date) CLUSTER BY customer_key automatically via metadata block headers.',
    pgComparisonNote:
      'PostgreSQL combines declarative PARTITION BY RANGE (order_date) with CREATE INDEX ... USING BRIN (order_date) for ultra-lean range pruning.',
    pbiConnectionNote:
      'Power BI DirectQuery date slicers translate directly into BETWEEN predicates that trigger PostgreSQL partition and BRIN pruning.',
    expectedTaskSummary:
      'Configure scale >= 10M rows with a BRIN index and selective date range (< 15%) to achieve sub-250ms DirectQuery latency.',
    steps: [
      {
        title: 'Increase Fact Table Scale',
        instruction: 'Drag Fact Row Volume to 25M or 50M rows to see how Sequential Scans degrade DirectQuery dashboards.',
      },
      {
        title: 'Switch from Seq Scan to BRIN + Partitioning',
        instruction: 'Select PostgreSQL Range Partition + BRIN Index and compare index footprint (MB) vs B-Tree.',
      },
      {
        title: 'Narrow the Power BI Date Slicer Window',
        instruction: 'Lower Date Filter Selectivity to <= 15% (e.g., last 1–2 months) to observe dramatic I/O reduction.',
      },
    ],
    hints: [
      'Set scale to at least 10M rows, choose Range Partition + BRIN, and set Date Selectivity to 15% or less.',
    ],
  },
  {
    id: 'adv-query-folding',
    number: '07',
    level: 'Advanced',
    title: 'Power BI Storage Modes & Query Folding',
    subtitle: 'Prevent Power Query M steps from breaking SQL pushdown to your PostgreSQL warehouse.',
    durationMinutes: 20,
    pipelineFocus: 'Power BI Ingestion',
    stageKind: 'powerbi-folding',
    conceptSummary:
      'Query Folding is Power BI’s ability to compile Power Query M transformations into a single native PostgreSQL SELECT statement. One non-foldable M step forces Power BI to download the entire raw table into local RAM before filtering.',
    bqComparisonNote:
      'BigQuery DirectQuery relies on the same folding engine—non-foldable steps trigger multi-gigabyte full-table egress charges.',
    pgComparisonNote:
      'When folding succeeds, PostgreSQL executes WHERE, INNER JOIN, and GROUP BY on indexed server CPU before returning tiny result sets.',
    pbiConnectionNote:
      'Always place foldable filters and column removals BEFORE custom M functions, or push complex logic into a PostgreSQL View.',
    expectedTaskSummary:
      'Fix the broken Power Query pipeline by replacing or reordering the non-foldable M step so 100% of steps fold to PostgreSQL.',
    foldingSteps: [
      {
        id: 'step-source',
        label: '1. Connect to PostgreSQL (fact_sales)',
        mFormula: 'PostgreSQL.Database("dw.internal", "analytics"){[Schema="public",Item="fact_sales"]}[Data]',
        foldsToPostgres: true,
        reason: 'Native PostgreSQL connector supports full query folding.',
        pgSqlSnippet: 'FROM public.fact_sales f',
      },
      {
        id: 'step-filter',
        label: '2. Filter Fiscal Date >= 2025-01-01',
        mFormula: 'Table.SelectRows(Source, each [order_date] >= #date(2025, 1, 1))',
        foldsToPostgres: true,
        reason: 'Simple date comparison folds cleanly into SQL WHERE clause.',
        pgSqlSnippet: "WHERE f.order_date >= DATE '2025-01-01'",
      },
      {
        id: 'step-broken',
        label: '3. Custom Margin Tier (Broken M Index)',
        mFormula: 'Table.AddIndexColumn(Filtered, "RowNum", 1, 1) // Breaks Folding!',
        foldsToPostgres: false,
        reason:
          'Table.AddIndexColumn requires sequential client-side ordering; PostgreSQL stops folding here and pulls all rows over the network.',
        pgSqlSnippet: '-- FOLDING BROKEN: Client must fetch all rows to compute RowNum in Power Query memory',
      },
      {
        id: 'step-groupby',
        label: '4. Aggregate Revenue by Product Key',
        mFormula: 'Table.Group(PrevStep, {"product_key"}, {{"TotalRev", each List.Sum([net_revenue])}})',
        foldsToPostgres: true,
        reason: 'Group By folds to SQL GROUP BY—unless an earlier step broke folding!',
        pgSqlSnippet: 'SELECT f.product_key, SUM(f.net_revenue) AS total_rev ... GROUP BY f.product_key',
      },
    ],
    steps: [
      {
        title: 'Diagnose the Non-Foldable Step',
        instruction: 'Inspect the 4 Power Query steps and locate the step flagged as Breaking Folding.',
      },
      {
        title: 'Replace with Foldable PostgreSQL Pushdown',
        instruction: 'Click "Fix with Native SQL / Remove Index" on Step 3 to restore end-to-end PostgreSQL pushdown.',
      },
      {
        title: 'Verify Generated SQL',
        instruction: 'Confirm the live SQL preview compiles cleanly into a single SELECT ... WHERE ... GROUP BY query.',
      },
    ],
    hints: [
      'Look at Step 3 (Table.AddIndexColumn) — removing it or pushing a ROW_NUMBER() view into Postgres restores folding for Step 4.',
    ],
  },
  {
    id: 'adv-dax-directquery',
    number: '08',
    level: 'Advanced',
    title: 'Enterprise DAX over a PostgreSQL Star Schema',
    subtitle: 'Write time-intelligence & ratio DAX measures and watch live DirectQuery SQL respond to slicers.',
    durationMinutes: 20,
    pipelineFocus: 'Power BI Semantic Layer',
    stageKind: 'powerbi-dax',
    conceptSummary:
      'DAX measures evaluate dynamically inside filter context created by report visuals and slicers. Writing clean DIVIDE and CALCULATE expressions ensures Power BI sends optimal GROUP BY queries to PostgreSQL.',
    bqComparisonNote:
      'Power BI semantic measures replace repetitive BI-specific SQL views you might otherwise maintain in BigQuery.',
    pgComparisonNote:
      'Every slicer click in DirectQuery mode emits a parameterized PostgreSQL query joining fact_sales to dimensions.',
    pbiConnectionNote:
      'Use DIVIDE(numerator, denominator, 0) instead of "/" in DAX to mirror PostgreSQL NULLIF zero-division safety.',
    expectedTaskSummary:
      'Author the Gross Margin % measure using DIVIDE(SUM(fact_sales[gross_profit]), SUM(fact_sales[net_revenue]), 0) and test it with slicers.',
    daxMeasureName: 'Gross Margin %',
    daxStarter: `Gross Margin % =
-- Replace with DIVIDE(SUM(fact_sales[gross_profit]), SUM(fact_sales[net_revenue]), 0)
SUM(fact_sales[gross_profit])`,
    daxSolution: `Gross Margin % =
DIVIDE(
  SUM(fact_sales[gross_profit]),
  SUM(fact_sales[net_revenue]),
  0
)`,
    steps: [
      {
        title: 'Write Zero-Safe Ratio DAX',
        instruction: 'Use DIVIDE(SUM(fact_sales[gross_profit]), SUM(fact_sales[net_revenue]), 0) in the DAX Formula Bar.',
      },
      {
        title: 'Test Filter Context with Slicers',
        instruction: 'Switch Fiscal Year (2024 vs 2025) and Region slicers to see Analytics Software margin vs Cloud Hardware margin.',
      },
      {
        title: 'Inspect Folded DirectQuery SQL',
        instruction: 'Review the live PostgreSQL SQL panel below the report canvas to see how DAX compiles to SQL.',
      },
    ],
    hints: [
      'Wrap numerator and denominator inside DIVIDE(..., ..., 0).',
      'Exact formula: DIVIDE(SUM(fact_sales[gross_profit]), SUM(fact_sales[net_revenue]), 0)',
    ],
    validateDax: (dax, computedValue) => {
      const hasDivide = /\bDIVIDE\s*\(/i.test(dax);
      const hasProfit = /fact_sales\[gross_profit\]|\[Total Profit\]/i.test(dax);
      const hasRev = /fact_sales\[net_revenue\]|\[Total Revenue\]/i.test(dax);
      const validRatio = computedValue !== null && computedValue > 0 && computedValue < 1;

      const checks = [
        {
          label: 'Uses safe DIVIDE() function',
          passed: hasDivide,
          detail: hasDivide ? 'DIVIDE() protects visuals from Infinity / NaN.' : 'Use DIVIDE(numerator, denominator, 0).',
        },
        {
          label: 'Computes Gross Profit / Net Revenue ratio',
          passed: hasProfit && hasRev && validRatio,
          detail: validRatio
            ? `Computed valid margin ratio (${(computedValue! * 100).toFixed(1)}%).`
            : 'Ensure numerator is gross_profit and denominator is net_revenue.',
        },
      ];
      return {
        passed: checks.every((c) => c.passed),
        feedback: checks.every((c) => c.passed)
          ? 'Measure validated! Notice how Analytics Software yields ~79% margin vs ~35% for Cloud Hardware.'
          : 'Update the DAX expression to compute Gross Profit divided by Net Revenue using DIVIDE().',
        checks,
      };
    },
  },
  {
    id: 'adv-materialized-agg',
    number: '09',
    level: 'Advanced',
    title: 'Materialized Views & Power BI Aggregations',
    subtitle: 'Pre-aggregate PostgreSQL facts into a monthly summary table for sub-50ms DirectQuery dashboards.',
    durationMinutes: 20,
    pipelineFocus: 'End-to-End Optimization',
    stageKind: 'sql-lab',
    conceptSummary:
      'When DirectQuery dashboards slow down under concurrent executive traffic, you combine PostgreSQL Materialized Views with Power BI User-Defined Aggregations so summary visuals never scan atomic fact rows.',
    bqComparisonNote:
      'BigQuery offers BI Engine & Materialized Views with automatic smart tuning.',
    pgComparisonNote:
      'PostgreSQL uses CREATE MATERIALIZED VIEW mv_name AS SELECT ... and refreshes asynchronously via REFRESH MATERIALIZED VIEW CONCURRENTLY.',
    pbiConnectionNote:
      'Map Power BI Aggregation tables to the materialized view at Monthly/Category grain while keeping detail drill-through on fact_sales.',
    expectedTaskSummary:
      'Create a PostgreSQL materialized view mv_monthly_sales grouped by fiscal_year, month_num, and category with SUM(net_revenue) and SUM(gross_profit).',
    starterCode: `-- Build a pre-aggregated Materialized View for Power BI Aggregations
CREATE MATERIALIZED VIEW mv_monthly_sales AS
SELECT
  d.fiscal_year,
  d.month_num,
  p.category,
  SUM(f.quantity) AS total_units,
  SUM(f.net_revenue) AS total_revenue
  -- Add SUM(f.gross_profit) AS total_profit
FROM fact_sales f
INNER JOIN dim_date d ON f.date_key = d.date_key
INNER JOIN dim_product p ON f.product_key = p.product_key
GROUP BY d.fiscal_year, d.month_num, p.category
ORDER BY d.fiscal_year, d.month_num, p.category;`,
    solutionCode: `CREATE MATERIALIZED VIEW mv_monthly_sales AS
SELECT
  d.fiscal_year,
  d.month_num,
  p.category,
  SUM(f.quantity) AS total_units,
  SUM(f.net_revenue) AS total_revenue,
  SUM(f.gross_profit) AS total_profit
FROM fact_sales f
INNER JOIN dim_date d ON f.date_key = d.date_key
INNER JOIN dim_product p ON f.product_key = p.product_key
GROUP BY d.fiscal_year, d.month_num, p.category
ORDER BY d.fiscal_year, d.month_num, p.category;`,
    steps: [
      {
        title: 'Add Profit Aggregation',
        instruction: 'Add SUM(f.gross_profit) AS total_profit to the SELECT projection inside CREATE MATERIALIZED VIEW.',
      },
      {
        title: 'Compile & Materialize',
        instruction: 'Run the statement to verify the compressed monthly/category grain output rows.',
      },
    ],
    hints: [
      'Insert a comma after total_revenue and add SUM(f.gross_profit) AS total_profit on the next line.',
    ],
    validateSql: (query, result) => {
      const hasMv = /\bCREATE\s+(?:OR\s+REPLACE\s+)?MATERIALIZED\s+VIEW\s+mv_monthly_sales\b/i.test(query);
      const hasProfit = result.columns.some((c) => /profit/i.test(c));
      const hasRev = result.columns.some((c) => /revenue/i.test(c));
      const checks = [
        {
          label: 'Defines CREATE MATERIALIZED VIEW mv_monthly_sales',
          passed: hasMv && result.ok,
          detail: hasMv && result.ok ? 'Materialized view compiled cleanly.' : 'Keep CREATE MATERIALIZED VIEW mv_monthly_sales AS ...',
        },
        {
          label: 'Includes revenue & profit measures at monthly grain',
          passed: hasProfit && hasRev && result.rowCount > 0,
          detail:
            hasProfit && hasRev
              ? `Aggregated into ${result.rowCount} summary rows ready for Power BI.`
              : 'Include both SUM(f.net_revenue) and SUM(f.gross_profit).',
        },
      ];
      return {
        passed: checks.every((c) => c.passed),
        feedback: checks.every((c) => c.passed)
          ? 'Capstone complete! Power BI can now route executive KPI cards to mv_monthly_sales in milliseconds.'
          : 'Add the missing profit metric to complete the materialized aggregation view.',
        checks,
      };
    },
  },
];
