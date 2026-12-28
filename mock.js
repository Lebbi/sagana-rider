// Made-up rider API for the emulator. No real people, orders or accounts.
const http=require('http');
let status='searching',count=1,long=false,delay=150;
const addr=(o)=>({latitude:15.0300,longitude:120.6920,coordinatesMissing:false,street:'27 Sample Avenue',barangay:'Balibago',city:'Angeles',province:'Pampanga',postalCode:null,landmarkNote:'',recipientName:'',recipientPhone:'',...o});
const order=()=>({orderId:5,orderNumber:'SGN-261225-TEST5',status,createdAt:'2026-12-24T08:00:00Z',shippingFee:116.41,
 pickup:{farmerId:1,farmerName:long?'Sample Garden Integrated Vegetable and Root Crop Farm':"Sample's Garden",farmerPhone:'+639170000001',farmerPhoto:null,address:addr({street:'Purok 1',barangay:'Babo Sacan',city:'Porac',latitude:15.0340,longitude:120.6870}),items:[{productId:1,productName:'Kangkong',variationName:'Type B',quantity:1,unit:'kg',weightKg:1},...['Sample Eggplant Long Purple','Sample Bitter Gourd','Sample Squash'].map((n,i)=>({productId:i+2,productName:n,variationName:'Type A',quantity:2,unit:'kg',weightKg:2}))].slice(0,count)},
 delivery:{buyerId:2,buyerName:'Sample Buyer',buyerPhone:'+639170000002',buyerPhoto:null,address:addr({}),noteToRider:''},paymentMethod:'cod',codAmount:154.41});
const user={id:9,name:'Test Rider',email:'rider@example.test',role:'driver',rider:{id:1,user_id:9,status:'active'}};
const step=(instruction,maneuver,distance,duration,a,b)=>({instruction,maneuver,distance,duration,name:'San Francisco Street',startCoord:a,endCoord:b});
http.createServer((q,r)=>{let body='';q.on('data',d=>body+=d).on('end',()=>{
 const p=new URL(q.url,'http://x').pathname.replace(/^\/api/,'');
 if(p==='/log'){console.log('RID76CAM',Date.now(),new URL(q.url,'http://x').searchParams.get('m'));r.writeHead(200);return r.end('{}');}
 const J=(d,c=200)=>setTimeout(()=>{console.log(q.method,p,c);r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(d))},delay);
 if(p.startsWith('/shape/')){const [,,c,l]=p.split('/');count=+c;long=l==='long';return J({count,long});}
 if(p.startsWith('/delay/')){delay=+p.slice(7);return J({delay});}
 if(p.startsWith('/mock/')){status=p.slice(6);return J({status});}
 if(p==='/rider/login')return J({message:'ok',user,token:'made-up',expires_at:'2027-12-31T00:00:00Z'});
 if(p==='/user')return J(user);
 if(p==='/rider/settings')return J({autoAccept:false,isOnline:true,maxPasabayStops:3});
 if(p==='/rider/orders')return J([order()]);
 if(/^\/rider\/orders\/\d+$/.test(p))return J(order());
 if(p==='/rider/wallet')return J({available_balance:0,total_earnings:0,weekly_earnings:[],recent_earnings:[]});
 if(p==='/routing/directions'){let o={latitude:15.08,longitude:120.6},d={latitude:15,longitude:120.55};try{({origin:o,destination:d}=JSON.parse(body))}catch{}
  const m={latitude:o.latitude-0.0001,longitude:o.longitude};
  return J({polyline:[o,m,d],totalDistance:11000,totalDuration:840,steps:[step('Head out','depart',10,5,o,m),step('Turn right onto San Francisco Street','turn-right',10990,835,m,d),step('Arrive','arrive',0,0,d,d)],legs:[]});}
 if(p.startsWith('/rider')||p.startsWith('/push'))return J({});
 return J({message:'none'},404);
})}).listen(4599,'0.0.0.0',()=>console.log('mock up'));
