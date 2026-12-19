type D1Prepared = {
  bind: (...values: unknown[]) => D1Prepared;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
};

export type D1LikeDatabase = {
  prepare: (query: string) => D1Prepared;
  batch: <T = Record<string, unknown>>(statements: D1Prepared[]) => Promise<Array<{ results?: T[] }>>;
};

export type SqlExecutor = {
  isD1?: boolean;
  query: <T = any>(text: string, params?: unknown[]) => Promise<T[]>;
  transaction?: <T = any[]>(
    fn: (tx: { query: (text: string, params?: unknown[]) => { text: string; params: unknown[] } }) => Array<{ text: string; params: unknown[] }>,
    options?: unknown
  ) => Promise<T[]>;
};

const BOOLEAN_COLUMNS = new Set([
  'is_suspended',
  'enabled',
  'active',
  'is_dismissed',
  'is_resolved',
  'is_push_notification',
  'tilawah_recording_enabled',
]);

const JSON_COLUMNS = new Set([
  'metadata',
  'state',
  'progress',
  'raw_event',
  'setting_value',
  'evaluation_metadata',
  'alignment_state',
  'indicators',
]);

function normalizeParam(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null && !(value instanceof Uint8Array)) {
    return JSON.stringify(value);
  }
  return value;
}

function normalizeRow<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const [key, val] of Object.entries(out)) {
    if (BOOLEAN_COLUMNS.has(key) && (val === 0 || val === 1)) {
      out[key] = val === 1;
    } else if (JSON_COLUMNS.has(key) && typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          out[key] = JSON.parse(trimmed);
        } catch {
          // keep raw string if invalid JSON
        }
      }
    }
  }
  return out as T;
}

/**
 * Transforms a PostgreSQL-style parameterized query ($1, $2, ...) and common
 * Postgres expressions outside string literals into SQLite/D1-compatible SQL.
 */
export function translatePostgresSqlToSqlite(
  rawSql: string,
  rawParams: unknown[] = []
): { sql: string; params: unknown[] } {
  // Split into alternating non-literal and single-quoted string-literal segments
  // so string literal contents are never altered.
  const segments: Array<{ literal: boolean; text: string }> = [];
  let i = 0;
  let buf = '';
  while (i < rawSql.length) {
    const ch = rawSql[i];
    if (ch === "'") {
      if (buf) {
        segments.push({ literal: false, text: buf });
        buf = '';
      }
      let end = i + 1;
      while (end < rawSql.length) {
        if (rawSql[end] === "'" && rawSql[end + 1] === "'") {
          end += 2;
        } else if (rawSql[end] === "'") {
          end += 1;
          break;
        } else {
          end += 1;
        }
      }
      segments.push({ literal: true, text: rawSql.slice(i, end) });
      i = end;
    } else {
      buf += ch;
      i += 1;
    }
  }
  if (buf) segments.push({ literal: false, text: buf });

  // First pass: rewrite SQL idioms in non-literal segments, keeping `now() +/- interval '...'`
  // intact across segment boundaries by doing interval-with-literal replacement on a merged pass
  // where only non-literal tokens are touched.
  const transformedParts = segments.map((seg) => {
    if (seg.literal) return seg.text;
    let s = seg.text;
    s = s.replace(/::(?:text|integer|int|bigint|numeric|uuid|jsonb|timestamptz|boolean|date|real|user_role|account_tier|subscription_status|payment_status|affiliate_lead_status)(?:\[\])?/gi, '');
    s = s.replace(/\bfor\s+update(?:\s+skip\s+locked)?\b/gi, '');
    s = s.replace(/\bilike\b/gi, 'like');
    s = s.replace(/\bis\s+not\s+distinct\s+from\b/gi, 'is');
    s = s.replace(/\bis\s+distinct\s+from\b/gi, 'is not');
    s = s.replace(/\bcurrent_date\b/gi, "date('now')");
    s = s.replace(/\bgreatest\s*\(/gi, 'max(');
    s = s.replace(/\bleast\s*\(/gi, 'min(');
    s = s.replace(/\bjsonb_build_object\s*\(/gi, 'json_object(');
    s = s.replace(/\bjsonb_typeof\s*\(/gi, 'json_type(');
    s = s.replace(/\bjsonb_agg\s*\(/gi, 'json_group_array(');
    s = s.replace(/\bjson_agg\s*\(/gi, 'json_group_array(');
    s = s.replace(
      /\bgen_random_uuid\s*\(\s*\)/gi,
      "lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))"
    );
    return s;
  });

  // Merge back and handle patterns that span a single-quoted literal (like interval '...' and ->>'key')
  let merged = transformedParts.join('');

  // Re-split safely to handle `now() +/- interval '...'` and `col->'a'->>'b'` / `col->>'a'`
  merged = merged.replace(
    /\bnow\s*\(\s*\)\s*([+-])\s*interval\s*'([^']+)'/gi,
    (_m, sign, unit) => `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${sign}${unit.trim()}')`
  );
  // Also handle `timestamptz '2026-10-25 ...'`
  merged = merged.replace(/\btimestamptz\s*'([^']+)'/gi, "'$1'");

  // Handle JSON extraction operators outside quotes: col->'a'->>'b' and col->>'a'
  merged = merged.replace(
    /\b([a-zA-Z_][a-zA-Z0-9_.]*)\s*->\s*'([^']+)'\s*->>\s*'([^']+)'/g,
    "json_extract($1, '$.$2.$3')"
  );
  merged = merged.replace(
    /\b([a-zA-Z_][a-zA-Z0-9_.]*)\s*->>\s*'([^']+)'/g,
    "json_extract($1, '$.$2')"
  );

  // Final pass: replace remaining standalone `now()` outside quotes and bind `$1..$N` (including `= any($N)`)
  const boundParams: unknown[] = [];
  let out = '';
  let idx = 0;
  while (idx < merged.length) {
    if (merged[idx] === "'") {
      let end = idx + 1;
      while (end < merged.length) {
        if (merged[end] === "'" && merged[end + 1] === "'") end += 2;
        else if (merged[end] === "'") {
          end += 1;
          break;
        } else end += 1;
      }
      out += merged.slice(idx, end);
      idx = end;
      continue;
    }

    // Match `= any($N)`
    const anyMatch = merged.slice(idx).match(/^=\s*any\s*\(\s*\$(\d+)\s*\)/i);
    if (anyMatch) {
      const paramIndex = Number(anyMatch[1]) - 1;
      const arr = Array.isArray(rawParams[paramIndex]) ? (rawParams[paramIndex] as unknown[]) : [];
      if (arr.length === 0) {
        out += 'in (select null where 0)';
      } else {
        out += `in (${arr.map(() => '?').join(', ')})`;
        for (const item of arr) boundParams.push(normalizeParam(item));
      }
      idx += anyMatch[0].length;
      continue;
    }

    // Match `now()`
    const nowMatch = merged.slice(idx).match(/^now\s*\(\s*\)/i);
    if (nowMatch && (idx === 0 || !/[a-zA-Z0-9_.]/.test(merged[idx - 1]))) {
      out += "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
      idx += nowMatch[0].length;
      continue;
    }

    // Match `$N`
    const paramMatch = merged.slice(idx).match(/^\$(\d+)/);
    if (paramMatch) {
      const paramIndex = Number(paramMatch[1]) - 1;
      out += '?';
      boundParams.push(normalizeParam(rawParams[paramIndex]));
      idx += paramMatch[0].length;
      continue;
    }

    out += merged[idx];
    idx += 1;
  }

  return { sql: out, params: boundParams };
}

export function createD1SqlAdapter(d1: D1LikeDatabase): SqlExecutor {
  const prepareStmt = (text: string, params: unknown[] = []): D1Prepared => {
    const translated = translatePostgresSqlToSqlite(text, params);
    const stmt = d1.prepare(translated.sql);
    return translated.params.length > 0 ? stmt.bind(...translated.params) : stmt;
  };

  return {
    isD1: true,
    async query<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
      const res = await prepareStmt(text, params).all<Record<string, unknown>>();
      const rows = Array.isArray(res?.results) ? res.results : [];
      return rows.map((row) => normalizeRow(row)) as T[];
    },
    async transaction<T = any[]>(
      fn: (tx: { query: (text: string, params?: unknown[]) => { text: string; params: unknown[] } }) => Array<{ text: string; params: unknown[] }>
    ): Promise<T[]> {
      const queries = fn({
        query: (text: string, params: unknown[] = []) => ({ text, params }),
      });
      const stmts = queries.map((q) => prepareStmt(q.text, q.params));
      const batchResults = await d1.batch<Record<string, unknown>>(stmts);
      return batchResults.map((res) => {
        const rows = Array.isArray(res?.results) ? res.results : [];
        return rows.map((row) => normalizeRow(row));
      }) as T[];
    },
  };
}
