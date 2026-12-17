const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = '/home/z/my-project';
const BUILD = path.join(ROOT, '.next');
const MIME = {
  '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml',
  '.ico':'image/x-icon', '.woff':'font/woff', '.woff2':'font/woff2',
  '.json':'application/json; charset=utf-8',
  '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
function sendFile(res, fp, cache) {
  try {
    const d = fs.readFileSync(fp);
    const h = { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' };
    if (cache) h['Cache-Control'] = 'public, max-age=31536000, immutable';
    res.writeHead(200, h); res.end(d);
  } catch { res.writeHead(404); res.end('Not found'); }
}

// Pre-cache static files to avoid readFileSync blocking under load
const staticCache = new Map();
function cacheStaticFile(fp) {
  if (staticCache.has(fp)) return staticCache.get(fp);
  try {
    const d = fs.readFileSync(fp);
    const entry = { data: d, type: MIME[path.extname(fp)] || 'application/octet-stream' };
    staticCache.set(fp, entry);
    return entry;
  } catch { return null; }
}
function sendCachedFile(res, fp, isHtml) {
  const entry = cacheStaticFile(fp);
  if (!entry) { res.writeHead(404); res.end('Not found'); return; }
  const headers = { 'Content-Type': entry.type };
  // Force no-cache on ALL files to prevent stale JS from being served.
  // Next.js Turbopack chunk hashes are NOT content-based, so immutable caching
  // can serve outdated JS even after a rebuild with new fields.
  headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
  headers['Pragma'] = 'no-cache';
  res.writeHead(200, headers);
  res.end(entry.data);
}
function json(res, data, status) {
  res.writeHead(status || 200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((ok, fail) => {
    const c = []; req.on('data', chunk => c.push(chunk));
    req.on('end', () => ok(Buffer.concat(c))); req.on('error', fail);
  });
}
function parseMultipart(buf, boundary) {
  const parts = [], delim = Buffer.from('--' + boundary);
  let s = buf.indexOf(delim); if (s === -1) return parts; s += delim.length;
  while (true) {
    if (buf[s] === 0x0d && buf[s+1] === 0x0a) s += 2;
    const he = buf.indexOf(Buffer.from('\r\n\r\n'), s); if (he === -1) break;
    const hs = buf.slice(s, he).toString(); const bs = he + 4, nb = buf.indexOf(delim, bs); if (nb === -1) break;
    parts.push({ name: (hs.match(/name="([^"]+)"/) || [])[1] || null, filename: (hs.match(/filename="([^"]+)"/) || [])[1] || null, body: buf.slice(bs, nb - 2) });
    s = nb + delim.length; if (buf[s] === 0x2d && buf[s+1] === 0x2d) break;
  }
  return parts;
}

// Pre-load modules once (avoid clearing require.cache which can cause crashes)
const pdfParse = require('pdf-parse');
const { extractEnergisaData } = require('./dist/energisa-extractor.cjs');
let extractTableFromPDF = null;
try { const m = require('./dist/energisa-table-extractor.cjs'); extractTableFromPDF = m.extractTableFromPDF; } catch(e) {}
let extractUcValorFromPDF = null;
try { const um = require('./dist/uc-valor-extractor.cjs'); extractUcValorFromPDF = um.extractUcValorFromPDF; } catch(e) {}
let mapUcIfAntigaFn = null;
try { const mp = require('./dist/uc-mapping.cjs'); mapUcIfAntigaFn = mp.mapUcIfAntiga; } catch(e) {}
const mapUcSafe = (u) => (mapUcIfAntigaFn ? mapUcIfAntigaFn(u) : { uc: u || '', ucAntiga: '', mapped: false });
const { execFile } = require('child_process');
// Table extraction — in-process (fast), with child-process fallback
async function extractTableFast(buffer) {
  // Try in-process first (much faster, ~30ms vs ~180ms child process)
  if (extractTableFromPDF) {
    try {
      const result = await Promise.race([
        extractTableFromPDF(buffer),
        new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))
      ]);
      if (result && result.items && result.items.length > 0) return result;
    } catch(e) {
      log('[table] in-process failed, falling back to child process: ' + (e.message || '').substring(0, 60));
    }
  }
  // Fallback to child process
  return new Promise((resolve) => {
    const tmpFile = path.join(ROOT, 'tmp_extract_' + Date.now() + '_' + Math.random().toString(36).slice(2) + '.pdf');
    try {
      fs.writeFileSync(tmpFile, buffer);
    } catch(e) {
      resolve(null); return;
    }
    const timer = setTimeout(() => {
      try { fs.unlinkSync(tmpFile); } catch(e) {}
      resolve(null);
    }, 15000);
    try {
      execFile('node', [path.join(ROOT, 'scripts', 'extract-table.cjs'), tmpFile], {
        timeout: 14000,
        maxBuffer: 10 * 1024 * 1024,
      }, (err, stdout) => {
        clearTimeout(timer);
        try { fs.unlinkSync(tmpFile); } catch(e) {}
        if (err || !stdout) { resolve(null); return; }
        try {
          const result = JSON.parse(stdout);
          if (result.error) { resolve(null); return; }
          resolve(result.items?.length > 0 ? result : null);
        } catch(e) { resolve(null); }
      });
    } catch(e) {
      clearTimeout(timer);
      try { fs.unlinkSync(tmpFile); } catch(e2) {}
      resolve(null);
    }
  });
}

// Pre-warm static file cache with index.html and common assets
cacheStaticFile(path.join(BUILD, 'server', 'app', 'index.html'));
try {
  const walkDir = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkDir(full);
      else if (/\.(js|css|woff2?|ico|svg|png)$/.test(entry.name)) cacheStaticFile(full);
    }
  };
  walkDir(path.join(BUILD, 'static'));
} catch(e) {}
// Will log after log function is defined below

// Keep-alive: track last request time
let lastReq = Date.now();

// Request serialization: queue extraction requests to prevent concurrent processing
// (concurrent pdf-parse/child process operations cause native V8 crashes)
let extractQueue = Promise.resolve();
let lastExtractEnd = 0;
const MIN_EXTRACT_INTERVAL = 200; // 200ms minimum between extractions (reduced from 2000ms for faster batch)

// Safe logging - ONLY use async WriteStream, never console.log/process.stdout
// (console.log under nohup can cause EIO crashes when the pipe breaks)
const logFile = path.join(ROOT, 'extract-debug.log');
let logStream = null;
try { logStream = fs.createWriteStream(logFile, { flags: 'a' }); } catch(e) {}
function log(msg) {
  try { if (logStream && logStream.writable) logStream.write(new Date().toISOString() + ' ' + msg + '\n'); } catch(e) {}
}
log('Static cache entries: ' + staticCache.size);

const srv = http.createServer(async (req, res) => {
  lastReq = Date.now();
  const p = new URL(req.url, 'http://x').pathname;
  try {
    if (p === '/api/health') return json(res, { status: 'ok', uptime: process.uptime(), pid: process.pid, memory: Math.round(process.memoryUsage().rss / 1024 / 1024) + 'MB' });
    if (p === '/api/extract-pdf' && req.method === 'POST') {
      log('[extract] request started, content-type:' + (req.headers['content-type'] || '').substring(0, 80));
      const body = await readBody(req);
      log('[extract] body received: ' + body.length + ' bytes');

      // Queue extraction (one at a time, with minimum interval for stability)
      return new Promise((resolve) => {
        extractQueue = extractQueue.then(async () => {
          // Enforce minimum interval between extractions
          const wait = Math.max(0, MIN_EXTRACT_INTERVAL - (Date.now() - lastExtractEnd));
          if (wait > 0) await new Promise(r => setTimeout(r, wait));
          
          try {
            // Support two upload modes:
            // 1. Multipart form-data (standard browser upload)
            // 2. Binary body with X-Filename header (simple API upload)
            let fileBuffer = null;
            let fileName = 'upload.pdf';

            const contentType = req.headers['content-type'] || '';
            if (contentType.includes('multipart/form-data')) {
              const bm = contentType.match(/boundary=([\w\-\.]+)/);
              if (!bm) { log('[extract] no boundary'); json(res, { error: 'invalid multipart' }, 400); resolve(); return; }
              const parts = parseMultipart(body, bm[1]);
              log('[extract] multipart parts: ' + parts.length);
              for (const pt of parts) log('[extract] part: name=' + pt.name + ' filename=' + pt.filename + ' bodyLen=' + pt.body.length);
              const fp = parts.find(x => x.name === 'file' && x.body.length > 0);
              if (!fp) { log('[extract] no file part'); json(res, { error: 'no file' }, 400); resolve(); return; }
              fileBuffer = fp.body;
              fileName = fp.filename || fileName;
            } else {
              fileBuffer = body;
              fileName = req.headers['x-filename'] || fileName;
            }

            log('[extract] file: ' + fileName + ' ' + fileBuffer.length + ' bytes');

            // In-process extraction (fast, ~100-200ms) — primary path
            const t0 = Date.now();
            let extractResult = null;
            try {
              const pd = await pdfParse(fileBuffer);
              log('[extract] pdf parsed, pages: ' + pd.numpages + ' text: ' + pd.text.length);
              let td = null;
              try {
                td = await extractTableFast(fileBuffer);
                if (td) log('[extract] table extraction: items: ' + (td.items?.length || 0));
              } catch(e) {
                log('[extract] table extraction failed: ' + (e.message || '').substring(0, 60));
                td = null;
              }
              if (!pd.text || !pd.text.trim()) { log('[extract] no text in pdf'); json(res, { error: 'Sem texto' }, 422); resolve(); return; }
              const ext = extractEnergisaData(pd.text, td);
              const vals = Object.values(ext), cnt = vals.filter(v => v !== '').length;
              log('[extract] extraction done (in-process), fields: ' + cnt + ' / ' + vals.length + ' time: ' + (Date.now()-t0) + 'ms');
              extractResult = { success: true, data: ext, stats: { extractedCount: cnt, totalFields: vals.length, extractionRate: Math.round(cnt/vals.length*100), pageCount: pd.numpages, tableItems: td?.items?.length ?? 0, processingTimeMs: Date.now() - t0 } };
            } catch(e) {
              log('[extract] in-process error, falling back to child: ' + (e.message || '').substring(0, 80));
            }

            // Fallback: child process extraction (slower but more isolated)
            if (!extractResult) {
              const tmpFile = path.join(ROOT, 'tmp_extract_' + Date.now() + '_' + Math.random().toString(36).slice(2) + '.pdf');
              fs.writeFileSync(tmpFile, fileBuffer);
              const childResult = await new Promise((resolveExtract) => {
                execFile('node', [path.join(ROOT, 'scripts/extract-from-file.cjs'), tmpFile], {
                  timeout: 30000, maxBuffer: 10 * 1024 * 1024,
                }, (err, stdout) => {
                  try { fs.unlinkSync(tmpFile); } catch(e) {}
                  if (err) { resolveExtract(null); return; }
                  try {
                    const str = stdout.toString('utf-8');
                    const jsonStart = str.indexOf('{');
                    if (jsonStart < 0) { resolveExtract(null); return; }
                    resolveExtract(JSON.parse(str.substring(jsonStart)));
                  } catch(e) { resolveExtract(null); }
                });
              });
              if (childResult && childResult.success) extractResult = childResult;
            }

            if (extractResult && extractResult.success) {
              log('[extract] sending response, fields: ' + extractResult.stats.extractedCount + ' / ' + extractResult.stats.totalFields);
              json(res, extractResult);
            } else {
              log('[extract] all extraction methods failed');
              json(res, { error: 'Falha na extração' }, 500);
            }
          } catch (e) {
            log('[extract] ERROR: ' + e.message + ' stack: ' + (e.stack || '').substring(0, 300));
            if (!res.headersSent) json(res, { error: e.message }, 500);
          }
          lastExtractEnd = Date.now();
          resolve();
        });
      });
    }
    if (p === '/api/export-excel' && req.method === 'POST') {
      const body = await readBody(req); let parsed;
      try { parsed = JSON.parse(body.toString()); } catch { return json(res, {error:'bad json'}, 400); }
      const { invoices } = parsed; if (!invoices || !Array.isArray(invoices) || !invoices.length) return json(res, {error:'empty'}, 400);
      const XLSX = require('xlsx');
      // Column order with ALL extracted fields
      const cols = [
        ['Arquivo PDF',                             '_fileName'],
        ['UC',                                      'UC'],
        ['UC Antiga (ENEXA)',                       'UCAntiga'],
        ['UC Nova (ENEXA)',                         'UCNova'],
        ['Gerência',                                null],
        ['LOCINS',                                  null],
        ['Cidade',                                  'Cidade'],
        ['ENDEREÇO',                                'Endereco'],
        ['Tipo',                                    'Tipo'],
        ['Mercado',                                 'Mercado'],
        ['Concessionária',                          'Concessionaria'],
        ['Mês Referência',                          'MesReferencia'],
        ['Ano Leitura',                             'AnoLeitura'],
        ['Vencimento',                              'Vencimento'],
        ['Nota Fiscal',                             'NotaFiscal'],
        ['Modalidade Tarifária',                    'ModalidadeTarifaria'],
        ['Subgrupo',                                'Subgrupo'],
        ['Valor Total (R$)',                        'ValorTotal'],
        ['Consumo Total (kWh)',                     'ConsumoTotal'],
        ['Consumo Grupo B (kWh)',                   'ConsumoGrupoB_kWh'],
        ['Valor Consumo Grupo B (R$)',              'ConsumoGrupoB_Valor'],
        ['Consumo Intermediária (kWh)',             'ConsumoIntermediaria'],
        ['Valor Consumo Intermediária (R$)',        'ValorConsumoIntermediaria'],
        ['Demanda Contratada Ponta (kW)',           'DemandaContratadaPonta'],
        ['Demanda Contratada Fora Ponta (kW)',      'DemandaContratadaForaPonta'],
        ['Demanda Todos os Períodos (kW)',          'DemandaTodosOsPeriodos'],
        ['Demanda Medida Ponta (kW)',               'DemandaMedidaPonta'],
        ['Valor Demanda Medida Ponta (R$)',         'ValorDemandaPonta'],
        ['Demanda Medida Fora Ponta (kW)',          'DemandaMedidaForaPonta'],
        ['Valor Demanda Medida Fora Ponta (R$)',    'ValorDemandaForaPonta'],
        ['Consumo Ponta (kWh)',                     'ConsumoPonta'],
        ['Valor Consumo Ponta (R$)',                'ValorConsumoPonta'],
        ['Consumo Fora Ponta (kWh)',                'ConsumoForaPonta'],
        ['Valor Consumo Fora Ponta (R$)',           'ValorConsumoForaPonta'],
        ['Demanda Não Consumida Ponta (kW)',        'DemandaNaoConsumidaPonta'],
        ['Valor Demanda Não Consumida Ponta (R$)',  'ValorNaoConsumidaPonta'],
        ['Demanda Não Consumida Fora Ponta (kW)',   'DemandaNaoConsumidaForaPonta'],
        ['Valor Demanda Não Consumida Fora Ponta (R$)', 'ValorNaoConsumidaForaPonta'],
        ['Ultrapassagem Ponta (kW)',                'UltrapassagemPonta'],
        ['Valor Ultrapassagem Ponta (R$)',          'ValorUltrapassagemPonta'],
        ['Ultrapassagem Fora Ponta (kW)',           'UltrapassagemForaPonta'],
        ['Valor Ultrapassagem Fora Ponta (R$)',     'ValorUltrapassagemForaPonta'],
        ['Reativa Excedente Ponta (kVArh)',         'ReativaExcedentePonta'],
        ['Valor Reativa Excedente Ponta (R$)',      'ValorReativaExcedentePonta'],
        ['Reativa Excedente Fora Ponta (kVArh)',    'ReativaExcedenteForaPonta'],
        ['Valor Reativa Excedente Fora Ponta (R$)', 'ValorReativaExcedenteForaPonta'],
        ['Energia Reativa Total (kWh)',             'EnergiaReativaTotal'],
        ['GDI (R$)',                                'GDI'],
        ['GDI oUC (kWh)',                           'EnergiaAtvInjetadaGDIoUC_Qtd'],
        ['Valor GDI oUC (R$)',                      'EnergiaAtvInjetadaGDIoUC_Valor'],
        ['GDI mUC (kWh)',                           'EnergiaAtvInjetadaGDImUC_Qtd'],
        ['Valor GDI mUC (R$)',                      'EnergiaAtvInjetadaGDImUC_Valor'],
        ['Energia Injetada (kWh)',                  null],
        ['Energia Compensada (kWh)',                null],
        ['Saldo Acumulado GD',                      'SaldoAcumuladoGD'],
        ['CIP (R$)',                                'CIP'],
        ['Outros Encargos (R$)',                    null],
        ['PIS (R$)',                                'PIS'],
        ['COFINS (R$)',                             'COFINS'],
        ['ICMS (R$)',                               'ICMS'],
      ];
      const hdrs = cols.map(c => c[0]);
      const keys = cols.map(c => c[1]);
      const rows = invoices.map(inv => keys.map(k => {
        if (k === null) return '';
        if (k === '_fileName') return inv._fileName || '';
        return inv[k] || '';
      }));
      const ws = XLSX.utils.aoa_to_sheet([hdrs, ...rows]);
      ws['!cols'] = cols.map(c => {
        const l = c[0];
        if (l.includes('Arquivo PDF')) return { wch: 28 };
        if (l.includes('UC') && !l.includes('GDI')) return { wch: 22 };
        if (l.includes('Gerência') || l.includes('LOCINS')) return { wch: 18 };
        if (l.includes('ENDEREÇO')) return { wch: 40 };
        return { wch: 28 };
      });
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Monitoramento Usinas');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.writeHead(200, { 'Content-Type': MIME['.xlsx'], 'Content-Disposition': 'attachment; filename="faturas_energisa.xlsx"' }); res.end(buf); return;
    }
    if (p === '/api/extract-uc-valor' && req.method === 'POST') {
      const t0 = Date.now();
      log('[uc-valor] request started');
      const body = await readBody(req);
      let fileBuffer = null; let fileName = 'upload.pdf';
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('multipart/form-data')) {
        const bm = contentType.match(/boundary=([\w\-\.]+)/);
        if (!bm) return json(res, { error: 'Nenhum arquivo enviado.' }, 400);
        const parts = parseMultipart(body, bm[1]);
        const fp = parts.find(x => x.name === 'file' && x.body.length > 0);
        if (!fp) return json(res, { error: 'Nenhum arquivo enviado.' }, 400);
        fileBuffer = fp.body; fileName = fp.filename || fileName;
      } else { fileBuffer = body; fileName = req.headers['x-filename'] || fileName; }
      try {
        const result = extractUcValorFromPDF ? await extractUcValorFromPDF(fileBuffer) : { items: [] };
        if (!result || !result.items || result.items.length === 0) {
          // Fallback: regular single-invoice PDF (Energisa or Elektro)
          try {
            const pd = await pdfParse(fileBuffer);
            let td = null;
            try { td = await extractTableFast(fileBuffer); } catch(e) { td = null; }
            const single = extractEnergisaData(pd.text, td);
            if (single.UC || single.ValorTotal) {
              return json(res, {
                success: true, fileName, docType: 'FATURA_INDIVIDUAL',
                concessionaria: single.Concessionaria || 'ENERGISA',
                items: [{ uc: single.UC || '', ucAntiga: single.UCAntiga || '', valor: single.ValorTotal || '', ref: single.MesReferencia || '', localidade: single.Cidade || '', agrupamento: '', page: 1 }],
                summary: { totalCount: 1, totalValor: single.ValorTotal || '', documentTotal: single.ValorTotal || '', pageCount: pd.numpages, processingTimeMs: Date.now() - t0 },
              });
            }
          } catch(e) { log('[uc-valor] fallback error: ' + (e.message || '').substring(0, 120)); }
          return json(res, { error: 'Nenhuma UC e Valor a Pagar encontrados neste PDF.' }, 422);
        }
        const mappedItems = result.items.map(item => { const m = mapUcSafe(item.uc); return Object.assign({}, item, { uc: m.uc, ucAntiga: m.ucAntiga }); });
        return json(res, {
          success: true, fileName, docType: result.docType, concessionaria: result.concessionaria,
          items: mappedItems,
          summary: { totalCount: mappedItems.length, totalValor: result.totalValor, documentTotal: result.documentTotal, pageCount: result.pageCount, processingTimeMs: Date.now() - t0 },
        });
      } catch (e) {
        log('[uc-valor] error: ' + (e.message || '').substring(0, 200));
        return json(res, { error: 'Erro ao extrair UC e Valor a Pagar do PDF.' }, 500);
      }
    }
    if (p === '/api/export-uc-valor-excel' && req.method === 'POST') {
      const body = await readBody(req); let parsed;
      try { parsed = JSON.parse(body.toString()); } catch { return json(res, {error:'bad json'}, 400); }
      const items = parsed.items; const stripPunctuation = parsed.stripPunctuation;
      if (!items || !Array.isArray(items) || !items.length) return json(res, { error: 'Nenhum item para exportar.' }, 400);
      const XLSX = require('xlsx');
      const headers = ['Arquivo PDF','Concessionária','Número da UC','UC Antiga','Valor a Pagar (R$)','Referência','Localidade','Agrupamento'];
      const rows = items.map(it => [it.fileName || '', it.concessionaria || '', stripPunctuation ? (it.uc || '').replace(/[.\-\/\s]/g, '') : (it.uc || ''), it.ucAntiga || '', it.valor || '', it.ref || '', it.localidade || '', it.agrupamento || '']);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      ws['!cols'] = [{wch:34},{wch:16},{wch:22},{wch:18},{wch:20},{wch:14},{wch:24},{wch:26}];
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'UC e Valor a Pagar');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.writeHead(200, { 'Content-Type': MIME['.xlsx'], 'Content-Disposition': 'attachment; filename="uc_valor_a_pagar.xlsx"' }); res.end(buf); return;
    }
    if (p === '/api/export-comparacao-excel' && req.method === 'POST') {
      const body = await readBody(req); let parsed;
      try { parsed = JSON.parse(body.toString()); } catch { return json(res, {error:'bad json'}, 400); }
      const rows = parsed.rows;
      if (!rows || !Array.isArray(rows) || !rows.length) return json(res, { error: 'Nenhum dado para exportar.' }, 400);
      const XLSX = require('xlsx');
      const headers = ['Status','Número da UC','UC Antiga','Localidade','Concessionária','Valor Faturas (R$)','Valor Resumo (R$)','Diferença (R$)','Qtd. Faturas','Qtd. Resumo'];
      const dataRows = rows.map(r => [r.statusLabel || '', r.uc || '', r.ucAntiga || '', r.localidade || '', r.concessionaria || '', r.valorFaturas || '', r.valorResumo || '', r.diferenca || '', r.qtdFaturas ?? 0, r.qtdResumo ?? 0]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
      ws['!cols'] = [{wch:18},{wch:22},{wch:18},{wch:24},{wch:16},{wch:20},{wch:20},{wch:18},{wch:14},{wch:14}];
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Comparação UC e Valores');
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      res.writeHead(200, { 'Content-Type': MIME['.xlsx'], 'Content-Disposition': 'attachment; filename="comparacao_uc_valores.xlsx"' }); res.end(buf); return;
    }
    if (p.startsWith('/_next/')) return sendCachedFile(res, path.join(BUILD, p.replace('/_next', '')));
    if (p === '/' || p === '/index.html') return sendCachedFile(res, path.join(BUILD, 'server', 'app', 'index.html'), true);
    res.writeHead(404); res.end('404');
  } catch (e) { log('[server] Error on ' + p + ': ' + e.message + ' ' + (e.stack || '').substring(0, 300)); if (!res.headersSent) json(res, { error: e.message }, 500); else log('[server] Headers already sent, cannot send error'); }
});

// Ignore signals to stay alive in container
try { process.on('SIGTERM', () => log('Ignored SIGTERM')); } catch(e) {}
try { process.on('SIGHUP', () => log('Ignored SIGHUP')); } catch(e) {}
try { process.on('SIGINT', () => log('Ignored SIGINT')); } catch(e) {}

srv.listen(3000, '0.0.0.0', () => log('> Ready on :3000'));

// Global error handlers to prevent crashes
process.on('uncaughtException', (err) => {
  log('uncaught: ' + err.message + ' ' + (err.stack || '').substring(0, 300));
  // Never exit - log and continue
});
process.on('unhandledRejection', (err) => {
  log('unhandled: ' + (err?.message || err) + ' ' + ((err?.stack || '')).substring(0, 200));
});