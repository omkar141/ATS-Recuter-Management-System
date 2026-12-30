/**
 * Lightweight PostgreSQL adapter matching the query/execute/getConnection contract
 * used across StaffFlow ATS route handlers.
 *
 * - Converts `?` parameter placeholders outside SQL string literals to `$1, $2, ...`.
 * - Converts MySQL backtick identifiers (`col`) outside SQL string literals to `"col"`.
 * - Returns `[result.rows, resultMeta]` where `resultMeta.affectedRows === result.rowCount ?? 0`.
 */
export function toPostgresSql(sql) {
  let out = "";
  let paramIndex = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inSingleQuote) {
      out += ch;
      if (ch === "'" && next === "'") {
        out += next;
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (inDoubleQuote) {
      out += ch;
      if (ch === '"' && next === '"') {
        out += next;
        i += 1;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      out += ch;
      continue;
    }

    if (ch === "`") {
      out += '"';
      continue;
    }

    if (ch === "?") {
      paramIndex += 1;
      out += `$${paramIndex}`;
      continue;
    }

    out += ch;
  }

  if (process.env.AMPLIFY_BACKEND_URL?.trim()) {
    out = out.replace(/\b(FROM|JOIN)\s+"user"\b/gi, '$1 auth."user"');
  }

  return out;
}

function wrapQueryResult(result) {
  const rows = result?.rows ?? [];
  const rowCount = result?.rowCount ?? 0;
  const meta = Object.assign(result ?? {}, { affectedRows: rowCount, rowCount });
  // Preserve both destructuring forms:
  //   const [rows] = await pool.execute(...)
  //   const [result] = await pool.execute("DELETE ...")  -> result.affectedRows
  const isSelectLike = Array.isArray(rows) && (result?.command === "SELECT" || result?.command === "WITH" || (rows.length > 0));
  return [isSelectLike ? rows : meta, meta];
}

function wrapClient(client) {
  const execute = async (sql, params = []) => {
    const result = await client.query(toPostgresSql(sql), params);
    return wrapQueryResult(result);
  };

  return {
    query: execute,
    execute,
    beginTransaction: () => client.query("BEGIN"),
    commit: () => client.query("COMMIT"),
    rollback: () => client.query("ROLLBACK"),
    release: () => client.release(),
  };
}

export function wrapPgPool(pgPool) {
  const execute = async (sql, params = []) => {
    const result = await pgPool.query(toPostgresSql(sql), params);
    return wrapQueryResult(result);
  };

  return {
    raw: pgPool,
    query: execute,
    execute,
    getConnection: async () => wrapClient(await pgPool.connect()),
    end: () => pgPool.end(),
  };
}

export function isPgUniqueViolation(error) {
  return error?.code === "23505" || error?.code === "ER_DUP_ENTRY";
}

export function isPgMissingTable(error) {
  return error?.code === "42P01" || error?.code === "ER_NO_SUCH_TABLE";
}

export function isPgForeignKeyViolation(error) {
  return error?.code === "23503" || error?.code === "ER_ROW_IS_REFERENCED_2";
}

