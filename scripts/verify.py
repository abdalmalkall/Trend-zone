import sqlite3,sys
db=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
db.execute("attach database '../backups/original.db' as old")
assert db.execute("pragma integrity_check").fetchone()==('ok',)
assert not db.execute("pragma foreign_key_check").fetchall()
for t in ('User','Product','Order','OrderItem'):
 cols=','.join(r[1] for r in db.execute(f'pragma old.table_info([{t}])'))
 rows=lambda s:db.execute(f'select {cols} from {s}.[{t}] order by id').fetchall()
 assert rows('old')==rows('main')
 print(t,len(rows('main')))
assert not db.execute("select 1 from User where authProvider!='LOCAL'").fetchall()
