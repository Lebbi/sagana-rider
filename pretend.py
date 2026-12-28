import sys,os,io,types,subprocess,time,urllib.request,itertools
S=dict(scr='off',pid=0,n=100,stage='searching',cam='up',bug=os.environ.get('BUG')=='1',y=1900,clock=0.0,user=False,log='')
def node(t,x,y,c='android.view.View'): return f'<node text="" content-desc="{t}" class="{c}" package="com.sagana.rider" bounds="[{x},{y}][{x+80},{y+40}]"/>'
def ui():
    s=S['scr']; tabs=[node('Home tab',0,1700),node('Active tab',200,1700),node('Orders tab',400,1700)]
    if s=='off' or s=='bg': return []
    if s=='login': return [node('Log in',100,100),node('',100,300,'android.widget.EditText'),node('',100,500,'android.widget.EditText')]
    if s=='home': return tabs+([node('1 order is waiting for a rider, View',100,450)] if S['stage']=='searching' and S['y']==1900 else [])+([node('Order SGN-261225-TEST5',100,S['y'])] if S['stage']=='searching' and S['y']<1700 else [])
    if s=='orders': return tabs
    if s=='preview': return [node('Close order preview',50,150),node('Products (4)',50,1200),node('Accept this delivery',50,1500)]
    return [node('Turn the map north up' if S['cam']=='up' else 'Recenter map',900,900)]
def hit(x,y):
    import re
    for n in ui():
        a,b,c,d=map(int,re.findall(r'\[(\d+),(\d+)\]',n)[0]+re.findall(r'\[(\d+),(\d+)\]',n)[1])
        if a<=x<=c and b<=y<=d: return n
def adb(*a):
    if a[0]=='logcat': S['log']='' if a[1]=='-c' else S['log']; return S['log']
    if a[:2]==('exec-out','cat'): return '<?xml version="1.0"?><hierarchy>'+''.join(ui())+'</hierarchy>'
    if a[0]!='shell': return ''
    c=a[1:]
    if c[0]=='pidof': return str(S['pid'] or '')
    if c[:2]==('am','force-stop'): S.update(scr='off',pid=0)
    if c[0]=='monkey':
        if not S['pid']: S['n']+=1; S.update(pid=S['n'],scr='home' if S['user'] else 'login',y=1900)
        elif S['scr']=='bg': S['scr']=S['prev']
    if c[:3]==('input','keyevent','3'): S.update(prev=S['scr'],scr='bg')
    if c[:3]==('input','keyevent','66') and S['scr']=='login': S['k']=S.get('k',0)+1; S['k']>1 and S.update(scr='home',user=True)
    if c[:2]==('input','swipe'):
        if S['scr']=='home' and not 800<int(c[3])<1610: S['y']-=500
        if S['scr']=='delivery': S['cam']='route'
    if c[:2]==('input','tap'):
        h=hit(int(c[2]),int(c[3])) or ''
        if 'SGN' in h:
            if S['bug']: open('mock.log','a').write('RID76CAM 1 SIZE {"height":25}\n'); S.update(pid=0,scr='off',log="FATAL EXCEPTION: main\nMap size can't be 0\n")
            else:
                S['scr']='preview'; open('mock.log','a').write('RID76CAM 1 SIZE {"height":50}\nRID76CAM 2 READY {"height":50}\nRID76CAM 3 CAMERA {"zoom":12}\n')
        elif 'waiting' in h: S['y']=900
        elif 'Close' in h: S['scr']='home'
        elif 'Home tab' in h: S.update(scr='home',y=1900)
        elif 'Orders tab' in h: S['scr']='orders'
        elif 'Active tab' in h: S.update(scr='delivery',cam='up')
        elif 'north up' in h: S['cam']='north'
        elif 'Recenter' in h: S['cam']='up'
    return ''
def run(cmd,**k): return types.SimpleNamespace(stdout=str(adb(*cmd[1:])).encode())
def sleep(t): S['clock']+=t
def now(): S['clock']+=0.5; return S['clock']
subprocess.run=run; time.sleep=sleep; time.time=now
urllib.request.urlopen=lambda u:(S.update(stage=u.rsplit('/',1)[1]) if '/mock/' in u else None,io.BytesIO(b''))[1]
f=sys.argv[1]; sys.argv=[f]+(sys.argv[2:] or ['20']); exec(compile(open(f,encoding='utf8').read(),f,'exec'),{'__name__':'__main__'})
