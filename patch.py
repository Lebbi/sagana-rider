import sys
# Test-only: logs the preview map's size and the camera, to the phone's log and to the made-up server.
D=sys.argv[1]+'/src/features/riders/presentation/components/'
LOG="""
function rid76(kind: string, value: unknown) {
  const line = kind + " " + JSON.stringify(value);
  console.warn("RID76CAM " + line);
  const x = new XMLHttpRequest();
  x.open("GET", "http://10.0.2.2:4599/api/log?m=" + encodeURIComponent(line));
  x.send();
}
"""
def edit(f,a,b):
    s=open(D+f,encoding='utf-8',newline='').read().replace('\r\n','\n'); assert s.count(a)==1,(f,s.count(a))
    open(D+f,'w',encoding='utf-8',newline='\n').write(s.replace(a,b)+LOG)
edit('OrderPreviewSheet.tsx','<View style={styles.map}>','<View testID="r76" style={styles.map} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; (globalThis as any).r76 = { width, height }; rid76("SIZE", { width, height }); }}>')
edit('NativeMapView.native.tsx','onMapReady={handleMapReady}',"""onMapReady={() => {
          handleMapReady();
          rid76("READY", (globalThis as any).r76 ?? null);
          const timer = setInterval(() => {
            if (!mapRef.current) return clearInterval(timer);
            mapRef.current.getCamera().then((c) => rid76("CAMERA", c)).catch((e) => rid76("CAMERA failed", String(e)));
          }, 1000);
        }}""")
