from phone import *
# RID-76, second part: the active delivery page before and after pickup.
def mock(s): urllib.request.urlopen('http://localhost:4599/api/mock/'+s).read()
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
