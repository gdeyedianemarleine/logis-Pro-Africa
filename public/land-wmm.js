// Nord magnétique · modèle mondial WMM2025 (NOAA NCEI et British Geological Survey), domaine public.
// Coefficients officiels du fichier WMM.COF du 13/11/2024, repris sans changement du paquet libre pygeomag 1.1.0.
;(()=>{
  const MODEL=Object.freeze({name:'WMM2025',epoch:2025,from:'2025-01-01',until:'2029-12-31',released:'2024-11-13',source:'NOAA NCEI et British Geological Survey, domaine public'})
  // Degré, ordre, g, h (nT) puis variations annuelles (nT/an).
  const COF='1 0 -29351.8 0 12 0;1 1 -1410.8 4545.4 9.7 -21.5;2 0 -2556.6 0 -11.6 0;2 1 2951.1 -3133.6 -5.2 -27.7;2 2 1649.3 -815.1 -8 -12.1;3 0 1361 0 -1.3 0;3 1 -2404.1 -56.6 -4.2 4;3 2 1243.8 237.5 0.4 -0.3;3 3 453.6 -549.5 -15.6 -4.1;4 0 895 0 -1.6 0;4 1 799.5 278.6 -2.4 -1.1;4 2 55.7 -133.9 -6 4.1;4 3 -281.1 212 5.6 1.6;4 4 12.1 -375.6 -7 -4.4;5 0 -233.2 0 0.6 0;5 1 368.9 45.4 1.4 -0.5;5 2 187.2 220.2 0 2.2;5 3 -138.7 -122.9 0.6 0.4;5 4 -142 43 2.2 1.7;5 5 20.9 106.1 0.9 1.9;6 0 64.4 0 -0.2 0;6 1 63.8 -18.4 -0.4 0.3;6 2 76.9 16.8 0.9 -1.6;6 3 -115.7 48.8 1.2 -0.4;6 4 -40.9 -59.8 -0.9 0.9;6 5 14.9 10.9 0.3 0.7;6 6 -60.7 72.7 0.9 0.9;7 0 79.5 0 0 0;7 1 -77 -48.9 -0.1 0.6;7 2 -8.8 -14.4 -0.1 0.5;7 3 59.3 -1 0.5 -0.8;7 4 15.8 23.4 -0.1 0;7 5 2.5 -7.4 -0.8 -1;7 6 -11.1 -25.1 -0.8 0.6;7 7 14.2 -2.3 0.8 -0.2;8 0 23.2 0 -0.1 0;8 1 10.8 7.1 0.2 -0.2;8 2 -17.5 -12.6 0 0.5;8 3 2 11.4 0.5 -0.4;8 4 -21.7 -9.7 -0.1 0.4;8 5 16.9 12.7 0.3 -0.5;8 6 15 0.7 0.2 -0.6;8 7 -16.8 -5.2 0 0.3;8 8 0.9 3.9 0.2 0.2;9 0 4.6 0 0 0;9 1 7.8 -24.8 -0.1 -0.3;9 2 3 12.2 0.1 0.3;9 3 -0.2 8.3 0.3 -0.3;9 4 -2.5 -3.3 -0.3 0.3;9 5 -13.1 -5.2 0 0.2;9 6 2.4 7.2 0.3 -0.1;9 7 8.6 -0.6 -0.1 -0.2;9 8 -8.7 0.8 0.1 0.4;9 9 -12.9 10 -0.1 0.1;10 0 -1.3 0 0.1 0;10 1 -6.4 3.3 0 0;10 2 0.2 0 0.1 -0;10 3 2 2.4 0.1 -0.2;10 4 -1 5.3 0 0.1;10 5 -0.6 -9.1 -0.3 -0.1;10 6 -0.9 0.4 0 0.1;10 7 1.5 -4.2 -0.1 0;10 8 0.9 -3.8 -0.1 -0.1;10 9 -2.7 0.9 0 0.2;10 10 -3.9 -9.1 0 -0;11 0 2.9 0 0 0;11 1 -1.5 0 0 -0;11 2 -2.5 2.9 0 0.1;11 3 2.4 -0.6 0 -0;11 4 -0.6 0.2 0 0.1;11 5 -0.1 0.5 -0.1 -0;11 6 -0.6 -0.3 0 -0;11 7 -0.1 -1.2 0 0.1;11 8 1.1 -1.7 -0.1 -0;11 9 -1 -2.9 -0.1 0;11 10 -0.2 -1.8 -0.1 0;11 11 2.6 -2.3 -0.1 0;12 0 -2 0 0 0;12 1 -0.2 -1.3 0 -0;12 2 0.3 0.7 0 0;12 3 1.2 1 0 -0.1;12 4 -1.3 -1.4 0 0.1;12 5 0.6 0 0 -0;12 6 0.6 0.6 0.1 -0;12 7 0.5 -0.1 0 -0;12 8 -0.1 0.8 0 0;12 9 -0.4 0.1 0 -0;12 10 -0.2 -1 -0.1 -0;12 11 -1.3 0.1 0 0;12 12 -0.7 0.2 -0.1 -0.1'.split(';').map(l=>l.split(' ').map(Number))
  const rad=Math.PI/180,A=6378137,E2=(2-1/298.257223563)/298.257223563,R=6371200,N=12
  // Année décimale d’une date AAAA-MM-JJ.
  function year(day){
    const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(day);if(!m)throw Error('Date attendue pour le nord magnétique.')
    const y=+m[1],a=Date.UTC(y,0,1),b=Date.UTC(y+1,0,1);return y+(Date.UTC(y,m[2]-1,+m[3])-a)/(b-a)
  }
  // Champ magnétique principal au point donné, hauteur en mètres au-dessus de l’ellipsoïde.
  function field(lon,lat,day,height=0){
    const t=year(day);if(![lon,lat,height].every(Number.isFinite)||Math.abs(lat)>=90)throw Error('Position invalide.')
    if(day<MODEL.from||day>MODEL.until)throw Error('Le modèle '+MODEL.name+' est valable du 01/01/2025 au 31/12/2029. Mettez le logiciel à jour pour cette date.')
    const p=lat*rad,l=lon*rad,s=Math.sin(p),c=Math.cos(p),n=A/Math.sqrt(1-E2*s*s),x=(n+height)*c,z=(n*(1-E2)+height)*s,r=Math.hypot(x,z),q=Math.asin(z/r),u=Math.sin(q),w=Math.cos(q)
    // Fonctions de Legendre associées, normalisation de Schmidt, et dérivées selon la latitude.
    const P=Array.from({length:N+1},()=>Array(N+2).fill(0)),D=Array.from({length:N+1},()=>Array(N+2).fill(0));P[0][0]=1
    for(let i=1;i<=N;i++)for(let m=0;m<=i;m++){
      if(m===i){const k=i===1?1:Math.sqrt(1-1/(2*i));P[i][i]=k*w*P[i-1][i-1];D[i][i]=k*(w*D[i-1][i-1]-u*P[i-1][i-1])}
      else{const k=Math.sqrt(i*i-m*m),a=(2*i-1)/k,b=i>1?Math.sqrt((i-1)**2-m*m)/k:0;P[i][m]=a*u*P[i-1][m]-(i>1?b*P[i-2][m]:0);D[i][m]=a*(u*D[i-1][m]+w*P[i-1][m])-(i>1?b*D[i-2][m]:0)}
    }
    let X=0,Y=0,Z=0
    for(const [i,m,g0,h0,dg,dh] of COF){
      const g=g0+dg*(t-MODEL.epoch),h=h0+dh*(t-MODEL.epoch),k=(R/r)**(i+2),a=g*Math.cos(m*l)+h*Math.sin(m*l)
      X-=k*a*D[i][m];Y+=k*m*(g*Math.sin(m*l)-h*Math.cos(m*l))*P[i][m]/w;Z-=k*(i+1)*a*P[i][m]
    }
    // Du repère géocentrique au repère géodésique.
    const d=q-p,north=X*Math.cos(d)-Z*Math.sin(d),down=X*Math.sin(d)+Z*Math.cos(d),H=Math.hypot(north,Y)
    return {north,east:Y,down,h:H,f:Math.hypot(H,down),declination:Math.atan2(Y,north)/rad,inclination:Math.atan2(down,H)/rad,error:Math.hypot(.26,5417/H)}
  }
  // Déclinaison et variation annuelle, en degrés, positives vers l’est.
  function declination(lon,lat,day,height=0){
    const now=field(lon,lat,day,height),next=String(+day.slice(0,4)+1)+(day.slice(4)==='-02-29'?'-02-28':day.slice(4)),prev=String(+day.slice(0,4)-1)+(day.slice(4)==='-02-29'?'-02-28':day.slice(4))
    const drift=next<=MODEL.until?field(lon,lat,next,height).declination-now.declination:now.declination-field(lon,lat,prev,height).declination
    return {value:now.declination,drift,error:now.error,model:MODEL,day}
  }
  globalThis.landWmm=Object.freeze({MODEL,field,declination,year})
})()
