from phone import *
# RID-76: what the limited panel looks like.
def where(s):
    n=find(dump(),s); return n.get('bounds') if n is not None else 'NOT ON SCREEN'
for font,shape in (('1.3','1/short'),('1.3','4/long'),('1.0','1/short'),('1.0','4/long')):
    sh('settings','put','system','font_scale',font); urllib.request.urlopen('http://localhost:4599/api/shape/'+shape).read(); time.sleep(2)
    if not restart(): print('home not shown',font,shape,flush=True); continue
    n=card()
    if n is None: print('card not reached',font,shape,flush=True); continue
    k=len(lines()); tap(n); time.sleep(6); tag=f'{font}-{shape.replace("/","-")}'; shot(tag)
    print('SHEET',tag,[l.split(' ',1)[1] for l in lines()[k:] if 'SIZE' in l][-1:],'close',where('Close order preview'),'accept',where('Accept this delivery'),flush=True)
    for _ in range(3): sh('input','swipe','540','1450','540','950','400'); time.sleep(0.7)
    shot(tag+'-scrolled'); print('SHEET',tag,'scrolled: products',where('Products ('),'accept',where('Accept this delivery'),flush=True)
    c=find(dump(),'Close order preview')
    if c is not None: tap(c); time.sleep(2)
    print('SHEET',tag,'closed by its button:',find(dump(),'Home tab') is not None,flush=True)
