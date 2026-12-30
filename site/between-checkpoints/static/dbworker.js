// Read-only SQLite in a worker: the page never waits on a query.
importScripts('sql-wasm.js');
let db = null, ready = null;
const open = (url) => (ready = ready || initSqlJs({ locateFile: (f) => f }).then(async (SQL) => {
  const r = await fetch(url); if (!r.ok) throw new Error(`database ${r.status}`);
  db = new SQL.Database(new Uint8Array(await r.arrayBuffer()));
  db.exec('PRAGMA query_only = 1');
}).catch((e) => { ready = null; throw e; }));
onmessage = async ({ data: { id, url, sql, params } }) => {
  let st = null;
  try {
    await open(url);
    if (!/^\s*(SELECT|WITH)\b/i.test(sql)) throw new Error('read-only queries only');
    st = db.prepare(sql); st.bind(params || []); const rows = [];
    while (st.step()) rows.push(st.get());
    postMessage({ id, cols: st.getColumnNames(), rows });
  } catch (e) { postMessage({ id, error: String(e.message || e) }); }
  finally { if (st) st.free(); }
};
