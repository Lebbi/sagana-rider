import sys
# Test-only: tells the made-up server what each map does. Nothing else in the app changes.
D=sys.argv[1]+'/src/features/riders/presentation/components/'
LOG="""
let r77maps = 0;
function r77(line: string) {
  const x = new XMLHttpRequest();
  x.open("GET", "http://10.0.2.2:4599/api/log?m=" + encodeURIComponent(line));
  x.send();
}
"""
def edit(f,pairs):
    s=open(D+f,encoding='utf-8',newline='').read().replace('\r\n','\n')
    for a,b in pairs:
        assert s.count(a)==1,(f,a,s.count(a)); s=s.replace(a,b)
    open(D+f,'w',encoding='utf-8',newline='\n').write(s+LOG)
edit('OrderPreviewSheet.tsx',[('  return (\n    <Modal visible','  useEffect(() => { r77("PREVIEW reduceMotion " + sheetDrag.reduceMotion); }, [sheetDrag.reduceMotion]);\n  return (\n    <Modal visible')])
edit('NativeMapView.native.tsx',[
 ('  const mapRef = useRef<MapView>(null);','''  const mapRef = useRef<MapView>(null);
  const [r77id] = useState(() => (destinationType === "area" ? "preview" : followRider === undefined ? "home" : "active") + "#" + ++r77maps);
  useEffect(() => { r77(r77id + " MOUNT"); return () => r77(r77id + " UNMOUNT"); }, [r77id]);
  useEffect(() => { r77(r77id + " DEST " + (destination ? destinationType + " " + destination.latitude + "," + destination.longitude : "none")); }, [r77id, destination?.latitude, destination?.longitude, destinationType]);'''),
 ('''      mapRef.current?.animateCamera({ ...camera, ...turn }, { duration: 500 });''','''      {
        mapRef.current?.animateCamera({ ...camera, ...turn }, { duration: 500 });
        setTimeout(() => mapRef.current?.getCamera().then((c) => r77(r77id + " ASKED " + camera.zoom.toFixed(2) + " " + camera.center.latitude.toFixed(4) + " GOT " + c.zoom?.toFixed(2) + " " + c.center.latitude.toFixed(4))).catch((e) => r77(r77id + " getCamera failed " + e)), 1500);
      }'''),
 ('onMapReady={handleMapReady}','onMapReady={() => { handleMapReady(); r77(r77id + " READY"); if (r77id.startsWith("preview")) setTimeout(() => setR77pad(true), 5000); }}'),
 # Padding moves the Google logo, so a screenshot shows whether the app still controls the map on screen.
 ('          !isLoading && followRider && followPadding','          r77pad ? { left: 120, top: 0, right: 0, bottom: 0 } : !isLoading && followRider && followPadding'),
 ('  const colors = useColors();\n  const t = useT();\n  const [isLoading, setIsLoading] = useState(true);\n  const mapCenter','  const [r77pad, setR77pad] = useState(false);\n  const colors = useColors();\n  const t = useT();\n  const [isLoading, setIsLoading] = useState(true);\n  const mapCenter'),
])
