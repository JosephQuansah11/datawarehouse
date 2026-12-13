import { DIM_DATE, DIM_PRODUCT, DIM_STORE, FACT_SALES } from '../data/warehouseData';

export interface PowerBiSlicers {
  fiscalYear: 'All' | 2024 | 2025;
  region: 'All' | 'North America' | 'EMEA' | 'APAC';
  category: 'All' | 'Cloud Hardware' | 'Analytics Software' | 'Edge Sensors';
}

export interface DaxEvalResult {
  ok: boolean;
  value: number | null;
  formattedValue: string;
  generatedPostgresSql: string;
  error?: string;
  breakdownByCategory: { label: string; value: number }[];
  breakdownByMonth: { label: string; value: number }[];
}

interface EnrichedSale {
  sale_id: number;
  order_date: string;
  fiscal_year: number;
  month_num: number;
  month_name: string;
  region: string;
  category: string;
  customer_key: number;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  net_revenue: number;
  cogs: number;
  gross_profit: number;
}

export function getEnrichedSales(): EnrichedSale[] {
  return FACT_SALES.map((f) => {
    const d = DIM_DATE.find((x) => x.date_key === f.date_key)!;
    const p = DIM_PRODUCT.find((x) => x.product_key === f.product_key)!;
    const s = DIM_STORE.find((x) => x.store_key === f.store_key)!;
    return {
      sale_id: f.sale_id,
      order_date: f.order_date,
      fiscal_year: d.fiscal_year,
      month_num: d.month_num,
      month_name: d.month_name,
      region: s.region,
      category: p.category,
      customer_key: f.customer_key,
      quantity: f.quantity,
      unit_price: f.unit_price,
      discount_amount: f.discount_amount,
      net_revenue: f.net_revenue,
      cogs: f.cogs,
      gross_profit: f.gross_profit,
    };
  });
}

function applySlicers(rows: EnrichedSale[], slicers: PowerBiSlicers): EnrichedSale[] {
  return rows.filter((r) => {
    if (slicers.fiscalYear !== 'All' && r.fiscal_year !== slicers.fiscalYear) return false;
    if (slicers.region !== 'All' && r.region !== slicers.region) return false;
    if (slicers.category !== 'All' && r.category !== slicers.category) return false;
    return true;
  });
}

function evalDaxCore(expr: string, contextRows: EnrichedSale[], allRows: EnrichedSale[], slicers: PowerBiSlicers): number | null {
  const s = expr.trim();

  // Strip measure assignment prefix e.g. "Gross Margin % ="
  const rhs = s.includes('=') && !/^(CALCULATE|DIVIDE|SUM|SUMX)/i.test(s.split('=')[0].trim())
    ? s.slice(s.indexOf('=') + 1).trim()
    : s;

  // Named measure shortcuts
  if (/^\[Total Revenue\]$/i.test(rhs)) {
    return contextRows.reduce((acc, r) => acc + r.net_revenue, 0);
  }
  if (/^\[Total Profit\]$/i.test(rhs)) {
    return contextRows.reduce((acc, r) => acc + r.gross_profit, 0);
  }

  // DIVIDE(num, den, alt)
  const divideMatch = rhs.match(/^DIVIDE\s*\(([\s\S]+)\)$/i);
  if (divideMatch) {
    const args = splitDaxArgs(divideMatch[1]);
    if (args.length < 2) return null;
    const num = evalDaxCore(args[0], contextRows, allRows, slicers);
    const den = evalDaxCore(args[1], contextRows, allRows, slicers);
    const alt = args[2] ? Number(args[2]) : 0;
    if (num === null || den === null || den === 0) return alt;
    return num / den;
  }

  // CALCULATE(expr, filter1, ...)
  const calcMatch = rhs.match(/^CALCULATE\s*\(([\s\S]+)\)$/i);
  if (calcMatch) {
    const args = splitDaxArgs(calcMatch[1]);
    if (args.length === 0) return null;
    let modifiedSlicers = { ...slicers };
    let filtered = [...contextRows];

    for (let i = 1; i < args.length; i++) {
      const f = args[i].trim();
      if (/^SAMEPERIODLASTYEAR\s*\(/i.test(f)) {
        const targetYear = slicers.fiscalYear === 'All' ? 2024 : slicers.fiscalYear - 1;
        modifiedSlicers = { ...modifiedSlicers, fiscalYear: targetYear as 2024 | 2025 };
        filtered = applySlicers(allRows, modifiedSlicers);
        continue;
      }
      if (/^ALL\s*\(\s*dim_product/i.test(f)) {
        modifiedSlicers = { ...modifiedSlicers, category: 'All' };
        filtered = applySlicers(allRows, modifiedSlicers);
        continue;
      }
      if (/^ALL\s*\(\s*dim_store/i.test(f)) {
        modifiedSlicers = { ...modifiedSlicers, region: 'All' };
        filtered = applySlicers(allRows, modifiedSlicers);
        continue;
      }
      const eqYear = f.match(/dim_date\[fiscal_year\]\s*=\s*(\d{4})/i);
      if (eqYear) {
        const yr = Number(eqYear[1]) as 2024 | 2025;
        filtered = applySlicers(allRows, { ...modifiedSlicers, fiscalYear: yr });
        continue;
      }
      const eqRegion = f.match(/dim_store\[region\]\s*=\s*"([^"]+)"/i);
      if (eqRegion) {
        filtered = filtered.filter((r) => r.region === eqRegion[1]);
        continue;
      }
      const eqCat = f.match(/dim_product\[category\]\s*=\s*"([^"]+)"/i);
      if (eqCat) {
        filtered = filtered.filter((r) => r.category === eqCat[1]);
      }
    }
    return evalDaxCore(args[0], filtered, allRows, modifiedSlicers);
  }

  // Subtraction between expressions, e.g. [Total Revenue] - CALCULATE(...)
  const minusIdx = findTopLevelOp(rhs, '-');
  if (minusIdx > 0) {
    const left = evalDaxCore(rhs.slice(0, minusIdx), contextRows, allRows, slicers) ?? 0;
    const right = evalDaxCore(rhs.slice(minusIdx + 1), contextRows, allRows, slicers) ?? 0;
    return left - right;
  }

  // SUM(fact_sales[col])
  const sumMatch = rhs.match(/^SUM\s*\(\s*fact_sales\[([a-zA-Z0-9_]+)\]\s*\)$/i);
  if (sumMatch) {
    const col = sumMatch[1] as keyof EnrichedSale;
    return contextRows.reduce((acc, r) => acc + Number(r[col] ?? 0), 0);
  }

  // SUMX(fact_sales, fact_sales[a] * fact_sales[b] - fact_sales[c])
  const sumxMatch = rhs.match(/^SUMX\s*\(\s*fact_sales\s*,\s*([\s\S]+)\)$/i);
  if (sumxMatch) {
    const rowExpr = sumxMatch[1];
    return contextRows.reduce((acc, r) => {
      const jsExpr = rowExpr.replace(/fact_sales\[([a-zA-Z0-9_]+)\]/g, (_, c) =>
        String(Number(r[c as keyof EnrichedSale] ?? 0))
      );
      if (!/^[0-9+\-*/().\s]+$/.test(jsExpr)) return acc;
      try {
        // Safe arithmetic-only evaluation
        const val = Function(`"use strict"; return (${jsExpr});`)() as number;
        return acc + (Number.isFinite(val) ? val : 0);
      } catch {
        return acc;
      }
    }, 0);
  }

  // DISTINCTCOUNT(fact_sales[col])
  const dcMatch = rhs.match(/^DISTINCTCOUNT\s*\(\s*fact_sales\[([a-zA-Z0-9_]+)\]\s*\)$/i);
  if (dcMatch) {
    const col = dcMatch[1] as keyof EnrichedSale;
    return new Set(contextRows.map((r) => r[col])).size;
  }

  // COUNTROWS(fact_sales)
  if (/^COUNTROWS\s*\(\s*fact_sales\s*\)$/i.test(rhs)) {
    return contextRows.length;
  }

  // Numeric literal
  if (/^-?\d+(\.\d+)?$/.test(rhs)) return Number(rhs);

  return null;
}

function splitDaxArgs(input: string): string[] {
  const args: string[] = [];
  let cur = '';
  let depth = 0;
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes) {
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        args.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function findTopLevelOp(input: string, op: string): number {
  let depth = 0;
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes) {
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      if (depth === 0 && ch === op && i > 0) return i;
    }
  }
  return -1;
}

export function evaluateDax(daxFormula: string, slicers: PowerBiSlicers): DaxEvalResult {
  const allRows = getEnrichedSales();
  const activeRows = applySlicers(allRows, slicers);
  const cleaned = daxFormula.trim();

  if (!cleaned) {
    return {
      ok: false,
      value: null,
      formattedValue: '—',
      generatedPostgresSql: '',
      error: 'Enter a DAX measure formula.',
      breakdownByCategory: [],
      breakdownByMonth: [],
    };
  }

  const value = evalDaxCore(cleaned, activeRows, allRows, slicers);
  if (value === null || Number.isNaN(value)) {
    return {
      ok: false,
      value: null,
      formattedValue: 'Syntax Error',
      generatedPostgresSql: '-- Unable to fold invalid DAX expression to PostgreSQL',
      error:
        'Unrecognized DAX pattern. Try SUM(fact_sales[net_revenue]), SUMX(...), DIVIDE([Total Profit], [Total Revenue], 0), or CALCULATE(..., SAMEPERIODLASTYEAR(...)).',
      breakdownByCategory: [],
      breakdownByMonth: [],
    };
  }

  const isPercent = /DIVIDE\s*\(|Margin|%|Growth/i.test(cleaned);
  const formattedValue = isPercent
    ? `${(value * 100).toFixed(1)}%`
    : /COUNT/i.test(cleaned)
      ? Math.round(value).toLocaleString()
      : `$${Math.round(value).toLocaleString()}`;

  // Category breakdown under current year/region slicers
  const categories = ['Cloud Hardware', 'Analytics Software', 'Edge Sensors'] as const;
  const breakdownByCategory = categories.map((cat) => {
    const catRows = applySlicers(allRows, { ...slicers, category: cat });
    const v = evalDaxCore(cleaned, catRows, allRows, { ...slicers, category: cat }) ?? 0;
    return {
      label: cat,
      value: isPercent ? Math.round(v * 1000) / 10 : Math.round(v),
    };
  });

  // Monthly breakdown
  const months = [
    { num: 1, label: 'Jan' },
    { num: 3, label: 'Mar' },
    { num: 5, label: 'May' },
    { num: 8, label: 'Aug' },
    { num: 10, label: 'Oct' },
    { num: 12, label: 'Dec' },
  ];
  const breakdownByMonth = months.map((m) => {
    const mRows = activeRows.filter((r) => r.month_num === m.num);
    const v = evalDaxCore(cleaned, mRows, allRows, slicers) ?? 0;
    return {
      label: m.label,
      value: isPercent ? Math.round(v * 1000) / 10 : Math.round(v),
    };
  });

  // Build equivalent folded PostgreSQL DirectQuery SQL
  const whereClauses: string[] = [];
  if (slicers.fiscalYear !== 'All') whereClauses.push(`d.fiscal_year = ${slicers.fiscalYear}`);
  if (slicers.region !== 'All') whereClauses.push(`s.region = '${slicers.region}'`);
  if (slicers.category !== 'All') whereClauses.push(`p.category = '${slicers.category}'`);

  const selectExpr = isPercent
    ? 'ROUND(SUM(f.gross_profit) / NULLIF(SUM(f.net_revenue), 0) * 100, 1) AS measure_val'
    : /DISTINCTCOUNT/i.test(cleaned)
      ? 'COUNT(DISTINCT f.customer_key) AS measure_val'
      : 'SUM(f.net_revenue) AS measure_val';

  const generatedPostgresSql = [
    `SELECT p.category, ${selectExpr}`,
    `FROM fact_sales f`,
    `INNER JOIN dim_date d ON f.date_key = d.date_key`,
    `INNER JOIN dim_product p ON f.product_key = p.product_key`,
    `INNER JOIN dim_store s ON f.store_key = s.store_key`,
    whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : null,
    `GROUP BY p.category;`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    ok: true,
    value,
    formattedValue,
    generatedPostgresSql,
    breakdownByCategory,
    breakdownByMonth,
  };
}
