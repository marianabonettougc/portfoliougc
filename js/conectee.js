/* =========================================================
   CONECTEE (18/12/2026, pedido da Mari): CRM da agência dela com a Andressa, aba #conectee do painel.
   Partes: Início, Campanhas (8 etapas), Financeiro e Influencers.
   Banco: conectee_campanhas e conectee_influencers (id, dados jsonb), só a dona. Anexos: bucket privado "anexos", pasta conectee/.
   O repositório é público: nunca escrever dado de influencer ou de marca neste arquivo.
   ========================================================= */
(function(){"use strict";
let app=null;
function montar(raiz){
raiz.innerHTML=`<div class="cnt"><div class="head"><div class="tabs" role="tablist" aria-label="Partes da Conectee"><button type="button" role="tab" data-p="inicio">Início</button><button type="button" role="tab" data-p="campanhas">Campanhas</button><button type="button" role="tab" data-p="financeiro">Financeiro</button><button type="button" role="tab" data-p="influencers">Influencers</button></div><span class="sp"></span><button type="button" id="cnt-hide" aria-pressed="false">Ocultar valores</button><button type="button" class="prim" id="cnt-add">+ Campanha</button></div><div id="cnt-msg" role="status">Carregando os dados…</div><section id="cnt-v-inicio"><div class="kpi" id="cnt-kpi"></div><div class="two"><div class="c-card"><h2>O que pede <em>atenção</em></h2><div id="cnt-pend"></div></div><div class="c-card"><h2>Próximas <em>publicações</em></h2><div id="cnt-prox"></div></div><div class="c-card" style="grid-column:1/-1"><h2>Campanhas por <em>etapa</em></h2><div id="cnt-funil"></div></div></div></section>


<section id="cnt-v-campanhas" hidden><div class="tools"><input id="cnt-qc" type="search" placeholder="Buscar marca, ação ou influencer" aria-label="Buscar campanha"></div><div class="board" id="cnt-board"></div></section>


<section id="cnt-v-financeiro" hidden><div class="tools"><select id="cnt-mes" aria-label="Mês de publicação"></select></div><div class="kpi" id="cnt-fk"></div><div class="c-card"><div class="fh"><h2>Por <em>campanha</em></h2><div class="ver" role="group" aria-label="Visualização das campanhas"><button type="button" data-verf="lista">Lista</button><button type="button" data-verf="quadro">Quadro</button></div></div><div id="cnt-ft"></div></div><div class="c-card"><h2><em>Repasse</em> das influencers</h2><div id="cnt-fr"></div></div></section>


<section id="cnt-v-influencers" hidden><div class="tools"><input id="cnt-qi" type="search" placeholder="Buscar nome, @, cidade, profissão ou filho" aria-label="Buscar influencer"><select id="cnt-uf" aria-label="Estado"></select><div class="ver" role="group" aria-label="Visualização"><button type="button" data-ver="cartoes">Cartões</button><button type="button" data-ver="lista">Lista</button></div></div><div class="grid" id="cnt-infs"></div></section>
<dialog id="cnt-dlg" aria-labelledby="cnt-dt"><form id="cnt-frm" novalidate><div class="dh"><h2 id="cnt-dt"></h2><span class="sp"></span><button type="button" id="cnt-x">Fechar</button></div><div class="c-db" id="cnt-body"></div><div class="df"><button type="button" id="cnt-del">Excluir</button><span class="err sp" id="cnt-err" role="alert"></span><button class="prim" id="cnt-save">Salvar</button></div></form></dialog></div>`;
const $=i=>document.getElementById('cnt-'+i),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ST=['Aguardando produto','Roteirização','Roteiro em aprovação','Gravação de conteúdo','Conteúdo enviado para aprovação','Aguardando pedido de NF','NF enviada, aguardando pagamento','Pagamento recebido, finalizado'],FIM=7;
let C=[],I=[],fotos={},hid=false,D=null,kind='',id='',novo=[],tirar=[],busy=0,view='inicio';
try{hid=localStorage['cnt-ocultar']==='1'}catch{}
let modo='cartoes';try{if(localStorage['cnt-ver']==='lista')modo='lista'}catch{}
let modoF='lista';try{if(localStorage['cnt-ver-fin']==='quadro')modoF='quadro'}catch{}
const num=v=>{if(typeof v==='number')return v;let s=String(v??'').replace(/[^\d.,-]/g,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');return +s||0};
const R=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),M=v=>hid?"R$ ••••":R(v),VM=v=>v==null?"Conferir":M(v);
const hoje=()=>{const d=new Date;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dt=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?s.split('-').reverse().join('/'):'sem data';
const nz=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const inf=r=>I.find(x=>x.id===r.inf),nome=r=>{const x=inf(r);return x?(x.apelido||x.nome):(r.nome||'Sem influencer')};
const rep=c=>(c.repasses||[]).reduce((a,r)=>a+num(r.valor),0),tot=c=>num(c.total),sobra=c=>tot(c)-rep(c),
/* Parte da Andressa: campo da ficha; vazio = o que está nas observações ("Andressa R$ x" ou "Mari R$ x"); sem nada, null = conferir. Nunca dividir meio a meio. */
pA=c=>{if(c.andressa!=null&&c.andressa!=='')return num(c.andressa);if(!sobra(c))return 0;const v=n=>{const m=String(c.obs||'').match(new RegExp(n+'\\s+R\\$\\s*([\\d.]+(?:,\\d+)?)','i'));return m?num(m[1]):null},a=v('Andressa'),m=v('Mari');return a!=null?a:m!=null?sobra(c)-m:null},pM=c=>{const a=pA(c);return a==null?null:sobra(c)-a},st=c=>Math.min(FIM,Math.max(0,+c.status||0));
const files=a=>(a||[]).map(f=>`<button type="button" class="f" data-arq="${E(f.path)}">${E(f.nome)}</button>`).join('');
const pubs=c=>{const p=(c.repasses||[]).filter(r=>r.data).map(r=>({c,d:r.data,q:nome(r)}));return p.length?p:c.data?[{c,d:c.data,q:(c.repasses||[]).map(nome).join(', ')}]:[]};
const K=a=>a.map(([l,v,y])=>`<div class="c-card ${y?'y':''}"><small>${l}</small><strong>${v}</strong></div>`).join('');
const li=(c,a,b,d)=>`<button class="li" data-c="${E(c.id)}"><span>${E(a)}<small>${E(b)}</small></span><span class="day">${d}</span></button>`;

function render(){
 const ab=C.filter(c=>st(c)<FIM),fim=C.filter(c=>st(c)===FIM),S=(a,f)=>a.reduce((x,c)=>x+f(c),0),h=hoje();
 const dev=c=>(c.repasses||[]).filter(r=>!r.pago).reduce((a,r)=>a+num(r.valor),0);
 $('kpi').innerHTML=K([['Campanhas em andamento',ab.length,1],['A receber das marcas',M(S(ab,tot))],['Repasses a pagar',M(S(C,dev))],['Influencers no cadastro',I.length]]);
 const P=[];
 for(const c of C){const s=st(c),n=c.marca||'';
  for(const p of pubs(c))if(p.d<h&&s<5)P.push(li(c,n,'Publicação passou da data'+(p.q?': '+p.q:''),dt(p.d)));
  if(s===5)P.push(li(c,n,'Pedir ou emitir a NF',''));
  if(s===6&&c.pagto&&c.pagto<h)P.push(li(c,n,'Pagamento da marca atrasado',dt(c.pagto)));
  if(s>=6&&!(c.nf||[]).length)P.push(li(c,n,'Falta anexar a NF',''));
  if(s===FIM&&dev(c))P.push(li(c,n,'Marca pagou, falta repassar',M(dev(c))))}
 $('pend').innerHTML=P.slice(0,8).join('')+(P.length>8?`<small>e mais ${P.length-8}</small>`:'')||'<p class="mut">Nada pendente agora.</p>';
 const px=C.filter(c=>st(c)<5).flatMap(pubs).filter(p=>p.d>=h).sort((a,b)=>a.d<b.d?-1:1).slice(0,8);
 $('prox').innerHTML=px.map(p=>li(p.c,p.c.marca,p.q,dt(p.d))).join('')||'<p class="mut">Nenhuma publicação marcada.</p>';
 const q=ST.map((_,i)=>C.filter(c=>st(c)===i).length),mx=Math.max(1,...q);
 $('funil').innerHTML=ST.map((s,i)=>`<div class="bar"><span>${s}</span><span><i style="width:${q[i]/mx*100}%;${q[i]?'':'opacity:.3'}"></i></span><b>${q[i]}</b></div>`).join('');
 board();fin();people()}

function board(){const q=nz($('qc').value),L=C.filter(c=>nz([c.marca,c.acao,...(c.repasses||[]).map(nome)].join(' ')).includes(q));
 $('board').innerHTML=ST.map((s,i)=>{const l=L.filter(c=>st(c)===i);return`<div class="col" data-s="${i}"><h3><span>${s}</span><span>${l.length}</span></h3>${l.map(c=>`<div class="cc" draggable="true" data-id="${E(c.id)}"><button data-c="${E(c.id)}"><b>${E(c.marca)}</b><small>${E(c.acao||'')}</small><small>${E((c.repasses||[]).map(nome).join(', ')||'Sem influencer')}</small><small>${c.data?'Publica em '+dt(c.data):'Sem data de publicação'}</small><b>${M(tot(c))}</b></button><select data-st="${E(c.id)}" aria-label="Etapa de ${E(c.marca)}">${ST.map((o,j)=>`<option value="${j}" ${i===j?'selected':''}>${o}</option>`).join('')}</select></div>`).join('')}</div>`}).join('')}

const ML=m=>{const t=new Date(+m.slice(0,4),+m.slice(5)-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'});return t[0].toUpperCase()+t.slice(1)};
/* quadro do Financeiro: as 8 etapas agrupadas pelo caminho do dinheiro; só leitura (a etapa muda em Campanhas) */
const QF=[['Em produção',s=>s<5],['Pedir ou emitir NF',s=>s===5],['Aguardando pagamento',s=>s===6],['Recebido',s=>s===FIM]];
const quadroFin=L=>`<div class="board fq">${QF.map(([t,f])=>{const l=L.filter(c=>f(st(c)));return`<div class="col"><h3><span>${t}</span><span>${l.length}</span></h3><strong class="n">${M(l.reduce((a,c)=>a+tot(c),0))}</strong>${l.map(c=>{const falta=[!(c.nf||[]).length&&'NF',!(c.comp||[]).length&&'comprovante'].filter(Boolean).join(' e ');return`<div class="cc"><button data-c="${E(c.id)}"><b>${E(c.marca)}</b><small>${c.data?'Publicação '+dt(c.data):'Sem data de publicação'}</small><b class="n">${M(tot(c))}</b><span class="dv"><small>Andressa</small><span class="n">${VM(pA(c))}</span></span><span class="dv"><small>Mari</small><span class="n">${VM(pM(c))}</span></span><span class="dv"><small>Repasse</small><span class="n">${M(rep(c))}</span></span>${st(c)>=6&&falta?`<span class="c-chip ft">Falta ${falta}</span>`:''}</button></div>`}).join('')||'<p class="mut">Nenhuma aqui.</p>'}</div>`}).join('')}</div>`;
function fin(){const s=$('mes'),cur=s.value,ms=[...new Set(C.map(c=>(c.data||'').slice(0,7)).filter(x=>/^\d{4}-\d\d$/.test(x)))].sort().reverse();
 s.innerHTML='<option value="">Todos os meses</option>'+ms.map(m=>`<option value="${m}">${ML(m)}</option>`).join('');s.value=ms.includes(cur)?cur:'';
 const L=C.filter(c=>!s.value||(c.data||'').startsWith(s.value)).sort((a,b)=>(b.data||'')<(a.data||'')?-1:1),T=L.reduce((a,c)=>a+tot(c),0),P=L.reduce((a,c)=>a+rep(c),0),rc=L.filter(c=>st(c)===FIM).reduce((a,c)=>a+tot(c),0);
 const nc=L.filter(c=>pA(c)==null).length,falta=nc?`</strong><small>${nc} para conferir</small><strong hidden>`:'',Q=v=>v==null?'<small>Conferir</small>':`<b>${M(v)}</b>`;
 $('fk').innerHTML=K([['Valor total das ações',M(T)+`</strong><small>Já recebido: ${M(rc)}</small><strong hidden>`],['Andressa',M(L.reduce((a,c)=>a+(pA(c)||0),0))+falta,1],['Mari',M(L.reduce((a,c)=>a+(pM(c)||0),0))+falta,1],['Repasse da influencer',M(P)]]);
 raiz.querySelectorAll('[data-verf]').forEach(b=>{const on=b.dataset.verf===modoF;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 $('ft').innerHTML=L.length&&modoF==='quadro'?quadroFin(L):L.length?`<table class="stack"><thead><tr>${['Campanha','Publicação','Total','Andressa','Mari','Repasse da influencer','NF','Comprovante'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${L.map(c=>`<tr><td data-l="Campanha"><span><button data-c="${E(c.id)}">${E(c.marca)}</button><small style="display:block">${ST[st(c)]}</small></span></td><td data-l="Publicação" class="n">${dt(c.data)}</td><td data-l="Total" class="n">${M(tot(c))}</td><td data-l="Andressa" class="n">${Q(pA(c))}</td><td data-l="Mari" class="n">${Q(pM(c))}</td><td data-l="Repasse da influencer" class="n">${M(rep(c))}</td><td data-l="NF"><span>${files(c.nf)||'<small>Falta</small>'}</span></td><td data-l="Comprovante"><span>${files(c.comp)||'<small>Falta</small>'}</span></td></tr>`).join('')}</tbody></table>`:'<p class="mut">Nenhuma campanha neste período.</p>';
 const rs=L.flatMap(c=>(c.repasses||[]).map(r=>({c,r})));
 $('fr').innerHTML=rs.length?`<table class="stack"><thead><tr>${['Influencer','Campanha','Repasse','Situação','NF','Comprovante'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rs.map(({c,r})=>`<tr><td data-l="Influencer">${E(nome(r))}</td><td data-l="Campanha"><button data-c="${E(c.id)}">${E(c.marca)}</button></td><td data-l="Repasse" class="n">${M(num(r.valor))}</td><td data-l="Situação"><span><span class="c-chip" ${r.pago?'':'style="background:var(--yel);color:#3a2317"'}>${r.pago?'Pago':'A pagar'}</span></span></td><td data-l="NF"><span>${files(r.nf)||'–'}</span></td><td data-l="Comprovante"><span>${files(r.comp)||'–'}</span></td></tr>`).join('')}</tbody></table>`:'<p class="mut">Nenhum repasse neste período.</p>'}

const url=(v,b)=>{v=String(v||'').trim();if(!v)return'';if(/^https:\/\//i.test(v))return v;if(/^http:\/\//i.test(v))return v.replace(/^http/i,'https');if(/^(www\.)?(instagram|tiktok|youtube)\.com|^youtu\.be/i.test(v))return'https://'+v;return b+encodeURIComponent(v.replace(/^@/,''))};
const links=p=>[['Instagram',url(p.insta,'https://www.instagram.com/')],['TikTok',url(p.tiktok,'https://www.tiktok.com/@')],['YouTube',url(p.youtube,'https://www.youtube.com/@')]].filter(x=>x[1]).map(([n,u])=>`<a href="${E(u)}" target="_blank" rel="noopener">${n}</a>`).join('');
function people(){$('infs').classList.toggle('lista',modo==='lista');raiz.querySelectorAll('[data-ver]').forEach(b=>{const on=b.dataset.ver===modo;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
 const s=$('uf'),cur=s.value,us=[...new Set(I.map(p=>(p.uf||'').trim().toUpperCase()).filter(Boolean))].sort();s.innerHTML='<option value="">Todos os estados</option>'+us.map(u=>`<option>${E(u)}</option>`).join('');s.value=us.includes(cur)?cur:'';
 const q=nz($('qi').value),L=I.filter(p=>(!s.value||(p.uf||'').trim().toUpperCase()===s.value)&&nz([p.nome,p.apelido,p.insta,p.tiktok,p.youtube,p.cidade,p.uf,p.profissao,p.nicho,...(p.filhos||[]).map(f=>f.nome)].join(' ')).includes(q));
 $('infs').innerHTML=L.map(p=>{const n=p.apelido||p.nome||'',k=(p.filhos||[]).length,f=(p.foto||[])[0],q=C.filter(c=>(c.repasses||[]).some(r=>r.inf===p.id)).length;return`<div class="c-card inf"><div class="row" style="flex-wrap:nowrap">${f&&fotos[f.path]?`<img class="av" alt="" src="${E(fotos[f.path])}">`:`<span class="av">${E(n.split(/\s+/).map(x=>x[0]||'').slice(0,2).join('').toUpperCase())}</span>`}<div><h3>${E(n)}</h3><small>${E([p.cidade,p.uf].filter(Boolean).join(', ')||'Cidade não informada')}</small></div></div><div class="links">${links(p)||'<small>Sem redes cadastradas</small>'}</div><small>${[p.nicho&&E(p.nicho),k?k+(k>1?' filhos':' filho'):'Sem filhos no cadastro',q+(q===1?' campanha':' campanhas')].filter(Boolean).join(' · ')}</small><div class="row"><button data-i="${E(p.id)}">Ver ficha</button><button data-end="${E(p.id)}">Copiar endereço</button><button data-cp="${E(p.id)}">Copiar envio</button></div></div>`}).join('')||`<div class="empty" style="grid-column:1/-1">${I.length?'Ninguém encontrado com essa busca.':'Nenhuma influencer ainda. Toque em + Influencer para cadastrar a primeira.'}</div>`}

/* formulário */
const get=p=>p.split('.').reduce((o,k)=>o?.[k],D),put=(p,v)=>{const a=p.split('.'),k=a.pop();a.reduce((o,x)=>o[x],D)[k]=v};
const F=(l,k,o={})=>`<label class="${o.w||''}">${l}${o.op?`<select data-k="${k}" id="cnt-f-${k}">${o.op.map(([v,t])=>`<option value="${E(v)}" ${String(get(k)??'')===String(v)?'selected':''}>${E(t)}</option>`).join('')}</select>`:o.area?`<textarea rows="3" data-k="${k}" id="cnt-f-${k}">${E(get(k))}</textarea>`:`<input data-k="${k}" id="cnt-f-${k}" type="${o.t||'text'}" ${o.m?'inputmode="decimal" data-m placeholder="0,00"':''} ${o.ph?`placeholder="${o.ph}"`:''} autocomplete="off" value="${E(o.m&&typeof get(k)==='number'?get(k).toLocaleString('pt-BR',{minimumFractionDigits:2}):get(k))}">`}</label>`;
const A=(l,k,ac='application/pdf,image/*')=>`<div class="at"><b>${l}</b>${(get(k)||[]).map((f,i)=>`<div class="row"><button type="button" class="f sp" data-arq="${E(f.path)}">${E(f.nome)}</button><button type="button" data-rm="${k}.${i}">Remover</button></div>`).join('')}<div class="row"><label class="up">Anexar arquivo<input type="file" accept="${ac}" data-up="${k}" aria-label="Anexar ${l}"></label></div></div>`;
const sumT=()=>`Andressa ${pA(D)==null?'conferir':R(pA(D))} · Mari ${pM(D)==null?'conferir':R(pM(D))} · Repasse da influencer ${R(rep(D))}`;
function form(){const y=$('body').scrollTop;$('dt').textContent=(id?'':kind==='c'?'Nova ':'Nova ')+(kind==='c'?'campanha':'influencer')+(id?': '+(kind==='c'?D.marca:D.apelido||D.nome):'');$('dt').textContent=$('dt').textContent.replace(/^./,x=>x.toUpperCase());$('del').hidden=!id;
 $('body').innerHTML=kind==='c'?`<div class="c-card"><h3>Dados da ação</h3><div class="fs">${F('Marca / cliente','marca',{w:'w3'})}${F('Nome da ação','acao',{w:'w3'})}${F('Etapa','status',{w:'w4',op:ST.map((s,i)=>[i,s])})}${F('Data de publicação','data',{t:'date'})}${F('Contato na marca','contato',{w:'w3'})}${F('WhatsApp ou e-mail','contato2',{w:'w3'})}${F('Briefing e observações','obs',{w:'w6',area:1})}</div></div>
 <div class="c-card"><h3>Financeiro da marca</h3><div class="fs">${F('Valor total da ação (R$)','total',{w:'w3',m:1})}${F('Previsão de pagamento','pagto',{w:'w3',t:'date'})}${F('Parte da Andressa (R$), o resto é da Mari','andressa',{w:'w3',m:1})}</div>${A('Nota fiscal (NF)','nf')}${A('Comprovante de pagamento da marca','comp')}</div>
 <div class="c-card"><h3>Influencers e repasses</h3>${D.repasses.map((r,i)=>`<div class="c-sub"><div class="fs">${F('Influencer',`repasses.${i}.inf`,{w:'w3',op:[['','Escolher'],...(r.inf&&!inf(r)?[[r.inf,r.nome||'Cadastro excluído']]:[]),...I.map(p=>[p.id,p.apelido||p.nome])]})}${F('Repasse (R$)',`repasses.${i}.valor`,{w:'w3',m:1})}${F('Entregas',`repasses.${i}.entrega`,{w:'w3',ph:'1 Reels + 3 stories'})}${F('Publicação dela',`repasses.${i}.data`,{w:'w3',t:'date'})}</div><div class="row" style="margin-top:10px"><label class="chk"><input type="checkbox" data-k="repasses.${i}.pago" ${r.pago?'checked':''}>Repasse pago</label><span class="sp"></span><button type="button" data-dr="repasses.${i}">Tirar da ação</button></div>${A('NF da influencer',`repasses.${i}.nf`)}${A('Comprovante do repasse',`repasses.${i}.comp`)}</div>`).join('')}<div class="row" style="margin-top:12px"><button type="button" data-ar="repasses">+ Influencer na ação</button>${I.length?'':'<small>Cadastre as meninas na aba Influencers primeiro.</small>'}</div><div class="sum" id="cnt-sum">${sumT()}</div></div>`
 :`<div class="c-card"><h3>Dados básicos</h3><div class="fs">${F('Nome completo','nome',{w:'w4'})}${F('Como é conhecida','apelido')}${F('CPF','cpf')}${F('RG','rg')}${F('Nascimento','nasc',{t:'date'})}${F('Estado civil','civil',{op:['','Solteira','Casada','União estável','Divorciada','Viúva'].map(x=>[x,x||'Escolher'])})}${F('Profissão','profissao')}${F('Nicho','nicho',{ph:'Maternidade, casa'})}${F('WhatsApp','zap',{t:'tel'})}${F('E-mail','email',{t:'email'})}</div>${A('Foto','foto','image/*')}</div>
 <div class="c-card"><h3>Redes sociais</h3><div class="fs">${F('Instagram (link ou @)','insta')}${F('TikTok (link ou @)','tiktok')}${F('YouTube (link ou @)','youtube')}${F('Seguidores Instagram','sinsta')}${F('Seguidores TikTok','stiktok')}${F('Inscritos YouTube','syoutube')}</div></div>
 <div class="c-card"><h3>Endereço completo</h3><div class="fs">${F('CEP','cep')}${F('Rua','rua',{w:'w4'})}${F('Número','numero')}${F('Complemento','compl')}${F('Bairro','bairro')}${F('Cidade','cidade',{w:'w4'})}${F('Estado (UF)','uf',{ph:'SP'})}</div><div class="row" style="margin-top:12px"><button type="button" data-fend="1">Copiar endereço completo</button></div></div>
 <div class="c-card"><h3>Dados para pagamento</h3><div class="fs"><label class="w6">Colar tudo de uma vez<textarea rows="3" id="cnt-cola" placeholder="Cole aqui o texto com banco, empresa, CNPJ, agência, conta e Pix"></textarea></label>${F('Banco','banco',{w:'w3'})}${F('Nome ou razão social','titular',{w:'w3'})}${F('CNPJ','cnpj',{w:'w3'})}${F('Chave Pix','pix',{w:'w3'})}${F('Agência','agencia',{w:'w3'})}${F('Conta','conta',{w:'w3'})}</div></div>
 <div class="c-card"><h3>Numeração dela</h3><div class="fs">${F('Blusa','blusa')}${F('Calça','calca')}${F('Sapato','sapato')}</div></div>
 <div class="c-card"><h3>Filhos</h3>${D.filhos.map((f,i)=>`<div class="c-sub"><div class="fs">${F('Nome',`filhos.${i}.nome`,{w:'w4'})}${F('Nascimento',`filhos.${i}.nasc`,{t:'date'})}${F('Roupa',`filhos.${i}.roupa`)}${F('Sapato',`filhos.${i}.sapato`)}</div><div class="row" style="margin-top:10px"><button type="button" data-dr="filhos.${i}">Remover</button></div></div>`).join('')}<div class="row" style="margin-top:12px"><button type="button" data-ar="filhos">+ Filho</button></div></div>
 <div class="c-card"><div class="fs" style="margin:0">${F('Observações','obs',{w:'w6',area:1})}</div></div>`;
 $('body').scrollTop=y}
function open(k,i,draft){if(busy)return;kind=k;id=i||'';novo=draft?.novo||[];tirar=draft?.tirar||[];const o=(k==='c'?C:I).find(x=>x.id===id);D=draft?.D||(o?JSON.parse(JSON.stringify(o)):k==='c'?{status:0}:{});if(k==='c')D.repasses??=[];else D.filhos??=[];$('err').textContent='';form();if(!$('dlg').open)$('dlg').showModal();if(!draft)$('body').scrollTop=0}
const fail=e=>{$('err').textContent=e?.message||'Não deu certo. Tente de novo.'},say=(t,ms)=>{$('msg').textContent=t;$('msg').hidden=!t;if(ms)setTimeout(()=>{if($('msg').textContent===t)$('msg').hidden=true},ms)};
const apaga=async l=>{if(l.length)try{await window.banco.storage.from('anexos').remove(l)}catch{}};
function fechar(){if(busy)return;apaga(novo);novo=[];D=null;$('dlg').close()}
const work=async f=>{busy=1;$('save').disabled=$('del').disabled=true;try{await f()}catch(e){fail(e)}finally{busy=0;$('save').disabled=$('del').disabled=false}};
const col=()=>kind==='c'?'conectee_campanhas':'conectee_influencers';
const ok=r=>{if(r.error)throw new Error('Não deu certo: '+r.error.message);return r.data};
$('frm').onsubmit=e=>{e.preventDefault();if(busy||!D)return;const n=kind==='c'?D.marca:D.nome;if(!String(n||'').trim()){fail({message:kind==='c'?'Preencha a marca.':'Preencha o nome completo.'});$('f-'+(kind==='c'?'marca':'nome')).focus();return}
 work(async()=>{const o=JSON.parse(JSON.stringify(D)),k=id||crypto.randomUUID();delete o.id;if(kind==='c'){o.status=+o.status||0;o.total=num(o.total);if(String(o.andressa??'').trim()==='')delete o.andressa;else o.andressa=num(o.andressa);o.repasses.forEach(r=>{r.valor=num(r.valor);const p=inf(r);if(p)r.nome=p.apelido||p.nome})}
 ok(await window.banco.from(col()).upsert({id:k,dados:o,atualizado_em:new Date().toISOString()}).select('id').single());apaga(tirar);novo=[];D=null;$('dlg').close();say('Salvo.',2500);await carregar()})};
$('del').onclick=async()=>{if(busy||!id)return;if(!await window.painelDialogo.confirmar(kind==='c'?'Excluir esta campanha e os anexos dela?':'Excluir esta influencer do cadastro?',{ok:'Excluir',perigo:true}))return;work(async()=>{const fs=[D.nf,D.comp,D.foto,...(D.repasses||[]).flatMap(r=>[r.nf,r.comp])].flat().filter(Boolean).map(f=>f.path);ok(await window.banco.from(col()).delete().eq('id',id).select('id').single());apaga([...fs,...tirar]);novo=[];D=null;$('dlg').close();say('Excluído.',2500);await carregar()})};
$('x').onclick=fechar;$('dlg').oncancel=e=>{e.preventDefault();fechar()};
/* separa o texto colado nos campos de pagamento; só troca o que encontrou */
const lerPagto=s=>{const g=x=>(s.match(x)||[])[1]?.trim(),o={cnpj:g(/CNPJ\s*:?\s*(\d[\d.\/-]{12,17})/i),agencia:g(/Ag[eê]ncia\s*:?\s*(\d[\d-]*)/i),conta:g(/(?:\bConta(?:\s+(?:corrente|PJ|poupança))?|C\/C)\s*:?\s*(\d[\d.]*(?:-[\dxX])?)/i),pix:g(/(?:chave\s+)?pix[^:\n]*:\s*([^\n]+)/i),banco:g(/Banco\s*:\s*([^\n]+)/i),titular:g(/(?:Raz[aã]o social|Titular|Favorecido)\s*:\s*([^\n]+)/i)},m=s.match(/(?:^|\n)[ \t]*([^\n:]+?)\s*-\s*(\d{3})\s+([^\n:]+?)\s*(?=CNPJ|CPF|Ag[eê]ncia|\n|$)/i);if(m){o.banco??=m[1]+' ('+m[2]+')';o.titular??=m[3]}return Object.fromEntries(Object.entries(o).filter(x=>x[1]))};
$('body').oninput=e=>{if(e.target.id==='cnt-cola'){const o=lerPagto(e.target.value);for(const k in o){D[k]=o[k];const c=$('f-'+k);if(c)c.value=o[k]}return}const k=e.target.dataset.k;if(!k)return;put(k,e.target.type==='checkbox'?e.target.checked:e.target.value);if($('sum'))$('sum').textContent=sumT()};
$('body').onchange=e=>{const t=e.target;if(t.dataset.m!==undefined&&t.value){t.value=num(t.value).toLocaleString('pt-BR',{minimumFractionDigits:2});put(t.dataset.k,t.value)}
 const k=t.dataset.up,f=t.files?.[0];if(!k||!f||busy)return;$('err').textContent='Enviando arquivo…';work(async()=>{const alvo=k.split('.').reduce((o,x,i,a)=>i<a.length-1?o[x]:o,D),q=k.split('.').pop(),a={path:'conectee/'+crypto.randomUUID()+'/'+(f.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.-]+/g,'-').slice(-80)||'arquivo')};if(f.size>20*1024*1024)throw new Error('O arquivo passa de 20 MB. Mande um menor.');ok(await window.banco.storage.from('anexos').upload(a.path,f,{contentType:f.type||undefined}));novo.push(a.path);(alvo[q]??=[]);if(q==='foto'){tirar.push(...alvo[q].map(x=>x.path));alvo[q]=[]}alvo[q].push({path:a.path,nome:f.name});$('err').textContent='';form()})};
$('body').onclick=e=>{const b=e.target.closest('button');if(!b||busy)return;const d=b.dataset;if(d.fend)return copiaEnd(b,D);if(d.arq)return abrirArq(d.arq);
 if(d.ar){D[d.ar].push({});form()}
 if(d.dr){const[a,i]=d.dr.split('.'),r=D[a].splice(+i,1)[0];tirar.push(...[r.nf,r.comp].flat().filter(Boolean).map(f=>f.path));form()}
 if(d.rm){const a=d.rm.split('.'),i=+a.pop(),r=get(a.join('.')).splice(i,1)[0];tirar.push(r.path);form()}};

/* navegação e ações */
const T={inicio:'Início',campanhas:'Campanhas',financeiro:'Financeiro',influencers:'Influencers'};
function go(v){view=T[v]?v:'inicio';for(const k in T)$('v-'+k).hidden=k!==view;raiz.querySelectorAll('[data-p]').forEach(b=>{const on=b.dataset.p===view;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});$('add').textContent=view==='influencers'?'+ Influencer':'+ Campanha';try{localStorage['cnt-parte']=view}catch{}}
raiz.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>go(b.dataset.p));
async function abrirArq(p){const w=window.open('','_blank');const{data,error}=await window.banco.storage.from('anexos').createSignedUrl(p,300);if(error){w?.close();say('Não consegui abrir o arquivo.',4000);return}if(w)w.location=data.signedUrl;else location.href=data.signedUrl}
$('add').onclick=()=>open(view==='influencers'?'i':'c');
const ph=()=>{$('hide').textContent=hid?'Mostrar valores':'Ocultar valores';$('hide').setAttribute('aria-pressed',hid)};
$('hide').onclick=()=>{hid=!hid;try{localStorage['cnt-ocultar']=hid?'1':'0'}catch{}ph();render()};
$('qc').oninput=board;$('qi').oninput=people;raiz.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{modo=b.dataset.ver;try{localStorage['cnt-ver']=modo}catch{}people()});raiz.querySelectorAll('[data-verf]').forEach(b=>b.onclick=()=>{modoF=b.dataset.verf;try{localStorage['cnt-ver-fin']=modoF}catch{}fin()});$('uf').onchange=people;$('mes').onchange=fin;
const endereco=p=>{const l=[[p.rua,p.numero].filter(Boolean).join(', '),p.compl,p.bairro].filter(Boolean).join(' - '),c=[p.cidade,p.uf].filter(Boolean).join('/');return l||c||p.cep?[p.nome,l,c,p.cep&&'CEP: '+p.cep].filter(Boolean).join('\n'):''};
const copiaEnd=async(b,p)=>{const o=b.textContent,s=endereco(p);if(!s)b.textContent='Sem endereço';else try{await navigator.clipboard.writeText(s);b.textContent='Copiado'}catch{b.textContent='Não copiou'}setTimeout(()=>b.textContent=o,1800)};
const envio=p=>[p.nome,p.cpf&&'CPF: '+p.cpf,p.zap&&'WhatsApp: '+p.zap,[[p.rua,p.numero].filter(Boolean).join(', '),p.compl,p.bairro].filter(Boolean).join(' - '),[p.cidade,p.uf].filter(Boolean).join('/'),p.cep&&'CEP: '+p.cep,[p.blusa&&'Blusa '+p.blusa,p.calca&&'Calça '+p.calca,p.sapato&&'Sapato '+p.sapato].filter(Boolean).join(' | '),...(p.filhos||[]).map(f=>[f.nome,f.roupa&&'roupa '+f.roupa,f.sapato&&'sapato '+f.sapato].filter(Boolean).join(' | '))].filter(Boolean).join('\n');
raiz.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||b.closest('dialog'))return;const d=b.dataset;if(d.arq)return abrirArq(d.arq);if(d.c)open('c',d.c);if(d.i)open('i',d.i);if(d.end)copiaEnd(b,I.find(p=>p.id===d.end));if(d.cp){try{await navigator.clipboard.writeText(envio(I.find(p=>p.id===d.cp)));b.textContent='Copiado'}catch{b.textContent='Não copiou'}setTimeout(()=>b.textContent='Copiar envio',1800)}});
const mv=async(i,s)=>{const c=C.find(x=>x.id===i);if(!c||st(c)===s)return;try{const r=ok(await window.banco.from('conectee_campanhas').select('dados').eq('id',i).single());ok(await window.banco.from('conectee_campanhas').update({dados:{...r.dados,status:s},atualizado_em:new Date().toISOString()}).eq('id',i).select('id').single());await carregar()}catch{say('Não consegui mudar a etapa. Tente de novo.',4000);board()}};
$('board').onchange=e=>{if(e.target.dataset.st)mv(e.target.dataset.st,+e.target.value)};
let drag='';$('board').ondragstart=e=>{drag=e.target.closest?.('.cc')?.dataset.id||'';e.dataTransfer.setData('text/plain',drag)};
$('board').ondragover=e=>{const c=e.target.closest('.col');if(!c||!drag)return;e.preventDefault();document.querySelectorAll('.cnt .over').forEach(x=>x!==c&&x.classList.remove('over'));c.classList.add('over')};
$('board').ondragend=()=>{drag='';document.querySelectorAll('.cnt .over').forEach(x=>x.classList.remove('over'))};
$('board').ondrop=e=>{const c=e.target.closest('.col');if(c&&drag){e.preventDefault();mv(drag,+c.dataset.s)}};

let pedido=0;
async function carregar(){const n=++pedido;try{const[a,b]=await Promise.all([window.banco.from('conectee_campanhas').select('id,dados').order('criado_em'),window.banco.from('conectee_influencers').select('id,dados')]);const c=ok(a).map(r=>({...r.dados,id:r.id})).filter(c=>!c.fora),i=ok(b).map(r=>({...r.dados,id:r.id}));if(n!==pedido)return;
 C=c;I=i.sort((x,y)=>nz(x.apelido||x.nome)<nz(y.apelido||y.nome)?-1:1);
 const f=I.flatMap(p=>(p.foto||[]).slice(0,1)).map(x=>x.path).filter(p=>!fotos[p]);if(f.length){const r=await window.banco.storage.from('anexos').createSignedUrls(f,21600);(r.data||[]).forEach(x=>{if(x.signedUrl)fotos[x.path]=x.signedUrl})}
 if($('msg').textContent.startsWith('Carregando')||$('msg').textContent.startsWith('Não consegui carregar'))say('');render()}catch(e){say('Não consegui carregar os dados. Confira a internet e abra a aba de novo.')}}
let parte='inicio';try{parte=localStorage['cnt-parte']||parte}catch{}
ph();go(parte);carregar();
return{recarregar:carregar};
}
function abrir(){const r=document.getElementById('aba-conectee');if(!r)return;if(app)app.recarregar();else app=montar(r)}
document.addEventListener('painel:aba',e=>{if(e.detail==='conectee')abrir()});
document.addEventListener('visibilitychange',()=>{if(app&&document.visibilityState==='visible'&&!document.getElementById('aba-conectee').hidden)app.recarregar()});
if(location.hash==='#conectee')setTimeout(abrir,0);
})();
