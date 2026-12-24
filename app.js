const BANKS=[['국민',/국민|KB(?!증권)/i],['신한',/신한/],['우리',/우리(은행)?\d|우리은행/],['하나',/하나은행|KEB|하나\d/i],['농협',/농협|놓협|능협|농헙|농엽|NH(?!투자)/i],['기업',/기업은행|IBK|기업\d/i],['카카오뱅크',/카카오뱅크|카뱅/],['토스뱅크',/토스뱅크/],['케이뱅크',/케이뱅크|K뱅크/i],['새마을',/새마을|MG/],['신협',/신협/],['우체국',/우체국|우제국/],['수협',/수협/],['SC제일',/제일은행|SC/],['씨티',/씨티/],['산업',/산업은행|KDB/i],['부산',/부산은행|부산\d/],['대구',/대구은행|iM뱅크|대구\d/i],['광주',/광주은행|광주\d/],['전북',/전북은행|전북\d/],['경남',/경남은행|경남\d/],['제주',/제주은행/],['산림조합',/산림조합/]];
function parseText(text){
  const lines=String(text).split(/\n/).map(l=>l.trim()).filter(Boolean);
  const squash=l=>l.replace(/\s+/g,'');
  const bankIn=l=>{const s=squash(l);const b=BANKS.find(([,r])=>r.test(s));return b?b[0]:''};
  const accounts=[];
  lines.forEach((line,i)=>{
    const l=line.replace(/[—–−_~]/g,'-').replace(/\s*-\s*/g,'-');
    for(const m of l.match(/\d[\d\- ]{8,22}\d/g)||[]){
      for(const c of (m.includes('-')?m.split(' '):[m.replace(/ /g,'')])){
        const d=c.replace(/\D/g,'');
        if(d.length<10||d.length>16) continue;
        if(/^(01[016789]|02|0[3-6]\d|070|080|1[568]\d\d)-?\d{3,4}-?\d{4}$/.test(c)) continue;
        if(/^\d{3}-\d{2}-\d{5}$/.test(c)||/^20\d\d-\d\d-\d\d/.test(c)) continue;
        const at=l.indexOf(c);
        const before=l.slice(0,at).split(/\d[\d\- ]{8,22}\d/).pop();
        const near=[line,lines[i-1]||''];
        const onlyOne=(l.match(/\d[\d\- ]{8,22}\d/g)||[]).length===1;
        const bank=(before&&bankIn(before.replace(/[^가-힣A-Za-z]/g,'')+'0'))||(onlyOne?bankIn(line)||bankIn(near[1]):'');
        const score=(bank?3:0)+(/계좌|입금/.test(squash(near.join('')))?2:0)+(c.includes('-')?1:0)-(/전화|연락|사업자|고객번호|객번호|납부번호|TEL/i.test(squash(line))?4:0);
        if(score>=0&&!accounts.some(a=>a.number===c)) accounts.push({number:c,bank,score});
      }
    }
  });
  // 은행 이름이 붙은 번호가 있으면, 은행도 '계좌·입금' 글자도 없는 번호(상품번호 등)는 뺀다
  if(accounts.some(a=>a.bank)) accounts.splice(0,accounts.length,...accounts.filter(a=>a.bank||a.score>=2));
  accounts.sort((a,b)=>b.score-a.score);
  const money=[];
  lines.forEach(line=>{
    const s=(/금액|합계|총액|요금|원/.test(line)?line.replace(/(?<![\d,])(\d{1,3}) (?=\d{3}(?![\d,]))/g,'$1,'):line).replace(/\d+(?:\s?-\s?\d+)+/g,' ').replace(/(?<!\d)\s+|\s+(?!\d)/g,'').replace(/(\d)[.](?=\d{3})/g,'$1,');
    const key=/납부(하실)?금액|청구금액|합계|총액|총금액|입금액|금액|세액|통행료|요금/.test(s);
    for(const m of s.matchAll(/(\d{1,3}(?:,\d{3})+|\d{3,9})(원)?/g)){
      if(!(m[2]||(key&&m[1].includes(',')))) continue;
      const v=+m[1].replace(/,/g,'');
      if(v>0) money.push({v,score:(/납부|청구|총|합계/.test(s)?2:0)+(key?1:0)});
    }
  });
  money.sort((a,b)=>b.score-a.score||b.v-a.v);
  const bank=accounts.length?accounts[0].bank:lines.map(bankIn).find(Boolean)||'';
  const unsureAmount=new Set(money.filter(m=>money[0]&&m.score===money[0].score).map(m=>m.v)).size>1;
  const tels=[];
  lines.forEach(line=>{
    if(/객번호|고객번호|납부번호|사업자|팩스|FAX|계좌/i.test(squash(line))) return;
    const l=line.replace(/[—–−_~]/g,'-').replace(/\s*([-.)])\s*/g,'$1');
    for(const m of l.matchAll(/(?<![\d\-.])(?:(?:01[016789]|02|0[3-6]\d|070|080|050\d)([-.) ]?)\d{3,4}[-. ]?\d{4}|1[568]\d\d[-. ]\d{4})(?![\d\-.])/g)){
      const d=m[0].replace(/\D/g,'');
      if(m[1]===''&&!/^01/.test(d)) continue;
      if(accounts.some(a=>a.number.replace(/\D/g,'')===d)) continue;
      const t=m[0].replace(/[.) ]/g,'-');
      if(!tels.includes(t)) tels.push(t);
    }
  });
  return {tels,bank,list:accounts,accounts:accounts.map(a=>a.number),amount:money[0]?money[0].v:null,unsureAmount};
}
if(typeof module!=='undefined') module.exports={parseText,BANKS};
const $=id=>document.getElementById(id);
const KEY='snappay.records';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch{return []}};
const save=r=>{try{localStorage.setItem(KEY,JSON.stringify(r.slice(0,200)))}catch{}};
const digits=s=>s.replace(/\D/g,'');
let pool=null,job=0,url='',shot=null,spots=[];
// 읽은 글자 위치에서 계좌번호가 있는 자리를 찾는다
function locate(lines,number){
  const d=digits(number);
  for(const line of lines||[]){
    const ws=line.words||[];let all='';const own=[];
    ws.forEach((w,i)=>{for(const c of digits(w.text)){all+=c;own.push(i)}});
    const at=all.indexOf(d);
    if(at<0) continue;
    const b=ws.slice(own[at],own[at+d.length-1]+1).map(w=>w.bbox);
    return {x0:Math.min(...b.map(v=>v.x0)),y0:Math.min(...b.map(v=>v.y0)),x1:Math.max(...b.map(v=>v.x1)),y1:Math.max(...b.map(v=>v.y1))};
  }
  return null;
}
// 원본 사진 위에 계좌 상자 그리기 (고른 계좌는 빨강)
function mark(chosen){
  if(!shot) return;
  const c=document.createElement('canvas');c.width=shot.width;c.height=shot.height;
  const g=c.getContext('2d');g.drawImage(shot,0,0);
  const t=Math.max(4,c.width/200);
  for(const s of spots){
    const on=s.number===chosen;g.lineWidth=on?t*2:t;g.strokeStyle=on?'#FF3B30':'#1677FF';
    g.strokeRect(s.box.x0-t*2,s.box.y0-t*2,s.box.x1-s.box.x0+t*4,s.box.y1-s.box.y0+t*4);
  }
  $('preview').src=c.toDataURL('image/jpeg',.85);
}
function show(id){
  for(const s of document.querySelectorAll('section')) s.hidden=s.id!==id;
  for(const b of document.querySelectorAll('nav button')) b.classList.toggle('on',b.dataset.go===id);
  if(id==='history') render(); scrollTo(0,0);
}
$('bank').add(new Option('은행을 고르세요',''));
for(const [n] of BANKS) $('bank').add(new Option(n,n));

// 사진에서 밝고 색이 옅은 종이 부분만 찾는다. 배경(차 안, 책상 등)을 빼면 빨리 읽고 덜 틀린다
function paperBox(img){
  const S=160,k=S/Math.max(img.width,img.height),w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k));
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data,n=w*h,lum=new Float32Array(n),on=new Uint8Array(n);
  for(let i=0;i<n;i++) lum[i]=(d[i*4]+d[i*4+1]+d[i*4+2])/3;
  const hi=[...lum].sort((a,b)=>a-b)[Math.floor(n*.9)],th=Math.max(110,hi*.72);
  for(let i=0;i<n;i++){const r=d[i*4],gg=d[i*4+1],b=d[i*4+2],mx=Math.max(r,gg,b);on[i]=lum[i]>=th&&(mx-Math.min(r,gg,b))<mx*.28?1:0}
  const seen=new Uint8Array(n);let best=null;
  for(let s=0;s<n;s++){
    if(!on[s]||seen[s]) continue;
    const st=[s];seen[s]=1;let cnt=0,x0=w,y0=h,x1=0,y1=0;
    while(st.length){
      const i=st.pop(),x=i%w,y=(i-x)/w;cnt++;
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      if(x>0&&on[i-1]&&!seen[i-1]){seen[i-1]=1;st.push(i-1)}
      if(x<w-1&&on[i+1]&&!seen[i+1]){seen[i+1]=1;st.push(i+1)}
      if(y>0&&on[i-w]&&!seen[i-w]){seen[i-w]=1;st.push(i-w)}
      if(y<h-1&&on[i+w]&&!seen[i+w]){seen[i+w]=1;st.push(i+w)}
    }
    if(!best||cnt>best.cnt) best={cnt,x0,y0,x1,y1};
  }
  if(!best||best.cnt<n*.08) return null;
  const m=4,x0=Math.max(0,best.x0-m),y0=Math.max(0,best.y0-m),x1=Math.min(w,best.x1+1+m),y1=Math.min(h,best.y1+1+m);
  if((x1-x0)*(y1-y0)>n*.8) return null; // 거의 다 종이면 자르지 않는다
  return {x:x0/k,y:y0/k,w:(x1-x0)/k,h:(y1-y0)/k};
}
// 흔들림이 적은 사진일수록 큰 값
function sharpness(img){
  const k=Math.min(1,480/Math.max(img.width,img.height)),w=Math.round(img.width*k),h=Math.round(img.height*k);
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data,L=i=>d[i*4]+d[i*4+1]+d[i*4+2];let sum=0,sq=0,cnt=0;
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){const i=y*w+x,v=4*L(i)-L(i-1)-L(i+1)-L(i-w)-L(i+w);sum+=v;sq+=v*v;cnt++}
  return cnt?sq/cnt-(sum/cnt)**2:0;
}
async function prepare(file,tone='grayscale(1) contrast(1.25)'){
  const img=await createImageBitmap(file);
  const box=paperBox(img)||{x:0,y:0,w:img.width,h:img.height};
  // 긴 쪽 2400px 안으로. 작은 사진은 1.5배까지만 키운다
  const k=Math.min(1.5,2400/Math.max(box.w,box.h));
  const W=Math.round(box.w*k),H=Math.round(box.h*k);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d');g.filter=tone;g.drawImage(img,box.x,box.y,box.w,box.h,0,0,W,H);
  const o=document.createElement('canvas');o.width=W;o.height=H;o.getContext('2d').drawImage(img,box.x,box.y,box.w,box.h,0,0,W,H);c.original=o;
  c.sharp=sharpness(img);img.close&&img.close();
  return c;
}
// 읽기 도구 2개를 앱을 열 때 미리 준비해 두고, 두 번 읽기를 동시에 한다
const LANGS=self.SP_LANGS||['kor','eng'],PSM=self.SP_PSM||['4','3'],B=self.SP_B||{scale:1,tone:'grayscale(1) contrast(1.8)'};
// 읽기 도구 2개를 앱을 열 때 미리 띄워 둔다 (조각으로 나눠 읽으면 오히려 틀려서 나누지 않는다)
const POOL=self.SP_N||2,progress=new Array(POOL).fill(0);let reading=false;
function getPool(){
  if(pool) return pool;
  const base=new URL('vendor/',location.href).href;
  const make=i=>Tesseract.createWorker(LANGS,1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',
    logger:m=>{if(m.status!=='recognizing text'||!reading) return;progress[i]=m.progress;
      const p=progress.reduce((a,b)=>a+b,0)/progress.length;$('bar').value=p;$('status').textContent='글자를 읽고 있어요 '+Math.round(p*100)+'%'}});
  const p=pool=Promise.all([...Array(POOL).keys()].map(make));
  p.catch(()=>{if(pool===p) pool=null});
  return p;
}
// 글자가 없는 빈 줄 위치를 찾아 사진을 n조각으로 나눈다 (글줄을 자르지 않게)
function cuts(c,n){
  if(n<2) return [0,c.height];
  const k=Math.min(1,300/c.width),w=Math.max(8,Math.round(c.width*k)),h=Math.max(8,Math.round(c.height*k));
  const v=document.createElement('canvas');v.width=w;v.height=h;const g=v.getContext('2d',{willReadFrequently:true});g.drawImage(c,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data,row=new Float32Array(h);
  for(let y=0;y<h;y++){let s=0,mx=0,mn=255;for(let x=0;x<w;x++){const L=d[(y*w+x)*4];s+=L;if(L>mx)mx=L;if(L<mn)mn=L}row[y]=mx-mn}
  const out=[0];
  for(let i=1;i<n;i++){
    const mid=Math.round(h*i/n),span=Math.round(h*.12);let best=mid,bv=1e9;
    for(let y=Math.max(1,mid-span);y<Math.min(h-1,mid+span);y++){const v2=row[y-1]+row[y]+row[y+1];if(v2<bv){bv=v2;best=y}}
    out.push(Math.round(best/k));
  }
  out.push(c.height);return out;
}
// 여러 도구로 조각을 나눠 읽고, 한 장을 읽은 것처럼 합친다
async function readParts(ws,c,psm){
  await Promise.all(ws.map(w=>w.setParameters({tessedit_pageseg_mode:psm})));
  if(ws.length<2) return (await ws[0].recognize(c)).data;
  const ys=cuts(c,ws.length);
  const parts=await Promise.all(ws.map((w,i)=>{
    const y0=ys[i],h=Math.max(1,ys[i+1]-y0),p=document.createElement('canvas');p.width=c.width;p.height=h;
    p.getContext('2d').drawImage(c,0,y0,c.width,h,0,0,c.width,h);
    return w.recognize(p).then(r=>({d:r.data,y0}));
  }));
  const shift=(b,y)=>({...b,y0:b.y0+y,y1:b.y1+y});
  const lines=parts.flatMap(({d,y0})=>(d.lines||[]).map(l=>({...l,bbox:shift(l.bbox,y0),words:(l.words||[]).map(w=>({...w,bbox:shift(w.bbox,y0)}))})));
  const conf=parts.reduce((a,{d})=>a+(d.confidence||0),0)/parts.length;
  return {text:parts.map(({d})=>d.text.replace(/\n+$/,'')).join('\n'),lines,confidence:conf};
}
function dropPool(){const p=pool;pool=null;if(p) p.then(ws=>ws.forEach(w=>w.terminate())).catch(()=>{})}
// 계좌번호 낱말들의 확신 정도(0~100). 낮으면 잘못 읽었을 수 있다
function confOf(lines,number){
  const d=digits(number);
  for(const line of lines||[]){
    const ws=line.words||[];let all='';const own=[];
    ws.forEach((w,i)=>{for(const c of digits(w.text)){all+=c;own.push(i)}});
    const at=all.indexOf(d);
    if(at>=0) return Math.min(...[...new Set(own.slice(at,at+d.length))].map(i=>ws[i].confidence));
  }
  return 50;
}
// 여러 번 읽은 결과 비교: 모두 똑같이 읽은 계좌만 확실, 나머지는 '흐림' 표시
function distance(x,y){
  let row=[...Array(y.length+1).keys()];
  for(let i=1;i<=x.length;i++){
    const next=[i];
    for(let j=1;j<=y.length;j++) next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(x[i-1]===y[j-1]?0:1));
    row=next;
  }
  return row[y.length];
}
const most=a=>a.reduce((best,v)=>a.filter(w=>w===v).length>a.filter(w=>w===best).length?v:best,a[0]);
// 같은 계좌를 여러 번 읽은 결과를 자리마다 투표해서 맞춘다 (확신이 높은 쪽에 무게)
function vote(g){
  // 짧게 읽힌 번호가 긴 번호 안에 들어 있으면 긴 번호 쪽에 표를 준다 (앞자리를 놓친 경우)
  const lw={};for(const L of new Set(g.map(x=>x.d.length))) for(const x of g) if(x.d.length===L||x.d.length<L&&g.some(y=>y.d.length===L&&y.d.includes(x.d))) lw[L]=(lw[L]||0)+1+(x.conf||0)/100;
  const len=+Object.keys(lw).sort((a,b)=>lw[b]-lw[a])[0],same=g.filter(x=>x.d.length===len);
  let out='';
  for(let i=0;i<len;i++){
    const w={};for(const x of same) w[x.d[i]]=(w[x.d[i]]||0)+1+(x.conf||0)/100;
    out+=Object.keys(w).sort((a,b)=>w[b]-w[a])[0];
  }
  const shape=same.slice().sort((a,b)=>(b.conf||0)-(a.conf||0))[0].number;
  let j=0;return shape.replace(/\d/g,()=>out[j++]);
}
function merge(...reads){
  const groups=[];
  reads.forEach((r,read)=>{for(const y of r.list){
    const d=y.number.replace(/\D/g,'');
    // 은행이 같으면 숫자가 조금 더 달라도 같은 계좌로 본다
    const g=groups.find(g=>!g.some(x=>x.read===read)&&g.some(x=>distance(x.d,d)<=(x.bank&&x.bank===y.bank?Math.max(3,d.length*.4):3)&&(!x.bank||!y.bank||x.bank===y.bank)));
    if(g) g.push({...y,d,read});else groups.push([{...y,d,read}]);
  }});
  const sure=[];
  let list=groups.map(g=>{
    const number=vote(g),banks=g.map(x=>x.bank).filter(Boolean);
    if(g.length===reads.length&&g.every(x=>x.d===g[0].d)) sure.push(number);
    return {number,bank:banks.length?most(banks):'',score:Math.max(...g.map(x=>x.score)),seen:g.length,conf:Math.max(...g.map(x=>x.conf||0))};
  });
  // 같은 은행에 비슷한 번호가 둘이면 더 여러 번, 더 확실하게 읽힌 쪽만 남긴다
  list=list.filter((x,i)=>!list.some((y,j)=>j!==i&&x.bank&&y.bank===x.bank&&distance(digits(x.number),digits(y.number))<=Math.max(3,digits(x.number).length*.4)&&(y.seen>x.seen||y.seen===x.seen&&(y.conf>x.conf||y.conf===x.conf&&j<i))));
  // 은행 이름이 붙은 계좌가 있으면, 은행 없이 한 번만 보인 번호는 잘못 읽은 것으로 보고 뺀다
  if(reads.length>1&&list.some(x=>x.bank)) list=list.filter(x=>x.bank||x.seen>1||x.score>=2);
  list.sort((a,b)=>b.score-a.score);
  const tels=[...new Set(reads.flatMap(r=>r.tels))],sureTel=tels.filter(t=>reads.every(r=>r.tels.includes(t)));
  // 전화번호를 잘못 읽어 계좌로 잡힌 것은 뺀다
  for(let i=list.length-1;i>=0;i--){const d=list[i].number.replace(/\D/g,'');if(!list[i].bank&&tels.some(t=>d.endsWith(t.replace(/\D/g,'').slice(1)))) list.splice(i,1)}
  const amounts=reads.map(r=>r.amount).filter(Boolean),amount=amounts.length?most(amounts):null;
  return {tels,sureTel,bank:list.length?list[0].bank:reads.map(r=>r.bank).find(Boolean)||'',list,accounts:list.map(x=>x.number),sure,amount,
    unsureAmount:reads.some(r=>r.unsureAmount)||new Set(amounts).size>1||(!!amount&&amounts.length<2)};
}
// 사진 돌리기 (90·180·270도)
function turn(c,deg){
  if(!deg) return c;
  const v=document.createElement('canvas'),side=deg%180!==0;v.width=side?c.height:c.width;v.height=side?c.width:c.height;
  const g=v.getContext('2d');g.translate(v.width/2,v.height/2);g.rotate(deg*Math.PI/180);g.drawImage(c,-c.width/2,-c.height/2);
  return v;
}
// 글자 줄이 세로로 서 있으면(사진이 옆으로 누우면) true
function sideways(c){
  const k=Math.min(1,400/Math.max(c.width,c.height)),w=Math.max(8,Math.round(c.width*k)),h=Math.max(8,Math.round(c.height*k));
  const v=document.createElement('canvas');v.width=w;v.height=h;const g=v.getContext('2d',{willReadFrequently:true});g.filter='grayscale(1)';g.drawImage(c,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data,L=new Float32Array(w*h);for(let i=0;i<w*h;i++) L[i]=d[i*4];
  // 주변보다 어두운 점(글자)만 남긴다
  const I=new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=L[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+row}}
  const r=8,dark=new Uint8Array(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const x0=Math.max(0,x-r),y0=Math.max(0,y-r),x1=Math.min(w,x+r+1),y1=Math.min(h,y+r+1);
    const m=(I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0])/((x1-x0)*(y1-y0));
    dark[y*w+x]=L[y*w+x]<m-18?1:0;
  }
  let n=0,hx=0,vy=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){const i=y*w+x;if(!dark[i]) continue;n++;if(x<w-1&&dark[i+1]) hx++;if(y<h-1&&dark[i+w]) vy++}
  if(n<50) return false;
  const rows=new Float32Array(h),cols=new Float32Array(w);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(dark[y*w+x]){rows[y]++;cols[x]++}
  const wiggle=a=>{let m=0;for(const v of a) m+=v;m/=a.length;let s=0;for(let i=1;i<a.length;i++) s+=(a[i]-a[i-1])**2;return Math.sqrt(s/(a.length-1))/(m||1)};
  return (vy-hx)/n>0.12&&wiggle(cols)>wiggle(rows);
}
// 두 번째 읽기용: 대비를 높인 사진
function contrastOf(o){
  const v=document.createElement('canvas');v.width=Math.round(o.width*B.scale);v.height=Math.round(o.height*B.scale);
  const g=v.getContext('2d');g.filter=B.tone||'grayscale(1) contrast(1.25)';g.drawImage(o,0,0,v.width,v.height);return v;
}
// 읽은 결과가 얼마나 그럴듯한지 (계좌·은행·금액을 찾았는지)
function worth(d){const r=parseText(d.text);return (r.list.some(x=>x.bank||x.score>=2)?120:r.accounts.length?40:0)+(r.amount?10:0)+(d.confidence||0)}
async function scan(files){
  files=[].concat(files).filter(Boolean);
  if(!files.length) return;
  const mine=++job;shot=null;spots=[];show('scan');$('bar').value=0;progress.fill(0);
  if(url) URL.revokeObjectURL(url);url=files[0] instanceof Blob?URL.createObjectURL(files[0]):'';
  try{
    $('status').textContent='사진을 준비하고 있어요';
    const canvases=[];
    for(const f of files) canvases.push(await prepare(f));
    // 카메라는 3장 중 가장 선명한 2장, 앨범 사진은 한 장을 두 가지 방법으로 읽는다
    canvases.sort((a,b)=>b.sharp-a.sharp);
    const c0=canvases[0],c1=canvases[1]||canvases[0];
    if(mine!==job) return;
    let ready=false;const ws=getPool();
    setTimeout(()=>{if(!ready&&mine===job) $('status').textContent='읽기 도구를 준비하고 있어요 (처음 한 번만 걸려요)'},300);
    const all=await ws;ready=true;const A=[all[0]],Bw=[all[1]||all[0]];
    if(mine!==job) return;
    const two=async(x,y,pa,pb)=>{reading=true;progress.fill(0);
      const out=await Promise.all([readParts(A,x,pa),readParts(Bw,y,pb)]);reading=false;return out};
    const one=async(x,p)=>{reading=true;progress.fill(0);const out=await readParts([Bw[0]],x,p);reading=false;return out};
    // 한 번 읽은 결과가 확실하면(은행이 붙은 계좌의 숫자 확신 85 이상) 두 번째 읽기를 건너뛴다
    const strong=d=>{const r=parseText(d.text);return !!r.amount&&r.list.some(x=>x.bank&&confOf(d.lines,x.number)>=85)};
    // 1) 사진이 옆으로 누운 게 확실하면 90도·270도 중 잘 읽히는 쪽을 고르고 한 번 더 읽는다
    // 2) 아니면 그대로 읽고, 계좌를 못 찾으면 90·270·180도로 돌려 다시 읽는다
    let deg=0,data;
    const settle=async()=>{
      $('status').textContent='사진 방향을 맞추고 있어요';
      // 대비를 높인 사진으로 읽어야 옆으로 누운 글자를 잘 읽는다. 그래도 못 찾으면 보통 사진으로 한 번 더
      let got=await two(contrastOf(turn(c0.original,90)),contrastOf(turn(c0.original,270)),PSM[1],PSM[1]);
      let best=worth(got[0])>=worth(got[1])?0:1,res={deg:best?270:90,first:got[best],worth:worth(got[best])};
      if(res.worth<120&&mine===job){
        got=await two(turn(c0,90),turn(c0,270),PSM[0],PSM[0]);
        best=worth(got[0])>=worth(got[1])?0:1;
        if(worth(got[best])>res.worth) res={deg:best?270:90,first:got[best],worth:worth(got[best]),plain:true};
      }
      return res;
    };
    const again=async d=>strong(d.first)?[d.first]:[d.first,await (d.plain?one(contrastOf(turn(c1.original,d.deg)),PSM[1]):one(turn(c1,d.deg),PSM[0]))];
    if(sideways(c0.original)){
      const s=await settle();if(mine!==job) return;
      deg=s.deg;data=await again(s);
    }else{
      data=await two(c0,contrastOf(c1.original),PSM[0],PSM[1]);
      const w0=Math.max(...data.map(worth));
      // 은행이 붙은 계좌를 못 찾았으면 사진을 돌려 본다 (옆으로 눕거나 거꾸로 찍은 사진)
      if(w0<120&&mine===job){
        const s=await settle();
        let best={deg:0,worth:w0};
        if(s.worth>best.worth) best=s;
        if(best.worth<120&&mine===job){
          $('status').textContent='사진 방향을 맞추고 있어요';
          const t=await two(turn(c0,180),contrastOf(turn(c1.original,180)),PSM[0],PSM[1]);
          const tw=Math.max(...t.map(worth));
          if(tw>best.worth){best={deg:180,worth:tw};data=t;deg=180}
        }
        if(best.deg===90||best.deg===270){deg=best.deg;data=await again(best)}
      }
    }
    if(mine!==job) return;
    const reads=data.map(d=>{const r=parseText(d.text);for(const y of r.list) y.conf=confOf(d.lines,y.number);return r});
    const r=merge(...reads);
    const first=turn(c0.original,deg),same=c1===c0&&B.scale===1&&data.length>1;
    shot=first;spots=r.accounts.map(n=>({number:n,box:locate(data[0].lines,n)||(same?locate(data[1].lines,n):null)})).filter(s=>s.box);fill(r,true);
  }catch(e){
    console.error(e);reading=false;
    if(mine===job) fill(parseText(''),true,'사진을 읽지 못했어요. 다시 찍거나 직접 입력하세요.');
  }
}
function fill(r,photo,note){
  show('confirm');
  $('preview').hidden=!photo||(!url&&!shot);if(photo){if(url) $('preview').src=url;mark(r.accounts.length===1?r.accounts[0]:'')}
  const many=r.accounts.length>1;
  const telOnly=r.tels.length>0&&!r.accounts.length;
  $('pay').hidden=telOnly;
  $('title').textContent=telOnly?'번호를 확인하세요':'맞는지 확인하세요';
  $('tels').replaceChildren(...r.tels.map(t=>{
    const a=document.createElement('a');a.className='call';a.href='tel:'+t.replace(/\D/g,'');
    a.textContent='📞 '+t+' 전화 걸기'+(r.sureTel&&!r.sureTel.includes(t)?' ⚠':'');return a}));
  $('bank').value=many?'':r.bank;$('account').value=many?'':r.accounts[0]||'';
  $('amount').value=r.amount?r.amount.toLocaleString('ko-KR'):'';$('to').value='';
  const unsure=n=>r.sure&&!r.sure.includes(n);
  const warnText=n=>unsure(n)?'⚠ 읽을 때마다 숫자가 달라요. 원본과 한 자씩 맞춰보세요.':'';
  // 계좌가 여러 개면(통행료 안내문처럼 은행별 계좌) 자주 쓰던 은행을 맨 위로
  const usedBank={};for(const x of load()) usedBank[x.bank]=(usedBank[x.bank]||0)+1;
  const shown=many?r.list.slice().sort((a,b)=>(usedBank[b.bank]||0)-(usedBank[a.bank]||0)):[];
  $('cands').replaceChildren(...shown.map(a=>{
    const b=document.createElement('button');b.textContent=(a.bank||'은행?')+' '+a.number+(unsure(a.number)?' ⚠':'');
    b.onclick=()=>{$('bank').value=a.bank;$('account').value=a.number;changed();mark(a.number);$('note').textContent=warnText(a.number)};return b}));
  const miss=[!many&&!r.bank&&'은행',!r.accounts.length&&'계좌번호',!r.amount&&'금액'].filter(Boolean);
  const notes=[note,miss.length&&'못 찾은 칸이 있어요: '+miss.join('·')+'. 직접 입력해 주세요.',many&&'계좌가 '+r.accounts.length+'개예요. 내가 보낼 은행을 누르세요.',many&&r.accounts.some(unsure)&&'⚠ 표시는 번호가 불확실해요.',!many&&r.accounts[0]&&warnText(r.accounts[0]),r.unsureAmount&&'금액을 원본과 꼭 맞춰보세요.'].filter(Boolean);
  $('note').textContent=telOnly?(note||'누르기 전에 원본 번호와 맞춰보세요.'):notes.join(' ');
  changed();
}
function changed(){
  $('msg').textContent='';
  const acc=digits($('account').value),amt=+digits($('amount').value);
  $('bank').classList.toggle('warn',!$('bank').value);
  $('account').classList.toggle('warn',acc.length<10||acc.length>16);
  $('amount').classList.toggle('warn',!amt);
  const old=load().find(r=>digits(r.account)===acc&&r.amount===amt);
  $('dup').textContent=old?`⚠ 같은 계좌·금액을 ${old.date}에 준비한 적이 있어요. 두 번 보내지 않게 확인하세요.`:'';
  gate();
}
function gate(){
  const valid=!document.querySelector('#confirm .warn');
  $('send').disabled=$('copy').disabled=!valid;
  // 보내기·QR은 받을 사람이 금액을 정할 수도 있어서 은행과 계좌만 맞으면 된다
  $('share').disabled=$('qrBtn').disabled=!!document.querySelector('#bank.warn,#account.warn');
}
for(const id of ['bank','account','to']) $(id).addEventListener('input',changed);
$('amount').addEventListener('input',()=>{const d=digits($('amount').value);$('amount').value=d?(+d).toLocaleString('ko-KR'):'';changed()});
function record(){
  const item={date:new Date().toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),bank:$('bank').value,account:$('account').value,amount:+digits($('amount').value),to:$('to').value};
  const all=load();
  if(all[0]&&all[0].account===item.account&&all[0].amount===item.amount&&all[0].date===item.date) return;
  save([item,...all]);
}
async function copy(){try{await navigator.clipboard.writeText($('bank').value+' '+$('account').value);return true}catch{return false}}
$('copy').onclick=async()=>{const ok=await copy();if(ok) record();$('msg').textContent=ok?'복사했어요. 은행 앱에 붙여넣으세요.':'복사가 안 됐어요. 계좌번호를 길게 눌러 복사하세요.'};
function summary(){
  const amt=$('amount').value;
  return $('bank').value+' '+$('account').value+(amt?'\n'+amt+'원':'');
}
$('share').onclick=async()=>{
  if(navigator.share){
    try{await navigator.share({text:summary()})}catch(e){if(e.name!=='AbortError') $('msg').textContent='보내기가 안 됐어요. 복사해서 붙여넣으세요.'}
    return;
  }
  const ok=await copy();$('msg').textContent=ok?'복사했어요. 문자나 카톡에 붙여넣으세요.':'보내기를 지원하지 않는 폰이에요.';
};
$('qrBtn').onclick=()=>{
  // # 뒤의 내용은 서버로 전송되지 않는다
  const q=new URLSearchParams({bank:$('bank').value,account:$('account').value,amount:digits($('amount').value)});
  const code=qrcode(0,'M');code.addData(location.origin+location.pathname+'#'+q);code.make();
  $('qrimg').innerHTML=code.createSvgTag({cellSize:6,margin:24,scalable:true});
  $('qrtext').textContent=summary();$('qr').hidden=false;
};
$('qrclose').onclick=()=>{$('qr').hidden=true};
function fromLink(){
  const q=new URLSearchParams(location.hash.slice(1));
  const account=q.get('account')||'';
  if(!/^[\d-]{10,22}$/.test(account)) return;
  history.replaceState(null,'',location.pathname);
  const bank=q.get('bank'),amount=+digits(q.get('amount')||'');
  $('qr').hidden=true;
  fill({bank:[...$('bank').options].some(o=>o.value===bank)?bank:'',accounts:[account],list:[],tels:[],amount},false,'QR로 받은 계좌예요. 보내기 전에 받는 사람을 꼭 확인하세요.');
}
addEventListener('hashchange',fromLink);
$('send').onclick=()=>{
  record();copy();
  const q=new URLSearchParams({bank:$('bank').value,accountNo:digits($('account').value),amount:digits($('amount').value)});
  location.href='supertoss://send?'+q;
  setTimeout(()=>{if(!document.hidden) $('msg').textContent='토스가 안 열리면, 복사된 계좌를 은행 앱에 붙여넣으세요.'},1800);
};
function render(){
  const all=load();
  $('wipe').hidden=!all.length;
  $('list').replaceChildren(...(all.length?all:[null]).map((r,i)=>{
    const d=document.createElement('div');d.className='card';
    if(!r){d.textContent='아직 기록이 없어요.';return d}
    const t=document.createElement('div');t.style.whiteSpace='pre-line';
    t.textContent=`${r.amount.toLocaleString('ko-KR')}원 · ${r.to||r.bank}\n${r.bank} ${r.account}\n${r.date} 준비`;
    const x=document.createElement('button');x.textContent='삭제';x.style.background='#fff';
    x.onclick=()=>{const a=load();a.splice(i,1);save(a);render()};
    d.append(t,x);return d}));
}
$('wipe').onclick=()=>{if(confirm('기록을 모두 지울까요?')){save([]);render()}};
// 네모 틀이 있는 촬영 화면. 카메라를 못 열면 폰 기본 카메라를 쓴다
let stream=null,opening=false;
function closeCam(){if(stream) stream.getTracks().forEach(t=>t.stop());stream=null;$('camera').hidden=true}
$('shoot').onclick=async()=>{
  if(opening||stream) return;
  if(!navigator.mediaDevices?.getUserMedia) return $('cam').click();
  opening=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:3840},height:{ideal:2160}},audio:false});
    $('video').srcObject=stream;$('camera').hidden=false;
  }catch(e){console.warn(e);closeCam();$('cam').click()}
  opening=false;
};
$('camclose').onclick=closeCam;
document.addEventListener('visibilitychange',()=>{if(document.hidden) closeCam()});
function grab(){
  const v=$('video');
  const s=v.getBoundingClientRect(),f=$('frame').getBoundingClientRect();
  const k=Math.max(s.width/v.videoWidth,s.height/v.videoHeight);
  const ox=(s.width-v.videoWidth*k)/2,oy=(s.height-v.videoHeight*k)/2,pad=12;
  const x=Math.max(0,(f.left-s.left-ox-pad)/k),y=Math.max(0,(f.top-s.top-oy-pad)/k);
  const w=Math.min(v.videoWidth-x,(f.width+pad*2)/k),ht=Math.min(v.videoHeight-y,(f.height+pad*2)/k);
  const c=document.createElement('canvas');c.width=w;c.height=ht;
  c.getContext('2d').drawImage(v,x,y,w,ht,0,0,w,ht);
  return c;
}
$('snap').onclick=async()=>{
  const mine=stream;
  if(!mine||!$('video').videoWidth||$('snap').disabled) return;
  $('snap').disabled=true;$('guide').textContent='찍는 중… 움직이지 마세요';
  const shots=[];
  // 2장을 짧은 간격으로 찍는다 (가장 선명한 쪽을 먼저 읽는다)
  for(let i=0;i<2&&stream===mine;i++){
    if(i) await new Promise(r=>setTimeout(r,200));
    if(stream===mine) shots.push(await grab());
  }
  const done=stream===mine;
  $('snap').disabled=false;$('guide').textContent='계좌번호를 네모 안에 맞춰주세요';
  if(done){closeCam();scan(shots)}
};
$('pick').onclick=()=>$('album').click();
for(const id of ['cam','album']) $(id).onchange=e=>{const f=e.target.files[0];e.target.value='';scan(f)};
// 취소하면 읽던 도구를 멈추고, 다음 사진을 위해 새로 준비해 둔다
$('cancel').onclick=()=>{job++;show('home');dropPool();setTimeout(getPool,500)};
$('pasteBtn').onclick=()=>{show('paste');$('text').value='';$('pmsg').textContent='';setTimeout(()=>{try{$('text').focus()}catch{}},150)};
const imgOf=list=>[...(list||[])].map(x=>x.kind==='file'?x.getAsFile():x).find(f=>f&&/^image\//.test(f.type));
$('text').addEventListener('paste',e=>{const f=imgOf(e.clipboardData&&(e.clipboardData.files.length?e.clipboardData.files:e.clipboardData.items));if(f){e.preventDefault();scan(f)}});
$('pasteImg').onclick=async()=>{
  const m=$('pmsg');m.textContent='';
  try{
    const items=await navigator.clipboard.read();
    for(const it of items){const t=it.types.find(x=>/^image\//.test(x));if(t){scan(await it.getType(t));return}}
    m.textContent='복사된 사진이 없어요. 먼저 캡처한 뒤 다시 눌러 주세요.';
  }catch(e){m.textContent='사진을 못 가져왔어요. 위 칸을 길게 눌러 붙여넣거나, 홈에서 앨범에서 고르기를 눌러 주세요.'}
};
$('parse').onclick=()=>fill(parseText($('text').value),false);
for(const b of document.querySelectorAll('nav button')) b.onclick=()=>show(b.dataset.go);
let prompt_;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt_=e;$('install').hidden=false});
$('install').onclick=()=>{prompt_.prompt();$('install').hidden=true};
fromLink();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
// 사진을 찍기 전에 읽기 도구를 미리 준비해 둔다 (데이터 절약 모드면 사진을 고를 때 준비)
if(!(navigator.connection&&navigator.connection.saveData)) setTimeout(()=>getPool().catch(()=>{}),1200);
