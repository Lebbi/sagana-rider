import subprocess,frida
# Watches react-native-maps' native calls in the test app (emulator only). Prints what each map really holds.
JS=r"""
const live=[], maps={}; let on=false;
function out(s){ send(s); }
function h(o){ return Java.use('java.lang.System').identityHashCode(o).toString(16); }
Java.perform(function(){
  const RN=Java.use('com.rnmaps.maps.MapView'), G=Java.use('com.google.android.gms.maps.MapView'), M=Java.use('com.rnmaps.maps.MapMarker'), C=Java.use('com.rnmaps.maps.MapCircle');
  const Mk=Java.use('com.google.android.gms.maps.model.Marker'), Ci=Java.use('com.google.android.gms.maps.model.Circle');
  G.onCreate.implementation=function(b){ out('view '+h(this)+' Google onCreate (new renderer)'); return this.onCreate(b); };
  RN.onAttachedToWindow.implementation=function(){ out('view '+h(this)+' ATTACH'); return this.onAttachedToWindow(); };
  RN.onDetachedFromWindow.implementation=function(){ out('view '+h(this)+' DETACH, features '+this.getFeatureCount()); return this.onDetachedFromWindow(); };
  RN.onMapReady.implementation=function(m){ this.onMapReady(m); maps[h(this)]=Java.retain(this); out('view '+h(this)+' onMapReady map '+h(m)); };
  RN.doDestroy.implementation=function(){ const k=h(this); this.doDestroy(); delete maps[k]; live.forEach(l=>{ if(l.view===k) l.gone=true; }); out('view '+k+' DESTROY'); };
  RN.addFeature.implementation=function(c,i){ cur=h(this); out('view '+cur+' add '+c.getClass().getSimpleName()+' at '+i+', list has '+this.getFeatureCount()); this.addFeature(c,i); };
  RN.removeFeatureAt.implementation=function(i){ out('view '+h(this)+' remove at '+i+', list has '+this.getFeatureCount()); this.removeFeatureAt(i); };
  let cur='?';
  M.addToMap.implementation=function(c){ this.addToMap(c); const m=Java.cast(this.getFeature(),Mk), p=m.getPosition(); const e={k:'marker',view:cur,id:m.getId(),pos:p.latitude.value.toFixed(4)+','+p.longitude.value.toFixed(4),o:Java.retain(m)}; live.push(e); out('   Google marker '+e.id+' at '+e.pos); };
  M.removeFromMap.implementation=function(c){ const f=this.getFeature(); if(f!==null){ const id=Java.cast(f,Mk).getId(), k=h(f); live.forEach(l=>{ if(l.k==='marker'&&h(l.o)===k) l.gone=true; }); out('   Google marker '+id+' removed'); } this.removeFromMap(c); };
  C.addToMap.implementation=function(c){ this.addToMap(c); const m=Java.cast(this.getFeature(),Ci); live.push({k:'circle',view:cur,id:m.getId(),pos:'',o:Java.retain(m)}); out('   Google circle '+m.getId()); };
  C.removeFromMap.implementation=function(c){ const f=this.getFeature(); if(f!==null){ const k=h(f); live.forEach(l=>{ if(l.k==='circle'&&h(l.o)===k) l.gone=true; }); } this.removeFromMap(c); };
  out('hooks on');
});
rpc.exports={
  live(){ return new Promise(r=>Java.perform(()=>Java.scheduleOnMainThread(()=>{ const a=[]; live.forEach(l=>{ if(l.gone) return; let p=l.pos; try{ if(l.k==='marker'){ const q=Java.cast(l.o,Java.use('com.google.android.gms.maps.model.Marker')).getPosition(); p=q.latitude.value.toFixed(4)+','+q.longitude.value.toFixed(4); } }catch(e){ p+=' (dead)'; } a.push('view '+l.view+' '+l.k+' '+l.id+' '+p); }); r(a); }))); },
  pad(px){ return new Promise(r=>Java.perform(()=>Java.scheduleOnMainThread(()=>{ const a=[]; for(const k in maps){ try{ Java.cast(maps[k],Java.use('com.rnmaps.maps.MapView')).map.value.setPadding(px,0,0,0); a.push(k); }catch(e){ a.push(k+' '+e); } } r(a); }))); }
};
"""
S=None
def attach(pid):
    global S
    d=frida.get_usb_device(timeout=10); s=d.attach(int(pid)); S=s.create_script(JS)
    S.on('message',lambda m,_:print('      trace',m.get('payload') or m.get('description'),flush=True)); S.load()
