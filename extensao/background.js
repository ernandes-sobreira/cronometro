// Registro de atividade do cronômetro. Todo o estado fica em chrome.storage.local,
// porque o service worker é desligado e religado pelo Chrome a qualquer momento.
const OCIOSO_S = 60;
chrome.idle.setDetectionInterval(OCIOSO_S);

function nova(){
  return { rodando:false, inicioMs:null, acumulado:0, primeiroInicio:null, ultimoFim:null,
           ultimoVisto:null, segmentos:[], paginas:[], abasCriadas:0, abasFechadas:0,
           abasNoInicio:null, maxAbas:null, avisos:[] };
}
async function ler(){ const r = await chrome.storage.local.get('sessao'); return r.sessao || nova(); }
async function gravar(s){ await chrome.storage.local.set({ sessao:s }); }

// Nenhuma chamada ao navegador pode travar a fila: passado o prazo, vale o valor padrao.
function comPrazo(p, ms, padrao){
  return Promise.race([p, new Promise(r => setTimeout(() => r(padrao), ms))]);
}
async function seguro(fn, padrao){
  try{ return await comPrazo(fn(), 3000, padrao); }catch(e){ console.error(e); return padrao; }
}
let fila = Promise.resolve();
function naFila(fn){
  fila = fila.then(() => comPrazo(fn(), 10000)).catch(e => console.error(e));
  return fila;
}
// le, altera e grava a sessao, um evento por vez
function comSessao(fn){ return naFila(async () => { const s = await ler(); const r = await fn(s); await gravar(s); return r; }); }

function limpar(url){
  if(!url) return '';
  try{ const u = new URL(url); return u.protocol.startsWith('http') ? u.origin + u.pathname : u.protocol + '//' + u.host; }
  catch(e){ return ''; }
}

async function contexto(){
  const estado = await seguro(() => chrome.idle.queryState(OCIOSO_S), 'active');
  if(estado === 'locked') return { tipo:'bloqueado' };
  if(estado === 'idle') return { tipo:'ocioso' };
  const janelas = await seguro(() => chrome.windows.getAll({ populate:true }), []);
  const w = janelas.find(j => j.focused);
  if(!w) return { tipo:'fora' };
  const aba = (w.tabs || []).find(t => t.active);
  if(!aba) return { tipo:'fora' };
  return { tipo:'aba', url:limpar(aba.url || aba.pendingUrl), titulo:aba.title || '' };
}

function fecharSegmento(s, quando){
  const u = s.segmentos[s.segmentos.length - 1];
  if(u && !u.fim){
    u.fim = Math.max(u.inicio, quando);
    if(u.fim === u.inicio) s.segmentos.pop();
  }
}

// retro: quanto do segmento anterior ja era ociosidade quando o aviso chegou
async function atualizar(s, retro){
  if(!s.rodando) return;
  const agora = Date.now();
  s.ultimoVisto = agora;
  const c = await contexto();
  const chave = c.tipo + '|' + (c.url || '');
  const u = s.segmentos[s.segmentos.length - 1];
  if(u && !u.fim && u.chave === chave){ if(c.titulo) u.titulo = c.titulo; return; }
  let corte = agora;
  if(retro && u && !u.fim) corte = Math.max(u.inicio, agora - retro);
  fecharSegmento(s, corte);
  s.segmentos.push({ chave, tipo:c.tipo, titulo:c.titulo || '', url:c.url || '', inicio:corte });
}

async function contarAbas(s){
  const abas = await seguro(() => chrome.tabs.query({}), null);
  if(!abas) return;
  const n = abas.length;
  if(s.abasNoInicio === null) s.abasNoInicio = n;
  if(s.maxAbas === null || n > s.maxAbas) s.maxAbas = n;
}

/* ---------- comandos do painel ---------- */
// O cronometro muda de estado e e gravado antes de qualquer consulta de atividade,
// para que uma falha no registro nunca impeca o inicio.
chrome.runtime.onMessage.addListener((msg, _de, responder) => {
  let erro = '';
  naFila(async () => {
    const s = await ler(), agora = Date.now();
    if(msg.acao === 'iniciar' && !s.rodando){
      s.rodando = true; s.inicioMs = agora; s.ultimoFim = null;
      if(!s.primeiroInicio) s.primeiroInicio = agora;
      await gravar(s);
      try{ await contarAbas(s); await atualizar(s); }catch(e){ console.error(e); erro = String(e && e.message || e); }
    }else if(msg.acao === 'pausar' && s.rodando){
      s.acumulado += agora - s.inicioMs; s.rodando = false; s.inicioMs = null; s.ultimoFim = agora;
      fecharSegmento(s, agora);
    }else if(msg.acao === 'zerar'){
      Object.assign(s, nova());
    }
    await gravar(s);
  }).then(() => responder({ ok:true, erro }));
  return true;
});

/* ---------- eventos de atividade ---------- */
chrome.tabs.onCreated.addListener(() => comSessao(async s => {
  if(!s.rodando) return; s.abasCriadas++; await contarAbas(s);
}));
chrome.tabs.onRemoved.addListener(() => comSessao(async s => {
  if(!s.rodando) return; s.abasFechadas++; await atualizar(s);
}));
chrome.tabs.onActivated.addListener(() => comSessao(s => atualizar(s)));
chrome.windows.onFocusChanged.addListener(() => comSessao(s => atualizar(s)));
chrome.tabs.onUpdated.addListener((tabId, info, aba) => {
  if(info.status !== 'complete' && !info.title) return;
  comSessao(async s => {
    if(!s.rodando) return;
    const url = limpar(aba.url);
    if(info.status === 'complete' && url && !aba.incognito){
      const ant = [...s.paginas].reverse().find(p => p.tabId === tabId);
      if(!ant || ant.url !== url) s.paginas.push({ t:Date.now(), tabId, titulo:aba.title || '', url });
      else ant.titulo = aba.title || ant.titulo;
    }
    await atualizar(s);
  });
});
chrome.idle.onStateChanged.addListener(estado =>
  comSessao(s => atualizar(s, estado === 'idle' ? OCIOSO_S * 1000 : 0)));

/* ---------- batimento a cada minuto e retomada ---------- */
chrome.alarms.create('batimento', { periodInMinutes:1 });
chrome.alarms.onAlarm.addListener(() => comSessao(s => atualizar(s)));

// Se o Chrome foi fechado com o cronometro rodando, encerra a contagem no ultimo instante registrado.
chrome.runtime.onStartup.addListener(() => comSessao(async s => {
  if(!s.rodando) return;
  const fim = s.ultimoVisto || s.inicioMs;
  s.acumulado += fim - s.inicioMs; s.rodando = false; s.inicioMs = null; s.ultimoFim = fim;
  fecharSegmento(s, fim);
  s.avisos.push({ t:fim, texto:'O Chrome foi fechado com o cronômetro em andamento. A contagem foi pausada neste horário.' });
}));

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('painel.html');
  const abertas = await chrome.tabs.query({ url });
  if(abertas.length){ await chrome.tabs.update(abertas[0].id, { active:true }); await chrome.windows.update(abertas[0].windowId, { focused:true }); }
  else await chrome.tabs.create({ url });
});
