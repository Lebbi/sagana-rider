import urllib.request,re,subprocess,time,sys,os
import xml.etree.ElementTree as E
PKG='com.sagana.rider'; OUT='out'; os.makedirs(OUT,exist_ok=True)
def adb(*a,raw=False):
    r=subprocess.run(['adb',*a],capture_output=True,timeout=120); return r.stdout if raw else r.stdout.decode('utf8','replace')
def sh(*a): return adb('shell',*a)
def dump():
    sh('uiautomator','dump','/data/local/tmp/u.xml'); x=adb('exec-out','cat','/data/local/tmp/u.xml')
    try: return list(E.fromstring(x[x.index('<?xml'):]).iter('node'))
    except Exception: return []
def lab(n): return (n.get('text') or n.get('content-desc') or '')
def find(ns,s): return next((n for n in ns if s.lower() in lab(n).lower()),None)
def tap(n):
    a,b,c,d=map(int,re.findall(r'\d+',n.get('bounds'))); sh('input','tap',str((a+c)//2),str((b+d)//2))
def wait(s,t=60):
    e=time.time()+t
    while time.time()<e:
        ns=dump(); n=find(ns,s)
        if n is not None: return n
        w=find(ns,"isn't responding")
        if w is not None:
            k=find(ns,'Wait'); k is not None and tap(k)
        time.sleep(1)
    print('NOT FOUND',s,[lab(n) for n in dump() if lab(n)][:12],flush=True)
def shot(n): open(f'{OUT}/{n}.png','wb').write(adb('exec-out','screencap','-p',raw=True))
def launch(): sh('monkey','-p',PKG,'-c','android.intent.category.LAUNCHER','1')
def login():
    e=next((n for n in dump() if n.get('class','').endswith('EditText')),None)
    if e is None: wait('Log in',90); e=next((n for n in dump() if n.get('class','').endswith('EditText')),None)
    if e is None: return
    tap(e); sh('input','text','rider@example.test'); sh('input','keyevent','66'); time.sleep(1)
    eds=[n for n in dump() if n.get('class','').endswith('EditText')]
    if len(eds)>1: tap(eds[1])
    sh('input','text','MadeUp123!'); sh('input','keyevent','66'); time.sleep(2)
    if find(dump(),'Active tab') is None:
        sh('input','keyevent','111'); b=[n for n in dump() if lab(n)=='Log in' and n.get('class','').endswith('Button')]; b and tap(b[-1])
launch(); time.sleep(12); login(); print('logged in:',wait('Active tab',90) is not None,flush=True); shot('home')

ORDER='SGN-261225-TEST5'
def pid(): return sh('pidof',PKG).strip()
def crash(tag):
    log=adb('logcat','-d'); open(f'{OUT}/{tag}.log','w',encoding='utf8').write(log)
    L=log.splitlines(); hit=next((j for j,l in enumerate(L) if 'FATAL EXCEPTION' in l),None)
    for l in [x for x in L if 'RID76CAM' in x and 'CAMERA' not in x]: print('   log',l[-120:],flush=True)
    for l in (L[hit:hit+24] if hit is not None else ['no FATAL EXCEPTION in the log']): print('   ',l[:220],flush=True)
def restart(): sh('am','force-stop',PKG); launch(); time.sleep(7); return wait('Active tab',60) is not None
def card():
    for _ in range(9):
        ns=dump(); n=find(ns,ORDER)
        if n is not None:
            a,b,c,e=map(int,re.findall(r'\d+',n.get('bounds')))
            if 250<(b+e)//2<1500: return n
        # A swipe that starts on the map moves the map, not the page, so use the app's own View button.
        v=find(ns,'waiting for a rider')
        if v is not None: tap(v)
        time.sleep(2)
def openPreview(tag):
    """'OPEN' or 'DIED'; None when the card was not reached."""
    n=card()
    if n is None: shot(f'{tag}-nocard'); return None
    adb('logcat','-c'); p=pid(); tap(n)
    for k in range(5):
        time.sleep(1.4)
        if pid()!=p: crash(tag); return 'DIED'
    ok=find(dump(),'Close order preview') is not None
    if pid()!=p: crash(tag); return 'DIED'
    return 'OPEN' if ok else None

def lines():
    try: return [l.split('RID76CAM ',1)[1].strip() for l in open('mock.log',encoding='utf8') if 'RID76CAM' in l]
    except FileNotFoundError: return []
def mapbox():
    ns=dump(); return [(n.get('class','').split('.')[-1],n.get('bounds')) for n in ns if 'google map' in lab(n).lower() or 'Texture' in n.get('class','') or 'SurfaceView' in n.get('class','')]
