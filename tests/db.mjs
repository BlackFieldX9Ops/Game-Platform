// Acesso direto ao banco dentro dos testes (mesma cara do antigo node:sqlite, mas falando com o Postgres pelo psql).
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';

const PG = process.env.PG_URL || 'postgresql://postgres@localhost:5432';
const lit = v => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
export class TestDb {
  constructor(file) {
    this.url = `${PG}/gp_${crypto.createHash('md5').update(path.resolve(file)).digest('hex').slice(0, 16)}`;
  }
  psql(sql) {
    return execFileSync('psql', [this.url, '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', 'set search_path = gp, extensions', '-c', sql], {
      encoding: 'utf8',
    }).trim();
  }
  exec(sql) {
    this.psql(sql);
  }
  close() {}
  prepare(sql) {
    const fill = a => {
      let i = 0;
      return sql.replace(/\?/g, () => lit(a[i++]));
    };
    const rows = a => {
      const q = fill(a);
      const out = this.psql(
        /^\s*select/i.test(q)
          ? `select coalesce(json_agg(x), '[]') from (${q}) x`
          : `with x as (${q} returning *) select coalesce(json_agg(x), '[]') from x`,
      );
      return JSON.parse(out);
    };
    return {
      all: (...a) => rows(a),
      get: (...a) => rows(a)[0],
      run: (...a) => {
        const r = rows(a);
        return { changes: r.length, lastInsertRowid: r[0]?.id };
      },
    };
  }
}
