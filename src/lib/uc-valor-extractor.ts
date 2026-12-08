// @ts-nocheck
import * as pdfjsLib from 'pdfjs-dist';
import path from 'path';
import { pathToFileURL } from 'url';

// Must be a file:// URL on Windows
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(process.cwd(), 'node_modules/pdfjs-dist/build/pdf.worker.mjs')
).href;

export interface UcValorItem {
  uc: string;
  valor: string;
  ref: string;
  localidade: string;
  agrupamento: string;
  page: number;
}

export interface UcValorExtractionResult {
  docType: 'ELEKTRO_AGRUPADA' | 'ENERGISA_RESUMO' | 'UNKNOWN';
  concessionaria: string;
  pageCount: number;
  items: UcValorItem[];
  totalValor: string;
  documentTotal: string;
}

function parseBR(s: string): number {
  if (!s) return 0;
  const neg = s.trim().startsWith('-');
  const clean = s.trim().replace(/^-/, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(clean);
  if (isNaN(n)) return 0;
  return neg ? -n : n;
}

function formatBR(n: number): string {
  const neg = n < 0;
  const abs = Math.abs(n);
  const parts = (Math.round(abs * 100) / 100).toFixed(2).split('.');
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-' : '') + intPart + ',' + parts[1];
}

export async function extractUcValorFromPDF(pdfBuffer: Buffer): Promise<UcValorExtractionResult> {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(pdfBuffer), disableWorker: true }).promise;
  const pageCount = pdf.numPages;
  const items: UcValorItem[] = [];
  let docType: 'ELEKTRO_AGRUPADA' | 'ENERGISA_RESUMO' | 'UNKNOWN' = 'UNKNOWN';
  let concessionaria = '';

  // Track unique document totals per sub-group/agrupadora (for verification)
  const docTotalsByGroup = new Map<string, number>();

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const rawItems: Array<{ str: string; x: number; y: number }> = [];
    for (const item of tc.items) {
      if (!item.str || !item.str.trim()) continue;
      rawItems.push({
        str: item.str.trim(),
        x: item.transform[4],
        y: Math.round(item.transform[5]),
      });
    }

    rawItems.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: Array<Array<{ str: string; x: number; y: number }>> = [];
    let cur: Array<{ str: string; x: number; y: number }> = [];
    let curY = -999;
    for (const it of rawItems) {
      if (Math.abs(it.y - curY) <= 2) {
        cur.push(it);
      } else {
        if (cur.length) rows.push(cur.sort((a, b) => a.x - b.x));
        cur = [it];
        curY = it.y;
      }
    }
    if (cur.length) rows.push(cur.sort((a, b) => a.x - b.x));

    const pageText = rawItems.map(i => i.str).join(' ');

    // ── FORMAT 1: ELEKTRO CFERAGP0 (Relação de Faturas Agrupadoras/Agrupadas) ──
    if (/CFERAGP0|RELA[ÇC][ÃA]O DE FATURAS AGRUPADORAS/i.test(pageText)) {
      docType = 'ELEKTRO_AGRUPADA';
      concessionaria = 'ELEKTRO';

      let pageRef = '';
      let pageGroupKey = '';

      // Extract header Referência, Documento and total Valor
      for (const r of rows.slice(0, 8)) {
        const refLbl = r.find(x => /^Refer[êe]ncia:$/i.test(x.str) && x.x < 100);
        if (refLbl) {
          const refVal = r.find(x => x.x > refLbl.x && x.x < 160 && /^\d{2}[-\/]\d{4}$/.test(x.str));
          if (refVal) pageRef = refVal.str.replace('-', '/');

          const docLbl = r.find(x => /^Documento:$/i.test(x.str));
          const docNum = docLbl ? r.find(x => x.x > docLbl.x && x.x < 490 && /^\d{8,}$/.test(x.str)) : null;
          pageGroupKey = docNum ? docNum.str : 'ELEKTRO';

          const valLbl = r.find(x => /^Valor:$/i.test(x.str) && x.x > 600);
          const valNum = valLbl ? r.find(x => x.x > valLbl.x && /^\d[\d.]*,\d{2}$/.test(x.str)) : null;
          if (valNum && !docTotalsByGroup.has(pageGroupKey)) {
            docTotalsByGroup.set(pageGroupKey, parseBR(valNum.str));
          }
        }
      }

      let currentUC: string | null = null;
      let currentLocalidade = '';

      for (const r of rows) {
        const ucLbl = r.find(x => /^UC:$/i.test(x.str) && x.x < 50);
        if (ucLbl) {
          const ucVal = r.find(x => x.x > ucLbl.x && x.x < 140 && /^\d{4,15}$/.test(x.str));
          const munLbl = r.find(x => /^Munic[íi]pio:$/i.test(x.str));
          const munVals = munLbl
            ? r.filter(x => x.x > munLbl.x && x.x < 305).map(x => x.str).join(' ').replace(/\s*\([A-Z]{2}\)\s*$/i, '').trim()
            : '';
          if (ucVal) {
            currentUC = ucVal.str;
            currentLocalidade = munVals;
          }
          continue;
        }

        const isHashRow = r.some(x => /^Hash$/i.test(x.str) || /^Hash\s+Code:?$/i.test(x.str));
        if (isHashRow && currentUC) {
          const valorLbl = r.find(x => /^Valor:$/i.test(x.str) && x.x > 550);
          const valorVal = valorLbl
            ? r.find(x => x.x > valorLbl.x && /^-?\d[\d.]*,\d{2}$/.test(x.str))
            : null;
          if (valorVal) {
            items.push({
              uc: currentUC,
              valor: valorVal.str,
              ref: pageRef,
              localidade: currentLocalidade,
              agrupamento: pageGroupKey,
              page: p,
            });
            currentUC = null;
            currentLocalidade = '';
          }
        }
      }
      continue;
    }

    // ── FORMAT 2: ENERGISA RESUMO DAS FATURAS DE ENERGIA ELÉTRICA ──
    if (/RESUMO DAS FATURAS DE ENERGIA EL[ÉE]TRICA/i.test(pageText)) {
      docType = 'ENERGISA_RESUMO';
      concessionaria = 'ENERGISA';

      let agrupamento = '';
      let pageDocTotal = '';

      for (const r of rows.slice(0, 10)) {
        const nomeLbl = r.find(x => /^NOME:$/i.test(x.str));
        if (nomeLbl) {
          const nomeVal = r.find(x => x.x > nomeLbl.x && x.x < 400);
          if (nomeVal) agrupamento = nomeVal.str;
        }
        const totalItem = r.find(x => x.x > 490 && /^\d[\d.]*,\d{2}$/.test(x.str));
        if (totalItem && !pageDocTotal) {
          pageDocTotal = totalItem.str;
        }
      }

      if (pageDocTotal) {
        const key = agrupamento || 'ENERGISA';
        if (!docTotalsByGroup.has(key)) {
          docTotalsByGroup.set(key, parseBR(pageDocTotal));
        }
      }

      const headerRow = rows.find(
        r => r.some(x => /N[úu]mero da UC/i.test(x.str)) && r.some(x => /Valor\s*R\$/i.test(x.str))
      );
      if (!headerRow) continue;

      const ucCol = headerRow.find(x => /N[úu]mero da UC/i.test(x.str));
      const valorCol = headerRow.find(x => /Valor\s*R\$/i.test(x.str));
      const brutoCol = headerRow.find(x => /Vlr\s*Bruto/i.test(x.str));
      const locCol = headerRow.find(x => /Localidade/i.test(x.str));
      const cipCol = headerRow.find(x => /^CIP$/i.test(x.str));
      const refCol = headerRow.find(x => /^Ref\.?$/i.test(x.str));

      const valorMinX = cipCol ? (cipCol.x + valorCol.x) / 2 : valorCol.x - 20;
      const valorMaxX = brutoCol ? (valorCol.x + brutoCol.x) / 2 + 5 : valorCol.x + 40;

      const headerIdx = rows.indexOf(headerRow);
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        const ucItem = r.find(
          x => x.x >= ucCol.x - 10 && x.x < ucCol.x + 60 && /^\d{1,3}(?:\.\d{3})+-\d{2}$/.test(x.str)
        );
        if (!ucItem) continue;

        const valorItem = r.find(
          x => x.x >= valorMinX && x.x < valorMaxX && /^-?\d[\d.]*,\d{2}$/.test(x.str)
        );
        const refItem = refCol
          ? r.find(x => x.x >= refCol.x - 15 && x.x < refCol.x + 30 && /^\d{2}\/\d{4}$/.test(x.str))
          : null;
        const locItem = locCol
          ? r.find(x => x.x >= locCol.x - 15 && x.x < (cipCol ? cipCol.x - 10 : valorMinX))
          : null;

        if (valorItem) {
          items.push({
            uc: ucItem.str,
            valor: valorItem.str,
            ref: refItem?.str || '',
            localidade: locItem?.str || '',
            agrupamento,
            page: p,
          });
        }
      }
    }
  }

  pdf.destroy();

  const totalSum = items.reduce((acc, it) => acc + parseBR(it.valor), 0);
  const docTotalSum = [...docTotalsByGroup.values()].reduce((acc, v) => acc + v, 0);

  return {
    docType,
    concessionaria,
    pageCount,
    items,
    totalValor: items.length > 0 ? formatBR(totalSum) : '',
    documentTotal: docTotalSum > 0 ? formatBR(docTotalSum) : '',
  };
}
