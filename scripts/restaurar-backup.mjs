// Restaura um backup baixado do painel em um banco VAZIO (com as migrações já aplicadas).
//   DATABASE_URL='postgresql://...' node scripts/restaurar-backup.mjs gp-AAAAMMDDHHMM.json.gz
// Os arquivos do armazenamento (jogos, capas) não fazem parte do backup: ele guarda os caminhos deles.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import postgres from 'postgres';

const [file] = process.argv.slice(2);
if (!file || !process.env.DATABASE_URL) { console.error('Uso: DATABASE_URL=... node scripts/restaurar-backup.mjs arquivo.json.gz'); process.exit(1); }
const { version, at, tables } = JSON.parse(gunzipSync(fs.readFileSync(file)));
if (version !== 1) throw new Error('Formato de backup desconhecido');
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connection: { search_path: 'gp, extensions, public' } });
try {
  if ((await sql`select count(*)::int as n from gp.users`)[0].n) throw new Error('O banco de destino já tem usuários. Restaure somente em um banco vazio.');
  await sql.begin(async t => {
    await t.unsafe("set local session_replication_role = 'replica'"); // liga as tabelas entre si só no fim
    for (const [name, rows] of Object.entries(tables)) {
      if (!/^[a-z_]+$/.test(name) || !rows.length) continue;
      await t.unsafe(`delete from gp.${name}`);
      await t.unsafe(`insert into gp.${name} overriding system value select * from json_populate_recordset(null::gp.${name}, $1::text::json)`, [JSON.stringify(rows)]);
      const id = 'id' in rows[0] && (await t.unsafe(`select pg_get_serial_sequence('gp.${name}', 'id') as s`))[0].s;
      if (id) await t.unsafe(`select setval('${id}', (select max(id) from gp.${name}))`);
      console.log(`${name}: ${rows.length}`);
    }
    await t.unsafe("select setval('gp.users_uid_seq', greatest(1, (select max(uid) from gp.users)))");
  });
  console.log('Backup de', at, 'restaurado.');
} finally { await sql.end(); }
