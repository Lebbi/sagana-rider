from phone import *
# RID-76, last part: old and new with small orders. Usage: drive4.py <items>:<short|long>. Every try restarts the app.
SHAPE=sys.argv[1]; N=20; T0=time.time()
urllib.request.urlopen('http://localhost:4599/api/shape/'+SHAPE.replace(':','/')).read()
opened=died=missed=0; heights=[]
for i in range(N):
    if time.time()-T0>660: print('out of time after',i,'tries',flush=True); break
    if not restart(): missed+=1; print(f'TRY {i}: home not shown',flush=True); continue
    k=len(lines()); n=card()
    if n is None: missed+=1; shot(f'{i}-nocard'); print(f'TRY {i}: card not reached',flush=True); continue
    k=len(lines()); adb('logcat','-c'); p=pid(); tap(n); dead=False
    for _ in range(5):
        time.sleep(1.4)
        if pid()!=p: dead=True; break
    new=[l.split(' ',1)[1] for l in lines()[k:]]; size=[l for l in new if l.startswith('SIZE')]; ready=[l for l in new if l.startswith('READY {')]
    if dead: died+=1; crash(f'{i}-crash')
    elif size: opened+=1
    else: missed+=1
    if i<2: shot(f'{i}-preview')
    print(f'TRY {i}: {"DIED" if dead else "OPEN" if size else "not opened"} {size} {ready[-1:]}',flush=True)
print(f'RESULT {SHAPE}: opened {opened}, died {died}, not opened {missed}',flush=True)
