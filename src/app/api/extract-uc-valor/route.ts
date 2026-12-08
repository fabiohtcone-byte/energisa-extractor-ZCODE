import { NextRequest, NextResponse } from 'next/server';
import { extractInvoiceFromBuffer } from '@/lib/pdf-extraction';
import type { UcValorExtractionResult } from '@/lib/uc-valor-extractor';
import { mapUcIfAntiga } from '@/lib/uc-mapping';

export const dynamic = 'force-dynamic';

async function loadCJS<T>(relPath: string): Promise<T> {
  const mod = await import('node:module');
  const nodeRequire = (mod as any).createRequire(import.meta.url);
  return new Function(
    'req',
    'cwd',
    'const p = req.resolve(cwd + "' + relPath + '"); delete req.cache[p]; return req(p);'
  )(nodeRequire, process.cwd());
}

export async function POST(request: NextRequest) {
  const t0 = Date.now();
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const mod = await loadCJS<{
      extractUcValorFromPDF: (buf: Buffer) => Promise<UcValorExtractionResult>;
    }>('/dist/uc-valor-extractor.cjs');

    const result = await mod.extractUcValorFromPDF(buffer);

    // Fallback for regular single-invoice PDFs (Energisa or Elektro)
    if (result.items.length === 0) {
      try {
        const single = await extractInvoiceFromBuffer(buffer);
        if (single.data.UC || single.data.ValorTotal) {
          return NextResponse.json({
            success: true,
            fileName: file.name,
            docType: 'FATURA_INDIVIDUAL',
            concessionaria: single.data.Concessionaria || 'ENERGISA',
            items: [
              {
                uc: single.data.UC || '',
                ucAntiga: single.data.UCAntiga || '',
                valor: single.data.ValorTotal || '',
                ref: single.data.MesReferencia || '',
                localidade: single.data.Cidade || '',
                agrupamento: '',
                page: 1,
              },
            ],
            summary: {
              totalCount: 1,
              totalValor: single.data.ValorTotal || '',
              documentTotal: single.data.ValorTotal || '',
              pageCount: single.stats.pageCount,
              processingTimeMs: Date.now() - t0,
            },
          });
        }
      } catch {
        // Ignore fallback error and return 422 below
      }

      return NextResponse.json(
        { error: 'Nenhuma UC e Valor a Pagar encontrados neste PDF.' },
        { status: 422 }
      );
    }

    const mappedItems = result.items.map((item) => {
      const m = mapUcIfAntiga(item.uc);
      return {
        ...item,
        uc: m.uc,
        ucAntiga: m.ucAntiga,
      };
    });

    return NextResponse.json({
      success: true,
      fileName: file.name,
      docType: result.docType,
      concessionaria: result.concessionaria,
      items: mappedItems,
      summary: {
        totalCount: mappedItems.length,
        totalValor: result.totalValor,
        documentTotal: result.documentTotal,
        pageCount: result.pageCount,
        processingTimeMs: Date.now() - t0,
      },
    });
  } catch (error) {
    console.error('extract-uc-valor:', error);
    return NextResponse.json(
      { error: 'Erro ao extrair UC e Valor a Pagar do PDF.' },
      { status: 500 }
    );
  }
}
