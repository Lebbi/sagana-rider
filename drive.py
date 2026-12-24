import re,subprocess,time,sys,os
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
blank=0; N=int(sys.argv[1])
for i in range(N):
    adb('logcat','-c')
    n=wait('Active tab',60)
    if n is None: shot(f'{i}-nohome'); sh('am','force-stop',PKG); launch(); time.sleep(8); continue
    pid=sh('pidof',PKG).strip(); tap(n); res='?'
    for k in range(10):
        time.sleep(1.5); ns=dump(); mine=[x for x in ns if x.get('package')==PKG]
        res='BLANK' if mine and len(mine)<=8 else 'PAGE' if find(ns,'Take photo') is not None else f'other({len(mine)})'
        if res=='BLANK' and k>=2: break
        if res=='PAGE' and k>=6: break
    shot(f'{i}-{res}'); log=adb('logcat','-d'); open(f'{OUT}/{i}.log','w',encoding='utf8').write(log)
    print(f'TRY {i}: {res} pid {pid} -> {sh("pidof",PKG).strip()}',flush=True)
    if res=='BLANK':
        blank+=1
        L=log.splitlines(); hit=[j for j,l in enumerate(L) if re.search(r'Exception|FATAL|ErrorRecovery|ReactHost|ReactNativeJS',l) and re.search(r' [EFW] ',l)]
        for j in hit[:60]: print('   ',L[j][:400],flush=True)
    sh('am','force-stop',PKG); launch(); time.sleep(6)
print(f'RESULT blank {blank} of {N}',flush=True)
