import * as B from "./backend.js";
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),won=n=>Number(n).toLocaleString('ko-KR')+'원';
const W=[['1kg 미만',1000],['2kg~5kg',2000],['5kg~10kg',3000]],CATS=['가구','생활·주방','디지털','책·취미','스포츠','의류·잡화','기타'];
const H=36e5;let raw={requests:[],listings:[],orders:[]},got1={},items=[],user=null,member=null,mode='join',after=null,shots=Array(6).fill(null),step=1,ang=0,aid=null,cat='전체',tab='wait',open=null,timer;
// 신청 정보와 메인화면 상품을 합쳐서 화면에 쓰는 목록으로 만들기
function merge(){const by=(a,k='id')=>Object.fromEntries(a.map(x=>[x[k],x])),l=by(raw.listings),o=by(raw.orders);
 items=raw.requests.map(x=>{const y=l[x.id];return{...x,mine:x.uid===user?.uid,price:y?.price??x.buy,buyer:o[x.id],okAt:y?.okAt,status:x.status!=='live'?x.status:!y?'live':y.status==='down'?'no':y.status}})}
const ERR={'auth/email-already-in-use':'이미 가입한 이메일이에요. 로그인해 주세요.','auth/invalid-email':'이메일 주소를 확인해 주세요.','auth/weak-password':'비밀번호를 더 길게 만들어 주세요.','auth/invalid-credential':'이메일이나 비밀번호가 맞지 않아요.','auth/wrong-password':'비밀번호가 맞지 않아요.','auth/user-not-found':'가입하지 않은 이메일이에요.','auth/too-many-requests':'시도가 너무 많았어요. 잠시 뒤에 다시 해주세요.','auth/network-request-failed':'인터넷 연결을 확인해 주세요.','unavailable':'인터넷 연결을 확인해 주세요.','permission-denied':'그 사이에 상태가 바뀌었어요. 새로고침하고 다시 해주세요.','moya/push':'알림을 켜지 못했어요. 잠시 뒤에 다시 해주세요.','messaging/permission-blocked':'알림이 차단돼 있어요. 휴대폰 설정에서 모야 알림을 허용해 주세요.','moya/changed':'그 사이에 상태가 바뀌었어요. 다시 확인해 주세요.','resource-exhausted':'오늘 쓸 수 있는 양을 넘었어요. 내일 다시 해주세요.'};
const why=e=>{console.error(e);return ERR[e?.code]||'처리하지 못했어요. 잠시 뒤에 다시 해주세요.'};
let busy=false;const run=async(btn,fn,bad)=>{if(busy)return false;busy=true;if(btn)btn.disabled=true;try{await fn();return true}catch(e){const t=why(e);bad?fail(bad,t):toast(t);return false}finally{busy=false;if(btn)btn.disabled=false}};
const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600)};
const PC={},img=(s,a)=>/^data:image\/jpeg;base64,/.test(s||'')?`<img src="${esc(s)}" alt="${esc(a)}">`:'';
const pic=x=>img(x.thumb,x.name);
const load=(id,then)=>{if(PC[id])return;PC[id]='wait';B.photos(id).then(p=>{PC[id]=p;then()}).catch(e=>{delete PC[id];toast(why(e))})};
const ago=t=>{const m=Math.max(0,(Date.now()-t)/6e4|0);return m<1?'방금':m<60?m+'분 전':m<1440?(m/60|0)+'시간 전':(m/1440|0)+'일 전'};

function home(){
 $('cats').innerHTML=['전체',...CATS].map(c=>`<button data-cat="${c}" aria-pressed="${c===cat}">${c}</button>`).join('');
 const q=$('q').value.trim().toLowerCase(),s=$('sort').value;
 const L=raw.listings.filter(x=>['on','held'].includes(x.status)&&(cat==='전체'||x.cat===cat)&&x.name.toLowerCase().includes(q)).sort((a,b)=>s==='low'?a.price-b.price:s==='high'?b.price-a.price:b.okAt-a.okAt);
 $('grid').innerHTML=L.map(x=>`<button class="card ${x.status==='held'?'held':''}" data-item="${esc(x.id)}"><div class="pic">${pic(x)}${x.status==='held'?'<span class="state">예약 중</span>':''}<span class="won">${won(x.price)}</span></div><h3>${esc(x.name)}</h3><p class="dim">${esc(x.cat)}, ${ago(x.okAt)}</p></button>`).join('');
 $('load').hidden=!!got1.listings;$('none').hidden=L.length>0||!got1.listings;$('none').querySelector('h3').textContent=q||cat!=='전체'?'조건에 맞는 상품이 없어요':'아직 올라온 상품이 없어요';
}
const cost=x=>W[x.w][1],net=(x,n=x.buy)=>n-(x.fee==='cut'?cost(x):0),owed=x=>!!x.done&&!x.sent,end=x=>x.at+10*H;
const when=t=>new Date(t).toLocaleString('ko-KR',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'});
const left=t=>{const m=Math.ceil((t-Date.now())/6e4);return m>0?`승인 마감까지 ${m>=60?(m/60|0)+'시간 ':''}${m%60}분`:'10시간이 지났어요. 먼저 처리해 주세요.'};
const due=x=>`<p class="due ${end(x)<Date.now()?'late':''}" data-due="${end(x)}">${left(end(x))}</p>`;
const how=x=>x.fee==='cut'?'상품값에서 빼기':x.paid?'결제 완료':'결제 전';
const placeOf=x=>x.addr?`${x.addr} ${x.unit}, ${x.spot}`:x.place;
const info=(x,adm)=>{const d=[['무게',W[x.w][0]],['수거비용',won(cost(x))+(x.fee?', '+how(x):'')]],add=(k,v,b)=>d.push([k,v,b]);
 if(placeOf(x))add('수거 위치',placeOf(x),1);if(x.door)add('공동현관',x.door);if(x.memo)add('참고',x.memo);if(adm)add('판매자',`${x.who||'이름 없음'}, ${x.tel}`);
 if(x.done)add('수거',x.picked?'수거 완료':'수거 전');if(x.buy)add(x.done?'상품값':'제시 금액',won(x.buy));if(x.done)add(adm?(x.sent?'보낸 금액':'보낼 금액'):'정산 금액',won(net(x)),1);
 if(adm&&x.done)add('메인화면 가격',won(x.price));if(adm&&x.buyer)add('구매자',`${x.buyer.who}, ${x.buyer.tel}`,1);
 return `<dl>${d.map(([k,v,b])=>`<dt>${k}</dt><dd>${b?`<b>${esc(v)}</b>`:esc(v)}</dd>`).join('')}</dl>`};
const phase=x=>x.sent?['정산 완료','on',`${won(net(x))}을 보내드렸어요.`,4]:x.done?['정산 중','wait',`곧 ${won(net(x))}이 계좌로 정산돼요.`,3]:x.status==='offer'?['승인됨','on','운영자가 금액을 제시했어요. 확인하고 골라주세요.',2]:x.status==='dec'?['거절함','','제시 금액을 거절해서 판매가 취소됐어요.',0]:x.status==='no'?['반려','','이번 상품은 승인되지 않았어요.',0]:['승인 대기','wait',`늦어도 ${when(end(x))}까지 승인 결과를 알려드려요.`,1];
function my(){
 if(!user){$('mine').innerHTML='';$('buys').innerHTML='';return}
 $('buys').innerHTML=(o=>o.length?`<h2 style="margin-top:36px">구매 신청한 상품</h2><div class="rows">${o.map(x=>`<article class="act" style="border:1.5px solid var(--line);border-radius:14px;padding:14px"><div style="flex:1 1 200px"><h3>${esc(x.title)}</h3><p class="dim">${x.state==='done'?'구매가 끝났어요.':'운영자가 곧 연락드려요.'}</p></div><b>${won(x.price)}</b></article>`).join('')}</div>`:'')(raw.orders.filter(x=>x.uid===user.uid).sort((a,b)=>b.at-a.at));
 const L=items.filter(x=>x.mine).sort((a,b)=>b.at-a.at);
 $('mine').innerHTML=L.map(x=>{const [t,c,m,n]=phase(x);
 return `<article class="row"><div class="pic">${pic(x)}</div><div><span class="st ${c}">${t}</span><h3>${esc(x.name)}</h3><p class="dim">${m}</p>${n?`<div class="prog" role="img" aria-label="4단계 중 ${n}단계">${[1,2,3,4].map(k=>`<i class="${k<=n?'hit':''}"></i>`).join('')}</div>`:''}${info(x)}</div>${x.status==='offer'?`<div class="act"><button class="go" data-offer="${esc(x.id)}">제시 금액 확인하기</button></div>`:''}</article>`}).join('')||'<div class="empty"><h3>올린 상품이 없어요</h3><button class="go" data-go="sell">상품 올리기</button></div>';
}
const SK='moya-seen';let seen=[];try{seen=JSON.parse(localStorage.getItem(SK))||[]}catch{}
const news=()=>items.filter(x=>x.mine&&(x.status==='offer'||(x.sent||x.status==='no'&&!x.done)&&!seen.includes(x.id+(x.sent?1:0))));
function bell(){const L=news(),x=L[0],v=location.hash.slice(1);$('mbadge').textContent=L.length;$('mbadge').hidden=!L.length;$('bell').hidden=!x||v==='admin';if(x){$('bellT').textContent=x.status==='offer'?`‘${x.name}’ 승인됐어요. ${won(x.buy)}을 제시했어요.`:x.sent?`‘${x.name}’ ${won(net(x))} 정산이 끝났어요.`:`‘${x.name}’ 상품이 반려됐어요.`;$('bellB').dataset.id=x.id}}
const TABS={wait:'승인 대기',offer:'판매자 답변 대기',pay:'정산 대기',on:'판매 중',held:'구매 신청',sold:'판매 완료',no:'반려·거절'},inTab=(x,s)=>s==='pay'?owed(x):s==='no'?['no','dec'].includes(x.status):x.status===s;
const sumText=(x,n)=>!n?'판매자에게 제시할 금액을 입력해 주세요.':n<=cost(x)?`수거비용 ${won(cost(x))}보다 높지 않아서 판매자가 ‘상품값에서 빼기’를 고를 수 없어요.`:`판매자가 수거비용을 결제하면 ${won(n)}, 상품값에서 빼면 ${won(n-cost(x))}을 보내게 돼요.`;
function admin(){
 $('tabs').innerHTML=Object.keys(TABS).map(s=>`<button data-tab="${s}" aria-pressed="${s===tab}">${TABS[s]} ${items.filter(x=>inTab(x,s)).length}</button>`).join('');
 const keep={};document.querySelectorAll('[data-price]').forEach(e=>keep[e.dataset.price]=e.value);
 const L=items.filter(x=>inTab(x,tab)).sort((a,b)=>tab==='wait'?a.at-b.at:tab==='pay'?a.done-b.done:b.at-a.at);
 $('list').innerHTML=L.map(x=>{const i=esc(x.id),v=keep[x.id]??(x.price?x.price.toLocaleString('ko-KR'):''),b=(a,t,c='')=>`<button data-act="${a}" data-id="${i}" class="${c}">${t}</button>`;
 const p=`<div class="price"><input id="p-${i}" data-price="${i}" inputmode="numeric" aria-label="가격" placeholder="가격 입력" value="${esc(v)}"><span>원</span></div>`;
 const pk=b('pick',x.picked?'수거 취소':'수거 완료로 표시')+(x.fee==='sep'&&!x.paid?b('fee','수거비 결제 확인'):'');
 const acts=tab==='pay'?`<div class="sum">${x.bank?`${esc(x.bank.name)} <b>${esc(x.bank.no)}</b><br>예금주 ${esc(x.bank.who)}`:'계좌 정보가 없어요. 판매자에게 연락해 주세요.'}${x.picked?'':'<br><span class="bad">아직 수거하지 않은 상품이에요.</span>'}</div>`+b('sent',`${won(net(x))} 정산 완료로 표시`,'go')+(x.bank?b('copy','계좌번호 복사'):'')+pk:{wait:p+`<p class="sum" id="sum-${i}">${sumText(x,+v.replace(/\D/g,''))}</p>`+b('ok','이 금액으로 승인하기','go')+b('no','반려','no'),offer:b('redo','제시 취소하고 가격 다시 정하기'),on:p+b('set','메인화면 가격 변경')+pk+b('sold','판매 완료')+b('no','내리기','no'),held:b('sold','판매 완료','go')+b('back','신청 취소하고 다시 판매')+pk,sold:pk+b('back','다시 판매'),no:x.done?b('back','다시 판매'):b('redo','가격 다시 정하기'),dec:b('redo','금액 다시 제시하기')}[x.status];
 const line=x.status==='wait'?due(x):x.status==='offer'?`<p class="due">${ago(x.offerAt)} 금액을 제시했어요</p>`:owed(x)?`<p class="due">${ago(x.done)} 판매자가 받아들였어요</p>`:x.status==='dec'?'<p class="due late">판매자가 금액을 거절했어요</p>':'';
 return `<article class="row"><div class="pic">${pic(x)}</div><div><h3>${esc(x.name)}</h3><p class="dim">${esc(x.cat)}, ${ago(x.at)} 신청</p>${line}<p style="margin-top:6px;white-space:pre-wrap">${esc(x.desc)}</p>${info(x,1)}</div><div class="shots" style="grid-column:1/-1;margin:0">${Array.isArray(PC[x.id])?PC[x.id].map(p=>`<a href="#admin" data-zoom="${i}"><div>${img(p.data,p.ang)}</div></a>`).join(''):`<button data-pics="${i}" style="position:static;width:auto;padding:8px 16px;background:var(--soft);color:inherit">${PC[x.id]?'불러오는 중':'사진 모두 보기'}</button>`}</div><div class="act">${acts}</div></article>`}).join('')||`<div class="empty"><h3>${TABS[tab]} 상품이 없어요</h3></div>`;
}
setInterval(()=>document.querySelectorAll('[data-due]').forEach(e=>{const t=+e.dataset.due;e.textContent=left(t);e.classList.toggle('late',t<Date.now())}),3e4);
const bankText=b=>`${b.name} ${b.no}, 예금주 ${b.who}`;
function mem(){const log=!user&&mode==='login';$('me').textContent=member?member.name+'님':user?'내 정보':'로그인';$('navAdmin').hidden=!user?.admin;$('lf').hidden=!log;$('jf').hidden=log;$('auth').hidden=!!user;$('toLogin').hidden=!!user;$('okWrap').hidden=!!member;$('out').hidden=!user;$('who').textContent=user?.email||'';
 $('joinT').textContent=log?'로그인':member?'내 정보':'회원가입';$('joinP').textContent=log?'가입한 이메일로 로그인해 주세요.':member?'정산받을 계좌와 연락처를 바꿀 수 있어요.':user?'이름과 계좌를 등록하면 가입이 끝나요.':after==='sell'?'상품을 올리려면 먼저 가입해 주세요. 계좌는 한 번만 등록하면 돼요.':'계좌를 미리 등록해 두면 상품값을 바로 정산받을 수 있어요.';$('jgo').textContent=member?'저장하기':'가입하기';
 $('acct').innerHTML=member?`<span style="flex:1 1 220px"><b>정산받을 계좌</b><br>${esc(bankText(member.bank))}</span><button data-go="join" style="background:var(--bg)">계좌 바꾸기</button>`:'<span style="flex:1 1 220px">가입하고 정산받을 계좌를 등록해 주세요.</span><button class="go" data-go="join">회원가입</button>'}
function fillMe(){if(member)for(const[i,v]of[['jname',member.name],['jtel',member.tel],['bank',member.bank.name],['account-number',member.bank.no],['holder',member.bank.who]])$(i).value=v}
// ---- 휴대폰 알림과 홈 화면 추가
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};
const PK='moya-push',WK='moya-push-want',IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,APP=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,INAPP=/KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(|Line\//i.test(navigator.userAgent);
let canPush=null,install=null,pushing=false;const swReg='serviceWorker'in navigator?navigator.serviceWorker.register('sw.js').catch(()=>null):Promise.resolve(null);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e;bells()});addEventListener('appinstalled',()=>{install=null;bells()});
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(['my','admin'].includes(e.data?.go))location.hash=e.data.go});
const perm=()=>'Notification'in window?Notification.permission:'none',onNow=()=>!!ls.get(PK)&&perm()==='granted';
function bells(){let h='';const add=install?'<button data-bell-act="install">홈 화면에 추가</button>':'';
 if(member&&canPush!==null){const box=(t,b)=>`<div class="note bellbox"><div>${t}</div>${b}</div>`;
  if(onNow())h=box('<b>이 기기에 알림이 켜져 있어요</b><br>승인, 정산 소식을 바로 보내드려요.',add+'<button data-bell-act="off">알림 끄기</button>');
  else if(IOS&&!APP())h=box(INAPP?'<b>알림을 받으려면 Safari에서 열어주세요</b><br>오른쪽 아래나 위의 메뉴에서 ‘Safari로 열기’를 눌러요.':'<b>아이폰은 홈 화면에 추가하면 알림을 받을 수 있어요</b><ol><li>브라우저의 공유 버튼을 눌러요.</li><li>‘홈 화면에 추가’를 눌러요.</li><li>홈 화면의 모야를 열고 로그인한 뒤 알림을 켜요.</li></ol>','');
  else if(!canPush)h=box(INAPP?'<b>알림을 받으려면 Chrome에서 열어주세요</b><br>메뉴에서 ‘다른 브라우저로 열기’를 눌러요.':'<b>이 브라우저에서는 알림을 받을 수 없어요</b><br>Chrome이나 삼성 인터넷으로 열어주세요.',add);
  else if(perm()==='denied')h=box('<b>알림이 차단돼 있어요</b><br>휴대폰이나 브라우저 설정에서 모야의 알림을 허용한 뒤 다시 열어주세요.',add);
  else h=box(user?.admin?'<b>새 신청이 오면 알림 받기</b><br>판매 신청, 수거, 구매 신청을 휴대폰으로 알려드려요.':'<b>승인되면 알림 받기</b><br>제시 금액과 정산 소식을 휴대폰으로 알려드려요.',`<button class="go" data-bell-act="on" ${pushing?'disabled':''}>${pushing?'켜는 중':'알림 켜기'}</button>`+add)}
 document.querySelectorAll('[data-bell]').forEach(e=>{if(e._h!==h){e._h=h;e.innerHTML=h}})}
async function pushOn(quiet){if(pushing)return;pushing=true;bells();try{
 if(!quiet&&perm()!=='granted'){const p=await Notification.requestPermission();if(p!=='granted'){if(p==='denied')toast('알림이 차단됐어요. 설정에서 다시 허용할 수 있어요.');return}}
 const reg=await swReg&&await navigator.serviceWorker.ready;if(!reg)throw{code:'moya/push'};const id=await B.pushOn(reg);ls.set(PK,id);ls.set(WK,'1');
 if(!quiet){toast('알림을 켰어요.');reg.showNotification('알림이 켜졌어요',{body:user?.admin?'새 신청이 오면 여기로 알려드릴게요.':'승인되면 여기로 알려드릴게요.',icon:'icon-192.png',badge:'badge.png',data:{go:user?.admin?'admin':'my'}}).catch(()=>{})}
 }catch(e){if(quiet)console.error(e);else toast(why(e))}finally{pushing=false;bells()}}
async function pushDrop(keep){const id=ls.get(PK);if(!keep)ls.set(WK,null);if(id){ls.set(PK,null);await B.pushOff(id)}bells()}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-bell-act]')?.dataset.bellAct;if(!a)return;if(a==='on')pushOn();if(a==='off'&&await run(null,()=>pushDrop()))toast('이 기기의 알림을 껐어요.');if(a==='install'&&install){const p=install;install=null;await p.prompt();bells()}});
B.pushOk().then(v=>{canPush=v&&perm()!=='none';bells()});
function draw(){merge();mem();bells();home();my();admin();bell();const n=items.filter(x=>['wait','held'].includes(x.status)||owed(x)).length;$('badge').textContent=n;$('badge').hidden=!n}
function route(){let v=['home','sell','my','admin','join'].includes(location.hash.slice(1))?location.hash.slice(1):'home';if(v==='admin'&&!user?.admin)v='home';if(v==='sell'&&!member){v='join';after='sell'}else if(v!=='join')after=null;if(v==='join'){mem();fillMe()}for(const k of['home','sell','my','admin','join'])$('v-'+k).hidden=k!==v;document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));bell();scrollTo(0,0)}
const gal=x=>$('gal').innerHTML=(Array.isArray(PC[x.id])?PC[x.id].map(p=>img(p.data,x.name+', '+p.ang)):[pic(x)]).map(h=>`<div class="pic">${h}</div>`).join('');
function show(id){const x=raw.listings.find(y=>y.id===id);if(!x)return;open=id;gal(x);load(id,()=>{if(open===id)gal(x)});$('dName').textContent=x.name;$('dMeta').textContent=`${x.cat}, ${W[x.w][0]}`;$('dWon').textContent=won(x.price);$('dDesc').textContent=x.desc;$('berr').hidden=true;if(member&&!$('bwho').value){$('bwho').value=member.name;$('btel').value=member.tel}$('bf').hidden=x.status!=='on';if(!$('dlg').open)$('dlg').showModal()}
const ANG=[['정면','상품 앞쪽이 화면에 꽉 차게 찍어주세요.'],['뒷면','상품을 돌려서 뒤쪽을 찍어주세요.'],['왼쪽 옆면','왼쪽에서 옆모습을 찍어주세요.'],['오른쪽 옆면','오른쪽에서 옆모습을 찍어주세요.'],['윗면','위에서 내려다보며 찍어주세요.'],['흠집이나 고장난 부분','가까이서 찍어주세요. 없으면 건너뛰어도 돼요.']];
const CAM='<path d="M-17-10h8l4-6H5l4 6h8v24h-34z" fill="#2b2210"/><circle cy="2" r="8" fill="#ffd91a"/>';
const plan=(x,y,cone)=>`<svg viewBox="0 0 200 200" role="img" aria-label="카메라 위치 안내"><path d="${cone}" fill="#ffd91a" opacity=".45"/><path d="M68 72h64v56H68z" fill="#c9743f"/><path d="M68 72h64v10H68z" fill="#e08c52"/><path d="M68 122h64v6H68z" fill="#ffe14a"/><text x="100" y="105" text-anchor="middle" font-size="13" fill="#fff">상품</text><text x="100" y="${y>150?116:142}" text-anchor="middle" font-size="11" fill="${y>150?'#ffe14a':'#2b2210'}">앞</text><g transform="translate(${x} ${y})">${CAM}</g></svg>`;
const GUIDE=[plan(100,172,'M100 160L64 128h72z'),plan(100,30,'M100 40L64 72h72z'),plan(28,100,'M40 100L68 68v64z'),plan(172,100,'M160 100L132 68v64z'),
`<svg viewBox="0 0 200 200" role="img" aria-label="위에서 아래로 찍기"><path d="M100 52L58 104h84z" fill="#ffd91a" opacity=".45"/><path d="M62 104h76v58H62z" fill="#c9743f"/><path d="M62 104h76v8H62z" fill="#ffe14a"/><path d="M36 162h128v5H36z" fill="#d9cc9f"/><text x="100" y="142" text-anchor="middle" font-size="13" fill="#fff">상품</text><g transform="translate(100 40)">${CAM}</g></svg>`,
'<svg viewBox="0 0 200 200" role="img" aria-label="흠집을 가까이서 찍기"><path d="M40 50h100v100H40z" fill="#c9743f"/><path d="M84 78l14 14-8 10 16 18" fill="none" stroke="#5d2f12" stroke-width="5"/><circle cx="96" cy="99" r="40" fill="#fff" opacity=".18"/><circle cx="96" cy="99" r="40" fill="none" stroke="#f2b600" stroke-width="7"/><path d="M126 129l34 34" stroke="#f2b600" stroke-width="12" stroke-linecap="round"/></svg>'];
const DKEY='moya-draft',F=['name','cat','desc'],wt=()=>document.querySelector('[name=weight]:checked');
const draft=()=>{try{localStorage.setItem(DKEY,JSON.stringify({step,ang,shots,w:wt()?.value,f:F.map(i=>$(i).value)}))}catch{}};
function sell(){for(const k of[1,2,3])$('s'+k).hidden=k!==step;$('sellT').textContent=['상품 올리기','사진 찍기','보냈어요'][step-1];[...$('steps').children].forEach((e,i)=>e.classList.toggle('hit',i<step));if(step===2)shoot()}
function shoot(){const p=shots[ang],last=ang===5;$('angT').textContent=ANG[ang][0]+(last?'':` (${ang+1}/5)`);$('angP').textContent=p?'잘 나왔는지 확인해 주세요.':ANG[ang][1];$('view').innerHTML=p?`<img src="${esc(p)}" alt="${ANG[ang][0]} 사진">`:GUIDE[ang];$('take').hidden=!!p;$('keep').hidden=!p;$('next').textContent=last?'운영자에게 보내기':'다음';$('skip').hidden=!last||!!p;
 $('strip').innerHTML=ANG.map((a,i)=>`<button type="button" data-ang="${i}" aria-label="${a[0]}" ${i===ang?'aria-current="step"':''}>${shots[i]?`<img src="${esc(shots[i])}" alt="">`:['정면','뒷면','왼쪽','오른쪽','윗면','흠집'][i]}</button>`).join('')}
function go(n){step=n;draft();sell();scrollTo(0,0)}
const fit=(src,max,q)=>new Promise((ok,no)=>{const m=new Image();m.onload=()=>{const k=Math.min(1,max/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(m,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',q))};m.onerror=no;m.src=src});
const under=async(src,max,q,size)=>{let o=await fit(src,max,q);while(o.length>size&&q>.3){q-=.12;o=await fit(src,max,q)}while(o.length>size){max*=.8;o=await fit(src,max,q)}return o};
const shrink=async f=>{const u=URL.createObjectURL(f);try{return await under(u,1000,.72,380000)}finally{URL.revokeObjectURL(u)}};
const fail=(e,t,f)=>{$(e).textContent=t;$(e).hidden=false;$(f)?.focus()};
const badTel=v=>v.replace(/\D/g,'').length<9;

$('fees').innerHTML=W.map(w=>`<div>${w[0]}<strong>${won(w[1])}</strong></div>`).join('');
$('weights').innerHTML=W.map((w,i)=>`<label><input type="radio" name="weight" id="w${i}" value="${i}"><strong>${w[0]}</strong><span class="dim">수거비 ${won(w[1])}</span></label>`).join('');
$('cat').innerHTML=CATS.map(c=>`<option>${c}</option>`).join('');

const info1=()=>!$('name').value.trim()?fail('err','상품 이름을 적어주세요.','name'):!$('desc').value.trim()?fail('err','상품 설명을 적어주세요.','desc'):!wt()?fail('err','상품 무게를 골라주세요.','w0'):true;
$('jf').addEventListener('submit',async e=>{e.preventDefault();const v=i=>$(i).value.trim();if(!user){if(!/^\S+@\S+\.\S+$/.test(v('jmail')))return fail('jerr','이메일 주소를 확인해 주세요.','jmail');if($('jpw').value.length<8)return fail('jerr','비밀번호를 8자 이상으로 만들어 주세요.','jpw')}
 if(!v('jname'))return fail('jerr','이름을 적어주세요.','jname');if(badTel(v('jtel')))return fail('jerr','연락처를 확인해 주세요.','jtel');if(!v('bank'))return fail('jerr','은행을 적어주세요.','bank');if(v('account-number').replace(/\D/g,'').length<8)return fail('jerr','계좌번호를 확인해 주세요.','account-number');if(!v('holder'))return fail('jerr','예금주를 적어주세요.','holder');if(!member&&!$('agree').checked)return fail('jerr','개인정보 수집·이용에 동의해 주세요.','agree');
 const first=!member,to=after||'my',p={name:v('jname'),tel:v('jtel'),bank:{name:v('bank'),no:v('account-number'),who:v('holder')},agreedAt:member?.agreedAt};
 if(!await run($('jgo'),()=>user?B.saveProfile(p):B.signup(v('jmail'),$('jpw').value,p),'jerr'))return;
 member=p;$('jpw').value='';mem();toast(first?'가입했어요. 이제 상품을 올릴 수 있어요.':'내 정보를 저장했어요.');location.hash==='#'+to?route():location.hash=to});
$('lf').addEventListener('submit',async e=>{e.preventDefault();if(await run(e.submitter,()=>B.login($('lmail').value.trim(),$('lpw').value),'lerr')){$('lpw').value='';toast('로그인했어요.');if(location.hash==='#join')location.hash='my'}});
$('toJoin').addEventListener('click',()=>{mode='join';mem()});$('toLogin').addEventListener('click',()=>{mode='login';mem()});
$('forgot').addEventListener('click',async e=>{const m=$('lmail').value.trim();if(!m)return fail('lerr','이메일을 먼저 적어주세요.','lmail');if(await run(e.target,()=>B.reset(m),'lerr'))toast('가입한 이메일이면 비밀번호를 바꾸는 메일이 가요.')});
$('logout').addEventListener('click',async()=>{if(await run(null,async()=>{await pushDrop(true).catch(()=>{});await B.logout()})){for(const f of['jf','lf','a2','a3','bf','xf'])$(f).reset();location.hash='home';toast('로그아웃했어요.')}});
$('xf').addEventListener('submit',async e=>{e.preventDefault();if(items.some(x=>x.mine&&(['wait','offer'].includes(x.status)||owed(x))))return fail('xerr','진행 중인 판매가 끝난 뒤에 탈퇴할 수 있어요.');if(!$('xpw').value)return fail('xerr','비밀번호를 적어주세요.','xpw');if(await run(e.submitter,()=>B.leave($('xpw').value),'xerr')){for(const f of['jf','xf'])$(f).reset();ls.set(PK,null);ls.set(WK,null);location.hash='home';toast('탈퇴했어요.')}});
$('sf').addEventListener('input',draft);
$('sf').addEventListener('submit',e=>{e.preventDefault();if(info1()){$('err').hidden=true;go(2)}});
const got=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const i=ang;try{shots[i]=await shrink(f)}catch{return toast('열 수 없는 사진이에요. JPG나 PNG로 올려주세요.')}draft();shoot()};
$('shot-file').addEventListener('change',got);$('album-file').addEventListener('change',got);
$('again').addEventListener('click',()=>{shots[ang]=null;draft();shoot()});
$('next').addEventListener('click',()=>{if(ang===5)return send();ang++;draft();shoot()});
$('skip').addEventListener('click',()=>send());$('toInfo').addEventListener('click',()=>go(1));$('more').addEventListener('click',()=>go(1));
$('strip').addEventListener('click',e=>{const b=e.target.closest('[data-ang]');if(b){ang=+b.dataset.ang;draft();shoot()}});
async function send(){const miss=shots.findIndex((x,i)=>i<5&&!x);if(miss>=0){ang=miss;shoot();return toast(`${ANG[miss][0]} 사진을 찍어주세요.`)}
 step=1;sell();if(!info1())return;$('err').hidden=true;
 const on=shots.map((_,i)=>i).filter(i=>shots[i]),d={name:$('name').value.trim(),cat:$('cat').value,desc:$('desc').value.trim(),w:+wt().value,who:member.name,tel:member.tel};step=2;sell();$('next').textContent=$('skip').textContent='보내는 중이에요';
 const ok=await run($('next'),async()=>{d.thumb=await under(shots[0],420,.66,76000);await B.submit(d,on.map(i=>({data:shots[i],ang:ANG[i][0]})))});$('skip').textContent='건너뛰고 보내기';if(!ok)return shoot();
 shots=Array(6).fill(null);ang=0;$('sf').reset();step=3;draft();$('sentPic').innerHTML=pic(d);$('sentT').textContent=`늦어도 ${when(Date.now()+10*H)}까지 승인 결과와 금액을 알려드릴게요.${onNow()?' 승인되면 휴대폰으로 알림을 보내드려요.':' 알림을 켜두면 휴대폰으로 바로 알려드려요.'}`;sell();scrollTo(0,0)}
// 제시 금액 확인
const at=()=>items.find(x=>x.id===aid);let sure=false;
function page(n){for(const k of[1,2,3,4])$('a'+k).hidden=k!==n;$('a1').style.display=n===1?'grid':'none';$('a4').style.display=n===4?'grid':'none';$('adl').scrollTop=0}
function offer(id){aid=id;const x=at();if(x?.status!=='offer')return;sure=false;$('deny').textContent='거절하기';$('denyT').className='dim';$('aName').textContent=x.name;$('aWon').textContent=won(x.buy);$('aFee').textContent=`수거비용 ${won(cost(x))}은 다음 단계에서 결제하거나 상품값에서 뺄 수 있어요.`;page(1);if(!$('adl').open)$('adl').showModal()}
$('deny').addEventListener('click',async()=>{const x=at();if(!sure){sure=true;$('deny').textContent='정말 거절하기';$('denyT').className='bad';return}if(await run($('deny'),()=>B.decline(x))){$('adl').close();toast('금액을 거절했어요. 판매가 취소됐어요.')}});
$('accept').addEventListener('click',()=>page(2));
$('spots').addEventListener('click',e=>{if(e.target.tagName==='BUTTON'){$('spot').value=e.target.textContent;$('spot').dispatchEvent(new Event('input',{bubbles:true}))}});
$('a2').addEventListener('submit',e=>{e.preventDefault();for(const[i,t]of[['addr','주소를 적어주세요.'],['unit','동·호수를 적어주세요.'],['spot','내놓을 장소를 적어주세요.']])if(!$(i).value.trim())return fail('err2',t,i);$('err2').hidden=true;
 const x=at(),c=cost(x),low=x.buy<=c;$('sepT').textContent=`${won(c)}을 내고 ${won(x.buy)}을 받아요`;$('cutT').textContent=low?'상품값이 수거비용보다 높지 않아 고를 수 없어요':`${won(x.buy-c)}을 받아요`;$('fcut').disabled=low;$('cutL').style.opacity=low?.5:1;if(low)$('fcut').checked=false;$('aBank').textContent=member?bankText(member.bank):'등록된 계좌가 없어요. 회원가입에서 등록해 주세요.';fin();page(3)});
const picked=()=>document.querySelector('[name=fee]:checked')?.value,fin=()=>{const x=at();$('fin').textContent='완료하기'};
$('a3').addEventListener('change',fin);$('back2').addEventListener('click',()=>page(2));
$('a3').addEventListener('submit',async e=>{e.preventDefault();const x=at(),v=i=>$(i).value.trim(),f=picked();if(x?.status!=='offer')return fail('err3','운영자가 금액을 다시 정하고 있어요. 창을 닫고 확인해 주세요.');if(!f)return fail('err3','수거비용 내는 방법을 골라주세요.','fsep');if(!member)return fail('err3','정산받을 계좌가 없어요. 회원가입을 먼저 해주세요.');
 const y={addr:v('addr'),unit:v('unit'),spot:v('spot'),door:v('door-passcode'),memo:v('memo'),fee:f,bank:{...member.bank}};if(!await run($('fin'),()=>B.accept(x,y),'err3'))return;Object.assign(x,y);$('err3').hidden=true;$('a2').reset();$('a3').reset();
 $('doneWon').textContent=won(net(x));$('doneT').textContent=`${placeOf(x)}에 상품을 내놓아 주세요.${x.fee==='sep'?` 수거비용 ${won(cost(x))} 결제 방법은 운영자가 연락드려요.`:''}`;page(4)});
$('adone').addEventListener('click',()=>{$('adl').close();location.hash='my'});$('aclose').addEventListener('click',()=>$('adl').close());
$('bellB').addEventListener('click',e=>{const x=items.find(y=>y.id===e.target.dataset.id);if(x?.status==='offer')return offer(x.id);if(x){seen.push(x.id+(x.sent?1:0));try{localStorage.setItem(SK,JSON.stringify(seen))}catch{}bell()}location.hash='my'});
$('bf').addEventListener('submit',async e=>{e.preventDefault();const who=$('bwho').value.trim(),tel=$('btel').value.trim(),x=raw.listings.find(y=>y.id===open);if(!member){$('dlg').close();location.hash='join';return toast('구매하려면 먼저 로그인해 주세요.')}if(!who)return fail('berr','이름을 적어주세요.','bwho');if(badTel(tel))return fail('berr','연락처를 확인해 주세요.','btel');if(x?.status!=='on')return fail('berr','방금 다른 분이 신청한 상품이에요.');if(await run(e.submitter,()=>B.order(x,who,tel),'berr')){$('bf').reset();$('dlg').close();toast('구매 신청을 보냈어요.')}});
$('list').addEventListener('input',e=>{if(e.target.dataset.price){const d=e.target.value.replace(/\D/g,'').slice(0,9);e.target.value=d?Number(d).toLocaleString('ko-KR'):'';const x=items.find(y=>y.id===e.target.dataset.price),o=$('sum-'+x?.id);if(o)o.textContent=sumText(x,+d)}});
$('list').addEventListener('click',async e=>{const b=e.target.closest('[data-act]'),g=e.target.closest('[data-pics]'),z=e.target.closest('[data-zoom]');if(g){load(g.dataset.pics,admin);return admin()}if(z){e.preventDefault();const x=items.find(y=>y.id===z.dataset.zoom);open=x.id;gal(x);$('dName').textContent=x.name;$('dMeta').textContent=`${x.cat}, ${W[x.w][0]}`;$('dWon').textContent=x.price?won(x.price):'가격 정하기 전';$('dDesc').textContent=x.desc;$('bf').hidden=true;return $('dlg').showModal()}
 if(!b)return;const x=items.find(y=>y.id===b.dataset.id),a=b.dataset.act;if(!x)return;const f=$('p-'+x.id),n=f?+f.value.replace(/\D/g,''):0;
 if(a==='copy'){navigator.clipboard.writeText(x.bank.no).then(()=>toast('계좌번호를 복사했어요.'),()=>toast('복사하지 못했어요. 번호를 길게 눌러 복사해 주세요.'));return}
 if((a==='ok'||a==='set')&&!n){f.focus();return toast('가격을 먼저 입력해 주세요.')}
 const D={ok:[()=>B.approve(x,n),`판매자에게 ${won(n)}을 제시했어요. 답변을 기다려 주세요.`,'offer'],set:[()=>B.price(x,n),`메인화면 가격을 ${won(n)}으로 바꿨어요.`],sent:[()=>B.sent(x),`${x.buy?won(net(x)):''} 정산 완료로 표시했어요.`],pick:[()=>B.picked(x,!x.picked),x.picked?'수거 전으로 되돌렸어요.':'수거 완료로 표시했어요.'+(x.door?' 공동현관 비밀번호는 지웠어요.':'')],fee:[()=>B.paid(x),`수거비용 ${won(cost(x))}을 받은 것으로 표시했어요.`],no:[()=>x.done?B.down(x):B.reject(x),x.done?'메인화면에서 내렸어요.':'반려했어요.'],sold:[()=>B.sold(x),'판매 완료로 바꿨어요.'],back:[()=>B.back(x),'다시 판매 중으로 바꿨어요.'],redo:[()=>B.redo(x),'승인 대기로 옮겼어요. 가격을 다시 정해주세요.','wait']}[a];
 if(await run(b,D[0])){if(D[2]){tab=D[2];admin()}toast(D[1])}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-cat],[data-item],[data-tab],[data-go],[data-offer]');if(!t)return;const d=t.dataset;if(d.cat){cat=d.cat;home()}if(d.item)show(d.item);if(d.tab){tab=d.tab;admin()}if(d.go){if(d.go==='sell'&&step===3){step=1;sell()}location.hash=d.go}if(d.offer)offer(d.offer)});
for(const t of['input','change'])document.addEventListener(t,()=>document.querySelectorAll('[role=alert]').forEach(e=>e.hidden=true));
$('q').addEventListener('input',home);$('sort').addEventListener('change',home);$('close').addEventListener('click',()=>$('dlg').close());$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});
addEventListener('hashchange',route);
try{const d=JSON.parse(localStorage.getItem(DKEY));if(d&&d.step<3){step=d.step===2?2:1;ang=Math.min(5,Math.max(0,d.ang|0));if(Array.isArray(d.shots))shots=Array.from({length:6},(_,i)=>d.shots[i]||null);F.forEach((k,i)=>{if(d.f?.[i])$(k).value=d.f[i]});if(d.w&&$('w'+d.w))$('w'+d.w).checked=true}}catch{}
sell();
if(!B.ready){$('load').textContent='준비 중이에요. 곧 열려요.';mem();route();$('load').hidden=false;$('none').hidden=true}else{let first=true;B.start({
 user(u,p){const was=user?.uid;user=u;if(u&&u.uid!==was&&ls.get(WK)&&perm()==='granted')setTimeout(()=>pushOn(true),1500);if(u?.uid!==was||p)member=p;if(was&&!u)for(const k in PC)delete PC[k];raw={requests:[],listings:raw.listings,orders:[]};if(aid&&!u&&$('adl').open)$('adl').close();draw();if(first||location.hash==='#admin'||location.hash==='#join'&&!busy){first=false;route()}},
 data(n,d){raw[n]=d;got1[n]=1;draw()},
 error(e){toast(why(e));$('load').textContent='불러오지 못했어요. 새로고침해 주세요.'}})}
