// Resumo da sessao e montagem do relatorio. Usa apenas o que foi registrado, sem estimar nada.
(function(g){
  const LIMITE_LINHAS = 500;
  function dur(ms){
    const t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
  }
  const dataHora = t => new Date(t).toLocaleString('pt-BR');
  const hora = t => new Date(t).toLocaleTimeString('pt-BR');
  function site(url){
    try{
      const u = new URL(url);
      if(u.protocol.startsWith('http')) return u.hostname;
      if(u.protocol === 'chrome-extension:') return 'Painel do cronômetro';
      return 'Página interna do navegador';
    }catch(e){ return 'Aba sem endereço'; }
  }
  const NOMES = { fora:'Fora do Chrome (outro programa)', ocioso:'Sem teclado e mouse', bloqueado:'Tela bloqueada' };
  const rotulo = x => x.tipo === 'aba' ? (x.titulo || site(x.url)) : NOMES[x.tipo];

  function resumir(s, agora){
    const segs = (s.segmentos || []).map(x => Object.assign({}, x, { fim: x.fim || (s.rodando ? agora : x.inicio) }))
                                    .filter(x => x.fim > x.inicio);
    const tot = { aba:0, fora:0, ocioso:0, bloqueado:0 }, porSite = {}, parados = [];
    for(const x of segs){
      const d = x.fim - x.inicio; tot[x.tipo] += d;
      if(x.tipo === 'aba'){ const k = site(x.url); porSite[k] = (porSite[k] || 0) + d; }
      if(x.tipo === 'ocioso' || x.tipo === 'bloqueado') parados.push(x);
    }
    const duracao = s.acumulado + (s.rodando ? agora - s.inicioMs : 0);
    const atual = s.rodando && segs.length ? segs[segs.length - 1] : null;
    return { segs, tot, porSite, parados, duracao, atual, rotuloAtual: atual ? rotulo(atual) : '' };
  }

  function montar(s, meta, agora){
    const r = resumir(s, agora), b = [], v = x => x || 'Não informado';
    const fim = s.rodando ? agora : s.ultimoFim;
    const pct = ms => r.duracao > 0 ? (100 * ms / r.duracao).toFixed(1).replace('.', ',') + ' %' : '';
    const L2 = [3400, 6200];
    b.push({ t:'h1', texto:'Relatório de uso do computador' });
    b.push({ t:'tabela', cab:['Item', 'Registro'], larguras:L2, linhas:[
      ['Nome', v(meta.nome)], ['Atividade', v(meta.atividade)], ['Local', v(meta.local)],
      ['Início', s.primeiroInicio ? dataHora(s.primeiroInicio) : 'Não iniciado'],
      ['Fim', fim ? dataHora(fim) + (s.rodando ? ' (cronômetro em andamento)' : '') : ''],
      ['Tempo cronometrado', dur(r.duracao)], ['Relatório gerado em', dataHora(agora)] ] });

    b.push({ t:'h2', texto:'Resumo da atividade' });
    const maior = r.parados.reduce((m, x) => Math.max(m, x.fim - x.inicio), 0);
    b.push({ t:'tabela', cab:['Indicador', 'Tempo ou contagem', 'Parte do tempo'], larguras:[5000, 2600, 2000], linhas:[
      ['Uso ativo em abas do Chrome', dur(r.tot.aba), pct(r.tot.aba)],
      ['Fora do Chrome, em outro programa', dur(r.tot.fora), pct(r.tot.fora)],
      ['Sem teclado e mouse', dur(r.tot.ocioso), pct(r.tot.ocioso)],
      ['Tela bloqueada', dur(r.tot.bloqueado), pct(r.tot.bloqueado)],
      ['Períodos sem teclado e mouse ou com tela bloqueada', String(r.parados.length), ''],
      ['Maior período parado', dur(maior), ''],
      ['Abas abertas no início', s.abasNoInicio === null ? '' : String(s.abasNoInicio), ''],
      ['Abas novas abertas', String(s.abasCriadas || 0), ''],
      ['Abas fechadas', String(s.abasFechadas || 0), ''],
      ['Máximo de abas ao mesmo tempo', s.maxAbas === null ? '' : String(s.maxAbas), ''],
      ['Páginas carregadas', String((s.paginas || []).length), ''] ] });

    b.push({ t:'h2', texto:'Tempo por site' });
    const sites = Object.entries(r.porSite).sort((a, c) => c[1] - a[1]);
    if(sites.length) b.push({ t:'tabela', cab:['Site', 'Tempo em primeiro plano', 'Parte do tempo'], larguras:[5000, 2600, 2000],
                              linhas: sites.map(([k, ms]) => [k, dur(ms), pct(ms)]) });
    else b.push({ t:'p', texto:'Nenhum uso de aba foi registrado.' });

    b.push({ t:'h2', texto:'Períodos sem teclado e mouse' });
    if(r.parados.length) b.push({ t:'tabela', cab:['Início', 'Fim', 'Duração', 'Situação'], larguras:[2200, 2200, 1800, 3400],
        linhas: r.parados.slice(0, LIMITE_LINHAS).map(x => [hora(x.inicio), hora(x.fim), dur(x.fim - x.inicio), NOMES[x.tipo]]) });
    else b.push({ t:'p', texto:'Nenhum período parado de 1 minuto ou mais foi registrado.' });

    b.push({ t:'h2', texto:'Páginas abertas durante o uso' });
    const pags = s.paginas || [];
    if(pags.length) b.push({ t:'tabela', cab:['Hora', 'Título', 'Endereço'], larguras:[1300, 3900, 4400],
        linhas: pags.slice(0, LIMITE_LINHAS).map(p => [hora(p.t), p.titulo, p.url]) });
    else b.push({ t:'p', texto:'Nenhuma página foi carregada com o cronômetro em andamento.' });
    if(pags.length > LIMITE_LINHAS) b.push({ t:'nota', texto:'Lista limitada aos primeiros ' + LIMITE_LINHAS + ' de ' + pags.length + ' registros.' });

    b.push({ t:'h2', texto:'Linha do tempo' });
    const linha = r.segs.filter(x => x.fim - x.inicio >= 2000);
    if(linha.length) b.push({ t:'tabela', cab:['Início', 'Duração', 'O que estava em primeiro plano'], larguras:[1300, 1300, 7000],
        linhas: linha.slice(0, LIMITE_LINHAS).map(x => [hora(x.inicio), dur(x.fim - x.inicio),
                 x.tipo === 'aba' ? rotulo(x) + ' (' + site(x.url) + ')' : NOMES[x.tipo]]) });
    else b.push({ t:'p', texto:'Nenhum registro.' });
    if(linha.length > LIMITE_LINHAS) b.push({ t:'nota', texto:'Linha do tempo limitada aos primeiros ' + LIMITE_LINHAS + ' de ' + linha.length + ' registros.' });

    if((s.avisos || []).length){
      b.push({ t:'h2', texto:'Ocorrências' });
      for(const a of s.avisos) b.push({ t:'p', texto: dataHora(a.t) + '. ' + a.texto });
    }

    b.push({ t:'h2', texto:'Como os dados foram obtidos' });
    for(const t of [
      'Os registros foram feitos pela extensão Cronômetro de atividade no navegador Chrome, somente com o cronômetro em andamento.',
      'O navegador não informa quais outros programas foram usados. Esse tempo aparece somado como fora do Chrome.',
      'O tempo sem teclado e mouse é contado a partir de 1 minuto sem uso, no computador inteiro.',
      'Datas e horas vêm do relógio do computador. O local foi digitado ou obtido pelo GPS do navegador.',
      'Os endereços são guardados sem os parâmetros depois do ponto de interrogação. Janelas anônimas não entram na lista de páginas.'
    ]) b.push({ t:'nota', texto:t });
    return b;
  }
  g.Relatorio = { dur, resumir, montar };
})(typeof self !== 'undefined' ? self : globalThis);
