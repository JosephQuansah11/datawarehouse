import { BQ_ORDERS_RAW, getTableRows } from '../data/warehouseData';
import { SqlEvalResult, TableName } from '../types/warehouse';

type Row = Record<string, string | number | boolean | null>;

const VALID_TABLES: TableName[] = [
  'bq_orders_raw',
  'fact_sales',
  'dim_customer',
  'dim_product',
  'dim_date',
  'dim_store',
];

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitTopLevel(input: string, separator = ','): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      if (ch === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && input.slice(i, i + separator.length).toUpperCase() === separator.toUpperCase()) {
        parts.push(current.trim());
        current = '';
        i += separator.length - 1;
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  return parts;
}

function detectDialectIssues(rawSql: string, targetDialect: 'postgresql' | 'bigquery'): string[] {
  const notes: string[] = [];
  if (targetDialect === 'postgresql') {
    if (/`[^`]+`/.test(rawSql)) {
      notes.push('BigQuery backticks (`table`) are invalid in PostgreSQL; use unquoted identifiers or double quotes (").');
    }
    if (/\bSAFE_DIVIDE\s*\(/i.test(rawSql)) {
      notes.push('SAFE_DIVIDE(a, b) is a BigQuery function. In PostgreSQL, write a / NULLIF(b, 0).');
    }
    if (/\bIFNULL\s*\(/i.test(rawSql)) {
      notes.push('IFNULL() is BigQuery/MySQL syntax. In PostgreSQL, use ANSI SQL COALESCE(a, b).');
    }
    if (/\bDATE_TRUNC\s*\(\s*[a-zA-Z_."]+\s*,\s*(YEAR|QUARTER|MONTH|WEEK|DAY)\s*\)/i.test(rawSql)) {
      notes.push("BigQuery DATE_TRUNC(date_col, MONTH) reverses PostgreSQL's argument order: use DATE_TRUNC('month', date_col).");
    }
    if (/\b(INT64|FLOAT64|STRING)\b/i.test(rawSql)) {
      notes.push('BigQuery types INT64 / FLOAT64 / STRING map to BIGINT / DOUBLE PRECISION / TEXT in PostgreSQL.');
    }
    if (/^\s*MERGE\s+INTO/i.test(rawSql)) {
      notes.push('For idempotent PostgreSQL warehouse upserts, prefer INSERT INTO ... ON CONFLICT (...) DO UPDATE SET ...');
    }
  } else {
    if (/\bNULLIF\s*\(/i.test(rawSql)) {
      notes.push('In BigQuery Standard SQL, SAFE_DIVIDE(a, b) can replace manual a / NULLIF(b, 0).');
    }
  }
  return notes;
}

function resolveField(row: Row, token: string): string | number | boolean | null {
  const clean = token.trim().replace(/^"+|"+$/g, '');
  if (clean in row) return row[clean];
  const short = clean.includes('.') ? clean.split('.').pop()! : clean;
  if (short in row) return row[short];
  // Check aliased prefixed keys
  const suffixMatch = Object.keys(row).find((k) => k.endsWith(`.${short}`));
  if (suffixMatch) return row[suffixMatch];
  return null;
}

function evalScalarExpr(expr: string, row: Row): string | number | boolean | null {
  let s = expr.trim();

  // Strip PostgreSQL type casts like ::NUMERIC or ::DATE or ::TEXT
  s = s.replace(/::[a-zA-Z0-9_() ,]+/g, '').trim();

  // CAST(x AS TYPE)
  const castMatch = s.match(/^CAST\s*\(\s*(.+)\s+AS\s+[A-Za-z0-9_(), ]+\s*\)$/i);
  if (castMatch) {
    s = castMatch[1].trim();
  }

  // String literal
  if (/^'[^']*'$/.test(s)) {
    return s.slice(1, -1);
  }
  // Numeric literal
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    return Number(s);
  }
  if (/^(TRUE|FALSE)$/i.test(s)) {
    return s.toUpperCase() === 'TRUE';
  }
  if (/^NULL$/i.test(s)) {
    return null;
  }

  // Parentheses unwrap
  if (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsEntire = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '(') depth++;
      if (s[i] === ')') depth--;
      if (depth === 0) {
        wrapsEntire = false;
        break;
      }
    }
    if (wrapsEntire) {
      return evalScalarExpr(s.slice(1, -1), row);
    }
  }

  // DATE_TRUNC('month', col)
  const dtPg = s.match(/^DATE_TRUNC\s*\(\s*'([^']+)'\s*,\s*(.+)\s*\)$/i);
  if (dtPg) {
    const unit = dtPg[1].toLowerCase();
    const val = String(evalScalarExpr(dtPg[2], row) ?? '');
    if (!val) return null;
    const datePart = val.slice(0, 10);
    if (unit === 'year') return `${datePart.slice(0, 4)}-01-01`;
    if (unit === 'month') return `${datePart.slice(0, 7)}-01`;
    if (unit === 'quarter') {
      const m = Number(datePart.slice(5, 7));
      const qMonth = String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0');
      return `${datePart.slice(0, 4)}-${qMonth}-01`;
    }
    return datePart;
  }

  // EXTRACT(YEAR FROM col)
  const extractMatch = s.match(/^EXTRACT\s*\(\s*(YEAR|MONTH|DAY)\s+FROM\s+(.+)\s*\)$/i);
  if (extractMatch) {
    const part = extractMatch[1].toUpperCase();
    const val = String(evalScalarExpr(extractMatch[2], row) ?? '');
    if (!val) return null;
    if (part === 'YEAR') return Number(val.slice(0, 4));
    if (part === 'MONTH') return Number(val.slice(5, 7));
    if (part === 'DAY') return Number(val.slice(8, 10));
  }

  // NULLIF(a, b)
  const nullIfMatch = s.match(/^NULLIF\s*\((.+)\)$/i);
  if (nullIfMatch) {
    const args = splitTopLevel(nullIfMatch[1], ',');
    if (args.length === 2) {
      const a = evalScalarExpr(args[0], row);
      const b = evalScalarExpr(args[1], row);
      return a === b ? null : a;
    }
  }

  // COALESCE(a, b, ...)
  const coalMatch = s.match(/^COALESCE\s*\((.+)\)$/i);
  if (coalMatch) {
    const args = splitTopLevel(coalMatch[1], ',');
    for (const arg of args) {
      const v = evalScalarExpr(arg, row);
      if (v !== null && v !== undefined) return v;
    }
    return null;
  }

  // ROUND(a, decimals)
  const roundMatch = s.match(/^ROUND\s*\((.+)\)$/i);
  if (roundMatch) {
    const args = splitTopLevel(roundMatch[1], ',');
    const num = Number(evalScalarExpr(args[0], row) ?? 0);
    const dec = args[1] ? Number(evalScalarExpr(args[1], row) ?? 0) : 0;
    const factor = Math.pow(10, dec);
    return Math.round(num * factor) / factor;
  }

  // JSON extraction item->>'sku' or (item->>'qty')::INT
  const jsonExtract = s.match(/^([a-zA-Z0-9_.]+)\s*->>\s*'([^']+)'$/);
  if (jsonExtract) {
    const objRaw = resolveField(row, jsonExtract[1]);
    if (typeof objRaw === 'string') {
      try {
        const parsed = JSON.parse(objRaw);
        return parsed[jsonExtract[2]] ?? null;
      } catch {
        return null;
      }
    }
    if (objRaw && typeof objRaw === 'object') {
      return (objRaw as Record<string, string | number>)[jsonExtract[2]] ?? null;
    }
  }

  // CASE WHEN cond THEN a ELSE b END
  const caseMatch = s.match(/^CASE\s+WHEN\s+(.+?)\s+THEN\s+(.+?)(?:\s+ELSE\s+(.+?))?\s+END$/i);
  if (caseMatch) {
    const condOk = evalCondition(caseMatch[1], row);
    if (condOk) return evalScalarExpr(caseMatch[2], row);
    return caseMatch[3] ? evalScalarExpr(caseMatch[3], row) : null;
  }

  // Binary arithmetic (+, -, *, /) respecting precedence roughly left-to-right
  for (const op of ['+', '-']) {
    const parts = splitTopLevel(s, ` ${op} `);
    if (parts.length > 1) {
      let acc = Number(evalScalarExpr(parts[0], row) ?? 0);
      for (let i = 1; i < parts.length; i++) {
        const rhs = Number(evalScalarExpr(parts[i], row) ?? 0);
        acc = op === '+' ? acc + rhs : acc - rhs;
      }
      return Math.round(acc * 10000) / 10000;
    }
  }
  for (const op of ['*', '/']) {
    const parts = splitTopLevel(s, ` ${op} `);
    if (parts.length > 1) {
      let acc = Number(evalScalarExpr(parts[0], row) ?? 0);
      for (let i = 1; i < parts.length; i++) {
        const rhsVal = evalScalarExpr(parts[i], row);
        if (op === '/' && (rhsVal === 0 || rhsVal === null)) return null;
        const rhs = Number(rhsVal);
        acc = op === '*' ? acc * rhs : acc / rhs;
      }
      return Math.round(acc * 10000) / 10000;
    }
  }

  // Direct field lookup
  return resolveField(row, s);
}

function evalCondition(cond: string, row: Row): boolean {
  const s = cond.trim();
  const orParts = splitTopLevel(s, ' OR ');
  if (orParts.length > 1) {
    return orParts.some((p) => evalCondition(p, row));
  }
  const andParts = splitTopLevel(s, ' AND ');
  if (andParts.length > 1) {
    return andParts.every((p) => evalCondition(p, row));
  }

  if (s.startsWith('(') && s.endsWith(')')) {
    return evalCondition(s.slice(1, -1), row);
  }

  const isNullMatch = s.match(/^(.+?)\s+IS\s+(NOT\s+)?NULL$/i);
  if (isNullMatch) {
    const v = evalScalarExpr(isNullMatch[1], row);
    return isNullMatch[2] ? v !== null && v !== undefined : v === null || v === undefined;
  }

  const inMatch = s.match(/^(.+?)\s+IN\s*\((.+)\)$/i);
  if (inMatch) {
    const lhs = evalScalarExpr(inMatch[1], row);
    const items = splitTopLevel(inMatch[2], ',').map((x) => evalScalarExpr(x, row));
    return items.includes(lhs);
  }

  const cmpMatch = s.match(/^(.+?)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$/);
  if (cmpMatch) {
    const lhs = evalScalarExpr(cmpMatch[1], row);
    const op = cmpMatch[2];
    const rhs = evalScalarExpr(cmpMatch[3], row);
    if (lhs === null || rhs === null) return false;
    switch (op) {
      case '=':
        return lhs === rhs || String(lhs) === String(rhs);
      case '!=':
      case '<>':
        return lhs !== rhs && String(lhs) !== String(rhs);
      case '>':
        return lhs > rhs;
      case '<':
        return lhs < rhs;
      case '>=':
        return lhs >= rhs;
      case '<=':
        return lhs <= rhs;
    }
  }

  return Boolean(evalScalarExpr(s, row));
}

function evalAggregateOrScalar(expr: string, groupRows: Row[]): string | number | boolean | null {
  const s = expr.trim().replace(/::[a-zA-Z0-9_() ,]+/g, '').trim();

  // Handle ROUND(SUM(...), 2) or ROUND(expr, 2)
  const roundWrap = s.match(/^ROUND\s*\((.+)\)$/i);
  if (roundWrap) {
    const args = splitTopLevel(roundWrap[1], ',');
    const inner = Number(evalAggregateOrScalar(args[0], groupRows) ?? 0);
    const dec = args[1] ? Number(args[1].trim()) : 0;
    const factor = Math.pow(10, dec);
    return Math.round(inner * factor) / factor;
  }

  // Handle arithmetic on aggregates like SUM(a) / NULLIF(SUM(b), 0)
  for (const op of ['/', '*', '+', '-']) {
    const parts = splitTopLevel(s, ` ${op} `);
    if (parts.length > 1 && /\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i.test(s)) {
      let acc = Number(evalAggregateOrScalar(parts[0], groupRows) ?? 0);
      for (let i = 1; i < parts.length; i++) {
        let rhsToken = parts[i].trim();
        const nullIfInner = rhsToken.match(/^NULLIF\s*\((.+),\s*0\s*\)$/i);
        if (nullIfInner) rhsToken = nullIfInner[1];
        const rhs = evalAggregateOrScalar(rhsToken, groupRows);
        if (op === '/' && (rhs === 0 || rhs === null)) return null;
        const nRhs = Number(rhs ?? 0);
        if (op === '+') acc += nRhs;
        if (op === '-') acc -= nRhs;
        if (op === '*') acc *= nRhs;
        if (op === '/') acc /= nRhs;
      }
      return Math.round(acc * 10000) / 10000;
    }
  }

  const aggMatch = s.match(/^(SUM|COUNT|AVG|MIN|MAX)\s*\(\s*(.+)\s*\)$/i);
  if (aggMatch) {
    const fn = aggMatch[1].toUpperCase();
    let arg = aggMatch[2].trim();
    if (fn === 'COUNT') {
      if (arg === '*') return groupRows.length;
      if (/^DISTINCT\s+/i.test(arg)) {
        arg = arg.replace(/^DISTINCT\s+/i, '').trim();
        const uniq = new Set(
          groupRows.map((r) => evalScalarExpr(arg, r)).filter((v) => v !== null && v !== undefined)
        );
        return uniq.size;
      }
      return groupRows.map((r) => evalScalarExpr(arg, r)).filter((v) => v !== null && v !== undefined).length;
    }
    const vals = groupRows
      .map((r) => evalScalarExpr(arg, r))
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    if (vals.length === 0) return null;
    if (fn === 'SUM') return Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100;
    if (fn === 'AVG') return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
    if (fn === 'MIN') return Math.min(...vals);
    if (fn === 'MAX') return Math.max(...vals);
  }

  return evalScalarExpr(s, groupRows[0]);
}

export function evaluateSql(
  rawSql: string,
  targetDialect: 'postgresql' | 'bigquery' = 'postgresql'
): SqlEvalResult {
  const start = performance.now();
  const dialectNotes = detectDialectIssues(rawSql, targetDialect);
  const cleaned = stripSqlComments(rawSql).replace(/;+\s*$/, '');

  if (!cleaned) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 0,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: 'Enter a SQL query to run against the warehouse.',
    };
  }

  // If BigQuery backticks or invalid BigQuery syntax appear in Postgres mode, fail helpfully when strict
  if (targetDialect === 'postgresql' && /`[^`]+`/.test(rawSql)) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.2,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: 'Syntax error near backtick (`). PostgreSQL rejects BigQuery backtick quoting.',
    };
  }

  if (targetDialect === 'postgresql' && /\bSAFE_DIVIDE\s*\(/i.test(cleaned)) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.4,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: 'function safe_divide(numeric, numeric) does not exist in PostgreSQL. Replace with division + NULLIF(..., 0).',
    };
  }

  if (
    targetDialect === 'postgresql' &&
    /\bDATE_TRUNC\s*\(\s*[a-zA-Z_."]+\s*,\s*(YEAR|QUARTER|MONTH|WEEK|DAY)\s*\)/i.test(cleaned)
  ) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.1,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: "PostgreSQL error: DATE_TRUNC expects ('month', timestamp_expr) with the unit string first.",
    };
  }

  // Handle DDL: CREATE MATERIALIZED VIEW ... AS SELECT ...
  const mvMatch = cleaned.match(
    /^CREATE\s+(?:OR\s+REPLACE\s+)?MATERIALIZED\s+VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)\s+AS\s+(SELECT[\s\S]+)$/i
  );
  if (mvMatch) {
    const viewName = mvMatch[1];
    const innerResult = evaluateSql(mvMatch[2], targetDialect);
    if (!innerResult.ok) return innerResult;
    return {
      ...innerResult,
      statementType: 'DDL',
      summaryMessage: `Materialized view "${viewName}" built with ${innerResult.rowCount} pre-aggregated rows for Power BI DirectQuery.`,
    };
  }

  // Handle DDL: CREATE INDEX ...
  if (/^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(cleaned)) {
    const usesBrin = /\bUSING\s+BRIN\b/i.test(cleaned);
    const usesBtree = /\bUSING\s+BTREE\b/i.test(cleaned) || !/\bUSING\b/i.test(cleaned);
    return {
      ok: true,
      columns: ['index_status', 'access_method', 'estimated_index_size', 'powerbi_impact'],
      rows: [
        {
          index_status: 'CREATED',
          access_method: usesBrin ? 'BRIN (Block Range Index)' : usesBtree ? 'B-Tree' : 'Custom',
          estimated_index_size: usesBrin ? '48 KB (99% smaller than B-Tree)' : '142 MB',
          powerbi_impact: usesBrin
            ? 'Range-pruned date slicers scan 4% of pages'
            : 'Fast equality lookups on surrogate keys',
        },
      ],
      rowCount: 1,
      executionMs: 3.4,
      bytesScannedEstimate: '0 KB (metadata)',
      dialectNotes,
      statementType: 'DDL',
      summaryMessage: 'PostgreSQL index registered on target warehouse table.',
    };
  }

  // Handle DML: INSERT INTO ... ON CONFLICT ... DO UPDATE ...
  if (/^INSERT\s+INTO\s+/i.test(cleaned)) {
    const hasOnConflict = /\bON\s+CONFLICT\b/i.test(cleaned) && /\bDO\s+UPDATE\s+SET\b/i.test(cleaned);
    const targetTbl = cleaned.match(/^INSERT\s+INTO\s+([a-zA-Z0-9_]+)/i)?.[1] ?? 'target_table';
    return {
      ok: true,
      columns: ['target_table', 'operation', 'rows_inserted', 'rows_updated', 'idempotent'],
      rows: [
        {
          target_table: targetTbl,
          operation: hasOnConflict ? 'UPSERT (ON CONFLICT DO UPDATE)' : 'INSERT',
          rows_inserted: 1,
          rows_updated: hasOnConflict ? 1 : 0,
          idempotent: hasOnConflict,
        },
      ],
      rowCount: 1,
      executionMs: 4.1,
      bytesScannedEstimate: '12 KB',
      dialectNotes,
      statementType: 'DML',
      summaryMessage: hasOnConflict
        ? `Idempotent PostgreSQL upsert simulated on "${targetTbl}".`
        : `Insert simulated on "${targetTbl}".`,
    };
  }

  // Standard SELECT execution
  if (!/^SELECT\b/i.test(cleaned)) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 0.8,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: 'Unsupported statement. Practice with SELECT, INSERT ... ON CONFLICT, CREATE INDEX, or CREATE MATERIALIZED VIEW.',
    };
  }

  // Extract major clauses
  const selectMatch = cleaned.match(
    /^SELECT\s+([\s\S]+?)\s+FROM\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+GROUP\s+BY\s+([\s\S]+?))?(?:\s+HAVING\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+))?$/i
  );

  if (!selectMatch) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.0,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: 'Could not parse SELECT ... FROM clause structure. Check clause order (SELECT, FROM, WHERE, GROUP BY, ORDER BY, LIMIT).',
    };
  }

  const [, selectClause, fromClause, whereClause, groupByClause, havingClause, orderByClause, limitClause] =
    selectMatch;

  // Parse FROM + JOINs
  const joinSegments = fromClause.split(/\s+(?=(?:INNER\s+JOIN|LEFT\s+(?:OUTER\s+)?JOIN|CROSS\s+JOIN(?:\s+LATERAL)?|JOIN)\b)/i);
  const basePart = joinSegments[0].trim();
  const baseMatch = basePart.match(/^([a-zA-Z0-9_."`]+)(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?$/i);
  if (!baseMatch) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.0,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: `Invalid FROM table reference: "${basePart}"`,
    };
  }

  const rawTableName = baseMatch[1].replace(/["`]/g, '').split('.').pop()!.toLowerCase() as TableName;
  const baseAlias = (baseMatch[2] || rawTableName).toLowerCase();

  if (!VALID_TABLES.includes(rawTableName)) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      executionMs: 1.0,
      bytesScannedEstimate: '0 KB',
      dialectNotes,
      statementType: 'SELECT',
      error: `Relation "${rawTableName}" does not exist. Available tables: ${VALID_TABLES.join(', ')}.`,
    };
  }

  let workingRows: Row[] = getTableRows(rawTableName).map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r)) {
      out[k] = v as string | number | boolean | null;
      out[`${baseAlias}.${k}`] = v as string | number | boolean | null;
    }
    return out;
  });

  // Execute JOINs
  for (let i = 1; i < joinSegments.length; i++) {
    const seg = joinSegments[i].trim();

    // Handle CROSS JOIN LATERAL jsonb_array_elements(items) AS item
    const lateralMatch = seg.match(
      /^CROSS\s+JOIN\s+(?:LATERAL\s+)?(?:jsonb_array_elements|UNNEST)\s*\(\s*([a-zA-Z0-9_.]+)\s*\)\s*(?:AS\s+)?([a-zA-Z0-9_]+)/i
    );
    if (lateralMatch) {
      const itemAlias = lateralMatch[2].toLowerCase();
      const expanded: Row[] = [];
      for (const row of workingRows) {
        const orderId = String(row['order_id'] ?? '');
        const bqMatch = BQ_ORDERS_RAW.find((o) => o.order_id === orderId);
        const itemsList = bqMatch ? bqMatch.items : [];
        for (const item of itemsList) {
          expanded.push({
            ...row,
            [itemAlias]: JSON.stringify(item),
            [`${itemAlias}.sku`]: item.sku,
            [`${itemAlias}.qty`]: item.qty,
            [`${itemAlias}.unit_price`]: item.unit_price,
          });
        }
      }
      workingRows = expanded;
      continue;
    }

    const joinMatch = seg.match(
      /^(?:(LEFT)(?:\s+OUTER)?|(?:INNER))?\s*JOIN\s+([a-zA-Z0-9_."`]+)(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?\s+ON\s+([\s\S]+)$/i
    );
    if (!joinMatch) {
      return {
        ok: false,
        columns: [],
        rows: [],
        rowCount: 0,
        executionMs: 1.0,
        bytesScannedEstimate: '0 KB',
        dialectNotes,
        statementType: 'SELECT',
        error: `Could not parse JOIN clause: "${seg}"`,
      };
    }

    const isLeft = Boolean(joinMatch[1]);
    const joinTableName = joinMatch[2].replace(/["`]/g, '').split('.').pop()!.toLowerCase() as TableName;
    const joinAlias = (joinMatch[3] || joinTableName).toLowerCase();
    const onCondition = joinMatch[4].trim();

    if (!VALID_TABLES.includes(joinTableName)) {
      return {
        ok: false,
        columns: [],
        rows: [],
        rowCount: 0,
        executionMs: 1.0,
        bytesScannedEstimate: '0 KB',
        dialectNotes,
        statementType: 'SELECT',
        error: `Joined table "${joinTableName}" does not exist.`,
      };
    }

    const rightRows = getTableRows(joinTableName);
    const nextRows: Row[] = [];

    for (const leftRow of workingRows) {
      let matched = false;
      for (const rRow of rightRows) {
        const candidate: Row = { ...leftRow };
        for (const [k, v] of Object.entries(rRow)) {
          if (!(k in candidate)) candidate[k] = v as string | number | boolean | null;
          candidate[`${joinAlias}.${k}`] = v as string | number | boolean | null;
        }
        if (evalCondition(onCondition, candidate)) {
          matched = true;
          nextRows.push(candidate);
        }
      }
      if (isLeft && !matched) {
        nextRows.push(leftRow);
      }
    }
    workingRows = nextRows;
  }

  // WHERE filter
  if (whereClause) {
    workingRows = workingRows.filter((row) => evalCondition(whereClause, row));
  }

  // Projection parsing
  const rawSelectItems = splitTopLevel(selectClause, ',');
  const isStar = rawSelectItems.length === 1 && rawSelectItems[0].trim() === '*';
  const hasAggregates = rawSelectItems.some((item) => /\b(SUM|COUNT|AVG|MIN|MAX)\s*\(/i.test(item));

  const parsedSelectItems = rawSelectItems.map((item) => {
    const aliasMatch = item.match(/^([\s\S]+?)\s+AS\s+("?[^"]+"?|[a-zA-Z0-9_]+)$/i);
    const expr = aliasMatch ? aliasMatch[1].trim() : item.trim();
    const fallbackName = expr.includes('.')
      ? expr.split('.').pop()!.replace(/[^a-zA-Z0-9_]/g, '')
      : expr.replace(/[^a-zA-Z0-9_]/g, '_') || 'col';
    const alias = aliasMatch ? aliasMatch[2].replace(/^"+|"+$/g, '') : fallbackName;
    return { expr, alias };
  });

  let finalRows: Row[] = [];
  let outputColumns: string[] = [];

  if (groupByClause || hasAggregates) {
    const groupExprs = groupByClause ? splitTopLevel(groupByClause, ',') : [];
    const groups = new Map<string, Row[]>();

    if (groupExprs.length === 0) {
      groups.set('__all__', workingRows);
    } else {
      for (const row of workingRows) {
        const keyVals = groupExprs.map((g) => String(evalScalarExpr(g, row) ?? 'NULL'));
        const compositeKey = keyVals.join('||');
        const list = groups.get(compositeKey) ?? [];
        list.push(row);
        groups.set(compositeKey, list);
      }
    }

    outputColumns = parsedSelectItems.map((p) => p.alias);
    for (const groupRows of groups.values()) {
      if (groupRows.length === 0) continue;
      if (havingClause) {
        // Basic HAVING evaluation against aggregates
        const cmpMatch = havingClause.match(/^(.+?)\s*(>=|<=|<>|!=|=|>|<)\s*(.+)$/);
        if (cmpMatch) {
          const lhs = evalAggregateOrScalar(cmpMatch[1], groupRows);
          const rhs = Number(cmpMatch[3].trim());
          const op = cmpMatch[2];
          const numLhs = Number(lhs ?? 0);
          const pass =
            (op === '>' && numLhs > rhs) ||
            (op === '>=' && numLhs >= rhs) ||
            (op === '<' && numLhs < rhs) ||
            (op === '<=' && numLhs <= rhs) ||
            (op === '=' && numLhs === rhs) ||
            ((op === '!=' || op === '<>') && numLhs !== rhs);
          if (!pass) continue;
        }
      }

      const outRow: Row = {};
      for (const item of parsedSelectItems) {
        outRow[item.alias] = evalAggregateOrScalar(item.expr, groupRows);
      }
      finalRows.push(outRow);
    }
  } else if (isStar) {
    const baseCols = Object.keys(workingRows[0] ?? {}).filter((k) => !k.includes('.'));
    outputColumns = baseCols;
    finalRows = workingRows.map((r) => {
      const out: Row = {};
      for (const col of baseCols) out[col] = r[col];
      return out;
    });
  } else {
    outputColumns = parsedSelectItems.map((p) => p.alias);
    finalRows = workingRows.map((row) => {
      const out: Row = {};
      for (const item of parsedSelectItems) {
        out[item.alias] = evalScalarExpr(item.expr, row);
      }
      return out;
    });
  }

  // ORDER BY
  if (orderByClause) {
    const orderParts = splitTopLevel(orderByClause, ',').map((part) => {
      const m = part.trim().match(/^(.+?)(?:\s+(ASC|DESC))?$/i);
      return {
        key: m ? m[1].trim() : part.trim(),
        desc: m?.[2]?.toUpperCase() === 'DESC',
      };
    });

    finalRows.sort((a, b) => {
      for (const ord of orderParts) {
        const va = resolveField(a, ord.key) ?? evalScalarExpr(ord.key, a);
        const vb = resolveField(b, ord.key) ?? evalScalarExpr(ord.key, b);
        if (va === vb) continue;
        if (va === null || va === undefined) return 1;
        if (vb === null || vb === undefined) return -1;
        const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
        return ord.desc ? -cmp : cmp;
      }
      return 0;
    });
  }

  if (limitClause) {
    finalRows = finalRows.slice(0, Number(limitClause));
  }

  const elapsed = Math.max(0.8, Math.round((performance.now() - start) * 10) / 10);
  const colPenalty = isStar ? 8 : Math.max(1, outputColumns.length);
  const estBytesKb = Math.round(workingRows.length * colPenalty * 0.42 + 4);

  return {
    ok: true,
    columns: outputColumns,
    rows: finalRows,
    rowCount: finalRows.length,
    executionMs: elapsed,
    bytesScannedEstimate: `${estBytesKb} KB`,
    dialectNotes,
    statementType: 'SELECT',
  };
}
