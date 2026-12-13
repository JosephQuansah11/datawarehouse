import { ReferenceItem } from '../types/warehouse';

export const REFERENCE_MATRIX: ReferenceItem[] = [
  {
    id: 'ref-date-trunc',
    category: 'Functions',
    concept: 'Truncate date to month',
    bigQuerySyntax: 'DATE_TRUNC(order_date, MONTH)',
    postgresSyntax: "DATE_TRUNC('month', order_date)",
    powerBiNote: 'Folds directly when using Date.StartOfMonth in Power Query.',
    exampleSql: `SELECT DATE_TRUNC('month', order_date) AS month_start, SUM(net_revenue) AS revenue
FROM fact_sales
GROUP BY DATE_TRUNC('month', order_date)
ORDER BY month_start;`,
  },
  {
    id: 'ref-safe-divide',
    category: 'Functions',
    concept: 'Zero-safe division',
    bigQuerySyntax: 'SAFE_DIVIDE(gross_profit, net_revenue)',
    postgresSyntax: 'gross_profit / NULLIF(net_revenue, 0)',
    powerBiNote: 'Use DIVIDE([Gross Profit], [Net Revenue], 0) in DAX.',
    exampleSql: `SELECT product_key, ROUND(SUM(gross_profit) / NULLIF(SUM(net_revenue), 0) * 100, 1) AS margin_pct
FROM fact_sales
GROUP BY product_key;`,
  },
  {
    id: 'ref-coalesce',
    category: 'Functions',
    concept: 'Null fallback',
    bigQuerySyntax: 'IFNULL(discount_amount, 0)',
    postgresSyntax: 'COALESCE(discount_amount, 0)',
    powerBiNote: 'COALESCE() in PostgreSQL maps cleanly from Power Query ReplaceValue.',
    exampleSql: `SELECT sale_id, COALESCE(discount_amount, 0) AS discount_applied
FROM fact_sales
LIMIT 8;`,
  },
  {
    id: 'ref-unnest',
    category: 'Functions',
    concept: 'Flatten nested arrays',
    bigQuerySyntax: 'CROSS JOIN UNNEST(items) AS item',
    postgresSyntax: 'CROSS JOIN LATERAL jsonb_array_elements(items) AS item',
    powerBiNote: 'Flatten in PostgreSQL staging before exposing tables to Power BI.',
    exampleSql: `SELECT o.order_id, item->>'sku' AS sku, (item->>'qty')::INTEGER AS qty
FROM bq_orders_raw o
CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item;`,
  },
  {
    id: 'ref-types',
    category: 'Data Types',
    concept: 'Integer, String & Decimal types',
    bigQuerySyntax: 'INT64 / STRING / FLOAT64',
    postgresSyntax: 'BIGINT / TEXT / NUMERIC(12,2)',
    powerBiNote: 'Prefer NUMERIC(12,2) over FLOAT for exact financial sums in Power BI.',
    exampleSql: `SELECT sale_id, quantity, unit_price, net_revenue
FROM fact_sales
ORDER BY net_revenue DESC
LIMIT 5;`,
  },
  {
    id: 'ref-upsert',
    category: 'Modeling & DDL',
    concept: 'Idempotent Upsert',
    bigQuerySyntax: 'MERGE INTO dim_customer USING ... WHEN MATCHED THEN UPDATE',
    postgresSyntax: 'INSERT INTO dim_customer ... ON CONFLICT (customer_key) DO UPDATE SET ...',
    powerBiNote: 'Run incremental upserts on schedule before Power BI dataset refresh.',
    exampleSql: `INSERT INTO dim_customer (customer_key, customer_id, full_name, segment, region)
VALUES (109, 'CUST-08', 'Alpine Energy', 'Enterprise', 'EMEA')
ON CONFLICT (customer_key) DO UPDATE SET segment = EXCLUDED.segment;`,
  },
  {
    id: 'ref-brin',
    category: 'Modeling & DDL',
    concept: 'Chronological fact indexing',
    bigQuerySyntax: 'PARTITION BY DATE(order_date) CLUSTER BY customer_key',
    postgresSyntax: 'CREATE INDEX idx_sales_date ON fact_sales USING BRIN (order_date)',
    powerBiNote: 'BRIN indexes stay tiny in RAM while accelerating Power BI date slicers.',
    exampleSql: `CREATE INDEX idx_fact_sales_date ON fact_sales USING BRIN (order_date);`,
  },
  {
    id: 'ref-mv',
    category: 'Power BI & DAX',
    concept: 'Pre-aggregated summary layer',
    bigQuerySyntax: 'CREATE MATERIALIZED VIEW dataset.mv_sales AS ...',
    postgresSyntax: 'CREATE MATERIALIZED VIEW mv_monthly_sales AS SELECT ...',
    powerBiNote: 'Bind to Power BI User-Defined Aggregations for <50ms DirectQuery cards.',
    exampleSql: `CREATE MATERIALIZED VIEW mv_monthly_sales AS
SELECT d.fiscal_year, p.category, SUM(f.net_revenue) AS total_revenue
FROM fact_sales f
INNER JOIN dim_date d ON f.date_key = d.date_key
INNER JOIN dim_product p ON f.product_key = p.product_key
GROUP BY d.fiscal_year, p.category;`,
  },
];
