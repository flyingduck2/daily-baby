'use strict';
/* ===================== 기본 유틸 ===================== */
const KEY='seungwoo-baby-v1', DAY=864e5, H=36e5;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const f1=x=>x==null||isNaN(x)?'-':String(Math.round(x*10)/10);
const f0=x=>x==null||isNaN(x)?'-':String(Math.round(x));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const TAB_IDS=['home','cal','analysis','guide','settings'];
function defaults(){return{profile:{name:'',birth:'',gender:'M'},records:[],vax:{},ms:{},tab:'home',sub:'sum',prev:'home',gm:'w',theme:'light'}}
function load(){
  try{
    const j=JSON.parse(localStorage.getItem(KEY)),s=j?Object.assign(defaults(),j):defaults();
    // 예전 버전의 탭 이름 정리: 기록 → 분석, 성장 → 분석의 성장
    if(s.tab==='growth'){s.tab='analysis';s.sub='growth'}
    if(s.tab==='appl')s.tab='home';
    if(!TAB_IDS.includes(s.tab))s.tab='analysis';
    return s;
  }catch(e){return defaults()}
}
let S=load();
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}if(window.Sync)Sync.touch()}
/* 화면 색: 기본은 폰 설정과 상관없이 밝은 크림 파스텔. 설정에서 어둡게/폰 설정 따르기 선택 */
const DARKMQ=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):null;
function applyTheme(){
  let t=S.theme||'light';if(t==='auto')t=DARKMQ&&DARKMQ.matches?'dark':'light';
  document.documentElement.dataset.theme=t;
  const m=document.getElementById('themeColor');if(m)m.content=t==='dark'?'#2A2536':'#FFF8F0';
}
if(DARKMQ&&DARKMQ.addEventListener)DARKMQ.addEventListener('change',()=>{if(S.theme==='auto')applyTheme()});
/* 태어난 날을 1일로 세는 국내 관례(달력의 '기념일 일수 기준' 설정을 따라요) */
const dayNo=a=>a.totalDays+((S.cal&&S.cal.settings&&S.cal.settings.dayBase===0)?0:1);
const startOfDay=ms=>{const d=new Date(ms);d.setHours(0,0,0,0);return d.getTime()};
const dkey=ms=>{const d=new Date(ms);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const tstr=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes())};
const mdstr=ms=>{const d=new Date(ms);return (d.getMonth()+1)+'/'+d.getDate()};
const birthMs=()=>{const [y,m,d]=S.profile.birth.split('-').map(Number);return new Date(y,m-1,d).getTime()};
function addMonths(d,m){const x=new Date(d.getFullYear(),d.getMonth()+m,d.getDate());if(x.getDate()!==d.getDate())x.setDate(0);return x}
function ageInfo(now=Date.now()){
  const b=new Date(birthMs()),n=new Date(now);
  let months=(n.getFullYear()-b.getFullYear())*12+n.getMonth()-b.getMonth();
  let anchor=addMonths(b,months);if(anchor>n){months--;anchor=addMonths(b,months)}
  const days=Math.floor((startOfDay(now)-startOfDay(anchor.getTime()))/DAY);
  const totalDays=Math.floor((startOfDay(now)-birthMs())/DAY);
  return{months,days,totalDays,weeks:Math.floor(totalDays/7),wdays:totalDays%7};
}
const ageMonthsAt=ms=>Math.max(0,(ms-birthMs())/DAY/30.4375);
const agoShort=ms=>{const m=Math.round((Date.now()-ms)/6e4);return m<60?Math.max(m,1)+'분 전':m<2880?Math.floor(m/60)+'시간 전':Math.floor(m/1440)+'일 전'};
const ago=ms=>{const m=Math.round((Date.now()-ms)/6e4);if(m<1)return'방금';if(m<60)return m+'분 전';const h=Math.floor(m/60);return h<48?h+'시간 '+(m%60?m%60+'분 ':'')+'전':Math.floor(h/24)+'일 전'};
const jong=w=>{const c=String(w).charCodeAt(String(w).length-1)-0xAC00;return c>=0&&c<11172&&c%28!==0};
const topic=w=>w+(jong(w)?'은':'는');
const subj=w=>w+(jong(w)?'이':'가');
const babyName=()=>S.profile.name||'우리 아기';

/* 예전 '기록' 탭의 예방접종 체크표(S.vax)를 달력의 완료 체크(S.cal.done)로 한 번만 옮겨요.
   1:1로 대응되는 접종만 옮기고, DTaP·IPV·Hib는 세 가지가 모두 체크된 차수만 달력에서 고른 방식(6가/4·5가)으로 옮겨요. */
function migrateVax(){
  if(S.vaxMig)return;S.vaxMig=1;
  const v=S.vax||{};if(!Object.keys(v).some(k=>v[k]))return;
  S.cal=S.cal||{};S.cal.done=S.cal.done||{};
  const done=id=>{if(!S.cal.done['vax:'+id])S.cal.done['vax:'+id]={date:'',place:'',memo:''}};
  const one={bcg:'bcg',hbv1:'hepb1',hbv2:'hepb2',hbv3:'hepb3',pcv1:'pcv1',pcv2:'pcv2',pcv3:'pcv3',rota1:'rota1',rota2:'rota2',rota3:'rota3',flu:'flu',mmr:'mmr1',var:'var1',hepa:'hepa1'};
  for(const k in one)if(v[k])done(one[k]);
  const hex=(S.cal.settings&&S.cal.settings.vaxType)!=='sep';
  for(const n of [1,2,3])if(v['dtap'+n]&&v['ipv'+n]&&v['hib'+n])done((hex?'hex':'sep')+n);
}
migrateVax();save();
const STAGES=[
 {m:0,label:'신생아기 (0~1개월)',feeds:[8,12],ml:[400,750],per:'60~120ml',sleep:[14,17],awake:'45~60분',wet:6,nap:null,
  tips:['4시간 넘게 자면 깨워서라도 수유하세요(출생 체중을 회복할 때까지).','깨어 있을 때 짧게 엎드려 놀기(터미타임)를 하루 몇 번 시작하세요.','모유수유아는 비타민D 하루 400IU 보충이 권장됩니다.','재울 때는 반드시 등을 대고 눕히고, 침대에는 이불·인형을 두지 않습니다.']},
 {m:1,label:'1개월',feeds:[6,10],ml:[600,900],per:'90~150ml',sleep:[14,17],awake:'60분 안팎',wet:6,nap:null,
  tips:['수유 간격이 3~4시간으로 자리잡는 시기예요. 아기 신호(입 오물거림, 손 빨기)에 맞춰 주세요.','터미타임을 하루 여러 번, 한 번에 몇 분씩 늘려가세요.','생후 1개월 B형간염 2차 접종 시기를 확인하세요.','울음 달래기: 포대기·백색소음·안아 흔들기. 흔들어 달래기는 절대 금지(영아 흔들림 증후군).']},
 {m:2,label:'2개월',feeds:[5,8],ml:[700,1000],per:'120~180ml',sleep:[14,17],awake:'60~90분',wet:6,nap:null,
  tips:['2개월 국가예방접종(DTaP·IPV·Hib·폐렴구균·로타) 시기예요.','낮에는 밝고 활동적으로, 밤에는 어둡고 조용하게 해서 낮·밤 구분을 돕습니다.','눈 맞추고 말 걸어주기, 소리 나는 쪽으로 고개 돌리는 반응 관찰하기.','터미타임은 하루 합계 15~30분을 목표로 나눠서 하세요.']},
 {m:3,label:'3개월',feeds:[5,7],ml:[700,1000],per:'120~210ml',sleep:[12,17],awake:'75~120분',wet:6,nap:null,
  tips:['목 가누기가 안정되는 시기예요. 엎드려서 팔로 상체를 들어 올리는지 봐주세요.','밤 수면이 조금씩 길어지는 경우가 많지만 개인차가 큽니다.','생후 3개월 미만의 38.0℃ 이상 열은 응급입니다(지금 시기가 지나면 소아과 상담 기준이 달라져요).','이유식·물·주스는 아직 시작하지 않습니다.']},
 {m:4,label:'4~5개월',feeds:[4,6],ml:[700,960],per:'150~240ml',sleep:[12,16],awake:'1.5~2.5시간',wet:6,nap:{n:[2,4],h:[3,4.5],wh:[2,5.5]},
  tips:['영유아 건강검진 2차(생후 4~6개월)를 받으세요.','뒤집기 연습, 손에 장난감 쥐여주기를 해보세요.','이유식은 만 6개월경 시작이 권장되며, 4개월 이전에는 시작하지 않습니다.','잠잘 때 수면 루틴(목욕→수유→자장가)을 만들어 보세요.']},
 {m:6,label:'6~8개월',feeds:[3,5],ml:[500,900],per:'180~240ml',sleep:[12,16],awake:'2~3시간',wet:5,nap:{n:[2,3],h:[2,3.5],wh:[1.5,4.5]},solids:[1,3],
  tips:['이유식을 시작하고 하루 1~3회로 늘려가며, 새 재료는 3~5일 간격으로 한 가지씩 시도하세요.','철분이 풍부한 식품(소고기 등)을 일찍 포함하세요.','6개월 이후 인플루엔자 접종을 시작할 수 있어요(첫 해 2회).','앉기 연습, 손으로 집기, 컵 사용 소개.']},
 {m:9,label:'9~11개월',feeds:[3,4],ml:[500,800],per:'180~240ml',sleep:[12,16],awake:'2.5~4시간',wet:5,nap:{n:[2,3],h:[2,3],wh:[1.5,4]},solids:[2,3],
  tips:['이유식 3회 + 필요 시 간식, 손으로 집어 먹기(핑거푸드)를 허용하세요.','영유아 건강검진 3차(생후 9~12개월) 시기예요. 이 차수부터 발달평가(K-DST)가 함께 진행돼요.','낯가림·분리불안이 생길 수 있어요. 자연스러운 발달입니다.','집 안 안전점검(콘센트, 모서리, 작은 물건).']},
 {m:12,label:'12개월 이후',feeds:[2,4],ml:[350,600],per:'-',sleep:[11,14],awake:'3~4시간',wet:4,nap:{n:[1,2],h:[1.5,2.5],wh:[0.5,3.5]},solids:[3,5],
  tips:['MMR·수두·일본뇌염·A형간염 등 12개월 접종을 확인하세요.','생우유는 12개월 이후부터, 하루 500ml 안팎이 일반적입니다.','젖병을 줄이고 컵 사용을 늘려가세요.']}
];
const stageFor=m=>{let s=STAGES[0];for(const x of STAGES)if(m>=x.m)s=x;return s};
/* ===================== 성장 기준 (WHO 성장표준 기반 근사값, 0~12개월) ===================== */
const NORM={
 M:{w:{p3:[2.5,3.4,4.3,5.0,5.6,6.0,6.4,6.7,6.9,7.1,7.4,7.6,7.7],p50:[3.3,4.5,5.6,6.4,7.0,7.5,7.9,8.3,8.6,8.9,9.2,9.4,9.6],p97:[4.3,5.8,7.1,8.0,8.7,9.3,9.8,10.3,10.7,11.0,11.4,11.7,12.0]},
    h:{p3:[46.3,51.1,54.7,57.6,60.0,61.9,63.6,65.1,66.5,67.7,69.0,70.2,71.3],p50:[49.9,54.7,58.4,61.4,63.9,65.9,67.6,69.2,70.6,72.0,73.3,74.5,75.7],p97:[53.4,58.4,62.2,65.3,67.8,69.9,71.6,73.2,74.7,76.2,77.6,78.9,80.2]},
    hc:{p3:[32.1,35.1,36.9,38.3,39.4,40.3,41.0,41.7,42.2,42.6,43.0,43.4,43.6],p50:[34.5,37.3,39.1,40.5,41.6,42.6,43.3,44.0,44.5,45.0,45.4,45.8,46.1],p97:[36.9,39.5,41.3,42.7,43.9,44.8,45.6,46.2,46.7,47.2,47.6,48.0,48.3]}},
 F:{w:{p3:[2.4,3.2,3.9,4.5,5.0,5.4,5.7,6.0,6.3,6.5,6.7,6.9,7.0],p50:[3.2,4.2,5.1,5.8,6.4,6.9,7.3,7.6,7.9,8.2,8.5,8.7,8.9],p97:[4.2,5.5,6.6,7.5,8.2,8.8,9.3,9.8,10.2,10.5,10.9,11.2,11.5]},
    h:{p3:[45.6,49.8,53.0,55.6,57.8,59.6,61.2,62.7,64.0,65.3,66.5,67.7,68.9],p50:[49.1,53.7,57.1,59.8,62.1,64.0,65.7,67.3,68.7,70.1,71.5,72.8,74.0],p97:[52.7,57.6,61.1,64.0,66.4,68.5,70.3,71.9,73.5,75.0,76.4,77.8,79.2]},
    hc:{p3:[31.5,34.2,35.8,37.1,38.1,38.9,39.6,40.2,40.7,41.2,41.5,41.9,42.2],p50:[33.9,36.5,38.3,39.5,40.6,41.5,42.2,42.8,43.4,43.8,44.2,44.6,44.9],p97:[36.2,38.9,40.7,42.0,43.1,44.0,44.8,45.4,45.9,46.4,46.8,47.2,47.5]}}
};
const GM={w:{name:'체중',unit:'kg'},h:{name:'키(신장)',unit:'cm'},hc:{name:'머리둘레',unit:'cm'}};
function interp(arr,m){m=Math.min(12,Math.max(0,m));const i=Math.floor(m),j=Math.min(12,i+1);return arr[i]+(arr[j]-arr[i])*(m-i)}
const gset=k=>NORM[S.profile.gender==='F'?'F':'M'][k];
function erf(x){const s=x<0?-1:1;x=Math.abs(x);const t=1/(1+.3275911*x);const poly=((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592;return s*(1-poly*t*Math.exp(-x*x))}
const cdf=z=>.5*(1+erf(z/Math.SQRT2));
function pctile(k,m,v){
  const n=gset(k),p3=interp(n.p3,m),p50=interp(n.p50,m),p97=interp(n.p97,m);
  const sd=v>=p50?(p97-p50)/1.88:(p50-p3)/1.88;
  return Math.max(0.1,Math.min(99.9,cdf((v-p50)/sd)*100));
}

const MS=[
 {m:2,items:['사람을 보고 미소 짓는다','말을 걸거나 안아주면 진정된다','얼굴을 쳐다본다','울음 말고 다른 소리(쿠잉)를 낸다','엎드렸을 때 잠깐 머리를 든다','두 팔다리를 모두 움직인다','손을 잠깐 폈다 쥔다']},
 {m:4,items:['먼저 웃어서 관심을 끌려고 한다','소리 내어 웃는다','부모 목소리 쪽으로 고개를 돌린다','안아줄 때 머리를 흔들림 없이 가눈다','손을 입으로 가져간다','엎드려서 팔꿈치로 상체를 든다','손에 쥐여준 장난감을 잡는다']},
 {m:6,items:['익숙한 사람을 알아본다','소리를 주고받듯 번갈아 낸다','엎드린 자세에서 뒤집는다(앞→뒤)','앉을 때 손으로 짚어 지탱한다','장난감을 향해 손을 뻗어 잡는다','입에 물건을 넣어본다']},
 {m:9,items:['낯선 사람을 낯가린다','"맘마마마, 바바바바" 같은 옹알이를 한다','소리·몸짓을 따라 한다','혼자 앉는다','물건을 한 손에서 다른 손으로 옮긴다','손가락으로 음식을 집으려 한다']},
 {m:12,items:['"안녕" 하고 손을 흔든다','"엄마/아빠"를 부른다','"안돼"를 알아듣는다','잡고 일어서거나 가구를 잡고 걷는다','엄지·검지로 작은 물건을 집는다','숨긴 물건을 찾는다']}
];
const REDFLAGS=[
 '<b>생후 3개월 미만</b>에서 직장체온 <b>38.0℃ 이상</b> → 즉시 진료(응급실 포함)',
 '6~8시간 이상 소변 기저귀가 없거나, 하루 소변 기저귀가 4개 미만',
 '계속 수유를 거부하거나, 깨우기 힘들 만큼 처지고 축 늘어짐',
 '초록색(담즙) 구토, 분수처럼 뿜는 구토, 혈변·검은 변',
 '숨 쉴 때 갈비뼈 사이가 푹 들어가거나, 숨이 매우 빠름, 입술·얼굴이 파래짐',
 '황달이 배·다리까지 번지거나 생후 2주가 지나도 계속됨',
 '경련, 심하게 달래지지 않는 지속적인 울음'
];

/* ===================== 집계 ===================== */
const ovl=(x,a,b)=>Math.max(0,Math.min(x.end,b)-Math.max(x.ts,a));
// 낮잠/밤잠: 베이비타임 내보내기는 종류(nk)를 알려줘요. 없으면 잠의 가운데 시각이 7~19시면 낮잠으로 봐요.
const isNap=x=>{if(x.nk)return x.nk==='d';const m=new Date((x.ts+x.end)/2),h=m.getHours()+m.getMinutes()/60;return h>=7&&h<19};
function dayStats(ds){
  const de=ds+DAY,r={feeds:0,ml:0,breastMin:0,breastFeeds:0,formulaFeeds:0,solids:0,wet:0,poo:0,sleep:0,night:0,nap:0,naps:0,longest:0,has:false,last:0};
  for(const x of S.records){
    if(x.ts>=ds&&x.ts<de)r.last=Math.max(r.last,x.ts);
    if(x.t==='feed'&&x.ts>=ds&&x.ts<de){r.has=true;
      if(x.sub==='solid')r.solids++;
      else{r.feeds++;if(x.sub==='breast'){r.breastMin+=x.min||0;r.breastFeeds++}else{r.ml+=x.ml||0;r.formulaFeeds++}}}
    else if(x.t==='diaper'&&x.ts>=ds&&x.ts<de){r.has=true;if(x.sub!=='poo')r.wet++;if(x.sub!=='pee')r.poo++}
    else if(x.t==='sleep'&&x.end>ds&&x.ts<de){r.has=true;
      const o=ovl(x,ds,de)/H;r.sleep+=o;
      if(isNap(x)){r.nap+=o;if(x.ts>=ds)r.naps++}else r.night+=o;
      if(x.ts>=ds)r.longest=Math.max(r.longest,Math.min(x.end-x.ts,24*H)/H)}
  }
  return r;
}
const ZERO_OK=new Set(['poo','naps','nap','solids']); // 0이어도 '그날 0번'으로 평균에 넣는 항목
function windowStats(n,offset=0){
  const end=startOfDay(Date.now())-offset*DAY,days=[];
  for(let i=n;i>=1;i--){const ds=end-i*DAY;days.push(Object.assign({ds},dayStats(ds)))}
  // 저녁 8시 이전에 기록이 끝난 날(스크린샷이 잘렸거나 기록 중단)은 미완성으로 보고 평균에서 제외
  const withData=days.filter(d=>d.has),comp=withData.filter(d=>d.last>=d.ds+20*H);
  let used=comp.length?comp:withData,partial=false;const excl=withData.length-used.length;
  if(!used.length&&!offset){const ds=startOfDay(Date.now());const t=Object.assign({ds},dayStats(ds));if(t.has){used=[t];partial=true}}
  const avg=k=>{const a=ZERO_OK.has(k)?used:used.filter(d=>d[k]>0);return a.length?a.reduce((s,d)=>s+d[k],0)/a.length:null};
  return{days,used,avg,partial,excl};
}
function hourPattern(n){
  const w=windowStats(n),arr=new Array(24).fill(0);if(!w.used.length)return null;
  for(const d of w.used)for(const x of S.records){if(x.t!=='sleep')continue;
    for(let h=0;h<24;h++){arr[h]+=ovl(x,d.ds+h*H,d.ds+(h+1)*H)/H}}
  return arr.map(v=>v/w.used.length);
}
function feedInterval(n){
  const from=startOfDay(Date.now())-n*DAY;
  const t=S.records.filter(x=>x.t==='feed'&&x.sub!=='solid'&&x.ts>=from).map(x=>x.ts).sort((a,b)=>a-b);
  const g=[];for(let i=1;i<t.length;i++){const d=(t[i]-t[i-1])/H;if(d<12)g.push(d)}
  return g.length>=4?g.reduce((a,b)=>a+b,0)/g.length:null;
}

/* ===================== 리포트 엔진 =====================
   부모가 궁금한 것(잘 먹나·잘 자나·잘 싸나·잘 크나)마다 판정과 권고를 만들고,
   지난주와 비교해 달라진 점과 지금 챙길 일을 만든다. */
const STL={good:'좋아요',fine:'괜찮아요',watch:'살펴보기',consult:'상담 권장',none:'기록 없음'};
const schip=s=>`<span class="chip st-${s}">${STL[s]}</span>`;
const hm=m=>m==null?'-':pad(Math.floor(m/60)%24)+':'+pad(Math.round(m%60)%60);
function bedtimes(w){ // 18시 이후 시작해 90분 이상 이어진 첫 잠 = 밤잠 시작(분 단위)
  const a=[];
  for(const d of w.used){let best=null;
    for(const x of S.records)if(x.t==='sleep'&&x.ts>=d.ds+18*H&&x.ts<d.ds+DAY&&x.end-x.ts>=90*6e4&&(best==null||x.ts<best))best=x.ts;
    if(best)a.push((best-d.ds)/6e4)}
  return a;
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const bedtime=w=>{const a=bedtimes(w);return a.length>=3?mean(a):null};
const bedSd=w=>{const a=bedtimes(w);if(a.length<4)return null;const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))};
const perFeed=x=>{const m=x.avg('ml'),f=x.avg('formulaFeeds');return m&&f?m/f:null};
const inR=(v,[lo,hi])=>v>=lo&&v<=hi;

function buildReport(){
  const a=ageInfo(),g=stageFor(a.months);
  const weeks=[3,2,1,0].map(i=>windowStats(7,7*i)),w=weeks[3],p=weeks[2];
  const trend=k=>weeks.map(x=>x.used.length>=3?x.avg(k):null);
  const dots=k=>w.used.map(d=>d[k]).filter(v=>v>0);
  const sig=[];

  // 1) 먹기
  {const fc=w.avg('feeds'),ml=w.avg('ml'),ff=w.avg('formulaFeeds'),bf=w.avg('breastFeeds'),bm=w.avg('breastMin'),iv=feedInterval(7),so=w.avg('solids'),pf=perFeed(w);
   const s={key:'feed',title:'먹기',verb:'잘 먹고',cls:'c-feed',recs:[]};
   const pr=(g.per.match(/(\d+)~(\d+)/)||[]).slice(1).map(Number);
   if(fc==null)Object.assign(s,{status:'none',line:'최근 7일 수유 기록이 없어요.'});
   else if(ml!=null&&!bf){const [lo,hi]=g.ml;
     Object.assign(s,{status:ml<lo||ml>hi?'watch':'good',value:f0(ml),unit:'ml/일',avg:ml,prev:p.avg('ml'),fmt:f0,
       axis:[0,Math.max(1200,...dots('ml'))],band:[lo,hi],bandText:`진한 띠: 이 시기 보통 ${lo}~${hi}ml`,dots:dots('ml'),trend:trend('ml'),
       line:ml<lo?`하루 ${f0(ml)}ml로 이 시기 보통(${lo}~${hi}ml)보다 적어요. 소변 기저귀가 충분하고 체중이 잘 늘면 괜찮아요.`
           :ml>hi?`하루 ${f0(ml)}ml로 보통(${lo}~${hi}ml)보다 많아요.`
           :`하루 ${f0(ml)}ml로 이 시기 보통 범위 안이에요.`});
     if(ml<lo)s.recs.push('수유 간격이 4시간 넘게 벌어지지 않는지 보고, 소변 기저귀가 하루 '+g.wet+'개 이상인지, 체중이 잘 느는지 함께 확인하세요.');
     if(ml>hi)s.recs.push('자주 토하거나 체중이 너무 빨리 늘면 1회량을 조금 줄여 보세요. 하루 960ml를 넘기지 않는 것이 일반적인 권고예요(AAP).');
   }else{const [lo,hi]=g.feeds;
     Object.assign(s,{status:fc<lo?'watch':'good',value:f1(fc),unit:'회/일',avg:fc,prev:p.avg('feeds'),fmt:f1,
       axis:[0,Math.max(14,Math.ceil(Math.max(...dots('feeds'))+1))],band:[lo,hi],bandText:`진한 띠: 이 시기 보통 ${lo}~${hi}회`,dots:dots('feeds'),trend:trend('feeds'),
       line:(bf&&ml?'분유와 모유를 함께 먹고 있어요. 직수는 양을 잴 수 없어서 횟수와 소변 기저귀 수로 충분히 먹는지 봐요. ':'')+
         (fc<lo?`하루 ${f1(fc)}번은 보통(${lo}~${hi}번)보다 적어요.`
         :fc>hi?`하루 ${f1(fc)}번은 보통(${lo}~${hi}번)보다 자주 먹는 편이에요. 혼합수유나 성장급등기에 흔한 모습이에요.`
         :`하루 ${f1(fc)}번은 이 시기 보통 범위 안이에요.`)});
     if(fc<lo)s.recs.push('수유 간격이 4시간 넘게 벌어지지 않게 해 보세요. 소변 기저귀 수와 체중 증가를 같이 확인하세요.');
   }
   if(fc!=null){
     if(pf&&pr.length===2){
       if(pf<pr[0])s.recs.push(`분유 1회량이 평균 ${f0(pf)}ml로 이 시기 보통(${g.per})보다 적어요. 횟수가 충분하고 소변 기저귀가 넉넉하면 괜찮아요.`);
       else if(pf>pr[1])s.recs.push(`분유 1회량이 평균 ${f0(pf)}ml로 이 시기 보통(${g.per})보다 많아요. 토하거나 배가 빵빵해 보이면 조금 줄여 보세요.`);
     }
     if(iv&&a.months<=1&&iv>4)s.recs.push('신생아는 4시간 넘게 자면 깨워서라도 수유하라고 권해요(출생 체중을 회복할 때까지). 수유 간격이 평균 '+f1(iv)+'시간이에요.');
     if(g.solids&&so!=null&&so<g.solids[0])s.recs.push(`이유식이 하루 ${f1(so)}번이에요. 이 시기엔 보통 ${g.solids[0]}~${g.solids[1]}번이니 조금씩 늘려 보세요.`);
     else if(g.solids&&so==null)s.recs.push(`이 시기엔 이유식을 하루 ${g.solids[0]}~${g.solids[1]}번 먹는 경우가 많아요. 아직 기록이 없네요.`);
   }
   s.metrics=[
     {l:'하루 수유',v:f1(fc),u:'번'},
     ml!=null?{l:'하루 분유',v:f0(ml),u:'ml'}:{l:'하루 직수',v:f0(bm),u:'분'},
     pf?{l:'분유 1회',v:f0(pf),u:'ml'}:iv?{l:'수유 간격',v:f1(iv),u:'시간'}:{l:'이유식',v:f1(so),u:'번'}];
   s.sub=[bf&&ml?`직수 ${f1(bf)}번 ${f0(bm)}분`:null,iv&&pf?`평균 ${f1(iv)}시간 간격`:null,so!=null&&a.months>=4?`이유식 ${f1(so)}번`:null].filter(Boolean);
   s.ref=`이 시기(${g.label}) 보통: 하루 ${g.feeds[0]}~${g.feeds[1]}번, 분유 ${g.ml[0]}~${g.ml[1]}ml, 1회 ${g.per}${g.solids?`, 이유식 ${g.solids[0]}~${g.solids[1]}번`:''}`;
   sig.push(s)}

  // 2) 잠 (총 수면 + 낮잠 + 밤잠)
  {const sl=w.avg('sleep'),s={key:'sleep',title:'잠',verb:'잘 자고',cls:'c-sleep',recs:[]};
   if(sl==null)Object.assign(s,{status:'none',line:'최근 7일 수면 기록이 없어요.'});
   else{const rec=g.sleep,wide=a.months<4?[11,19]:a.months<12?[10,18]:[9,16];
     const st=inR(sl,rec)?'good':inR(sl,wide)?'fine':'watch';
     Object.assign(s,{status:st,value:f1(sl),unit:'시간/일',avg:sl,prev:p.avg('sleep'),fmt:f1,axis:[6,22],band:rec,wide,
       bandText:`진한 띠: 권장 ${rec[0]}~${rec[1]}시간. 연한 띠: 정상으로 보는 범위 ${wide[0]}~${wide[1]}시간`,dots:dots('sleep'),trend:trend('sleep'),
       line:st==='good'?`하루 ${f1(sl)}시간 자요. 이 시기 권장 범위 안이에요.`
           :st==='fine'?`하루 ${f1(sl)}시간 자요. 권장(${rec[0]}~${rec[1]}시간)보다 조금 ${sl<rec[0]?'적지만':'많지만'} 정상으로 보는 범위 안이라 괜찮아요.`
           :`하루 ${f1(sl)}시간으로 정상 범위(${wide[0]}~${wide[1]}시간)를 벗어나요. 수면 기록이 빠지지 않았는지 먼저 보고, 계속되면 소아과와 상의하세요.`});
     s.ref=`이 시기(${g.label}) 권장: 하루 ${rec[0]}~${rec[1]}시간(낮잠 포함), 깨어 있는 시간 ${g.awake}`;
     // 낮잠
     const napN=w.avg('naps'),napH=w.avg('nap'),night=w.avg('night'),lg=w.avg('longest'),len=napN>0?napH*60/napN:null,nap=g.nap;
     const n={status:'fine',cls:'c-sleep',recs:[],title:'낮잠',
       metrics:[{l:'하루 낮잠',v:f1(napN),u:'번'},{l:'낮잠 합계',v:f1(napH),u:'시간'},{l:'1회 평균',v:len?f0(len):'-',u:'분'}]};
     if(!nap){
       n.line=`낮잠은 하루 ${f1(napN)}번, 합계 ${f1(napH)}시간이에요. ${a.months<1?'아직':'이 시기엔'} 낮과 밤의 리듬이 자리 잡는 중이라 낮잠 횟수와 시간에는 정해진 기준을 두지 않아요. 하루 총 수면(${rec[0]}~${rec[1]}시간)과 깨어 있는 시간(${g.awake})을 살펴보세요.`;
       n.noRef=true;
     }else{
       const low=napH<nap.h[0],high=napH>nap.h[1],totalOk=sl>=rec[0];
       n.status=inR(napH,nap.h)?'good':inR(napH,nap.wh)?'fine':'watch';
       Object.assign(n,{value:f1(napH),unit:'시간/일',avg:napH,fmt:f1,axis:[0,8],band:nap.h,wide:nap.wh,dots:dots('nap'),
         bandText:`진한 띠: 이 시기 보통 낮잠 합계 ${nap.h[0]}~${nap.h[1]}시간. 연한 띠: ${nap.wh[0]}~${nap.wh[1]}시간`,prev:p.avg('nap'),trend:trend('nap')});
       n.line=n.status==='good'?`낮잠이 하루 ${f1(napH)}시간(${f1(napN)}번)으로 이 시기 보통 범위 안이에요.`
         :low?`낮잠이 하루 ${f1(napH)}시간으로 이 시기 보통(${nap.h[0]}~${nap.h[1]}시간)보다 ${n.status==='watch'?'훨씬 ':''}적어요. `+(totalOk?'하루 총 수면은 충분하니, 밤잠이 길고 낮에 컨디션이 좋다면 괜찮아요.':'총 수면도 권장보다 적으니 낮잠을 조금 늘려 주는 게 좋아요.')
         :`낮잠이 하루 ${f1(napH)}시간으로 이 시기 보통(${nap.h[0]}~${nap.h[1]}시간)보다 ${n.status==='watch'?'훨씬 ':''}많아요. `+(night!=null&&night<10?'밤잠이 짧거나 밤에 늦게 잔다면 낮잠을 조금 줄이거나 마지막 낮잠을 일찍 끝내 보세요.':'밤잠이 충분하다면 걱정하지 않아도 돼요.');
       if(low&&!totalOk)n.recs.push(`하품·눈 비비기·멍해지는 신호가 보이면 바로 재워 보세요. 이 시기 깨어 있는 시간은 보통 ${g.awake}이에요.`,'낮잠 방은 어둡고 조용하게, 재우기 전 순서(기저귀, 수유, 자장가)를 같게 하면 잠들기 쉬워요.');
       if(napN<nap.n[0])n.recs.push(`낮잠 횟수가 ${f1(napN)}번으로 보통(${nap.n[0]}~${nap.n[1]}번)보다 적어요. 한 번에 길게 자서 그런 거라면 괜찮아요.`);
       else if(napN>nap.n[1])n.recs.push(`낮잠이 ${f1(napN)}번으로 잘게 나뉘어 있어요(보통 ${nap.n[0]}~${nap.n[1]}번). 월령이 올라 횟수가 줄어드는 시기에 흔한 모습이에요.`);
       if(len&&len<40&&a.months>=4)n.recs.push(`평균 낮잠이 ${f0(len)}분으로 짧은 편이에요. 아기는 수면 주기가 짧아 30~45분에 깨는 일이 흔해요. 깨서 칭얼대면 어둡고 조용하게 해서 다시 재워 보세요.`);
     }
     n.sourceNote=nap?'낮잠 기준은 공식 가이드라인이 아니라 육아·수면 자료에서 흔히 쓰는 참고 범위예요. 아기마다 차이가 커요.':'';
     s.nap=n;
     // 밤잠
     const bt=bedtime(w),sd=bedSd(w),ni={cls:'c-sleep',recs:[],title:'밤잠',
       metrics:[{l:'밤잠 합계',v:f1(night),u:'시간'},{l:'가장 길게 이어진 잠',v:f1(lg),u:'시간'},{l:'밤잠 시작',v:bt!=null?hm(bt):'-',u:''}]};
     ni.line=night!=null?`밤에 하루 평균 ${f1(night)}시간 자고, 한 번에 가장 길게는 ${f1(lg)}시간 이어서 자요.`+(a.months<4?' 이 시기엔 밤에도 2~4시간마다 깨서 먹는 게 정상이에요.':''):'밤잠 기록이 아직 부족해요.';
     if(sd!=null&&sd>60)ni.recs.push(`밤잠 시작 시각이 날마다 ±${f0(sd)}분 정도 달라요. 같은 시각에 재우는 루틴(목욕, 수유, 자장가)이 밤잠을 안정시키는 데 도움이 돼요(AAP).`);
     if(a.months>=4&&lg!=null&&lg<4&&night!=null&&night<9)ni.recs.push('밤에 길게 이어서 자는 시간이 아직 짧아요. 낮에는 밝고 활동적으로, 밤에는 어둡고 조용하게 해서 낮·밤 구분을 도와 주세요.');
     s.night=ni;
     s.sub=[night!=null?`밤잠 ${f1(night)}시간`:null,napH!=null?`낮잠 ${f1(napH)}시간 ${f1(napN)}번`:null,lg?`가장 길게 ${f1(lg)}시간`:null].filter(Boolean);
   }
   sig.push(s)}

  // 3) 기저귀
  {const wet=w.avg('wet'),poo=w.avg('poo'),s={key:'diaper',title:'기저귀',verb:'잘 싸고',cls:'c-diaper',recs:[]};
   if(wet==null)Object.assign(s,{status:'none',line:'최근 7일 기저귀 기록이 없어요.'});
   else{const lo=g.wet,st=wet>=lo?'good':wet>=4?'watch':'consult';
     Object.assign(s,{status:st,value:f1(wet),unit:'개/일',avg:wet,prev:p.avg('wet'),fmt:f1,axis:[0,14],band:[lo,14],
       bandText:`진한 띠: 소변 기저귀 ${lo}개 이상이면 충분히 먹고 있다는 신호`,dots:dots('wet'),trend:trend('wet'),
       line:st==='good'?`소변 기저귀가 하루 ${f1(wet)}개예요. 충분히 먹고 있다는 신호예요.`
           :st==='watch'?`소변 기저귀가 하루 ${f1(wet)}개로 기준(${lo}개 이상)보다 조금 적어요. 기록을 빠뜨린 게 아니라면 수유를 조금 늘리고 지켜보세요.`
           :`소변 기저귀가 하루 ${f1(wet)}개로 4개 미만이에요. 수분이 부족하다는 신호일 수 있으니 소아과에 문의하세요.`});
     const lp=S.records.filter(x=>x.t==='diaper'&&x.sub!=='pee').sort((x,y)=>y.ts-x.ts)[0];
     s.metrics=[{l:'소변',v:f1(wet),u:'개/일'},{l:'대변',v:f1(poo),u:'회/일'},{l:'마지막 대변',v:lp?agoShort(lp.ts):'-',u:''}];
     if(st==='watch')s.recs.push('수유 횟수와 양이 충분한지 확인하고, 소변이 6~8시간 이상 없으면 바로 진료받으세요.');
     if(poo!=null&&poo<.5&&a.months<2)s.recs.push('신생아·어린 영아의 대변이 하루 한 번도 안 되면 수유량이 충분한지 소아과에서 확인해 보세요.');
     s.recs.push('대변이 흰색·회백색이거나 피가 섞이거나 검은색이면 횟수와 상관없이 바로 진료받으세요.');
     s.sub=[];}
   sig.push(s)}

  // 4) 성장
  {const s={key:'growth',title:'성장',verb:'잘 크고',cls:'c-growth',recs:[]};
   const ws=S.records.filter(x=>x.t==='growth'&&x.w).sort((x,y)=>y.ts-x.ts);
   if(!ws.length)Object.assign(s,{status:'none',line:'몸무게를 입력하면 또래와 비교한 위치와 하루 체중 증가량을 알려드려요.',action:'growth'});
   else{const L=ws[0],pc=pctile('w',ageMonthsAt(L.ts),L.w),prev=ws.find(x=>(L.ts-x.ts)/DAY>=7);
     let gpd=null,r=null;
     if(prev){const d=(L.ts-prev.ts)/DAY,mo=ageMonthsAt((L.ts+prev.ts)/2);gpd=(L.w-prev.w)*1000/d;r=mo<3?[20,30]:mo<6?[15,20]:[10,15]}
     let st=pc<3||pc>97?'watch':'good';if(gpd!=null&&gpd<r[0]*.7)st='watch';
     const old=Math.floor((Date.now()-L.ts)/DAY);
     Object.assign(s,{status:st,value:String(L.w),unit:'kg',avg:pc,pct:true,axis:[0,100],band:[3,97],bandText:'진한 띠: 또래 정상 범위(3~97 백분위)',dots:[],
       line:`같은 개월 수 아기 100명을 몸무게 순으로 세우면 가벼운 쪽에서 약 ${f0(pc)}번째예요. `+
         (pc<3?'또래보다 많이 가벼운 편이라 소아과에서 정확히 재 보세요. ':pc>97?'또래보다 많이 무거운 편이라 소아과와 상의해 보세요. ':'')+
         (gpd!=null?`하루 ${f0(gpd)}g씩 늘고 있어요(이 시기 보통 ${r[0]}~${r[1]}g). `:'')+
         (old>21?`마지막 측정이 ${old}일 전이라 새로 재면 더 정확해요.`:''),
       sub:[`${dkey(L.ts)} 측정`],action:old>21?'growth':null});}
   sig.push(s)}

  // 한 문장 요약
  const nm=babyName(),ok=sig.filter(s=>s.status==='good'||s.status==='fine'),wt=sig.filter(s=>s.status==='watch'),cs=sig.filter(s=>s.status==='consult');
  const parts=[];
  if(ok.length)parts.push(`${topic(nm)} ${ok.map(s=>s.verb).join(', ')} 있어요.`);
  if(wt.length)parts.push(`${topic(wt.map(s=>s.title).join('·'))} 조금 살펴볼 점이 있어요.`);
  if(cs.length)parts.push(`${topic(cs.map(s=>s.title).join('·'))} 소아과 상담을 권해요.`);
  const nap=sig[1].nap;
  if(nap&&nap.status==='watch'&&!nap.noRef)parts.push(`낮잠은 ${nap.avg<nap.band[0]?'부족한':'많은'} 편이에요.`);
  const summary=parts.length?parts.join(' '):'기록을 가져오면 이번 주 리포트를 만들어 드려요.';
  const R={a,g,w,p,weeks,sig,summary};
  R.hl=highlights(w,p);R.todo=todos(R);
  return R;
}

function highlights(w,p){
  if(p.used.length<3||w.used.length<3)return[];
  const c=[],add=(score,up,text)=>c.push({score,up,text});
  const pair=k=>[p.avg(k),w.avg(k)],dir=(b,a,u='늘었어요',d='줄었어요')=>b>a?u:d;
  let a,b;
  [a,b]=pair('feeds');if(a&&b&&Math.abs(b-a)>=.8)add(Math.abs(b-a)/a,b>a,`수유 횟수가 하루 ${f1(a)}회에서 ${f1(b)}회로 ${dir(b,a)}.`);
  a=perFeed(p);b=perFeed(w);if(a&&b&&Math.abs(b-a)>=10)add(Math.abs(b-a)/a*1.3,b>a,`분유를 한 번에 ${f0(a)}ml에서 ${f0(b)}ml 먹어요. 1회량이 ${dir(b,a)}.`);
  [a,b]=pair('ml');if(a&&b&&Math.abs(b-a)/a>=.12)add(Math.abs(b-a)/a,b>a,`하루 분유량이 ${f0(a)}ml에서 ${f0(b)}ml로 ${dir(b,a)}.`);
  [a,b]=pair('breastMin');if(a&&b&&Math.abs(b-a)/a>=.15)add(Math.abs(b-a)/a,b>a,`하루 직수 시간이 ${f0(a)}분에서 ${f0(b)}분으로 ${dir(b,a)}.`);
  [a,b]=pair('sleep');if(a&&b&&Math.abs(b-a)>=.7)add(Math.abs(b-a)/a*1.5,b>a,`하루 잠이 ${f1(a)}시간에서 ${f1(b)}시간으로 ${dir(b,a)}.`);
  [a,b]=pair('naps');if(a!=null&&b!=null&&Math.abs(b-a)>=.8)add(Math.abs(b-a)/Math.max(a,1)*1.4,b>a,`낮잠이 하루 ${f1(a)}번에서 ${f1(b)}번으로 ${dir(b,a)}.`);
  [a,b]=pair('nap');if(a&&b&&Math.abs(b-a)>=.7)add(Math.abs(b-a)/a*1.2,b>a,`낮잠 합계가 ${f1(a)}시간에서 ${f1(b)}시간으로 ${dir(b,a)}.`);
  [a,b]=pair('longest');if(a&&b&&Math.abs(b-a)>=.4)add(Math.abs(b-a)/a*1.6,b>a,`한 번에 가장 길게 자는 시간이 ${f1(a)}시간에서 ${f1(b)}시간으로 ${dir(b,a,'늘었어요. 밤잠이 길어지는 중이에요','줄었어요')}.`);
  [a,b]=pair('wet');if(a&&b&&Math.abs(b-a)>=1)add(Math.abs(b-a)/a,b>a,`소변 기저귀가 하루 ${f1(a)}개에서 ${f1(b)}개로 ${dir(b,a)}.`);
  [a,b]=pair('poo');if(a!=null&&b!=null&&Math.abs(b-a)>=1)add(Math.abs(b-a)/Math.max(a,1)*.8,b>a,`대변이 하루 ${f1(a)}회에서 ${f1(b)}회로 ${dir(b,a)}.`);
  a=bedtime(p);b=bedtime(w);if(a!=null&&b!=null&&Math.abs(b-a)>=20)add(Math.abs(b-a)/120,b>a,`밤잠 시작이 평균 ${hm(a)}에서 ${hm(b)}로 ${dir(b,a,'늦어졌어요','빨라졌어요')}.`);
  return c.sort((x,y)=>y.score-x.score).slice(0,4);
}

function todos(R){
  const t=[],now=Date.now();
  // 접종·검진은 달력이 기준이에요. 곧 시작하거나 기간 안에 있는 일정만 알려줘요.
  if(window.Cal&&Cal.soon){const late=Cal.lateCount();
    if(late)t.push({text:`날짜가 지났는데 체크하지 않은 접종·검진이 ${late}건 있어요. 이미 다녀왔다면 달력에서 한꺼번에 체크할 수 있어요.`,tab:'cal'});
    for(const x of Cal.soon(21).slice(0,2))t.push({text:`${x.title}: ${x.when}`,tab:'cal'});}
  const lw=S.records.filter(x=>x.t==='growth'&&x.w).sort((x,y)=>y.ts-x.ts)[0];
  if(!lw)t.push({text:'몸무게를 재서 입력하면 잘 크고 있는지 확인할 수 있어요.',tab:'analysis',sub:'growth'});
  else if(now-lw.ts>21*DAY)t.push({text:`마지막 몸무게 기록이 ${Math.floor((now-lw.ts)/DAY)}일 전이에요. 새로 재서 입력해 주세요.`,tab:'analysis',sub:'growth'});
  if(R.w.avg('breastFeeds')){
    const dm=S.records.filter(x=>x.t==='med'&&/(^|[\s,])D($|[\s,])|비타민/.test(x.name||''));
    if(!dm.length)t.push({text:'모유를 먹는 아기는 비타민D를 하루 400IU 보충하도록 권장돼요. 먹이고 있다면 베이비타임에 투약으로 기록해 두면 여기서 확인해 드려요.'});
    else{const ds=new Set(dm.map(x=>dkey(x.ts))),k=R.w.days.filter(d=>ds.has(dkey(d.ds))).length;
      if(k<5)t.push({text:`비타민D 기록이 최근 7일 중 ${k}일뿐이에요. 매일 먹이는 게 권장돼요. 빠진 날이 기록만 안 한 건지 확인해 보세요.`})}}
  const tip=R.g.tips.find(x=>!/접종|검진|비타민/.test(x));if(tip)t.push({text:tip});
  return t.slice(0,5);
}

/* ===================== 차트 (SVG) ===================== */
/* 보통 범위 막대: 연한 띠 = 정상으로 보는 범위, 진한 띠 = 권장 범위, 작은 점 = 하루하루, 큰 점 = 평균 */
function rangeBar(s){
  const W=320,Ht=54,L=12,Rr=12,pw=W-L-Rr,[mn,mx]=s.axis,cl=v=>Math.min(mx,Math.max(mn,v)),X=v=>L+(cl(v)-mn)/(mx-mn)*pw,y=26;
  let g=`<svg class="chart" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="${esc(s.title)}: 보통 범위와 비교한 위치">`;
  g+=`<rect class="rb-base" x="${L}" y="${y}" width="${pw}" height="9" rx="4.5"/>`;
  if(s.wide)g+=`<rect class="rb-wide" x="${X(s.wide[0])}" y="${y}" width="${X(s.wide[1])-X(s.wide[0])}" height="9"/>`;
  g+=`<rect class="rb-band" x="${X(s.band[0])}" y="${y}" width="${X(s.band[1])-X(s.band[0])}" height="9"/>`;
  for(const v of s.dots||[])g+=`<circle cx="${X(v)}" cy="${y+4.5}" r="2.4" fill="var(--ink)" opacity=".3"/>`;
  const ax=X(s.avg);
  g+=`<circle cx="${ax}" cy="${y+4.5}" r="8" fill="var(--st-${s.status})" stroke="var(--card)" stroke-width="3"/>`;
  g+=`<text class="rbv" x="${Math.min(W-34,Math.max(34,ax))}" y="${y-9}" text-anchor="middle">${esc(babyName())} ${s.pct?f0(s.avg)+'백분위':s.value}</text>`;
  const lab=v=>`<text x="${Math.min(W-8,Math.max(8,X(v)))}" y="${y+24}" text-anchor="middle">${v}</text>`;
  g+=lab(s.band[0]);if(s.band[1]<mx)g+=lab(s.band[1]);
  if(s.wide){if(s.wide[0]>mn&&s.wide[0]!==s.band[0])g+=lab(s.wide[0]);if(s.wide[1]<mx&&s.wide[1]!==s.band[1])g+=lab(s.wide[1])}
  return g+'</svg>';
}
function sparkline(arr){
  const v=arr.map((x,i)=>[i,x]).filter(q=>q[1]!=null);if(v.length<2)return'';
  const W=60,Hh=20,mn=Math.min(...v.map(q=>q[1])),mx=Math.max(...v.map(q=>q[1])),sc=mx-mn||1;
  const P=v.map(([i,x])=>[(4+i*(W-8)/3).toFixed(1),(Hh-4-(x-mn)/sc*(Hh-8)).toFixed(1)]);
  return `<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" aria-hidden="true"><polyline points="${P.map(q=>q.join(',')).join(' ')}" fill="none" stroke="var(--cr)" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${P.at(-1)[0]}" cy="${P.at(-1)[1]}" r="2.8" fill="var(--cr)"/></svg>`;
}
/* 하루 리듬: 날짜별 24시간 띠에 잠(막대: 밤잠은 진하게, 낮잠은 연하게)·수유(점)·기저귀(눈금) */
function rhythmChart(n=7){
  const today=startOfDay(Date.now()),rows=[];for(let i=n-1;i>=0;i--)rows.push(today-i*DAY);
  const W=340,L=36,Rr=6,T=16,rh=22,gap=6,Ht=T+rows.length*(rh+gap),pw=W-L-Rr,X=h=>L+h/24*pw;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${Ht}" role="img" aria-label="최근 ${n}일 하루 리듬">`;
  for(const h of [0,6,12,18,24])s+=`<text x="${X(h)}" y="10" text-anchor="${h===0?'start':h===24?'end':'middle'}">${h}시</text>`;
  rows.forEach((ds,i)=>{const y=T+i*(rh+gap),de=ds+DAY;
    s+=`<rect x="${L}" y="${y}" width="${pw}" height="${rh}" rx="6" fill="var(--row)"/>`;
    s+=`<rect x="${L}" y="${y}" width="${X(7)-L}" height="${rh}" rx="6" fill="var(--night)"/><rect x="${X(19)}" y="${y}" width="${X(24)-X(19)}" height="${rh}" rx="6" fill="var(--night)"/>`;
    s+=`<text x="${L-5}" y="${y+rh/2+3.5}" text-anchor="end">${i===rows.length-1?'오늘':mdstr(ds)}</text>`;
    for(const x of S.records)if(x.t==='sleep'&&x.end>ds&&x.ts<de){const a=(Math.max(x.ts,ds)-ds)/H,b=(Math.min(x.end,de)-ds)/H;
      s+=`<rect x="${X(a)}" y="${y+4}" width="${Math.max(1.5,X(b)-X(a))}" height="${rh-8}" rx="3" fill="var(--pr-sleep)" opacity="${isNap(x)?.5:.95}"/>`}
    for(const x of S.records){if(x.ts<ds||x.ts>=de)continue;const cx=X((x.ts-ds)/H);
      if(x.t==='diaper')s+=`<rect x="${cx-1}" y="${y+rh-4}" width="2" height="4" fill="var(--pr-diaper)"/>`;
      else if(x.t==='feed'&&x.sub!=='solid')s+=`<circle cx="${cx}" cy="${y+rh/2}" r="3.4" fill="${x.sub==='breast'?'var(--pr-love)':'var(--pr-feed)'}" stroke="var(--card)" stroke-width="1"/>`}
  });
  return s+'</svg>';
}
const SL={ok:'적정',low:'적은 편',high:'많은 편',info:'참고',alert:'상담 권장'};
const chip=s=>`<span class="chip ${s}">${SL[s]||s}</span>`;

function barChart(days,key,{lo,hi,dec=0,h=130}={}){
  const W=340,P={l:28,r:6,t:14,b:18},iw=W-P.l-P.r,ih=h-P.t-P.b,n=days.length;
  const vals=days.map(d=>d[key]||0);let max=Math.max(...vals,hi||0,1)*1.15;
  const bw=iw/n,y=v=>P.t+ih-(v/max)*ih;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="일별 ${esc(key)}">`;
  for(const t of [0,.5,1]){const v=max/1.15*t;s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${P.l-4}" y="${y(v)+3}" text-anchor="end">${f0(v)}</text>`}
  if(lo!=null&&hi!=null)s+=`<rect x="${P.l}" y="${y(hi)}" width="${iw}" height="${Math.max(1,y(lo)-y(hi))}" fill="var(--c)" opacity=".85"/>`;
  days.forEach((d,i)=>{const v=vals[i],x=P.l+i*bw+bw*.15,w=bw*.7;
    if(d.has&&v>0)s+=`<rect x="${x}" y="${y(v)}" width="${w}" height="${P.t+ih-y(v)}" rx="3" fill="var(--cm)"/>`;
    if(n<=14&&v>0)s+=`<text x="${x+w/2}" y="${y(v)-3}" text-anchor="middle" style="font-size:${n>10?8:9.5}px">${dec?f1(v):f0(v)}</text>`;
    if(n<=7||(n<=14?(n-1-i)%2===0:i%Math.ceil(n/10)===0))s+=`<text x="${x+w/2}" y="${h-5}" text-anchor="middle">${mdstr(d.ds)}</text>`;});
  return s+'</svg>';
}
/* 쌓은 막대: 밤잠(진함) 위에 낮잠(연함). 띠는 하루 총 수면 권장 범위 */
function stackChart(days,{lo,hi,h=140}={}){
  const W=340,P={l:28,r:6,t:14,b:18},iw=W-P.l-P.r,ih=h-P.t-P.b,n=days.length;
  const max=Math.max(...days.map(d=>d.sleep||0),hi||0,1)*1.12,bw=iw/n,y=v=>P.t+ih-(v/max)*ih;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="일별 밤잠과 낮잠 시간">`;
  for(const t of [0,.5,1]){const v=max/1.12*t;s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${P.l-4}" y="${y(v)+3}" text-anchor="end">${f0(v)}</text>`}
  if(lo!=null)s+=`<rect x="${P.l}" y="${y(hi)}" width="${iw}" height="${Math.max(1,y(lo)-y(hi))}" fill="var(--c)" opacity=".85"/>`;
  days.forEach((d,i)=>{const x=P.l+i*bw+bw*.15,w=bw*.7;
    if(d.has&&d.sleep>0){const yn=y(d.night),yt=y(d.night+d.nap);
      s+=`<rect x="${x}" y="${yn}" width="${w}" height="${P.t+ih-yn}" rx="3" fill="var(--pr-sleep)"/>`;
      if(d.nap>0)s+=`<rect x="${x}" y="${yt}" width="${w}" height="${yn-yt}" rx="3" fill="var(--cm)"/>`;
      if(n<=14)s+=`<text x="${x+w/2}" y="${yt-3}" text-anchor="middle" style="font-size:9px">${f1(d.sleep)}</text>`}
    if(n<=7||(n<=14?(n-1-i)%2===0:i%Math.ceil(n/10)===0))s+=`<text x="${x+w/2}" y="${h-5}" text-anchor="middle">${mdstr(d.ds)}</text>`;});
  return s+'</svg>';
}
/* 소변·대변을 쌓은 막대 */
function diaperChart(days,{lo,h=130}={}){
  const W=340,P={l:28,r:6,t:14,b:18},iw=W-P.l-P.r,ih=h-P.t-P.b,n=days.length;
  const max=Math.max(...days.map(d=>d.wet+d.poo),lo||0,1)*1.15,bw=iw/n,y=v=>P.t+ih-(v/max)*ih;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="일별 소변과 대변 횟수">`;
  for(const t of [0,.5,1]){const v=max/1.15*t;s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${P.l-4}" y="${y(v)+3}" text-anchor="end">${f0(v)}</text>`}
  if(lo!=null)s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="var(--pr-diaper)" stroke-dasharray="4 3"/><text x="${W-P.r}" y="${y(lo)-3}" text-anchor="end">소변 ${lo}개 이상</text>`;
  days.forEach((d,i)=>{const x=P.l+i*bw+bw*.15,w=bw*.7;
    if(d.has&&d.wet+d.poo>0){const yw=y(d.wet),yp=y(d.wet+d.poo);
      s+=`<rect x="${x}" y="${yw}" width="${w}" height="${P.t+ih-yw}" rx="3" fill="var(--cm)" opacity=".6"/>`;
      if(d.poo>0)s+=`<rect x="${x}" y="${yp}" width="${w}" height="${yw-yp}" rx="3" fill="var(--pr-diaper)"/>`;
      if(n<=14)s+=`<text x="${x+w/2}" y="${yp-3}" text-anchor="middle" style="font-size:9px">${d.wet}/${d.poo}</text>`}
    if(n<=7||(n<=14?(n-1-i)%2===0:i%Math.ceil(n/10)===0))s+=`<text x="${x+w/2}" y="${h-5}" text-anchor="middle">${mdstr(d.ds)}</text>`;});
  return s+'</svg>';
}
function hourChart(arr){
  const W=340,h=100,P={l:6,r:6,t:8,b:18},iw=W-P.l-P.r,ih=h-P.t-P.b,bw=iw/24;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="시간대별 수면 비율">`;
  arr.forEach((v,i)=>{const bh=v*ih;s+=`<rect x="${P.l+i*bw+1}" y="${P.t+ih-bh}" width="${bw-2}" height="${Math.max(bh,0)}" rx="2" fill="var(--pr-sleep)"/>`});
  s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${P.t+ih}" y2="${P.t+ih}" stroke="var(--line)"/>`;
  for(const hh of [0,6,12,18,24])s+=`<text x="${P.l+hh*bw}" y="${h-5}" text-anchor="${hh===24?'end':hh===0?'start':'middle'}">${hh}시</text>`;
  return s+'</svg>';
}
function growthChart(k){
  const n=gset(k),pts=S.records.filter(x=>x.t==='growth'&&x[k]).sort((a,b)=>a.ts-b.ts).map(x=>({m:ageMonthsAt(x.ts),v:x[k]}));
  const am=ageMonthsAt(Date.now());let xm=Math.min(12,Math.max(6,Math.ceil(Math.max(am,...pts.map(p=>p.m)))+3));
  const W=340,h=230,P={l:34,r:10,t:10,b:24},iw=W-P.l-P.r,ih=h-P.t-P.b;
  const xs=[];for(let m=0;m<=xm;m+=.5)xs.push(m);
  let lo=Math.min(...xs.map(m=>interp(n.p3,m)),...pts.map(p=>p.v)),hi=Math.max(...xs.map(m=>interp(n.p97,m)),...pts.map(p=>p.v));
  const pd=(hi-lo)*.05;lo-=pd;hi+=pd;
  const X=m=>P.l+m/xm*iw,Y=v=>P.t+ih-(v-lo)/(hi-lo)*ih;
  let s=`<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="${GM[k].name} 성장곡선">`;
  for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4;s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${P.l-4}" y="${Y(v)+3}" text-anchor="end">${f1(v)}</text>`}
  for(let m=0;m<=xm;m+=(xm>8?2:1))s+=`<text x="${X(m)}" y="${h-8}" text-anchor="middle">${m}개월</text>`;
  const band=xs.map(m=>`${X(m)},${Y(interp(n.p97,m))}`).join(' ')+' '+xs.slice().reverse().map(m=>`${X(m)},${Y(interp(n.p3,m))}`).join(' ');
  s+=`<polygon points="${band}" fill="var(--p-growth)" opacity=".9" stroke="none"/>`;
  s+=`<polyline points="${xs.map(m=>`${X(m)},${Y(interp(n.p50,m))}`).join(' ')}" fill="none" stroke="var(--muted)" stroke-dasharray="4 3" stroke-width="1.2"/>`;
  if(pts.length){s+=`<polyline points="${pts.map(p=>`${X(p.m)},${Y(p.v)}`).join(' ')}" fill="none" stroke="var(--pr-growth)" stroke-width="2.4" stroke-linejoin="round"/>`;
    pts.forEach((p,i)=>{s+=`<circle cx="${X(p.m)}" cy="${Y(p.v)}" r="${i===pts.length-1?5:3.4}" fill="var(--pr-growth)" stroke="var(--card)" stroke-width="1.5"/>`});}
  return s+'</svg>';
}

/* ===================== 아이콘 ===================== */
const IC={
 home:'<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
 analysis:'<path d="M4 20V11M10 20V4M16 20v-6M22 20H2"/>',
 guide:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 8h6"/>',
 feed:'<path d="M10 3h4M11 3v3M13 3v3M8.5 8h7l1 3v8a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2v-8z"/><path d="M9 14h6"/>',
 sleep:'<path d="M20 14.5A8 8 0 1 1 9.5 4 6.3 6.3 0 0 0 20 14.5z"/>',
 diaper:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
 growth:'<path d="M12 21v-9"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/>',
 sum:'<path d="M12 20s-7-4.4-8.6-9A4.7 4.7 0 0 1 12 8a4.7 4.7 0 0 1 8.6 3C19 15.6 12 20 12 20z"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const ico=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]||''}</svg>`;
const KIND_ICON={feed:'feed',sleep:'sleep',nap:'sleep',night:'sleep',diaper:'diaper',growth:'growth'};

/* ===================== 틀 ===================== */
const TABS=[['home','홈'],['cal','달력'],['analysis','분석'],['guide','가이드']];
function renderTop(){
  const p=S.profile;
  $('#top').innerHTML=`<span class="brand"><i></i>${esc(p.birth?babyName():'아기')} 데일리</span>`+
    (p.birth?`<span class="topr">${window.Sync?Sync.dot():''}<button class="gear" data-act="settings" aria-label="설정" aria-pressed="${S.tab==='settings'}">${ico('gear')}</button></span>`:'');
}
function renderTabs(){
  $('#tabs').innerHTML='<div>'+TABS.map(([id,l])=>`<button data-tab="${id}" ${S.tab===id?'aria-current="page"':''}><span class="pill">${ico(id)}</span>${l}</button>`).join('')+'</div>';
}
function render(keep){
  applyTheme();
  const y=window.scrollY;
  renderTop();
  if(!S.profile.birth){$('#tabs').innerHTML='';$('#view').innerHTML=viewSetup();window.scrollTo(0,0);return}
  renderTabs();
  if(S.tab==='cal'&&window.Cal&&Cal.load)Cal.load();
  const V={home:viewHome,cal:()=>window.Cal?Cal.view():'<div class="card">달력을 불러오지 못했어요. 새로고침해 보세요.</div>',analysis:viewAnalysis,guide:viewGuide,
    settings:viewSettings};
  $('#view').innerHTML=V[S.tab]();
  window.scrollTo(0,keep?y:0);
}
function viewSetup(){
  return `<div class="card"><h2>처음 설정</h2><p class="muted small" style="margin-top:0">아기 정보는 이 폰에만 저장돼요(가족 동기화를 켜기 전까지). 월령에 맞는 기준과 접종 일정을 계산하는 데 쓰여요.</p>
   <label for="pName">아기 이름(또는 별명)</label><input type="text" id="pName" placeholder="예: 우리 아기">
   <label for="pBirth">생년월일</label><input type="date" id="pBirth">
   <label for="pGender">성별 (성장곡선 기준)</label><select id="pGender"><option value="M">남아</option><option value="F">여아</option></select>
   <div style="margin-top:14px"><button class="btn" data-act="saveprofile">시작하기</button></div></div>
   ${window.Sync&&Sync.available()?`<div class="card"><h2>가족이 이미 쓰고 있나요?</h2><p class="small muted" style="margin-top:0">가족에게 받은 초대 링크를 열거나, 초대 코드를 입력하면 같은 기록을 볼 수 있어요.</p><button class="btn ghost" data-act="syncjoin">초대 코드로 참여</button></div>`:''}`;
}
const disclaimer=()=>`<p class="notice">이 앱의 평가는 일반적인 가이드를 바탕으로 한 참고용이며 진단이나 치료를 대신하지 않아요. 걱정되는 점은 소아청소년과 의사와 상담하세요.</p>`;
function openSheet(html){$('#modal').innerHTML=`<div class="sheet-bg" data-act="closesheet"><div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div></div>`;const sh=$('#modal .sheet');if(sh)sh.focus({preventScroll:true})}
const closeSheet=()=>{$('#modal').innerHTML=''};
function toast(t){const e=document.createElement('div');e.className='toast';e.setAttribute('role','status');e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2400)}

/* ===================== 홈 ===================== */
function starPts(r1,r2){let p=[];for(let i=0;i<10;i++){const r=i%2?r2:r1,a=-Math.PI/2+i*Math.PI/5;p.push((Math.cos(a)*r).toFixed(1)+','+(Math.sin(a)*r).toFixed(1))}return p.join(' ')}
function mobileSvg(){ // 아기 침대 위 모빌: 달·별·구름이 천천히 흔들려요
  return `<svg class="mobile" viewBox="0 0 260 160" aria-hidden="true">
   <path d="M8 8Q130 -6 252 8" fill="none" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>
   <g class="sw"><line x1="52" y1="6" x2="52" y2="72" stroke="var(--ink)" stroke-width="1.6" opacity=".45"/>
     <path transform="translate(52 92)" d="M0,-20 A20,20 0 0,0 0,20 A27,27 0 0,1 0,-20Z" fill="var(--p-sleep)" stroke="var(--pr-sleep)" stroke-width="2.6" stroke-linejoin="round"/></g>
   <g class="sw"><line x1="132" y1="4" x2="132" y2="104" stroke="var(--ink)" stroke-width="1.6" opacity=".45"/>
     <polygon transform="translate(132 126)" points="${starPts(21,9)}" fill="var(--p-feed)" stroke="var(--pr-feed)" stroke-width="2.6" stroke-linejoin="round"/></g>
   <g class="sw"><line x1="208" y1="7" x2="208" y2="56" stroke="var(--ink)" stroke-width="1.6" opacity=".45"/>
     <path transform="translate(208 76)" d="M-22 12a9 9 0 0 1 2-17.5 13 13 0 0 1 24-3 10 10 0 0 1 13 9.5 8 8 0 0 1-4 11z" fill="var(--p-sky)" stroke="var(--pr-sky)" stroke-width="2.6" stroke-linejoin="round"/></g></svg>`;
}
function pebble(s){
  const v=s.value!=null?`${s.value}<small>${s.unit}</small>`:'<small style="font-size:20px">-</small>';
  return `<button class="pebble ${s.cls}" data-tab="analysis" data-sub="${s.key}"><span class="t"><i></i>${s.title}</span><span class="v">${v}</span>${schip(s.status)}</button>`;
}
function importCta(){
  return `<div class="card empty c-love"><svg viewBox="0 0 120 80" aria-hidden="true"><rect x="14" y="22" width="52" height="46" rx="12" fill="var(--p-feed)"/><rect x="40" y="10" width="52" height="46" rx="12" fill="var(--p-sleep)"/><path d="M52 34h28M52 44h18" stroke="var(--pr-sleep)" stroke-width="3.4" stroke-linecap="round"/><circle cx="92" cy="58" r="14" fill="var(--p-diaper)"/><path d="M92 52v12M86 58h12" stroke="var(--pr-diaper)" stroke-width="3.4" stroke-linecap="round"/></svg>
   <h2>베이비타임 기록을 가져오면 분석해 드려요</h2><p class="muted small">수유량, 기저귀 횟수, 낮잠 횟수와 시간을 월령에 맞는 기준과 비교해서 괜찮은지, 무엇을 챙기면 좋을지 알려 드려요.</p>
   <div class="row" style="justify-content:center"><button class="btn" data-act="import">기록 가져오기</button><button class="btn ghost" data-act="sample">샘플로 체험</button></div></div>`;
}
function soonList(){ // 달력의 접종·검진 중 곧 챙길 것
  const out=[];
  if(window.Cal&&Cal.soon){
    const late=Cal.lateCount();
    if(late)out.push({k:'cal',c:'c-sky',title:`체크하지 않은 지난 접종·검진 ${late}건`,sub:'이미 다녀왔다면 한꺼번에 체크할 수 있어요',tab:'cal'});
    for(const x of Cal.soon(30).slice(0,3))out.push({k:x.cat,c:x.cat==='vax'?'c-sky':'c-growth',title:x.title,sub:x.when,tab:'cal'});
  }
  return out;
}
function todayCard(){
  const t=startOfDay(Date.now()),d=dayStats(t);if(!d.has)return'';
  const dur=x=>{const m=Math.round(x*60);return m<60?m+'분':Math.floor(m/60)+'시간'+(m%60?' '+m%60+'분':'')};
  const lastFeed=S.records.filter(x=>x.t==='feed'&&x.ts>=t).reduce((m,x)=>Math.max(m,x.ts),0);
  const feedSub=[d.ml?d.ml+'ml':'',d.breastMin?'모유 '+d.breastMin+'분':'',d.solids?'이유식 '+d.solids+'회':''].filter(Boolean).join(', ');
  return `<div class="sec-h"><h2>오늘 기록</h2><button class="btn ghost mini" data-tab="analysis" data-sub="feed">자세히</button></div>
    <div class="card"><div class="minis" style="grid-template-columns:repeat(2,minmax(0,1fr))">
    <div class="mini-s"><b>${d.feeds}회</b><span>수유${feedSub?' · '+feedSub:''}</span></div>
    <div class="mini-s"><b>${d.sleep?dur(d.sleep):'-'}</b><span>수면${d.naps?' · 낮잠 '+d.naps+'번':''}</span></div>
    <div class="mini-s"><b>${d.wet}번 / ${d.poo}번</b><span>소변 / 대변</span></div>
    <div class="mini-s"><b>${lastFeed?agoShort(lastFeed):'-'}</b><span>마지막 수유</span></div></div>
    <p class="small muted" style="margin:8px 0 0">베이비타임에서 가져온 기록 중 오늘(0시~현재) 분량이에요.</p></div>`;
}
function viewHome(){
  const a=ageInfo(),g=stageFor(a.months),hasRec=S.records.some(x=>x.t!=='growth'&&x.t!=='med');
  if(window.Cal&&Cal.load)Cal.load();
  let h=`<section class="hero" aria-label="${esc(babyName())} 생후 ${dayNo(a)}일">${mobileSvg()}
    <p class="who">${esc(subj(babyName()))} 세상에 온 지</p>
    <p class="days"><b>${dayNo(a)}</b><span>일</span></p>
    <div class="ages"><span>${a.weeks}주 ${a.wdays}일</span><span>${a.months}개월 ${a.days}일</span></div></section>`;
  if(hasRec){
    const R=buildReport();
    h+=`<div class="sec-h"><h2>이번 주 한눈에</h2><button class="btn ghost mini" data-tab="analysis" data-sub="sum">분석 보기</button></div>
      <p class="lead">${esc(R.summary)}</p><div class="pebbles">${R.sig.map(pebble).join('')}</div>`;
  }else h+=`<div class="sec-h"><h2>이번 주 한눈에</h2></div>`+importCta();
  h+=todayCard();
  const soon=soonList();
  if(soon.length)h+=`<div class="sec-h"><h2>곧 챙길 일</h2></div><div class="card"><div class="list">${soon.map(x=>`<button class="item ${x.c}" data-tab="${x.tab}" style="width:100%;background:none;border:0;text-align:left;color:inherit"><span class="dot">${ico('cal')}</span><span class="tx"><b>${esc(x.title)}</b><span>${esc(x.sub)}</span></span></button>`).join('')}</div></div>`;
  h+=`<div class="sec-h"><h2>${esc(g.label)}, 이렇게 해보세요</h2><button class="btn ghost mini" data-tab="guide">가이드</button></div>
    <div class="card"><ul class="tips" style="margin:0">${g.tips.slice(0,3).map(x=>`<li>${x}</li>`).join('')}</ul></div>`;
  return h+disclaimer();
}

/* ===================== 분석 ===================== */
const SUBS=[['sum','요약','c-love'],['feed','먹기','c-feed'],['sleep','잠','c-sleep'],['diaper','기저귀','c-diaper'],['growth','성장','c-growth']];
function subnav(){
  return `<nav class="subnav" aria-label="분석 항목"><div>${SUBS.map(([id,l,c])=>`<button class="chipbtn ${c}" data-sub="${id}" ${S.sub===id?'aria-current="true"':''}><i></i>${l}</button>`).join('')}</div></nav>`;
}
function metricCard(s,o={}){
  let h=`<section class="metric ${s.cls||''}${o.tint?' tint':''}"><div class="hd"><span class="dot">${ico(KIND_ICON[o.icon||s.key]||'sum')}</span><h2>${s.title}</h2>${s.status&&!o.nochip?schip(s.status):''}</div>`;
  if(s.value!=null){
    let d='';
    if(s.prev!=null&&s.fmt){const r=(s.avg-s.prev)/s.prev;d=Math.abs(r)<.03?`<span class="delta">지난주와 비슷</span>`:`<span class="delta">${s.avg>s.prev?'▲':'▼'} 지난주 ${s.fmt(s.prev)}</span>`}
    h+=`<div class="big"><b>${s.value}</b><span>${s.unit}</span>${d}</div>${s.axis?rangeBar(s)+`<div class="bandtext">${esc(s.bandText)}</div>`:''}`;
  }
  h+=`<p class="line">${esc(s.line)}</p>`;
  if(s.metrics)h+=`<div class="minis">${s.metrics.map(m=>`<div class="mini-s"><b>${m.v}${m.u?`<small style="font-size:13px"> ${m.u}</small>`:''}</b><span>${m.l}</span></div>`).join('')}</div>`;
  if(s.recs&&s.recs.length)h+=`<h3>이렇게 해보세요</h3><ul class="tips" style="margin-top:2px">${s.recs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  if(s.trend&&s.trend.filter(v=>v!=null).length>=2)h+=`<div class="trend"><span>최근 4주</span>${sparkline(s.trend)}<span class="seq">${s.trend.map(v=>v==null?'-':s.fmt(v)).join(' → ')}</span></div>`;
  if(s.ref)h+=`<div class="refbox"><b>이 시기 기준</b><br>${esc(s.ref)}</div>`;
  if(s.sourceNote)h+=`<p class="small muted" style="margin:8px 0 0">${esc(s.sourceNote)}</p>`;
  if(s.action==='growth')h+=`<div style="margin-top:12px"><button class="btn sec" data-act="add">몸무게 입력</button></div>`;
  return h+'</section>';
}
function chartCard(title,svgHtml,cls,legend,note){
  return `<section class="metric ${cls}"><div class="hd"><h2>${title}</h2></div>${svgHtml}${legend?`<div class="legend">${legend}</div>`:''}${note?`<p class="small muted" style="margin:8px 0 0">${note}</p>`:''}</section>`;
}
const lg=(c,t,round)=>`<span><i style="background:${c};${round?'border-radius:50%':''}"></i>${t}</span>`;
function todoList(list){
  return `<div class="list">${list.map(t=>`<div class="item"><span class="tx"><span style="color:var(--ink);font-size:16px">${esc(t.text)}</span></span>${t.tab?`<button class="btn ghost mini" data-tab="${t.tab}" ${t.sub?`data-sub="${t.sub}"`:''}>${t.tab==='cal'?'달력':'열기'}</button>`:''}</div>`).join('')}</div>`;
}
function viewAnalysis(){
  const a=ageInfo(),g=stageFor(a.months),hasRec=S.records.some(x=>x.t!=='growth'&&x.t!=='med');
  let h=subnav();
  if(S.sub==='growth')return h+viewGrowth();
  if(!hasRec)return h+importCta()+disclaimer();
  const R=buildReport(),w=R.w,rec=S.records.filter(x=>x.t!=='growth'),last=Math.max(...rec.map(x=>x.end||x.ts));
  const range=`${mdstr(w.days[0].ds)}~${mdstr(w.days[6].ds)}`;
  h+=`<div class="ctx"><div><div class="wk">생후 ${a.weeks}주 ${a.wdays}일</div><div class="rng">${esc(g.label)} 기준으로 최근 7일(${range})을 봤어요</div></div></div>
    <div class="databar"><span>기록 ${rec.length.toLocaleString('ko-KR')}건, 마지막 ${ago(last)}</span><button class="btn sec mini" data-act="import">새 기록 가져오기</button></div>`;
  if(w.partial)h+='<p class="notice" style="padding-top:0">어제까지의 기록이 없어 오늘 기록만으로 계산했어요.</p>';
  else if(w.used.length<7)h+=`<p class="notice" style="padding-top:0">7일 중 ${w.used.length}일의 기록으로 계산했어요${w.excl?`(저녁 8시 전에 기록이 끊긴 ${w.excl}일은 제외)`:''}.</p>`;
  const w14=windowStats(14);
  if(S.sub==='sum'){
    h+=`<p class="lead">${esc(R.summary)}</p><div class="pebbles" style="margin-bottom:14px">${R.sig.map(pebble).join('')}</div>`;
    h+=`<section class="metric c-love"><div class="hd"><h2>지난주와 달라진 점</h2></div>${R.hl.length?`<ul class="hl">${R.hl.map(x=>`<li><span class="arr">${x.up?'▲':'▼'}</span><span>${esc(x.text)}</span></li>`).join('')}</ul>`:`<p class="muted small" style="margin:0">${R.p.used.length>=3?'지난주와 비슷한 패턴이에요.':'지난주 기록이 부족해서 비교하지 못했어요.'}</p>`}</section>`;
    h+=`<section class="metric c-love"><div class="hd"><h2>지금 챙길 것</h2></div>${todoList(R.todo)}</section>`;
    h+=chartCard('하루 리듬',rhythmChart(7),'c-sleep',lg('var(--pr-sleep)','밤잠')+lg('var(--pr-sleep)','낮잠(연하게)')+lg('var(--pr-feed)','분유',1)+lg('var(--pr-love)','모유',1)+lg('var(--pr-diaper)','기저귀')+lg('var(--night)','밤(19~7시)'),
      '막대가 잠이에요. 어두운 밤 구간에서 막대가 길게 이어질수록 밤잠이 자리 잡고 있다는 뜻이에요.');
    const rows=R.weeks.filter(x=>x.used.length>=3).map(x=>`<tr><td>${mdstr(x.days[0].ds)}~${mdstr(x.days[6].ds)}</td><td>${f1(x.avg('feeds'))}</td><td>${f0(x.avg('ml'))}</td><td>${f1(x.avg('sleep'))}</td><td>${f1(x.avg('naps'))}</td><td>${f1(x.avg('nap'))}</td><td>${f1(x.avg('wet'))}</td></tr>`);
    if(rows.length)h+=`<details class="card more"><summary>주별 숫자 보기</summary><div class="tbl"><table><thead><tr><th>기간</th><th>수유</th><th>분유ml</th><th>잠h</th><th>낮잠</th><th>낮잠h</th><th>소변</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="small muted">하루 평균이에요. 완전히 기록된 날(저녁 8시 이후까지 기록이 있는 날)만 넣었어요.</p></details>`;
  }else if(S.sub==='feed'){
    const f=R.sig[0];h+=metricCard(f,{tint:true});
    if(f.status!=='none'){
    h+=chartCard('하루 수유 횟수',barChart(w14.days,'feeds',{lo:g.feeds[0],hi:g.feeds[1]}),'c-feed','','연한 띠는 이 시기 보통 범위예요. 최근 14일.');
    if(w14.days.some(d=>d.ml>0))h+=chartCard('하루 분유량 (ml)',barChart(w14.days,'ml',{lo:g.ml[0],hi:g.ml[1]}),'c-feed');
    if(w14.days.some(d=>d.breastMin>0))h+=chartCard('하루 직수 시간 (분)',barChart(w14.days,'breastMin',{}),'c-feed');
    if(g.solids&&w14.days.some(d=>d.solids>0))h+=chartCard('하루 이유식 횟수',barChart(w14.days,'solids',{lo:g.solids[0],hi:g.solids[1]}),'c-feed');
    }
    h+=`<p class="notice">출처: AAP HealthyChildren.org 수유 권고, WHO. 모유수유는 양을 잴 수 없어 횟수·소변 기저귀·체중 증가로 판단해요.</p>`;
  }else if(S.sub==='sleep'){
    const s=R.sig[1];h+=metricCard(s,{tint:true});
    if(s.nap)h+=metricCard(s.nap,{icon:'nap'});
    if(s.night)h+=metricCard(s.night,{icon:'night',nochip:true});
    if(s.status!=='none'){
    h+=chartCard('하루 잠 시간',stackChart(w14.days,{lo:g.sleep[0],hi:g.sleep[1]}),'c-sleep',lg('var(--pr-sleep)','밤잠')+lg('var(--cm)','낮잠')+lg('var(--c)','권장 범위'),'최근 14일. 숫자는 하루 총 수면 시간이에요.');
    h+=chartCard('하루 리듬',rhythmChart(7),'c-sleep',lg('var(--pr-sleep)','밤잠')+lg('var(--pr-sleep)','낮잠(연하게)')+lg('var(--pr-feed)','분유',1)+lg('var(--pr-love)','모유',1)+lg('var(--pr-diaper)','기저귀'));
    const hp=hourPattern(14);if(hp)h+=chartCard('시간대별 잠든 비율',hourChart(hp),'c-sleep','','최근 14일 평균. 막대가 높을수록 그 시간에 자고 있는 경우가 많아요.');
    }
    h+=`<p class="notice">출처: 총 수면시간은 AASM 합의문(2016, 4개월 이상)과 미국 수면재단(NSF) 권고, 낮잠은 Zurich 종단연구(Pediatrics 2003)와 육아·수면 자료의 참고 범위예요. 3개월 이하는 개인차가 커서 낮잠을 판정하지 않아요.</p>`;
  }else if(S.sub==='diaper'){
    const d=R.sig[2];h+=metricCard(d,{tint:true});
    if(d.status!=='none')h+=chartCard('하루 기저귀 횟수',diaperChart(w14.days,{lo:g.wet}),'c-diaper',lg('var(--pr-diaper)','대변')+lg('var(--cm)','소변',0),'막대 위 숫자는 소변/대변 횟수예요. 최근 14일.');
    h+=`<p class="notice">출처: 소변 기저귀 하루 6개 안팎이 충분히 먹고 있다는 신호라는 일반 기준(AAP). 대변 횟수는 개인차가 커서 색과 굳기 변화를 더 중요하게 봐요.</p>`;
  }
  return h+disclaimer();
}

const growthRows=()=>S.records.filter(x=>x.t==='growth').sort((a,b)=>b.ts-a.ts);
function viewGrowth(){
  const k=S.gm,rows=growthRows().filter(x=>x[k]);
  let h=`<div class="seg" style="margin:4px 0 12px">${Object.entries(GM).map(([id,m])=>`<button data-gm="${id}" class="${k===id?'on':''}">${m.name}</button>`).join('')}</div>`;
  h+=`<section class="metric c-growth"><div class="hd"><span class="dot">${ico('growth')}</span><h2>${GM[k].name} 성장곡선 (${S.profile.gender==='F'?'여아':'남아'})</h2></div>${growthChart(k)}
   <div class="legend">${lg('var(--p-growth)','3~97 백분위')}${lg('var(--muted)','중앙값(50)')}${lg('var(--pr-growth)',esc(babyName()))}</div></section>`;
  const last=rows[0];
  if(last){const m=ageMonthsAt(last.ts),p=pctile(k,m,last[k]),s=p<3?'low':p>97?'high':'ok';
    let t=`<p style="margin:0">${dkey(last.ts)}에 잰 ${GM[k].name} ${last[k]}${GM[k].unit}는 같은 월령 아기 중 약 <b>${f0(p)} 백분위</b>(추정)예요. ${chip(s)}</p>
      <p class="small muted" style="margin:6px 0 0">${s==='ok'?'3~97 백분위 범위 안이에요. 한 시점의 순위보다, 곡선을 따라 꾸준히 크는지가 더 중요해요.':'일반 범위 밖이에요. 측정 오차일 수도 있으니 소아과에서 정확히 재고 상담해 보세요.'}</p>`;
    if(k==='w'){const ws=growthRows().filter(x=>x.w);
      if(ws.length>=2){const b=ws[1],a=ws[0],d=(a.ts-b.ts)/DAY;
        if(d>=7){const gpd=(a.w-b.w)*1000/d,mo=ageMonthsAt((a.ts+b.ts)/2),r=mo<3?[20,30]:mo<6?[15,20]:[10,15];
          const ss=gpd<r[0]?'low':gpd>r[1]+10?'high':'ok';
          t+=`<p style="margin:10px 0 0">직전 측정보다 하루 평균 <b>${f0(gpd)}g</b> 늘었어요(이 시기 보통 ${r[0]}~${r[1]}g). ${chip(ss)}</p>
          <p class="small muted" style="margin:4px 0 0">체중 증가 속도는 수유 방식과 성장 급등기에 따라 달라져요.</p>`}}}
    h+=`<section class="metric c-growth tint"><div class="hd"><h2>최근 측정 평가</h2></div>${t}</section>`;}
  h+=`<section class="metric c-growth"><div class="hd"><h2>측정 기록</h2><button class="btn sec mini" data-act="add">측정 추가</button></div>
   ${growthRows().map(x=>`<div class="rec"><span>${dkey(x.ts)} <span class="muted small">(${f1(ageMonthsAt(x.ts))}개월)</span></span><span>${x.w?x.w+'kg ':''}${x.h?x.h+'cm ':''}${x.hc?'머리 '+x.hc+'cm ':''}<button class="btn ghost mini" data-act="del" data-id="${x.id}" aria-label="${dkey(x.ts)} 측정 삭제">삭제</button></span></div>`).join('')||'<p class="muted small" style="margin:0">측정 기록이 없어요. 출생 때 체중·키·머리둘레부터 넣어 보세요.</p>'}</section>`;
  h+=`<p class="notice">성장곡선은 WHO 성장표준을 바탕으로 한 근사값이에요. 공식 백분위는 소아과 또는 질병관리청 소아청소년 성장도표(2017)로 확인하세요.</p>`;
  return h+disclaimer();
}
function openGrowth(){
  openSheet(`<h2>성장 측정 추가</h2><label for="aTs">측정일</label><input type="date" id="aTs" value="${dkey(Date.now())}">
   <label for="aW">체중 (kg)</label><input type="number" step="0.01" id="aW" inputmode="decimal">
   <label for="aH">키 (cm)</label><input type="number" step="0.1" id="aH" inputmode="decimal">
   <label for="aHc">머리둘레 (cm)</label><input type="number" step="0.1" id="aHc" inputmode="decimal">
   <div class="row" style="margin-top:16px"><button class="btn" data-act="savegrowth">저장</button><button class="btn ghost" data-act="closesheet2">닫기</button></div>`);
}
function saveGrowth(){
  const v=id=>{const e=$('#'+id);return e?e.value:''},num=id=>{const x=parseFloat(v(id));return isNaN(x)?null:x};
  const d=v('aTs').split('-').map(Number),w=num('aW'),h=num('aH'),hc=num('aHc');
  if(!d[0]||(!w&&!h&&!hc)){toast('체중·키·머리둘레 중 하나는 입력해 주세요');return}
  S.records.push({id:uid(),t:'growth',ts:new Date(d[0],d[1]-1,d[2],12).getTime(),w,h,hc});save();closeSheet();render(true);toast('저장했어요');
}

/* ===================== 가이드 ===================== */
function viewGuide(){
  const a=ageInfo(),g=stageFor(a.months);
  const nextMs=MS.find(x=>x.m>=a.months)||MS[MS.length-1];
  let h=`<div class="sec-h"><h2>이럴 땐 바로 병원에</h2></div><section class="metric c-diaper tint" style="background:var(--bad-soft)"><ul class="tips" style="margin:0">${REDFLAGS.map(x=>`<li>${x}</li>`).join('')}</ul></section>`;
  h+=`<div class="sec-h"><h2>${esc(g.label)}, 이렇게 해보세요</h2></div><div class="card"><ul class="tips" style="margin:0">${g.tips.map(x=>`<li>${x}</li>`).join('')}</ul><p class="small muted" style="margin:10px 0 0">깨어 있는 시간 일반 가이드: ${g.awake}</p></div>`;
  h+=`<div class="sec-h"><h2>접종과 건강검진</h2></div><div class="card c-sky"><p style="margin:0 0 10px">예방접종 전체 차수와 영유아 건강검진 8회는 <b>달력의 '목록'</b>에서 날짜 순서대로 한눈에 볼 수 있어요. 맞은 날짜를 적으면 그 날짜 칸에 표시돼요. 기준은 질병관리청 표준예방접종일정표와 건강검진 실시기준이에요.</p><div class="row"><button class="btn" data-act="callist">전체 목록 보기</button><button class="btn ghost" data-tab="cal">달력 열기</button></div></div>`;
  h+=`<div class="sec-h"><h2>발달 이정표</h2></div><div class="card"><p class="small muted" style="margin-top:0">해당 월령 아기 대부분이 하는 행동이에요(CDC 2022). 체크는 이 기기에만 저장돼요.</p>`;
  h+=MS.map(m=>`<details ${m.m===nextMs.m?'open':''}><summary>${m.m}개월 ${m.m===nextMs.m?'<span class="chip ok">지금 시기</span>':''}</summary>${m.items.map((t,i)=>{const id=m.m+'-'+i;return `<div class="cb"><input type="checkbox" id="ms-${id}" data-ms="${id}" ${S.ms[id]?'checked':''}><label for="ms-${id}">${t}</label></div>`}).join('')}</details>`).join('');
  h+=`<p class="small muted" style="margin:8px 0 0">여러 항목이 늦거나 한 번 하던 것을 못 하게 되면 다음 방문 때 소아과에 알려 주세요.</p></div>`;
  h+=`<div class="sec-h"><h2>안전 수면 (AAP)</h2></div><div class="card"><ul class="tips" style="margin:0"><li>항상 등을 대고 눕혀 재우기</li><li>단단하고 평평한 매트리스, 이불·베개·인형·범퍼 없이</li><li>아기 침대는 부모 방에, 같은 침대는 피하기 (최소 6개월까지 같은 방 권장)</li><li>너무 덥게 입히지 않기, 머리를 덮지 않기</li></ul></div>`;
  h+=`<details class="card more"><summary>참고한 자료</summary><ul class="tips small"><li>WHO Child Growth Standards (성장표준)</li><li>질병관리청 국가예방접종 표준 일정, 예방접종의 실시기준 및 방법 [별표 1]</li><li>영유아 건강검진: 건강검진 실시기준 [별표 3] (보건복지부 고시)</li><li>CDC "Learn the Signs. Act Early." 발달 이정표 2022 개정</li><li>AAP HealthyChildren.org 수유·수면·안전수면 권고</li><li>AASM(2016) 소아 수면시간 합의문, National Sleep Foundation</li><li>Iglowstein 외, Pediatrics 2003, Zurich 종단연구의 영유아 수면 시간 기준값</li></ul><p class="small muted">낮잠 횟수·시간 기준은 공식 가이드라인이 아니라 육아·수면 자료에서 흔히 쓰는 참고 범위예요.</p></details>`;
  return h+disclaimer();
}

/* ===================== 설정 ===================== */
function viewSettings(){
  const p=S.profile,n=S.records.filter(x=>x.t!=='growth').length;
  let h=`<div class="sec-h"><h2>설정</h2><button class="btn ghost mini" data-act="settings">닫기</button></div>`;
  h+=`<div class="card"><h2>아기 정보</h2><label for="pName">이름</label><input type="text" id="pName" value="${esc(p.name)}">
   <label for="pBirth">생년월일</label><input type="date" id="pBirth" value="${esc(p.birth)}">
   <label for="pGender">성별 (성장곡선 기준)</label><select id="pGender"><option value="M" ${p.gender!=='F'?'selected':''}>남아</option><option value="F" ${p.gender==='F'?'selected':''}>여아</option></select>
   <div style="margin-top:14px"><button class="btn" data-act="saveprofile">저장</button></div></div>`;
  h+=window.Sync?Sync.card():'';
  h+=`<div class="card"><h2>화면 색</h2><div class="seg" role="group" aria-label="화면 색">${[['light','밝게'],['dark','어둡게'],['auto','폰 설정 따르기']].map(([v,l])=>`<button data-act="theme" data-v="${v}" class="${(S.theme||'light')===v?'on':''}" aria-pressed="${(S.theme||'light')===v}">${l}</button>`).join('')}</div>
   <p class="small muted" style="margin:8px 0 0">기본은 폰이 다크 모드여도 크림색 파스텔로 보여요.</p></div>`;
  h+=`<div class="card"><h2>베이비타임 기록</h2><p class="muted small" style="margin-top:0">${n?`지금 ${n.toLocaleString('ko-KR')}건이 들어 있어요.`:'아직 가져온 기록이 없어요.'} 새로 내보낸 파일을 가져오면 겹치는 기록은 한 번만 들어가요.</p>
   <div class="row"><button class="btn" data-act="import">기록 가져오기</button><button class="btn ghost" data-act="sample">샘플 데이터 넣기</button>${S.records.some(x=>x.sample)?'<button class="btn ghost" data-act="clearsample">샘플 지우기</button>':''}</div>
   ${n?`<div class="row" style="margin-top:10px"><button class="btn sec" data-act="recs">가져온 기록 보기 (${n.toLocaleString('ko-KR')}건)</button></div>`:''}</div>`;
  h+=`<div class="card"><h2>백업과 복원</h2><p class="small muted" style="margin-top:0">가족 동기화를 켜지 않으면 모든 정보는 이 기기의 브라우저에만 저장돼요(서버로 전송되지 않음). 켜면 암호화한 사본이 가족 방에 저장돼요. 달력 체크도 함께 담겨요. 폰을 바꾸거나 앱을 지우기 전에 백업하세요.</p>
   <div class="row"><button class="btn sec" data-act="export">백업 파일 저장</button><button class="btn sec" data-act="importjson">백업 불러오기</button></div><input type="file" id="jsonFile" accept=".json,application/json" hidden></div>`;
  h+=`<div class="card"><h2>모두 지우기</h2><p class="small muted" style="margin-top:0">이 기기에 저장된 아기 정보, 기록, 달력 체크가 모두 지워져요. 가족 동기화 중이면 연결이 먼저 끊기고, 가족 폰과 서버의 기록은 그대로 남아요.</p><button class="btn danger" data-act="reset">전체 삭제</button></div>`;
  return h;
}

/* ===================== 가져오기 시트 ===================== */
const recDesc=x=>{
  const tm=tstr(x.ts),dd=mdstr(x.ts)+' '+tm;
  if(x.t==='feed')return [dd,x.sub==='breast'?'모유 '+(x.min||0)+'분':x.sub==='solid'?'이유식':(x.sub==='expr'?'유축 ':'분유 ')+(x.ml||0)+'ml'];
  if(x.t==='sleep'){const m=Math.round((x.end-x.ts)/6e4);return [dd+'~'+tstr(x.end),(x.nk==='n'?'밤잠 ':'낮잠 ')+(m>=60?Math.floor(m/60)+'시간 ':'')+(m%60?m%60+'분':'')]}
  if(x.t==='diaper')return [dd,x.sub==='both'?'소변+대변':x.sub==='poo'?'대변':'소변'];
  if(x.t==='med')return [dd,'투약 '+(x.name||'')];
  return [dd,'기록']};
function openRecs(){
  const all=S.records.filter(x=>x.t!=='growth').sort((a,b)=>b.ts-a.ts),list=all.slice(0,40);
  openSheet(`<h2>가져온 기록 ${all.length.toLocaleString('ko-KR')}건</h2>
   <p class="small muted" style="margin:0 0 8px">${all.length>40?'가장 최근 40건만 보여요. ':''}잘못 들어온 기록은 하나씩 지울 수 있어요. 몸무게·키는 분석의 '성장'에서 관리해요.</p>
   <div id="recList">${list.map(x=>{const [a,b]=recDesc(x);return `<div class="rec"><span><b>${esc(b)}</b><br><span class="muted small">${esc(a)}</span></span><button class="btn ghost mini" data-act="delrec" data-id="${x.id}" aria-label="${esc(a+' '+b)} 삭제">삭제</button></div>`}).join('')||'<p class="muted small">기록이 없어요.</p>'}</div>
   <div class="row" style="margin-top:14px">${all.length?'<button class="btn danger" data-act="clearrecs">가져온 기록 모두 지우기</button>':''}<button class="btn ghost" data-act="closesheet2">닫기</button></div>`);
}
function openImport(){
  openSheet(`<h2>베이비타임 기록 가져오기</h2>
   <ol class="tips" style="margin-top:0"><li>베이비타임에서 기록 내보내기(데이터 내보내기)로 파일을 받아요.</li><li>받은 <b>.zip 또는 .txt 파일 그대로</b> 아래에서 골라요. 여러 개를 한 번에 골라도 돼요.</li><li>읽은 결과를 확인하고 '추가하기'를 눌러요. 겹치는 기록은 한 번만 들어가요.</li></ol>
   <label for="impFile">파일 선택</label><input type="file" id="impFile" multiple accept=".zip,.txt,.csv,application/zip,text/plain,text/csv">
   <details style="margin-top:10px"><summary>파일 대신 텍스트 붙여넣기</summary><textarea id="impText" placeholder="예) 2026-12-01 14:30 분유 120ml&#10;2026-12-01 15:00~16:20 수면&#10;2026-12-01 16:30 기저귀 소변"></textarea>
   <div style="margin-top:8px"><button class="btn sec" data-act="parse">읽어보기</button></div></details>
   <div id="impResult" aria-live="polite"></div>
   <div class="row" style="margin-top:14px"><button class="btn ghost" data-act="closesheet2">닫기</button></div>`);
}
/* ===================== 베이비타임 가져오기 (유연 파서) ===================== */
const TOK=/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?|(\d{1,2})\s*월\s*(\d{1,2})\s*일|(오전|오후|AM|PM|am|pm)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(오전|오후|AM|PM|am|pm)?|(오전|오후)\s*(\d{1,2})\s*시(?!간)\s*(?:(\d{1,2})\s*분)?/g;
function parseText(text){
  const out=[],stat={feed:0,sleep:0,diaper:0,growth:0,skipped:0},seen=new Set();
  let cur=null;const yNow=new Date().getFullYear();
  for(let raw of text.split(/\r?\n/)){
    const line=raw.replace(/["']/g,'').replace(/[\t,;|]+/g,' | ').trim();if(!line)continue;
    const dts=[];let lineDate=cur,hadTime=false;
    for(const m of line.matchAll(TOK)){
      if(m[1]){lineDate=new Date(+m[1],+m[2]-1,+m[3]);cur=lineDate}
      else if(m[4]){lineDate=new Date(yNow,+m[4]-1,+m[5]);cur=lineDate}
      else{let hh,mm,ap;
        if(m[7]!==undefined){hh=+m[7];mm=+m[8];ap=m[6]||m[9]}else{hh=+m[11];mm=m[12]?+m[12]:0;ap=m[10]}
        if(ap){const pm=/오후|PM|pm/.test(ap);if(pm&&hh<12)hh+=12;if(!pm&&hh===12)hh=0}
        hadTime=true;if(lineDate)dts.push({ms:new Date(lineDate.getFullYear(),lineDate.getMonth(),lineDate.getDate(),hh,mm).getTime(),amb:!ap&&hh<=12,d:lineDate,hh,mm})}
    }
    const rest=line.replace(TOK,' ');
    let ty=null;
    if(/체중|몸무게|신장|(^|[\s|])키\s*[:\d]|머리\s*둘레|두위/.test(rest))ty='growth';
    else if(/수면|낮잠|밤잠|잠|sleep|nap/i.test(rest))ty='sleep';
    else if(/기저귀|소변|대변|응가|똥|배변|pee|poo|diaper|(^|[\s|])쉬([\s|]|$)/i.test(rest))ty='diaper';
    else if(/분유|조제|젖병|모유|직수|수유|유축|이유식|formula|breast|bottle|feed|solid/i.test(rest))ty='feed';
    if(!ty){if(hadTime)stat.skipped++;continue}
    const mlm=rest.match(/(\d+(?:\.\d+)?)\s*(?:ml|mL|ML|㎖|cc)/);const ml=mlm?+mlm[1]:undefined;
    let rec=null;
    if(ty==='growth'){
      const dm=line.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);const d=dm?new Date(+dm[1],+dm[2]-1,+dm[3],12):(cur?new Date(cur.getFullYear(),cur.getMonth(),cur.getDate(),12):null);
      if(!d){stat.skipped++;continue}
      const num=(re)=>{const m=rest.match(re);return m?+m[1]:null};
      let w=num(/(\d+(?:\.\d+)?)\s*kg/i),h=null,hc=null;
      const cms=[...rest.matchAll(/(\d+(?:\.\d+)?)\s*cm/gi)].map(m=>+m[1]);
      if(/머리\s*둘레|두위/.test(rest)){hc=cms[0]??null}else if(/신장|키/.test(rest)){h=cms[0]??null}
      if(w==null&&/체중|몸무게/.test(rest)){const m=rest.match(/(?:체중|몸무게)\D*(\d+(?:\.\d+)?)/);if(m&&+m[1]>1&&+m[1]<30)w=+m[1]}
      if(!w&&!h&&!hc){stat.skipped++;continue}
      rec={t:'growth',ts:d.getTime(),w,h,hc};
    }else{
      if(!dts.length){stat.skipped++;continue}
      let ts=dts[0].ms;
      if(ty==='sleep'){
        let end=null;const e=dts[1];
        if(e){
          if(e.amb){ // 오전/오후 표시가 없는 종료 시각: 시작 이후 가장 가까운 시각으로 해석
            for(let k=0;k<6;k++){const c=new Date(e.d.getFullYear(),e.d.getMonth(),e.d.getDate(),e.hh,e.mm).getTime()+k*12*H;if(c>ts){end=c;break}}
          }else{end=e.ms;if(end<=ts)end+=DAY}
        }else{const dh=rest.match(/(\d+(?:\.\d+)?)\s*시간(?:\s*(\d+)\s*분)?/),dm=rest.match(/(\d+)\s*(?:분|min)/);
          const mins=dh?+dh[1]*60+(+dh[2]||0):dm?+dm[1]:null;if(mins)end=ts+mins*6e4}
        if(!end||end-ts>20*H||end<=ts){stat.skipped++;continue}
        rec={t:'sleep',ts,end};
        if(/밤잠/.test(rest))rec.nk='n';else if(/낮잠/.test(rest))rec.nk='d';
      }else if(ty==='diaper'){
        const both=/둘\s*다|both/i.test(rest)||(/소변|쉬|pee/i.test(rest)&&/대변|응가|똥|poo/i.test(rest));
        const poo=/대변|응가|똥|배변|poo/i.test(rest);
        rec={t:'diaper',ts,sub:both?'both':poo?'poo':'pee'};
      }else{
        if(/이유식|solid/i.test(rest))rec={t:'feed',sub:'solid',ts};
        else if(/유축|pump/i.test(rest)&&!/수유|젖병|bottle|feed/i.test(rest)){stat.skipped++;continue}
        else{
          const dh=rest.match(/(\d+)\s*(?:분|min)/);
          let sub=/분유|조제|formula/i.test(rest)?'formula':/모유|직수|breast/i.test(rest)?(ml?'expr':'breast'):(ml?'formula':'breast');
          rec={t:'feed',sub,ts};if(ml&&sub!=='breast')rec.ml=ml;if(sub==='breast'&&dh){const tot=rest.match(/총\s*(\d+)\s*분/);rec.min=tot?+tot[1]:+dh[1]}
        }
      }
    }
    const key=[rec.t,rec.ts,rec.end||'',rec.sub||'',rec.ml||'',rec.w||'',rec.h||''].join('|');
    if(seen.has(key))continue;seen.add(key);
    rec.id=uid();out.push(rec);stat[rec.t]++;
  }
  return{out,stat};
}
/* 베이비타임 "데이터 내보내기" 파일(.txt, 블록 형식) 전용 파서 */
function parseExport(text){
  const out=[],stat={feed:0,sleep:0,diaper:0,growth:0,med:0,skipped:0},seen=new Set();
  const DT=/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/g;
  for(const blk of text.split(/^=+\s*$/m)){
    const b=blk.trim();if(!b)continue;
    const lines=b.split(/\r?\n/);
    const times=[...lines[0].matchAll(DT)].map(m=>{let h=+m[4];const pm=m[6]==='PM';if(pm&&h<12)h+=12;if(!pm&&h===12)h=0;return new Date(+m[1],+m[2]-1,+m[3],h,+m[5]).getTime()});
    if(!times.length)continue;
    const f={};for(const l of lines.slice(1)){const i=l.indexOf(':');if(i>0)f[l.slice(0,i).trim()]=l.slice(i+1).trim()}
    const kind=f['기록 종류']||'',num=k=>{const m=(f[k]||'').match(/(\d+(?:\.\d+)?)/);return m?+m[1]:null};
    const ts=times[0];let rec=null;
    if(/^모유/.test(kind))rec={t:'feed',sub:'breast',ts,min:num('소요시간')||((num('모유 왼쪽 시간')||0)+(num('모유 오른쪽 시간')||0))||undefined};
    else if(kind==='분유')rec={t:'feed',sub:'formula',ts,ml:num('분유 총 양(ml)')||undefined};
    else if(kind==='이유식')rec={t:'feed',sub:'solid',ts};
    else if(kind==='낮잠'||kind==='밤잠'){let e=times[1];if(!e){const d=num('소요시간');if(d)e=ts+d*6e4}
      if(!e||e<=ts){stat.skipped++;continue}rec={t:'sleep',ts,end:e,nk:kind==='밤잠'?'n':'d'}}
    else if(kind==='기저귀'){const s=f['배변 형태']||'';rec={t:'diaper',ts,sub:/둘/.test(s)?'both':/대변/.test(s)?'poo':'pee'}}
    else if(kind==='투약')rec={t:'med',ts,name:f['약 종류']||'투약'};
    else{stat.skipped++;continue}
    const key=[rec.t,rec.ts,rec.end||'',rec.sub||'',rec.ml||'',rec.name||''].join('|');
    if(seen.has(key))continue;seen.add(key);rec.id=uid();out.push(rec);stat[rec.t]++;
  }
  return{out,stat};
}
function loadJSZip(){return window.JSZip?Promise.resolve():new Promise((res,rej)=>{const s=document.createElement('script');s.src='lib/jszip.min.js';s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
async function importFiles(files){
  const box=$('#impResult');box.innerHTML='<p class="small muted">파일 읽는 중…</p>';let all='';
  try{
    for(const f of files){
      if(/\.zip$/i.test(f.name)||f.type==='application/zip'||f.type==='application/x-zip-compressed'){
        await loadJSZip();const z=await JSZip.loadAsync(f);
        const names=Object.keys(z.files).filter(n=>/\.txt$/i.test(n)&&!z.files[n].dir);
        const asc=names.filter(n=>/_asc\.txt$/i.test(n)),use=asc.length?asc:names.slice(0,1);
        for(const n of use)all+='\n'+await z.files[n].async('string');
      }else all+='\n'+await f.text();
    }
  }catch(e){box.innerHTML='<p class="small" style="color:var(--bad)">파일을 읽지 못했어요. 압축을 풀어서 txt 파일을 직접 선택해 보세요.</p>';return}
  $('#impText').value=all.replace(/^﻿/,'').trim();runParse();
}

let pending=null;
function runParse(){
  const t=$('#impText').value;if(!t.trim()){$('#impResult').innerHTML='<p class="small muted">텍스트를 붙여넣거나 파일을 선택해 주세요.</p>';return}
  const {out,stat}=/기록 종류\s*:/.test(t)?parseExport(t):parseText(t);
  const exist=new Set(S.records.map(x=>[x.t,x.ts,x.end||'',x.sub||'',x.ml||'',x.w||'',x.h||''].join('|')));
  const fresh=out.filter(r=>!exist.has([r.t,r.ts,r.end||'',r.sub||'',r.ml||'',r.w||'',r.h||''].join('|')));
  pending=fresh;
  $('#impResult').innerHTML=`<div class="refbox" style="margin-top:12px"><b>읽은 결과</b><br>수유 ${stat.feed}, 수면 ${stat.sleep}, 기저귀 ${stat.diaper}, 성장 ${stat.growth}${stat.med?`, 투약 ${stat.med}`:''}<br>새로 추가될 기록 ${fresh.length}건 (중복 ${out.length-fresh.length}건 제외), 읽지 못한 줄 ${stat.skipped}줄
   ${fresh.length?`<div style="margin-top:10px"><button class="btn" data-act="applyimport">${fresh.length}건 추가하기</button></div>`:''}
   ${out.length===0?'<p class="small muted" style="margin:8px 0 0">인식된 기록이 없어요. 한 줄에 날짜·시간·종류가 함께 있는 형식인지 확인해 주세요.</p>':''}</div>`;
}

/* ===================== 샘플 데이터 (체험용) ===================== */
function sampleData(){
  let seed=42;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const recs=[],now=Date.now(),today=startOfDay(now),at=(ds,h)=>Math.round(ds+h*H),put=r=>{if((r.end||r.ts)<=now)recs.push(Object.assign({sample:1},r))};
  for(let d=-14;d<=0;d++){
    const ds=today+d*DAY;
    // 낮 수유 6번 + 밤 수유 1번, 수유마다 소변 기저귀
    for(const [h,night] of [[5.8,0],[8.9,0],[12,0],[15.2,0],[18.3,0],[21,0],[2.7,1]]){
      const t=h+(rnd()-.5)*.7;
      put({t:'feed',sub:'formula',ts:at(ds,t),ml:Math.round((115+rnd()*35)/5)*5});
      put({t:'diaper',sub:rnd()<.22?'both':'pee',ts:at(ds,t+.3)});
    }
    if(rnd()<.8)put({t:'diaper',sub:'poo',ts:at(ds,9+rnd()*7)});
    // 낮잠 4번(낮잠 종류 표시), 밤잠 2토막(밤 수유로 끊김)
    for(const [h,mins] of [[9.7,85],[13,100],[16.2,60],[19,40]]){const s=h+(rnd()-.5)*.5,m=mins+(rnd()-.5)*30;put({t:'sleep',nk:'d',ts:at(ds,s),end:at(ds,s+m/60)})}
    put({t:'sleep',nk:'n',ts:at(ds,21.5+rnd()*.3),end:at(ds+DAY,2.5+(rnd()-.5)*.4)});
    put({t:'sleep',nk:'n',ts:at(ds+DAY,3.1+rnd()*.3),end:at(ds+DAY,5.7+(rnd()-.5)*.3)});
  }
  const b=birthMs();
  recs.push({t:'growth',ts:b+12*H,w:3.35,h:50.5,hc:34.5,sample:1},{t:'growth',ts:b+30*DAY,w:4.65,h:54.6,hc:37.4,sample:1},{t:'growth',ts:b+64*DAY,w:5.75,h:58.2,hc:39.2,sample:1});
  return recs.filter(r=>r.ts>=b-DAY).map(r=>Object.assign({id:uid()},r));
}

/* ===================== 이벤트 ===================== */
document.addEventListener('click',e=>{
  const bg=e.target.closest('.sheet-bg');if(bg&&e.target===bg){closeSheet();return}
  const el=e.target.closest('[data-tab],[data-sub],[data-act],[data-gm]');if(!el)return;
  if(el.dataset.tab||el.dataset.sub){
    const nt=el.dataset.tab||'analysis';
    if(nt!==S.tab&&S.tab!=='settings')S.prev=S.tab;
    S.tab=nt;if(el.dataset.sub)S.sub=el.dataset.sub;
    save();render();return}
  if(el.dataset.gm){S.gm=el.dataset.gm;save();render(true);return}
  const a=el.dataset.act;
  if(a==='settings'){if(S.tab==='settings')S.tab=S.prev&&S.prev!=='settings'?S.prev:'home';else{S.prev=S.tab;S.tab='settings'}save();render();}
  else if(a==='import')openImport();
  else if(a==='recs')openRecs();
  else if(a==='theme'){S.theme=el.dataset.v;save();render(true)}
  else if(a==='delrec'){if(!el.dataset.ok){el.dataset.ok=1;el.textContent='한 번 더';return}S.records=S.records.filter(x=>x.id!==el.dataset.id);save();openRecs();render(true);toast('지웠어요')}
  else if(a==='clearrecs'){if(!el.dataset.ok){el.dataset.ok=1;el.textContent='정말 모두 지울까요? 한 번 더';return}const n=S.records.filter(x=>x.t!=='growth').length;S.records=S.records.filter(x=>x.t==='growth');save();closeSheet();render(true);toast(n+'건을 지웠어요 (몸무게·키 기록은 그대로예요)')}
  else if(a==='callist'){if(window.Cal&&Cal.openList)Cal.openList();S.tab='cal';save();render()}
  else if(a==='add')openGrowth();
  else if(a==='savegrowth')saveGrowth();
  else if(a==='closesheet2')closeSheet();
  else if(a==='del'){if(!el.dataset.ok){el.dataset.ok=1;el.textContent='한 번 더';return}S.records=S.records.filter(x=>x.id!==el.dataset.id);save();render(true)}
  else if(a==='sample'){if(S.records.some(x=>!x.sample&&x.t!=='growth')&&!el.dataset.ok){el.dataset.ok=1;el.textContent='실제 기록이 있어요. 한 번 더 누르면 샘플을 추가';return}
    S.records.push(...sampleData());S.tab='analysis';S.sub='sum';save();closeSheet();render();toast('샘플 데이터를 넣었어요. 설정에서 지울 수 있어요')}
  else if(a==='clearsample'){S.records=S.records.filter(x=>!x.sample);save();render(true);toast('샘플 데이터를 지웠어요')}
  else if(a==='reset'){if(!el.dataset.ok){el.dataset.ok=1;el.textContent='정말 전부 삭제? 한 번 더 누르세요';return}
    if(window.Sync&&Sync.on())Sync.leave();S=defaults();save();render()}
  else if(a==='saveprofile'){const n=$('#pName').value.trim()||'우리 아기',b=$('#pBirth').value;
    if(b)S.profile.birth=b;S.profile.name=n;S.profile.gender=$('#pGender').value;if(S.tab==='settings')S.tab=S.prev&&S.prev!=='settings'?S.prev:'home';save();render();toast('저장했어요')}
  else if(a==='parse')runParse();
  else if(a==='applyimport'&&pending){const n=pending.length;S.records.push(...pending);pending=null;S.tab='analysis';S.sub='sum';save();closeSheet();render();toast(`${n}건을 추가했어요`)}
  else if(a==='export'){const blob=new Blob([JSON.stringify(S)],{type:'application/json'});const u=URL.createObjectURL(blob);
    const l=document.createElement('a');l.href=u;l.download=`seungwoo-backup-${dkey(Date.now())}.json`;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
  else if(a==='importjson'){if(window.Sync&&Sync.on()&&!confirm('가족 동기화 중이에요. 백업을 불러오면 그 내용이 가족 폰에도 반영돼요. 계속할까요?'))return;$('#jsonFile').click()}
  else if(a&&a.indexOf('sync')===0&&window.Sync)Sync.act(a,el);
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.ms){S.ms[t.dataset.ms]=t.checked;save();return}
  if(t.id==='impFile'&&t.files.length){importFiles([...t.files])}
  if(t.id==='jsonFile'&&t.files[0]){const r=new FileReader();r.onload=()=>{try{const j=JSON.parse(r.result);if(!Array.isArray(j.records))throw 0;S=Object.assign(defaults(),j);if(!TAB_IDS.includes(S.tab))S.tab='home';migrateVax();save();render();toast('백업을 불러왔어요')}catch(_){alert('백업 파일을 읽을 수 없어요.')}};r.readAsText(t.files[0])}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
render();
if(window.Sync)Sync.offerJoin();
