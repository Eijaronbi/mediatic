export interface Row {
  [key: string]: unknown;
}

export type QueryResult = { data: unknown; error: { message: string } | null };

export interface RecordedQuery {
  table: string;
  filters: Array<[string, unknown]>;
}

/**
 * A tiny stand-in for the Supabase client.
 *
 * It understands the small part of the query builder the routes use: filter,
 * order, limit, insert, update, column selection, and the two single-row
 * endings. Every query is recorded so a test can check which tenant a
 * request touched.
 */
export class FakeQuery implements PromiseLike<QueryResult> {
  private filters: Array<[string, unknown]> = [];
  private singleMode: "one" | "maybe" | null = null;
  private operation: "select" | "insert" | "update" | "delete" = "select";
  private patch: Row | null = null;
  private columns: string[] | null = null;

  constructor(
    private readonly db: FakeDb,
    private readonly table: string,
  ) {}

  select(columns?: string): this {
    if (columns) {
      this.columns = columns
        .split(",")
        .map((column) => column.trim())
        .filter((column) => column.length > 0);
    }
    return this;
  }

  insert(data: Row): this {
    this.operation = "insert";
    this.patch = data;
    return this;
  }

  update(data: Row): this {
    this.operation = "update";
    this.patch = data;
    return this;
  }

  upsert(data: Row, _options?: { onConflict?: string }): this {
    this.operation = "upsert";
    this.patch = data;
    return this;
  }

  delete(): this {
    this.operation = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push([column, value]);
    return this;
  }

  order(): this {
    return this;
  }

  limit(): this {
    return this;
  }

  single(): this {
    this.singleMode = "one";
    return this;
  }

  maybeSingle(): this {
    this.singleMode = "maybe";
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }

  private matching(): Row[] {
    const rows = this.db.tables[this.table] ?? [];
    return rows.filter((row) =>
      this.filters.every(([column, value]) => row[column] === value),
    );
  }

  private run(): QueryResult {
    this.db.queries.push({ table: this.table, filters: [...this.filters] });

    let rows: Row[];

    if (this.operation === "insert") {
      const row = { ...(this.patch ?? {}) };
      this.db.tables[this.table] = [...(this.db.tables[this.table] ?? []), row];
      rows = [row];
    } else if (this.operation === "update") {
      rows = this.matching();
      for (const row of rows) Object.assign(row, this.patch ?? {});
    } else if (this.operation === "upsert") {
      const patch = this.patch ?? {};
      const existing = this.db.tables[this.table] ?? [];
      const index = existing.findIndex((row) => row.id === patch.id);
      if (index >= 0) {
        Object.assign(existing[index] as Row, patch);
        rows = [existing[index] as Row];
      } else {
        const row = { ...patch };
        this.db.tables[this.table] = [...existing, row];
        rows = [row];
      }
    } else {
      rows = this.matching();
    }

    if (this.columns) {
      const columns = this.columns;
      rows = rows.map((row) => {
        const projected: Row = {};
        for (const column of columns) projected[column] = row[column];
        return projected;
      });
    }

    if (this.singleMode === "one") {
      const row = rows[0];
      return row
        ? { data: row, error: null }
        : { data: null, error: { message: "no rows returned" } };
    }

    if (this.singleMode === "maybe") {
      return { data: rows[0] ?? null, error: null };
    }

    return { data: rows, error: null };
  }
}

export class FakeDb {
  readonly queries: RecordedQuery[] = [];
  readonly tables: Record<string, Row[]>;

  /**
   * The part of the admin API the sign-in flow uses.
   *
   * A new person gets an account, and the account is remembered as a profile
   * row, which is what the rest of the code looks up.
   */
  readonly auth = {
    admin: {
      createUser: async (attributes: { email: string; email_confirm?: boolean }) => {
        const id = `user-${attributes.email.split("@")[0]}`;
        this.tables.profiles = [
          ...(this.tables.profiles ?? []),
          { id, email: attributes.email },
        ];
        return { data: { user: { id } }, error: null };
      },
    },
  };

  constructor(tables: Record<string, Row[]> = {}) {
    this.tables = tables;
  }

  from(table: string): FakeQuery {
    return new FakeQuery(this, table);
  }
}
