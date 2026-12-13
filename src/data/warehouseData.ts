import { TableName, TableSchema } from '../types/warehouse';

export interface BqOrderRawRow {
  order_id: string;
  order_ts: string;
  customer_id: string;
  customer_name: string;
  region: string;
  store_code: string;
  discount_pct: number;
  items_json: string;
  items: { sku: string; qty: number; unit_price: number }[];
}

export interface DimCustomerRow {
  customer_key: number;
  customer_id: string;
  full_name: string;
  segment: 'Enterprise' | 'Mid-Market' | 'Consumer';
  region: 'North America' | 'EMEA' | 'APAC';
  valid_from: string;
  valid_to: string | null;
  is_current: boolean;
}

export interface DimProductRow {
  product_key: number;
  sku: string;
  product_name: string;
  category: 'Cloud Hardware' | 'Analytics Software' | 'Edge Sensors';
  unit_cost: number;
  list_price: number;
}

export interface DimDateRow {
  date_key: number;
  full_date: string;
  month_name: string;
  month_num: number;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  fiscal_year: number;
}

export interface DimStoreRow {
  store_key: number;
  store_code: string;
  store_name: string;
  region: 'North America' | 'EMEA' | 'APAC';
  channel: 'Direct' | 'Partner' | 'Online';
}

export interface FactSalesRow {
  sale_id: number;
  order_id: string;
  date_key: number;
  order_date: string;
  customer_key: number;
  product_key: number;
  store_key: number;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  net_revenue: number;
  cogs: number;
  gross_profit: number;
}

export const TABLE_SCHEMAS: Record<TableName, TableSchema> = {
  bq_orders_raw: {
    name: 'bq_orders_raw',
    layer: 'BigQuery Raw',
    grain: '1 row per raw checkout event (nested line items)',
    columns: [
      { name: 'order_id', bqType: 'STRING', pgType: 'TEXT', role: 'PK', description: 'Unique checkout identifier' },
      { name: 'order_ts', bqType: 'TIMESTAMP', pgType: 'TIMESTAMPTZ', role: 'Attribute', description: 'UTC event timestamp' },
      { name: 'customer_id', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Natural CRM customer ID' },
      { name: 'customer_name', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Denormalized customer name' },
      { name: 'region', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Sales territory' },
      { name: 'store_code', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Originating channel code' },
      { name: 'discount_pct', bqType: 'FLOAT64', pgType: 'NUMERIC(5,2)', role: 'Measure', description: 'Order-level discount ratio' },
      { name: 'items', bqType: 'ARRAY<STRUCT>', pgType: 'JSONB', role: 'Nested', description: 'Repeated line items inside order' },
    ],
  },
  fact_sales: {
    name: 'fact_sales',
    layer: 'Star Fact',
    grain: '1 row per sold SKU line item',
    columns: [
      { name: 'sale_id', bqType: 'INT64', pgType: 'BIGINT', role: 'PK', description: 'Surrogate fact primary key' },
      { name: 'order_id', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Degenerate order number' },
      { name: 'date_key', bqType: 'INT64', pgType: 'INTEGER', role: 'FK', description: 'Foreign key to dim_date(date_key)' },
      { name: 'order_date', bqType: 'DATE', pgType: 'DATE', role: 'Attribute', description: 'Partition key for range pruning' },
      { name: 'customer_key', bqType: 'INT64', pgType: 'INTEGER', role: 'FK', description: 'Foreign key to dim_customer(customer_key)' },
      { name: 'product_key', bqType: 'INT64', pgType: 'INTEGER', role: 'FK', description: 'Foreign key to dim_product(product_key)' },
      { name: 'store_key', bqType: 'INT64', pgType: 'INTEGER', role: 'FK', description: 'Foreign key to dim_store(store_key)' },
      { name: 'quantity', bqType: 'INT64', pgType: 'INTEGER', role: 'Measure', description: 'Units sold' },
      { name: 'unit_price', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'Sale price per unit' },
      { name: 'discount_amount', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'Line-level discount currency' },
      { name: 'net_revenue', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: '(quantity * unit_price) - discount_amount' },
      { name: 'cogs', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'Cost of goods sold' },
      { name: 'gross_profit', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'net_revenue - cogs' },
    ],
  },
  dim_customer: {
    name: 'dim_customer',
    layer: 'Star Dimension',
    grain: '1 row per customer version (SCD Type 2)',
    columns: [
      { name: 'customer_key', bqType: 'INT64', pgType: 'INTEGER', role: 'PK', description: 'Surrogate primary key' },
      { name: 'customer_id', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Natural CRM identifier' },
      { name: 'full_name', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Customer organization or name' },
      { name: 'segment', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Enterprise, Mid-Market, or Consumer' },
      { name: 'region', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'North America, EMEA, or APAC' },
      { name: 'valid_from', bqType: 'DATE', pgType: 'DATE', role: 'Attribute', description: 'SCD2 effective start date' },
      { name: 'valid_to', bqType: 'DATE', pgType: 'DATE', role: 'Attribute', description: 'SCD2 effective end date (NULL if active)' },
      { name: 'is_current', bqType: 'BOOL', pgType: 'BOOLEAN', role: 'Attribute', description: 'True for current active record' },
    ],
  },
  dim_product: {
    name: 'dim_product',
    layer: 'Star Dimension',
    grain: '1 row per SKU',
    columns: [
      { name: 'product_key', bqType: 'INT64', pgType: 'INTEGER', role: 'PK', description: 'Surrogate primary key' },
      { name: 'sku', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Unique stock keeping unit' },
      { name: 'product_name', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Catalog product title' },
      { name: 'category', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Product line category' },
      { name: 'unit_cost', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'Standard manufacturing cost' },
      { name: 'list_price', bqType: 'NUMERIC', pgType: 'NUMERIC(12,2)', role: 'Measure', description: 'Catalog MSRP' },
    ],
  },
  dim_date: {
    name: 'dim_date',
    layer: 'Star Dimension',
    grain: '1 row per calendar day/month anchor',
    columns: [
      { name: 'date_key', bqType: 'INT64', pgType: 'INTEGER', role: 'PK', description: 'Smart integer key YYYYMMDD' },
      { name: 'full_date', bqType: 'DATE', pgType: 'DATE', role: 'Attribute', description: 'ISO calendar date' },
      { name: 'month_name', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Display month label' },
      { name: 'month_num', bqType: 'INT64', pgType: 'SMALLINT', role: 'Attribute', description: 'Month index 1-12' },
      { name: 'quarter', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Fiscal quarter Q1-Q4' },
      { name: 'fiscal_year', bqType: 'INT64', pgType: 'SMALLINT', role: 'Attribute', description: 'Fiscal year (2024 or 2025)' },
    ],
  },
  dim_store: {
    name: 'dim_store',
    layer: 'Star Dimension',
    grain: '1 row per sales channel or store',
    columns: [
      { name: 'store_key', bqType: 'INT64', pgType: 'INTEGER', role: 'PK', description: 'Surrogate primary key' },
      { name: 'store_code', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Operational store code' },
      { name: 'store_name', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Display channel name' },
      { name: 'region', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Geography territory' },
      { name: 'channel', bqType: 'STRING', pgType: 'TEXT', role: 'Attribute', description: 'Direct, Partner, or Online' },
    ],
  },
};

export const DIM_CUSTOMER: DimCustomerRow[] = [
  { customer_key: 101, customer_id: 'CUST-01', full_name: 'Kestrel Logistics', segment: 'Enterprise', region: 'North America', valid_from: '2024-01-01', valid_to: null, is_current: true },
  { customer_key: 102, customer_id: 'CUST-02', full_name: 'Nordic Grid Systems', segment: 'Enterprise', region: 'EMEA', valid_from: '2024-01-01', valid_to: null, is_current: true },
  { customer_key: 103, customer_id: 'CUST-03', full_name: 'Harborline Retail', segment: 'Mid-Market', region: 'North America', valid_from: '2024-01-01', valid_to: '2024-11-30', is_current: false },
  { customer_key: 104, customer_id: 'CUST-03', full_name: 'Harborline Retail', segment: 'Enterprise', region: 'North America', valid_from: '2024-12-01', valid_to: null, is_current: true },
  { customer_key: 105, customer_id: 'CUST-04', full_name: 'Osaka Precision', segment: 'Enterprise', region: 'APAC', valid_from: '2024-02-15', valid_to: null, is_current: true },
  { customer_key: 106, customer_id: 'CUST-05', full_name: 'Thames Telemetry', segment: 'Mid-Market', region: 'EMEA', valid_from: '2024-03-01', valid_to: null, is_current: true },
  { customer_key: 107, customer_id: 'CUST-06', full_name: 'Pacific Freight Co', segment: 'Mid-Market', region: 'APAC', valid_from: '2024-04-10', valid_to: null, is_current: true },
  { customer_key: 108, customer_id: 'CUST-07', full_name: 'Brighton Labs', segment: 'Consumer', region: 'EMEA', valid_from: '2025-01-05', valid_to: null, is_current: true },
];

export const DIM_PRODUCT: DimProductRow[] = [
  { product_key: 201, sku: 'HW-NODE-01', product_name: 'Edge Gateway X4', category: 'Cloud Hardware', unit_cost: 320, list_price: 540 },
  { product_key: 202, sku: 'HW-RACK-08', product_name: 'Telemetry Rack Unit', category: 'Cloud Hardware', unit_cost: 780, list_price: 1250 },
  { product_key: 203, sku: 'SW-BI-PRO', product_name: 'Warehouse Sync Seat', category: 'Analytics Software', unit_cost: 45, list_price: 220 },
  { product_key: 204, sku: 'SW-ETL-CORE', product_name: 'Stream Pipeline License', category: 'Analytics Software', unit_cost: 110, list_price: 680 },
  { product_key: 205, sku: 'SN-TEMP-22', product_name: 'Thermal Probe Array', category: 'Edge Sensors', unit_cost: 62, list_price: 145 },
  { product_key: 206, sku: 'SN-FLOW-09', product_name: 'Acoustic Flow Sensor', category: 'Edge Sensors', unit_cost: 95, list_price: 210 },
];

export const DIM_DATE: DimDateRow[] = [
  { date_key: 20240115, full_date: '2024-01-15', month_name: 'January', month_num: 1, quarter: 'Q1', fiscal_year: 2024 },
  { date_key: 20240318, full_date: '2024-03-18', month_name: 'March', month_num: 3, quarter: 'Q1', fiscal_year: 2024 },
  { date_key: 20240522, full_date: '2024-05-22', month_name: 'May', month_num: 5, quarter: 'Q2', fiscal_year: 2024 },
  { date_key: 20240814, full_date: '2024-08-14', month_name: 'August', month_num: 8, quarter: 'Q3', fiscal_year: 2024 },
  { date_key: 20241010, full_date: '2024-10-10', month_name: 'October', month_num: 10, quarter: 'Q4', fiscal_year: 2024 },
  { date_key: 20241205, full_date: '2024-12-05', month_name: 'December', month_num: 12, quarter: 'Q4', fiscal_year: 2024 },
  { date_key: 20250115, full_date: '2025-01-15', month_name: 'January', month_num: 1, quarter: 'Q1', fiscal_year: 2025 },
  { date_key: 20250318, full_date: '2025-03-18', month_name: 'March', month_num: 3, quarter: 'Q1', fiscal_year: 2025 },
  { date_key: 20250522, full_date: '2025-05-22', month_name: 'May', month_num: 5, quarter: 'Q2', fiscal_year: 2025 },
  { date_key: 20250814, full_date: '2025-08-14', month_name: 'August', month_num: 8, quarter: 'Q3', fiscal_year: 2025 },
  { date_key: 20251010, full_date: '2025-10-10', month_name: 'October', month_num: 10, quarter: 'Q4', fiscal_year: 2025 },
  { date_key: 20251205, full_date: '2025-12-05', month_name: 'December', month_num: 12, quarter: 'Q4', fiscal_year: 2025 },
];

export const DIM_STORE: DimStoreRow[] = [
  { store_key: 301, store_code: 'NA-ENT', store_name: 'North America Enterprise', region: 'North America', channel: 'Direct' },
  { store_key: 302, store_code: 'EMEA-PRT', store_name: 'EMEA Partner Network', region: 'EMEA', channel: 'Partner' },
  { store_key: 303, store_code: 'APAC-WEB', store_name: 'APAC Self-Serve Portal', region: 'APAC', channel: 'Online' },
  { store_key: 304, store_code: 'EMEA-DIR', store_name: 'EMEA Direct Sales', region: 'EMEA', channel: 'Direct' },
];

export const FACT_SALES: FactSalesRow[] = [
  { sale_id: 1, order_id: 'ORD-9001', date_key: 20240115, order_date: '2024-01-15', customer_key: 101, product_key: 201, store_key: 301, quantity: 10, unit_price: 540, discount_amount: 400, net_revenue: 5000, cogs: 3200, gross_profit: 1800 },
  { sale_id: 2, order_id: 'ORD-9001', date_key: 20240115, order_date: '2024-01-15', customer_key: 101, product_key: 204, store_key: 301, quantity: 4, unit_price: 680, discount_amount: 0, net_revenue: 2720, cogs: 440, gross_profit: 2280 },
  { sale_id: 3, order_id: 'ORD-9002', date_key: 20240318, order_date: '2024-03-18', customer_key: 102, product_key: 202, store_key: 302, quantity: 5, unit_price: 1250, discount_amount: 250, net_revenue: 6000, cogs: 3900, gross_profit: 2100 },
  { sale_id: 4, order_id: 'ORD-9003', date_key: 20240522, order_date: '2024-05-22', customer_key: 103, product_key: 203, store_key: 301, quantity: 15, unit_price: 220, discount_amount: 300, net_revenue: 3000, cogs: 675, gross_profit: 2325 },
  { sale_id: 5, order_id: 'ORD-9004', date_key: 20240814, order_date: '2024-08-14', customer_key: 105, product_key: 205, store_key: 303, quantity: 24, unit_price: 145, discount_amount: 180, net_revenue: 3300, cogs: 1488, gross_profit: 1812 },
  { sale_id: 6, order_id: 'ORD-9005', date_key: 20241010, order_date: '2024-10-10', customer_key: 106, product_key: 206, store_key: 304, quantity: 12, unit_price: 210, discount_amount: 120, net_revenue: 2400, cogs: 1140, gross_profit: 1260 },
  { sale_id: 7, order_id: 'ORD-9006', date_key: 20241205, order_date: '2024-12-05', customer_key: 104, product_key: 202, store_key: 301, quantity: 6, unit_price: 1250, discount_amount: 500, net_revenue: 7000, cogs: 4680, gross_profit: 2320 },
  { sale_id: 8, order_id: 'ORD-9007', date_key: 20241205, order_date: '2024-12-05', customer_key: 107, product_key: 204, store_key: 303, quantity: 8, unit_price: 680, discount_amount: 240, net_revenue: 5200, cogs: 880, gross_profit: 4320 },
  { sale_id: 9, order_id: 'ORD-9101', date_key: 20250115, order_date: '2025-01-15', customer_key: 101, product_key: 202, store_key: 301, quantity: 8, unit_price: 1250, discount_amount: 400, net_revenue: 9600, cogs: 6240, gross_profit: 3360 },
  { sale_id: 10, order_id: 'ORD-9101', date_key: 20250115, order_date: '2025-01-15', customer_key: 101, product_key: 204, store_key: 301, quantity: 6, unit_price: 680, discount_amount: 80, net_revenue: 4000, cogs: 660, gross_profit: 3340 },
  { sale_id: 11, order_id: 'ORD-9102', date_key: 20250318, order_date: '2025-03-18', customer_key: 102, product_key: 201, store_key: 302, quantity: 14, unit_price: 540, discount_amount: 360, net_revenue: 7200, cogs: 4480, gross_profit: 2720 },
  { sale_id: 12, order_id: 'ORD-9103', date_key: 20250522, order_date: '2025-05-22', customer_key: 104, product_key: 203, store_key: 301, quantity: 25, unit_price: 220, discount_amount: 200, net_revenue: 5300, cogs: 1125, gross_profit: 4175 },
  { sale_id: 13, order_id: 'ORD-9104', date_key: 20250814, order_date: '2025-08-14', customer_key: 105, product_key: 206, store_key: 303, quantity: 30, unit_price: 210, discount_amount: 300, net_revenue: 6000, cogs: 2850, gross_profit: 3150 },
  { sale_id: 14, order_id: 'ORD-9105', date_key: 20251010, order_date: '2025-10-10', customer_key: 108, product_key: 205, store_key: 304, quantity: 20, unit_price: 145, discount_amount: 100, net_revenue: 2800, cogs: 1240, gross_profit: 1560 },
  { sale_id: 15, order_id: 'ORD-9106', date_key: 20251010, order_date: '2025-10-10', customer_key: 106, product_key: 204, store_key: 302, quantity: 9, unit_price: 680, discount_amount: 120, net_revenue: 6000, cogs: 990, gross_profit: 5010 },
  { sale_id: 16, order_id: 'ORD-9107', date_key: 20251205, order_date: '2025-12-05', customer_key: 107, product_key: 201, store_key: 303, quantity: 12, unit_price: 540, discount_amount: 280, net_revenue: 6200, cogs: 3840, gross_profit: 2360 },
  { sale_id: 17, order_id: 'ORD-9108', date_key: 20251205, order_date: '2025-12-05', customer_key: 102, product_key: 203, store_key: 304, quantity: 30, unit_price: 220, discount_amount: 0, net_revenue: 6600, cogs: 1350, gross_profit: 5250 },
];

export const BQ_ORDERS_RAW: BqOrderRawRow[] = [
  {
    order_id: 'ORD-9101',
    order_ts: '2025-01-15T14:22:10Z',
    customer_id: 'CUST-01',
    customer_name: 'Kestrel Logistics',
    region: 'North America',
    store_code: 'NA-ENT',
    discount_pct: 0.03,
    items: [
      { sku: 'HW-RACK-08', qty: 8, unit_price: 1250 },
      { sku: 'SW-ETL-CORE', qty: 6, unit_price: 680 },
    ],
    items_json: '[{"sku":"HW-RACK-08","qty":8,"unit_price":1250},{"sku":"SW-ETL-CORE","qty":6,"unit_price":680}]',
  },
  {
    order_id: 'ORD-9102',
    order_ts: '2025-03-18T09:15:00Z',
    customer_id: 'CUST-02',
    customer_name: 'Nordic Grid Systems',
    region: 'EMEA',
    store_code: 'EMEA-PRT',
    discount_pct: 0.05,
    items: [{ sku: 'HW-NODE-01', qty: 14, unit_price: 540 }],
    items_json: '[{"sku":"HW-NODE-01","qty":14,"unit_price":540}]',
  },
  {
    order_id: 'ORD-9103',
    order_ts: '2025-05-22T18:40:00Z',
    customer_id: 'CUST-03',
    customer_name: 'Harborline Retail',
    region: 'North America',
    store_code: 'NA-ENT',
    discount_pct: 0.04,
    items: [{ sku: 'SW-BI-PRO', qty: 25, unit_price: 220 }],
    items_json: '[{"sku":"SW-BI-PRO","qty":25,"unit_price":220}]',
  },
  {
    order_id: 'ORD-9104',
    order_ts: '2025-08-14T04:12:45Z',
    customer_id: 'CUST-04',
    customer_name: 'Osaka Precision',
    region: 'APAC',
    store_code: 'APAC-WEB',
    discount_pct: 0.05,
    items: [{ sku: 'SN-FLOW-09', qty: 30, unit_price: 210 }],
    items_json: '[{"sku":"SN-FLOW-09","qty":30,"unit_price":210}]',
  },
  {
    order_id: 'ORD-9105',
    order_ts: '2025-10-10T11:05:30Z',
    customer_id: 'CUST-07',
    customer_name: 'Brighton Labs',
    region: 'EMEA',
    store_code: 'EMEA-DIR',
    discount_pct: 0.03,
    items: [{ sku: 'SN-TEMP-22', qty: 20, unit_price: 145 }],
    items_json: '[{"sku":"SN-TEMP-22","qty":20,"unit_price":145}]',
  },
];

export function getTableRows(name: TableName): Record<string, unknown>[] {
  switch (name) {
    case 'bq_orders_raw':
      return BQ_ORDERS_RAW.map((r) => ({
        order_id: r.order_id,
        order_ts: r.order_ts,
        customer_id: r.customer_id,
        customer_name: r.customer_name,
        region: r.region,
        store_code: r.store_code,
        discount_pct: r.discount_pct,
        items: r.items_json,
      }));
    case 'fact_sales':
      return FACT_SALES as unknown as Record<string, unknown>[];
    case 'dim_customer':
      return DIM_CUSTOMER as unknown as Record<string, unknown>[];
    case 'dim_product':
      return DIM_PRODUCT as unknown as Record<string, unknown>[];
    case 'dim_date':
      return DIM_DATE as unknown as Record<string, unknown>[];
    case 'dim_store':
      return DIM_STORE as unknown as Record<string, unknown>[];
  }
}
