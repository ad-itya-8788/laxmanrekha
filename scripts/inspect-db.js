import { db } from '../src/server/db.js';

try {
  const t = await db.query(`select table_name from information_schema.tables where table_schema='public' order by 1`);
  console.log('TABLES:', t.rows.map(r => r.table_name).join(', '));
  for (const { table_name: name } of t.rows) {
    const c = await db.query(`select column_name, data_type from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position`, [name]);
    console.log('\n' + name + ': ' + c.rows.map(r => r.column_name + ':' + r.data_type).join(', '));
    const count = await db.query(`select count(*)::int as n from "${name}"`);
    console.log('  rows:', count.rows[0].n);
  }
  const m = await db.query('select name from schema_migrations order by 1');
  console.log('\nMIGRATIONS:', m.rows.map(r => r.name).join(', '));
} finally {
  await db.end();
}
