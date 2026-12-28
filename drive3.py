from phone import *
# RID-76, second part: the active delivery page before and after pickup.
def mock(s): urllib.request.urlopen('http://localhost:4599/api/mock/'+s).read()
def press(s):
    n=wait(s,15)
    if n is not None: tap(n)
    time.sleep(3); return n is not None
def alive(tag,p):
    ok=pid()==p; print(f'RESULT {tag}:','alive' if ok else 'DIED',flush=True); ok or crash(tag); return ok

seen=0
def snap(tag):
    global seen
    shot(tag); L=lines(); new=L[seen:]; seen=len(L)
    for l in [x for x in new if 'CAMERA' not in x][:12]+[x for x in new if 'CAMERA' in x][-1:]: print('CAM',tag,l[:300],flush=True)
    if not new: print('CAM',tag,'none',flush=True)
time.sleep(4); snap('home')
for i in range(3):
    if restart():
        r=openPreview(f'cam{i}')
        time.sleep(2); snap(f'preview{i}')
        print(f'PREVIEW {i}: {r}',flush=True)
for stage in ('to_pickup','picked_up'):
    mock(stage); adb('logcat','-c'); restart(); snap(f'{stage}-0-home'); tap(wait('Active tab',20)); wait('Turn the map north up',25); time.sleep(4)
    p=pid(); snap(f'{stage}-1-heading-up')
    adb('emu','geo','fix','120.601','15.079'); time.sleep(4); snap(f'{stage}-2-moved')
    print('north up pressed',press('Turn the map north up')); snap(f'{stage}-3-north-up')
    sh('input','swipe','500','800','700','950','400'); time.sleep(3); snap(f'{stage}-4-whole-route')
    print('recenter pressed',press('Recenter map')); snap(f'{stage}-5-recentered')
    alive(f'{stage} follow and north up',p)
    sh('input','keyevent','3'); time.sleep(3); launch(); time.sleep(6); snap(f'{stage}-6-back-in-app')
    alive(f'{stage} background and back',p)
    adb('emu','geo','fix','120.6','15.08')
