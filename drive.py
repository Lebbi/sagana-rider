from phone import *
import trace
T0=time.time()
def mock(p): urllib.request.urlopen('http://localhost:4599/api/'+p).read()
def gl(): return sh('ps','-T','-p',pid()).count('GLThread')
def pins():
    # Google's map lists each marker for screen readers; a pin with no title is "Map Marker".
    return [(lab(n)[:40],n.get('bounds')) for n in dump() if 'marker' in lab(n).lower()]
def note(tag):
    shot(tag); print(f'[{time.time()-T0:4.0f}s] {tag}: GLThreads {gl()}, pins {pins()}',flush=True)
def fresh():
    # Restart the app and hook it before Home has a map. The tracing tool can time out, so try again.
    for _ in range(4):
        sh('am','force-stop',PKG); launch()
        for _ in range(40):
            if pid(): break
            time.sleep(0.2)
        try: trace.attach(pid()); break
        except Exception as e: print('attach again:',e,flush=True)
    time.sleep(6); return wait('Active tab',60) is not None
def held(tag):
    note(tag)
    for l in trace.S.exports_sync.live(): print('      HELD',l,flush=True)
def back():
    sh('input','keyevent','4'); time.sleep(1)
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
    # RID-77: animations on, then off (the testers' phone). The app moves the logo right 5 s after the map is ready.
    for v in ('0','1'):
        scale(v)
        for i in range(4):
            mock('mock/searching')
            if not fresh(): print('home not shown',flush=True); continue
            time.sleep(2); k=len(lines()); r=openPreview(f'anim{v}-{i}'); time.sleep(3)
            print('PREVIEW animations',v,'try',i,r,flush=True); held(f'anim{v}-{i}-preview'); since(k)
        native(f'anim{v}')
elif sys.argv[1]=='race':
    # RID-78: the order ends while Home is hidden and the answer comes before Home's map is ready again.
    scale('0'); mock('delay/0')
    for slow in (0,1500):
        for i in range(3):
            t=f'race{slow}-{i}'; mock('mock/searching'); fresh(); mock('mock/picked_up'); time.sleep(14)
            tab('Active tab'); time.sleep(6); mock('mock/delivered'); trace.S.exports_sync.slow(slow); adb('logcat','-c'); k=len(lines())
            print('STEP',t,'back Home, delivered',flush=True); back(); time.sleep(9); held(t+'-DELIVERED'); since(k); native(t)
else:
    # RID-78: pins on Home through an order, going to the delivery page and back.
    for v in ('1','0'):
        scale(v); mock('mock/searching'); fresh(); time.sleep(3); adb('logcat','-c'); k=len(lines())
        print('STEP accepted',flush=True); mock('mock/accepted'); time.sleep(16); held(f'home{v}-a-accepted')
        print('STEP to the delivery page',flush=True); tab('Active tab'); time.sleep(6); mock('mock/picked_up')
        print('STEP back Home, picked up',flush=True); back(); time.sleep(7); held(f'home{v}-b-picked-up')
        print('STEP to the delivery page',flush=True); tab('Active tab'); time.sleep(6); mock('mock/delivered')
        print('STEP back Home, delivered',flush=True); back(); time.sleep(9); held(f'home{v}-c-DELIVERED')
        print('PAD',trace.S.exports_sync.pad(330),flush=True); time.sleep(2); shot(f'home{v}-d-logo-moved')
        since(k); native(f'home{v}')
    print('STEP control, never leaves Home',flush=True); mock('mock/searching'); fresh(); mock('mock/picked_up'); time.sleep(16); held('ctl-a-picked-up'); mock('mock/delivered'); time.sleep(16); held('ctl-b-DELIVERED')
