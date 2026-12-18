const BANKS=[['국민',/국민|KB(?!증권)/i],['신한',/신한/],['우리',/우리(은행)?\d|우리은행/],['하나',/하나은행|KEB|하나\d/i],['농협',/농협|NH(?!투자)/i],['기업',/기업은행|IBK|기업\d/i],['카카오뱅크',/카카오뱅크|카뱅/],['토스뱅크',/토스뱅크/],['케이뱅크',/케이뱅크|K뱅크/i],['새마을',/새마을|MG/],['신협',/신협/],['우체국',/우체국/],['수협',/수협/],['SC제일',/제일은행|SC/],['씨티',/씨티/],['산업',/산업은행|KDB/i],['부산',/부산은행|부산\d/],['대구',/대구은행|iM뱅크|대구\d/i],['광주',/광주은행|광주\d/],['전북',/전북은행|전북\d/],['경남',/경남은행|경남\d/],['제주',/제주은행/],['산림조합',/산림조합/]];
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
  if(accounts.some(a=>a.bank)) accounts.splice(0,accounts.length,...accounts.filter(a=>a.bank||a.number.includes('-')));
  else accounts.sort((a,b)=>b.score-a.score);
  const money=[];
  lines.forEach(line=>{
    const s=line.replace(/\d+(?:\s?-\s?\d+)+/g,' ').replace(/(?<!\d)\s+|\s+(?!\d)/g,'').replace(/(\d)[.](?=\d{3})/g,'$1,');
    const key=/납부(하실)?금액|청구금액|합계|총액|총금액|입금액|금액|통행료|요금/.test(s);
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
let worker,job=0,url='',shot=null,spots=[],step='';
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

async function prepare(file,zoom=1,tone='grayscale(1) contrast(1.25)'){
  const img=await createImageBitmap(file);
  const k=Math.min(3,Math.max(1,1600/img.width),2400/Math.max(img.width,img.height));
  const c=document.createElement('canvas');c.width=img.width*k*zoom;c.height=img.height*k*zoom;
  const g=c.getContext('2d');g.filter=tone;g.drawImage(img,0,0,c.width,c.height);
  const o=document.createElement('canvas');o.width=c.width;o.height=c.height;o.getContext('2d').drawImage(img,0,0,o.width,o.height);c.original=o;
  return c;
}
async function getWorker(){
  if(worker) return worker;
  const base=new URL('vendor/',location.href).href;
  worker=await Tesseract.createWorker(['kor','eng'],1,{workerPath:base+'worker.min.js',corePath:base+'core',langPath:base+'lang',
    logger:m=>{if(m.status==='recognizing text'){$('bar').value=m.progress;$('status').textContent='글자를 읽고 있어요 ('+step+') '+Math.round(m.progress*100)+'%'}}});
  return worker;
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
function merge(...reads){
  const groups=[];
  reads.forEach((r,read)=>{for(const y of r.list){
    const d=y.number.replace(/\D/g,'');
    const g=groups.find(g=>!g.some(x=>x.read===read)&&g.some(x=>distance(x.d,d)<=3));
    if(g) g.push({...y,d,read});else groups.push([{...y,d,read}]);
  }});
  const sure=[];
  const list=groups.map(g=>{
    const number=most(g.map(x=>x.number)),banks=g.map(x=>x.bank).filter(Boolean);
    if(g.length===reads.length&&g.every(x=>x.d===g[0].d)) sure.push(number);
    return {number,bank:banks.length?most(banks):'',score:Math.max(...g.map(x=>x.score))};
  });
  const tels=[...new Set(reads.flatMap(r=>r.tels))],sureTel=tels.filter(t=>reads.every(r=>r.tels.includes(t)));
  // 전화번호를 잘못 읽어 계좌로 잡힌 것은 뺀다
  for(let i=list.length-1;i>=0;i--){const d=list[i].number.replace(/\D/g,'');if(!list[i].bank&&tels.some(t=>d.endsWith(t.replace(/\D/g,'').slice(1)))) list.splice(i,1)}
  const amounts=reads.map(r=>r.amount).filter(Boolean),amount=amounts.length?most(amounts):null;
  return {tels,sureTel,bank:list.length?list[0].bank:reads.map(r=>r.bank).find(Boolean)||'',list,accounts:list.map(x=>x.number),sure,amount,
    unsureAmount:reads.some(r=>r.unsureAmount)||new Set(amounts).size>1||(!!amount&&amounts.length<2)};
}
async function scan(files){
  files=[].concat(files).filter(Boolean);
  if(!files.length) return;
  const mine=++job;shot=null;spots=[];show('scan');$('bar').value=0;$('status').textContent='준비하고 있어요. 처음에는 조금 걸립니다.';
  if(url) URL.revokeObjectURL(url);url=URL.createObjectURL(files[0]);
  try{
    const canvases=[];
    for(const [i,f] of files.entries()) canvases.push(await (i===2?prepare(f,1.3,'grayscale(1) contrast(1.6)'):prepare(f)));
    const first=shot=canvases[0].original;
    const w=await getWorker();
    // 카메라는 서로 다른 사진 3장, 앨범 사진은 한 장을 두 가지 방법으로 읽는다
    const passes=files.length>1?canvases.map((c,i)=>[c,i===1?'6':'3']):[[canvases[0],'3'],[canvases[0],'6']];
    const data=[];
    for(const [i,[c,mode]] of passes.entries()){
      if(mine!==job) return;
      step=`${i+1}/${passes.length}`;
      await w.setParameters({tessedit_pageseg_mode:mode});
      data.push((await w.recognize(c)).data);
    }
    const r=merge(...data.map(d=>parseText(d.text)));
    if(mine===job){shot=first;spots=r.accounts.map(n=>({number:n,box:data.map(d=>locate(d.lines,n)).find(Boolean)})).filter(s=>s.box);fill(r,true)}
  }catch(e){
    console.error(e);
    if(mine===job) fill(parseText(''),true,'사진을 읽지 못했어요. 다시 찍거나 직접 입력하세요.');
  }
}
function fill(r,photo,note){
  show('confirm');
  $('preview').hidden=!photo;if(photo){$('preview').src=url;mark(r.accounts.length===1?r.accounts[0]:'')}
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
  $('cands').replaceChildren(...(many?r.list:[]).map(a=>{
    const b=document.createElement('button');b.textContent=(a.bank||'은행?')+' '+a.number+(unsure(a.number)?' ⚠':'');
    b.onclick=()=>{$('bank').value=a.bank;$('account').value=a.number;changed();mark(a.number);$('note').textContent=warnText(a.number)};return b}));
  const miss=[!r.bank&&'은행',!r.accounts.length&&'계좌번호',!r.amount&&'금액'].filter(Boolean);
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
  return new Promise(done=>c.toBlob(done,'image/jpeg',.95));
}
$('snap').onclick=async()=>{
  const mine=stream;
  if(!mine||!$('video').videoWidth||$('snap').disabled) return;
  $('snap').disabled=true;$('guide').textContent='찍는 중… 움직이지 마세요';
  const shots=[];
  for(let i=0;i<3&&stream===mine;i++){
    if(i) await new Promise(r=>setTimeout(r,350));
    if(stream===mine) shots.push(await grab());
  }
  const done=stream===mine;
  $('snap').disabled=false;$('guide').textContent='계좌번호를 네모 안에 맞춰주세요';
  if(done){closeCam();scan(shots)}
};
$('pick').onclick=()=>$('album').click();
for(const id of ['cam','album']) $(id).onchange=e=>{const f=e.target.files[0];e.target.value='';scan(f)};
$('cancel').onclick=async()=>{job++;show('home');if(worker){const w=worker;worker=null;await w.terminate()}};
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
