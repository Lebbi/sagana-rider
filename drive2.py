from phone import *
# RID-76, second part: the active delivery page before and after pickup.
def pid(): return sh('pidof',PKG).strip()
def mock(s): urllib.request.urlopen('http://localhost:4599/api/mock/'+s).read()
def crash(tag):
    log=adb('logcat','-d'); open(f'{OUT}/{tag}.log','w',encoding='utf8').write(log)
    L=log.splitlines(); hit=next((j for j,l in enumerate(L) if 'FATAL EXCEPTION' in l),None)
    for l in (L[hit:hit+16] if hit is not None else ['no FATAL EXCEPTION in the log']): print('   ',l[:220],flush=True)
def restart(): sh('am','force-stop',PKG); launch(); time.sleep(7); return wait('Active tab',60) is not None
def press(s):
    n=wait(s,15)
    if n is not None: tap(n)
    time.sleep(3); return n is not None
def alive(tag,p):
    ok=pid()==p; print(f'RESULT {tag}:','alive' if ok else 'DIED',flush=True); ok or crash(tag); return ok
for stage,n in (('to_pickup',10),('picked_up',5)):
    mock(stage); good=dead=0
    for i in range(n):
        if not restart(): print(f'TRY {stage} {i}: home not shown',flush=True); continue
        adb('logcat','-c'); p=pid(); tap(wait('Active tab',20)); r=wait('Turn the map north up',25); time.sleep(3)
        if pid()!=p: dead+=1; crash(f'{stage}{i}'); print(f'TRY {stage} {i}: DIED',flush=True)
        elif r is not None: good+=1; print(f'TRY {stage} {i}: OPEN',flush=True)
        else: shot(f'{stage}{i}-unknown'); print(f'TRY {stage} {i}: not reached',flush=True)
    print(f'RESULT {stage}: opened {good}, died {dead}, of {n}',flush=True)
    p=pid(); shot(f'{stage}-1-heading-up')
    adb('emu','geo','fix','120.601','15.079'); time.sleep(4); shot(f'{stage}-2-moved')
    print('north up pressed',press('Turn the map north up')); shot(f'{stage}-3-north-up')
    sh('input','swipe','500','800','700','950','400'); time.sleep(3); shot(f'{stage}-4-whole-route')
    print('recenter pressed',press('Recenter map')); shot(f'{stage}-5-recentered')
    alive(f'{stage} follow and north up',p)
    sh('input','keyevent','3'); time.sleep(3); launch(); time.sleep(6); shot(f'{stage}-6-back-in-app')
    alive(f'{stage} background and back',p)
    adb('emu','geo','fix','120.6','15.08')
