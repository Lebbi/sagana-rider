from phone import *
ORDER='SGN-261225-TEST5'; N=int(sys.argv[1]); died=0; opened=0; tabs=0
def pid(): return sh('pidof',PKG).strip()
def crash(tag):
    log=adb('logcat','-d'); open(f'{OUT}/{tag}.log','w',encoding='utf8').write(log)
    L=log.splitlines(); hit=next((j for j,l in enumerate(L) if 'FATAL EXCEPTION' in l),None)
    for l in (L[hit:hit+16] if hit is not None else ['no FATAL EXCEPTION in the log']): print('   ',l[:220],flush=True)
def restart(): sh('am','force-stop',PKG); launch(); time.sleep(7); return wait('Active tab',60) is not None
def card():
    for _ in range(9):
        n=find(dump(),ORDER)
        if n is not None:
            a,b,c,e=map(int,re.findall(r'\d+',n.get('bounds')))
            if 250<(b+e)//2<1500: return n
        sh('input','swipe','60','1350','60','850','500'); time.sleep(1)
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
time.sleep(5); shot('home')
alive=True
for i in range(N):
    # Even tries start the app again; odd tries reopen the preview in the same run.
    if (i%2==0 or not alive) and not restart(): shot(f'{i}-nohome'); print(f'TRY {i}: home not shown',flush=True); alive=False; continue
    r=openPreview(f'try{i}'); alive=r=='OPEN'; died+=r=='DIED'; opened+=r=='OPEN'
    if i<4: shot(f'try{i}-{r}')
    print(f'TRY {i}: {r}',flush=True)
    if r=='OPEN':
        c=find(dump(),'Close order preview')
        if c is not None: tap(c); time.sleep(1.5)
print(f'RESULT preview: opened {opened}, died {died}, not reached {N-opened-died}, of {N}',flush=True)
# A map that leaves the window and comes back is built again: tabs, then the phone's Home button.
if restart():
    adb('logcat','-c'); p=pid()
    for i in range(6):
        for s in ('Orders tab','Home tab'):
            n=wait(s,20)
            if n is not None: tap(n); time.sleep(2)
        if pid()!=p: tabs+=1; crash(f'tab{i}'); restart(); p=pid(); adb('logcat','-c')
    print(f'RESULT tabs: died {tabs} in 6 rounds',flush=True); shot('home-after-tabs')
    if openPreview('back')=='OPEN':
        p=pid(); sh('input','keyevent','3'); time.sleep(3); launch(); time.sleep(6)
        print('RESULT preview after phone Home and back:','alive' if pid()==p else 'DIED',flush=True); shot('preview-after-back')
        if pid()!=p: crash('back')
urllib.request.urlopen('http://localhost:4599/api/mock/accepted').read()
restart(); shot('home-active'); adb('logcat','-c'); p=pid(); n=wait('Active tab',30)
if n is not None: tap(n); time.sleep(12); shot('delivery'); print('RESULT delivery page:','alive' if pid()==p else 'DIED',flush=True)
if pid()!=p: crash('delivery')
