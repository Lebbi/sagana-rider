from phone import *
T0=time.time()
def mock(p): urllib.request.urlopen('http://localhost:4599/api/'+p).read()
def gl(): return sh('ps','-T','-p',pid()).count('GLThread')
def pins():
    # Google's map lists each marker for screen readers; a pin with no title is "Map Marker".
    return [(lab(n)[:40],n.get('bounds')) for n in dump() if 'marker' in lab(n).lower()]
def note(tag):
    shot(tag); print(f'[{time.time()-T0:4.0f}s] {tag}: GLThreads {gl()}, pins {pins()}',flush=True)
def tab(s):
    n=find(dump(),s); tap(n) if n is not None else print('NO TAB',s,flush=True)
def since(k):
    for l in lines()[k:]: print('      ',l,flush=True)
def native(tag):
    log=adb('logcat','-d'); open(f'{OUT}/{tag}.log','w',encoding='utf8').write(log)
    for l in [l for l in log.splitlines() if 'removeViewAt' in l or 'addViewAt' in l or 'E MapView' in l or 'FATAL' in l][:12]: print('   native',l[:230],flush=True)
def scale(v):
    for s in ('window_animation_scale','transition_animation_scale','animator_duration_scale'): sh('settings','put','global',s,v)

if sys.argv[1]=='preview':
    # RID-77: the preview with animations on, then off (the testers' phone), 3 times each.
    for v in ('1','0'):
        scale(v)
        for i in range(3):
            mock('mock/searching')
            if not restart(): print('home not shown',flush=True); continue
            time.sleep(4); note(f'anim{v}-{i}-home'); k=len(lines()); r=openPreview(f'anim{v}-{i}'); time.sleep(2)
            print('PREVIEW animations',v,'try',i,r,flush=True); note(f'anim{v}-{i}-preview'); since(k)
        native(f'anim{v}')
else:
    # RID-78: pins on Home through an order.
    for v in ('1','0'):
        scale(v); mock('mock/searching'); restart(); time.sleep(4); adb('logcat','-c'); k=len(lines())
        mock('mock/accepted'); time.sleep(18); note(f'home{v}-a-accepted')
        tab('Active tab'); time.sleep(6); note(f'home{v}-b-active-page'); mock('mock/picked_up'); tab('Home tab'); time.sleep(8); note(f'home{v}-c-picked-up')
        tab('Active tab'); time.sleep(6); mock('mock/delivered'); tab('Home tab'); time.sleep(10); note(f'home{v}-d-DELIVERED')
        since(k); native(f'home{v}')
    # Control: delivered while Home stays open, no tab change.
    restart(); mock('mock/picked_up'); time.sleep(18); note('ctl-a-picked-up'); mock('mock/delivered'); time.sleep(18); note('ctl-b-DELIVERED')
    restart(); time.sleep(6); note('after-restart')
