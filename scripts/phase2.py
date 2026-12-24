import sqlite3,sys
d=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
d.execute("attach database ? as old",(sys.argv[2],))
for t in ('User','Product','Order','OrderItem'):
 cols=','.join('['+r[1]+']' for r in d.execute(f'pragma old.table_info([{t}])'))
 rows=lambda s:d.execute(f'select {cols} from {s}.[{t}] order by id').fetchall()
 assert rows('old')==rows('main')
 print(t,len(rows('main')))
assert not d.execute("pragma foreign_key_check").fetchall()
assert d.execute("pragma integrity_check").fetchone()==('ok',)
assert d.execute('select count(*) from ShippingZone').fetchone()==(12,)
