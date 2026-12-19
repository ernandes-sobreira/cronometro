// Gerador minimo de arquivo .docx, sem biblioteca externa.
// Entrada: lista de blocos {t:'h1'|'h2'|'p'|'nota', texto} ou {t:'tabela', cab:[], linhas:[[]], larguras:[]}
(function(g){
  const enc = new TextEncoder();
  function esc(v){
    return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function run(texto, o){
    o = o || {};
    return '<w:r><w:rPr>' + (o.negrito ? '<w:b/>' : '') + (o.cor ? '<w:color w:val="' + o.cor + '"/>' : '')
      + (o.tam ? '<w:sz w:val="' + o.tam + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + esc(texto) + '</w:t></w:r>';
  }
  function par(texto, estilo, o){
    return '<w:p>' + (estilo ? '<w:pPr><w:pStyle w:val="' + estilo + '"/></w:pPr>' : '') + run(texto, o) + '</w:p>';
  }
  function tabela(b){
    const n = b.cab.length, larg = b.larguras || b.cab.map(() => Math.floor(9600 / n));
    const borda = ['top','left','bottom','right','insideH','insideV']
      .map(x => '<w:' + x + ' w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>').join('');
    let x = '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>' + borda + '</w:tblBorders>'
      + '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + larg.map(l => '<w:gridCol w:w="' + l + '"/>').join('') + '</w:tblGrid>';
    const cel = (v, i, cab) => '<w:tc><w:tcPr><w:tcW w:w="' + larg[i] + '" w:type="dxa"/>'
      + (cab ? '<w:shd w:val="clear" w:color="auto" w:fill="D9EFEC"/>' : '') + '</w:tcPr>'
      + '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>' + run(v, { negrito:cab, tam:18 }) + '</w:p></w:tc>';
    x += '<w:tr><w:trPr><w:tblHeader/></w:trPr>' + b.cab.map((v,i) => cel(v,i,true)).join('') + '</w:tr>';
    for(const l of b.linhas) x += '<w:tr>' + l.map((v,i) => cel(v,i,false)).join('') + '</w:tr>';
    return x + '</w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>';
  }
  function documento(blocos){
    let corpo = '';
    for(const b of blocos){
      if(b.t === 'h1') corpo += par(b.texto, 'Titulo1');
      else if(b.t === 'h2') corpo += par(b.texto, 'Titulo2');
      else if(b.t === 'nota') corpo += par(b.texto, null, { cor:'595959', tam:18 });
      else if(b.t === 'tabela') corpo += tabela(b);
      else corpo += par(b.texto);
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + corpo
      + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
      + '</w:body></w:document>';
  }
  const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
    + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>'
    + '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Titulo1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="160"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="0F766E"/><w:sz w:val="36"/></w:rPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Titulo2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="0F766E"/><w:sz w:val="26"/></w:rPr></w:style>'
    + '</w:styles>';
  const TIPOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const DOCRELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';

  /* ---------- zip sem compressao ---------- */
  const TAB = (() => { const t = new Uint32Array(256);
    for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t; })();
  function crc32(b){ let c = 0xFFFFFFFF; for(let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(arquivos){
    const partes = [], central = []; let pos = 0;
    for(const a of arquivos){
      const nome = enc.encode(a.nome), dados = enc.encode(a.texto), crc = crc32(dados);
      const cab = new DataView(new ArrayBuffer(30));
      cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true);
      cab.setUint16(8, 0, true); cab.setUint16(10, 0, true); cab.setUint16(12, 0x21, true);
      cab.setUint32(14, crc, true); cab.setUint32(18, dados.length, true); cab.setUint32(22, dados.length, true);
      cab.setUint16(26, nome.length, true); cab.setUint16(28, 0, true);
      partes.push(new Uint8Array(cab.buffer), nome, dados);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true);
      c.setUint16(28, nome.length, true); c.setUint32(42, pos, true);
      central.push(new Uint8Array(c.buffer), nome);
      pos += 30 + nome.length + dados.length;
    }
    const tamCentral = central.reduce((s, p) => s + p.length, 0);
    const fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
    fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true);
    const tudo = [...partes, ...central, new Uint8Array(fim.buffer)];
    const saida = new Uint8Array(tudo.reduce((s, p) => s + p.length, 0));
    let o = 0; for(const p of tudo){ saida.set(p, o); o += p.length; }
    return saida;
  }
  g.criarDocx = blocos => zip([
    { nome:'[Content_Types].xml', texto:TIPOS }, { nome:'_rels/.rels', texto:RELS },
    { nome:'word/document.xml', texto:documento(blocos) }, { nome:'word/styles.xml', texto:ESTILOS },
    { nome:'word/_rels/document.xml.rels', texto:DOCRELS } ]);
})(typeof self !== 'undefined' ? self : globalThis);
