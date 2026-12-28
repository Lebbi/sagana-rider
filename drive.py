from phone import *
N=int(sys.argv[1]); died=0; opened=0; tabs=0
time.sleep(5); shot('home')
alive=True
for i in range(N):
    # Even tries start the app again; odd tries reopen the preview in the same run.
    if (i%2==0 or not alive) and not restart(): shot(f'{i}-nohome'); print(f'TRY {i}: home not shown',flush=True); alive=False; continue
    r=openPreview(f'try{i}'); alive=r=='OPEN'; died+=r=='DIED'; opened+=r=='OPEN'
    if i<4 or i%10==9: shot(f'try{i}-{r}'); print('   map on screen',mapbox(),flush=True)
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
