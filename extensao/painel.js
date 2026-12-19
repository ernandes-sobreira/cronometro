// Aberto com dois cliques, fora do Chrome como extensao, nada funciona: avisa e para.
if(!(window.chrome && chrome.runtime && chrome.runtime.id && chrome.storage)){
  document.querySelector('.wrap').innerHTML =
    '<h1>Cronômetro de atividade</h1>' +
    '<div class="card" style="border-color:#dc2626"><h2 style="color:#dc2626">Este arquivo foi aberto direto da pasta</h2>' +
    '<p>Assim o cronômetro não funciona. Ele precisa ser instalado como extensão do Chrome.</p>' +
    '<p>1. Abra uma aba nova e digite chrome://extensions na barra de endereço.</p>' +
    '<p>2. Ligue o Modo do desenvolvedor, no canto superior direito.</p>' +
    '<p>3. Clique em Carregar sem compactação e escolha a pasta extensao, a mesma onde está este arquivo.</p>' +
    '<p>4. Clique no ícone de quebra-cabeça do Chrome e depois em Cronômetro de atividade.</p></div>';
  throw new Error('Painel aberto fora da extensão');
}
const cache = {};
// o painel muda de janela ao flutuar, por isso as referencias ficam guardadas
const $ = id => cache[id] || (cache[id] = document.getElementById(id));
['estado','tempo','btIniciar','btZerar','agora','inicio','localTxt','atual','emUso','fora','parado','abas','painel','suporte'].forEach($);

let sessao = null, meta = { nome:'', atividade:'', local:'' };
let janelaPip = null;

function avisar(id, texto, tipo){ const el = $(id); el.textContent = texto; el.className = 'aviso ' + (tipo || ''); }
const semResposta = ms => new Promise(r => setTimeout(() => r(null), ms));

// Reserva: se o registro de atividade nao responder, o proprio painel liga e desliga o cronometro.
async function cronometroLocal(acao){
  const r = await chrome.storage.local.get('sessao');
  const s = r.sessao || { rodando:false, inicioMs:null, acumulado:0, primeiroInicio:null, ultimoFim:null, ultimoVisto:null,
                          segmentos:[], paginas:[], abasCriadas:0, abasFechadas:0, abasNoInicio:null, maxAbas:null, avisos:[] };
  const agora = Date.now();
  if(acao === 'iniciar' && !s.rodando){ s.rodando = true; s.inicioMs = agora; s.ultimoFim = null; if(!s.primeiroInicio) s.primeiroInicio = agora; }
  else if(acao === 'pausar' && s.rodando){
    s.acumulado += agora - s.inicioMs; s.rodando = false; s.inicioMs = null; s.ultimoFim = agora;
    const u = s.segmentos[s.segmentos.length - 1]; if(u && !u.fim) u.fim = agora;
  }else if(acao === 'zerar'){
    Object.assign(s, { rodando:false, inicioMs:null, acumulado:0, primeiroInicio:null, ultimoFim:null, segmentos:[], paginas:[],
                       abasCriadas:0, abasFechadas:0, abasNoInicio:null, maxAbas:null, avisos:[] });
  }
  await chrome.storage.local.set({ sessao:s });
  sessao = s; render();
}

async function comando(acao){
  let motivo = '';
  try{
    const r = await Promise.race([chrome.runtime.sendMessage({ acao }), semResposta(4000)]);
    if(r && r.ok){
      avisar('avisoPip', r.erro ? 'Cronômetro ligado, mas o registro de atividade falhou: ' + r.erro : '', r.erro ? 'erro' : '');
      return;
    }
    motivo = 'sem resposta em 4 segundos';
  }catch(e){ motivo = String(e && e.message || e); }
  try{
    await cronometroLocal(acao);
    avisar('avisoPip', 'O cronômetro funciona, mas o registro de atividade não respondeu (' + motivo + ').', 'erro');
  }catch(e){
    avisar('avisoPip', 'Falha ao ligar o cronômetro: ' + String(e && e.message || e) + '. Registro: ' + motivo, 'erro');
  }
}

function render(){
  const d = new Date();
  $('agora').textContent = d.toLocaleDateString('pt-BR', { weekday:'short', day:'2-digit', month:'2-digit', year:'numeric' })
                           + ' ' + d.toLocaleTimeString('pt-BR');
  $('localTxt').textContent = meta.local || '-';
  if(!sessao) return;
  const r = Relatorio.resumir(sessao, Date.now()), usado = r.duracao > 0;
  $('tempo').textContent = Relatorio.dur(r.duracao);
  $('inicio').textContent = sessao.primeiroInicio ? new Date(sessao.primeiroInicio).toLocaleString('pt-BR') : '-';
  $('estado').textContent = sessao.rodando ? 'Em andamento' : (usado ? 'Pausado' : 'Parado');
  $('estado').className = sessao.rodando ? 'on' : '';
  $('btIniciar').textContent = sessao.rodando ? 'Pausar' : (usado ? 'Continuar' : 'Iniciar');
  $('atual').textContent = r.rotuloAtual || '-';
  $('emUso').textContent = usado ? Relatorio.dur(r.tot.aba) : '-';
  $('fora').textContent = usado ? Relatorio.dur(r.tot.fora) : '-';
  $('parado').textContent = usado ? Relatorio.dur(r.tot.ocioso + r.tot.bloqueado) + ' em ' + r.parados.length + ' pausas' : '-';
  $('abas').textContent = usado ? sessao.abasCriadas + ' abas, ' + sessao.paginas.length + ' páginas' : '-';
}

$('btIniciar').onclick = () => comando(sessao && sessao.rodando ? 'pausar' : 'iniciar');
$('btZerar').onclick = () => comando('zerar');

/* ---------- identificacao ---------- */
for(const campo of ['nome', 'atividade', 'local']){
  $(campo).oninput = e => { meta[campo] = e.target.value.trim(); chrome.storage.local.set({ meta }); render(); };
}

$('btGps').onclick = () => {
  if(!navigator.geolocation) return avisar('avisoGps', 'Este navegador não oferece localização.', 'erro');
  avisar('avisoGps', 'Obtendo localização...');
  navigator.geolocation.getCurrentPosition(async pos => {
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    const coord = lat.toFixed(5) + ', ' + lon.toFixed(5);
    let nome = '';
    try{
      const resp = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=pt-BR&lat=' + lat + '&lon=' + lon);
      if(!resp.ok) throw new Error(resp.status);
      const a = (await resp.json()).address || {};
      nome = [a.city || a.town || a.village || a.municipality, a.state].filter(Boolean).join(', ');
    }catch(e){ console.error(e); }
    meta.local = nome ? nome + ' (' + coord + ')' : coord;
    $('local').value = meta.local;
    chrome.storage.local.set({ meta }); render();
    avisar('avisoGps', nome ? 'Local obtido pelo GPS, precisão de ' + Math.round(pos.coords.accuracy) + ' m.'
                            : 'Coordenadas obtidas. O nome da cidade não pôde ser consultado.', nome ? 'ok' : 'erro');
  }, err => avisar('avisoGps', err.code === 1 ? 'Permissão de localização negada. Digite o local.'
                                              : 'Não foi possível obter a localização. Digite o local.', 'erro'),
  { enableHighAccuracy:true, timeout:15000 });
};

/* ---------- relatorio em Word ---------- */
$('btWord').onclick = () => {
  if(!sessao || !sessao.primeiroInicio) return avisar('avisoPip', 'Inicie o cronômetro antes de gerar o relatório.', 'erro');
  try{
    const agora = Date.now();
    const bytes = criarDocx(Relatorio.montar(sessao, meta, agora));
    const blob = new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const d = new Date(agora), p = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'relatorio-uso-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '_' + p(d.getHours()) + 'h' + p(d.getMinutes()) + '.docx';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    avisar('avisoPip', 'Relatório salvo na pasta de downloads.', 'ok');
  }catch(e){
    console.error(e);
    avisar('avisoPip', 'Não foi possível gerar o relatório.', 'erro');
  }
};

/* ---------- janela flutuante ---------- */
$('btPip').onclick = async () => {
  if(!('documentPictureInPicture' in window))
    return avisar('avisoPip', 'Janela flutuante indisponível neste navegador. Use Chrome ou Edge de computador.', 'erro');
  if(janelaPip){ janelaPip.focus(); return; }
  try{
    const w = await documentPictureInPicture.requestWindow({ width:360, height:380 });
    janelaPip = w;
    w.document.title = 'Cronômetro';
    w.document.head.append(document.querySelector('style').cloneNode(true));
    w.document.body.className = 'pip';
    w.document.body.append($('painel'));
    // relogio proprio da janela flutuante, que nao atrasa com a aba em segundo plano
    const timer = w.setInterval(render, 250);
    avisar('avisoPip', 'Janela flutuante aberta. Feche a janela para o painel voltar para cá.', 'ok');
    w.addEventListener('pagehide', () => {
      w.clearInterval(timer); janelaPip = null;
      $('suporte').append($('painel'));
      avisar('avisoPip', '');
    });
  }catch(e){
    console.error(e);
    avisar('avisoPip', 'Não foi possível abrir a janela flutuante.', 'erro');
  }
};

/* ---------- estado ---------- */
chrome.storage.onChanged.addListener(mud => {
  if(mud.sessao) sessao = mud.sessao.newValue || null;
  render();
});
chrome.storage.local.get(['sessao', 'meta']).then(r => {
  sessao = r.sessao || { rodando:false, acumulado:0, segmentos:[], paginas:[], abasCriadas:0, primeiroInicio:null };
  if(r.meta) meta = r.meta;
  for(const campo of ['nome', 'atividade', 'local']) $(campo).value = meta[campo] || '';
  render();
});
document.getElementById('versao').textContent = 'Versão ' + chrome.runtime.getManifest().version;
setInterval(() => { if(!janelaPip) render(); }, 250);
