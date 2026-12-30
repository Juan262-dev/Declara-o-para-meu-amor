// Calendário do Amor e Nosso Cinema. Dados isolados das tabelas atuais.
(async () => {
  'use strict';
  const cloud = window.albumCloud;
  if (!cloud?.enabled) return;
  const endpoint = (window.albumCloudConfig.projectUrl || '').replace(/\/+$/, '') + '/functions/v1/album-sync';
  const $ = (tag, attrs = {}, text = '') => {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([k,v]) => { if (k === 'className') el.className = v; else if (k === 'html') el.innerHTML = v; else el.setAttribute(k,v); });
    if (text) el.textContent = text;
    return el;
  };
  const root = document.querySelector('main');
  if (!root) return;
  const section = (id, title, intro) => {
    const s = $('section',{className:'section section-extras new-feature',id});
    const c = $('div',{className:'container'});
    const h = $('div',{className:'section-heading'});
    h.append($('span',{className:'eyebrow'},'Novas lembranças'),$('h2',{},title),$('p',{},intro));
    c.append(h); s.append(c); root.insertBefore(s,document.getElementById('privacidade')); return c;
  };
  const nav = document.querySelector('.nav-links');
  if (nav) {
    nav.append($('a',{href:'#calendario'},'Calendário'),$('a',{href:'#cinema'},'Nosso Cinema'));
  }
  const cal = section('calendario','Calendário do Amor ♡','Datas especiais, acontecimentos e planos para guardar.');
  const calendarCard = $('div',{className:'new-feature-card'});
  const calHead = $('div',{className:'calendar-toolbar'});
  const prev = $('button',{type:'button',className:'button button-outline button-small'},'← Mês anterior');
  const next = $('button',{type:'button',className:'button button-outline button-small'},'Próximo mês →');
  const monthLabel = $('h3',{},'');
  calHead.append(prev,monthLabel,next);
  const grid = $('div',{className:'calendar-grid','aria-label':'Calendário mensal'});
  const days = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  days.forEach(d => grid.append($('span',{className:'calendar-weekday'},d)));
  const eventList = $('div',{className:'calendar-events'});
  const form = $('form',{className:'extra-form calendar-form'});
  const title = $('input',{type:'text',maxlength:'100',required:'',placeholder:'Nome do acontecimento'});
  const date = $('input',{type:'date',required:''});
  const description = $('textarea',{rows:'2',maxlength:'600',placeholder:'Detalhes (opcional)'});
  const category = $('select',{});
  const recurrence = $('select',{});
  [['nenhuma','Não repetir'],['mensal','Todo mês'],['anual','Todo ano']].forEach(([v,l])=>recurrence.append($('option',{value:v},l)));
  [['especial','Especial'],['aniversario','Aniversário'],['passeio','Passeio'],['conquista','Conquista']].forEach(([v,l])=>category.append($('option',{value:v},l)));
  category.addEventListener('change',()=>{ if(category.value==='especial') recurrence.value='mensal'; else if(category.value==='aniversario') recurrence.value='anual'; else recurrence.value='nenhuma'; });
  // Aplica também a sugestão inicial, sem depender de o usuário trocar a categoria.
  recurrence.value = category.value === 'especial' ? 'mensal' : category.value === 'aniversario' ? 'anual' : 'nenhuma';
  const save = $('button',{type:'submit',className:'button button-primary button-small'},'Salvar acontecimento ♡');
  const status = $('p',{className:'extra-status','aria-live':'polite'});
  const cancelEdit = $('button',{type:'button',className:'button button-outline button-small'},'Cancelar edição');
  cancelEdit.hidden = true;
  cancelEdit.addEventListener('click',()=>{editing='';form.reset();save.textContent='Salvar acontecimento ♡';cancelEdit.hidden=true;});
  form.append($('label',{},'Título'),title,$('label',{},'Data'),date,$('label',{},'Categoria'),category,$('label',{},'Repetição'),recurrence,$('label',{},'Descrição'),description,save,cancelEdit);
  calendarCard.append(calHead,grid,$('h3',{},'Próximos acontecimentos'),eventList,$('h3',{},'Cadastrar acontecimento'),form,status);
  cal.append(calendarCard);

  const cinema = section('cinema','Nosso Cinema 🎬','Vídeos enviados e links externos em uma coleção.');
  const cinemaCard = $('div',{className:'new-feature-card'});
  const cinemaForm = $('form',{className:'extra-form'});
  const videoTitle = $('input',{type:'text',maxlength:'100',required:'',placeholder:'Título do vídeo'});
  const videoDesc = $('textarea',{rows:'2',maxlength:'500',placeholder:'Descrição (opcional)'});
  const videoUrl = $('input',{type:'url',maxlength:'1200',placeholder:'https://...'});
  const videoFile = $('input',{type:'file',accept:'video/mp4,video/webm'});
  const cinemaStatus = $('p',{className:'extra-status','aria-live':'polite'});
  const cinemaList = $('div',{className:'cinema-grid'});
  cinemaForm.append($('label',{},'Título'),videoTitle,$('label',{},'Descrição'),videoDesc,
    $('label',{},'Link externo (opcional)'),videoUrl,$('label',{},'Ou enviar MP4/WebM (máximo 25 MB)'),videoFile,
    $('button',{type:'submit',className:'button button-primary button-small'},'Adicionar ao cinema ♡'));
  cinemaCard.append($('p',{className:'public-media-warning'},'Atenção: o álbum atual é público e não tem login. Os vídeos enviados e links cadastrados poderão ser vistos por qualquer pessoa com o endereço do aplicativo. Não envie conteúdo privado.'),cinemaForm,cinemaStatus,cinemaList);
  cinema.append(cinemaCard);

  let month = new Date(); month = new Date(month.getFullYear(),month.getMonth(),1);
  let events = [], items = [], editing = '';
  const id = () => crypto.randomUUID();
  const call = async (action,data,file) => {
    let body,headers={};
    if(file){ body=new FormData(); body.append('acao',action); body.append('dados',JSON.stringify(data)); body.append('video',file); }
    else { headers['Content-Type']='application/json'; body=JSON.stringify({acao:action,dados:data}); }
    const r=await fetch(endpoint,{method:'POST',headers,body,cache:'no-store'});
    const out=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(out.erro || 'Não foi possível salvar.');
    return out;
  };
  const fmt = d => new Date(d+'T12:00:00').toLocaleDateString('pt-BR');
  const dataOcorrencia = (e, ano, mes) => { const dia=Number(e.data.slice(8,10)); const ultimo=new Date(ano,mes+1,0).getDate(); return ano+'-'+String(mes+1).padStart(2,'0')+'-'+String(Math.min(dia,ultimo)).padStart(2,'0'); };
  const ocorrenciasNoMes = e => { const base=new Date(e.data+'T12:00:00'); if(e.repeticao==='mensal') return dataOcorrencia(e,month.getFullYear(),month.getMonth()).slice(0,7)===month.getFullYear()+'-'+String(month.getMonth()+1).padStart(2,'0') ? [{...e,data:dataOcorrencia(e,month.getFullYear(),month.getMonth()),id:e.id,ocorrencia:true}] : []; if(e.repeticao==='anual' && base.getMonth()===month.getMonth() && base.getFullYear()<=month.getFullYear()) return [{...e,data:dataOcorrencia(e,month.getFullYear(),month.getMonth()),id:e.id,ocorrencia:true}]; if(e.repeticao==='nenhuma' && base.getFullYear()===month.getFullYear() && base.getMonth()===month.getMonth()) return [e]; return []; };
  const eventosMes = () => events.flatMap(ocorrenciasNoMes);
  const renderCalendar = () => {
    monthLabel.textContent=month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    grid.querySelectorAll('.calendar-day').forEach(e=>e.remove());
    const first=month.getDay(), count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
    for(let i=0;i<first;i++) grid.append($('span',{className:'calendar-day calendar-empty'}));
    for(let d=1;d<=count;d++){
      const key=month.getFullYear()+'-'+String(month.getMonth()+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
      const b=$('button',{type:'button',className:'calendar-day'+(eventosMes().some(e=>e.data===key)?' has-event':'')},String(d));
      b.addEventListener('click',()=>{date.value=key; const found=eventosMes().filter(e=>e.data===key); eventList.replaceChildren(); found.forEach(renderEvent);});
      grid.append(b);
    }
  };
  const renderEvent = e => {
    const row=$('article',{className:'calendar-event'});
    const info=$('div'); info.append($('strong',{},e.titulo),$('p',{},fmt(e.data)+' · '+e.categoria),$('p',{},e.descricao||''));
    const edit=$('button',{type:'button',className:'button button-outline button-small'},'Editar');
    const del=$('button',{type:'button',className:'button button-outline button-small'},'Excluir');
    edit.addEventListener('click',()=>{editing=e.id;title.value=e.titulo;date.value=events.find(x=>x.id===e.id)?.data||e.data;description.value=e.descricao;category.value=e.categoria;recurrence.value=e.repeticao||'nenhuma';save.textContent='Atualizar acontecimento';cancelEdit.hidden=false;form.scrollIntoView({behavior:'smooth',block:'center'});});
    del.addEventListener('click',async()=>{if(!confirm('Excluir este acontecimento?'))return;try{await call('excluir-evento',{id:e.id});events=events.filter(x=>x.id!==e.id);render();}catch(err){status.textContent=err.message;}});
    row.append(info,edit,del);eventList.append(row);
  };
  const render = () => {renderCalendar();eventList.replaceChildren();const agora=new Date();const hoje=agora.getFullYear()+'-'+String(agora.getMonth()+1).padStart(2,'0')+'-'+String(agora.getDate()).padStart(2,'0');events.flatMap(e=>{const base=new Date(e.data+'T12:00:00');const fim=new Date(agora.getFullYear(),agora.getMonth()+12,1);const inicio=new Date(agora.getFullYear(),agora.getMonth(),1);const arr=[];for(let y=inicio.getFullYear();y<=fim.getFullYear();y++)for(let m=(y===inicio.getFullYear()?inicio.getMonth():0);m<=(y===fim.getFullYear()?fim.getMonth():11);m++){const d=e.repeticao==='mensal'?dataOcorrencia(e,y,m):e.repeticao==='anual'&&m===base.getMonth()&&y>=base.getFullYear()?dataOcorrencia(e,y,m):e.repeticao==='nenhuma'&&y===base.getFullYear()&&m===base.getMonth()?e.data:null;if(d&&d>=hoje)arr.push({...e,data:d});}return arr;}).sort((a,b)=>a.data.localeCompare(b.data)).forEach(renderEvent);};
  prev.addEventListener('click',()=>{month.setMonth(month.getMonth()-1);renderCalendar();});
  next.addEventListener('click',()=>{month.setMonth(month.getMonth()+1);renderCalendar();});
  form.addEventListener('submit',async e=>{e.preventDefault();try{const item={id:editing||id(),titulo:title.value.trim(),data:date.value,descricao:description.value.trim(),categoria:category.value,repeticao:recurrence.value};await call('salvar-evento',item);const at=events.findIndex(x=>x.id===item.id);if(at<0)events.push(item);else events[at]=item;editing='';form.reset();save.textContent='Salvar acontecimento ♡';cancelEdit.hidden=true;status.textContent='Acontecimento salvo.';render();}catch(err){status.textContent=err.message;}});
  const renderCinema=()=>{cinemaList.replaceChildren();items.forEach(item=>{const card=$('article',{className:'cinema-item'});card.append($('h3',{},item.titulo),$('p',{},item.descricao||''));if(item.tipo==='upload'){const v=$('video',{controls:'',preload:'metadata'});v.src=item.url;v.setAttribute('playsinline','');card.append(v);}else{const a=$('a',{href:item.url,target:'_blank',rel:'noopener noreferrer'},'Abrir vídeo ↗');card.append(a);}const del=$('button',{type:'button',className:'button button-outline button-small'},'Excluir');del.addEventListener('click',async()=>{if(!confirm('Excluir este item do cinema?'))return;try{await call('excluir-cinema',{id:item.id});items=items.filter(x=>x.id!==item.id);renderCinema();}catch(err){cinemaStatus.textContent=err.message;}});card.append(del);cinemaList.append(card);});};
  cinemaForm.addEventListener('submit',async e=>{e.preventDefault();try{const file=videoFile.files?.[0]||null;if(!videoUrl.value.trim()&&!file)throw new Error('Informe um link ou escolha um vídeo.');if(file&&videoUrl.value.trim())throw new Error('Escolha enviar um vídeo ou cadastrar um link por vez.');if(file&&(file.size>25*1024*1024||!['video/mp4','video/webm'].includes(file.type)))throw new Error('Use MP4 ou WebM de até 25 MB.');const item={id:id(),titulo:videoTitle.value.trim(),descricao:videoDesc.value.trim(),url:videoUrl.value.trim()};const saved=await call(file?'upload-cinema-video':'salvar-cinema-link',item,file);items.push({...item,url:saved.url||item.url,tipo:file?'upload':'link'});cinemaForm.reset();cinemaStatus.textContent='Item adicionado ao cinema.';renderCinema();}catch(err){cinemaStatus.textContent=err.message;}});
  try{const r=await fetch(endpoint,{cache:'no-store'});if(!r.ok)throw new Error('Serviço temporariamente indisponível.');const data=await r.json();events=data.eventos||[];items=data.cinema||[];render();renderCinema();}catch(err){status.textContent=err.message;cinemaStatus.textContent=err.message;}
})();
