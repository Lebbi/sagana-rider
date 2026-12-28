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

