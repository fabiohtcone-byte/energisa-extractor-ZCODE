import { NextRequest, NextResponse } from 'next/server';

interface ExportItem {
  fileName?: string;
  concessionaria?: string;
  uc: string;
  ucAntiga?: string;
  valor: string;
  ref?: string;
  localidade?: string;
  agrupamento?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { items, stripPunctuation } = body as {
      items: ExportItem[];
      stripPunctuation?: boolean;
    };

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Nenhum item para exportar.' }, { status: 400 });
    }

    const XLSX = await import('xlsx');

    const headers = [
      'Arquivo PDF',
      'Concessionária',
      'Número da UC',
      'UC Antiga',
      'Valor a Pagar (R$)',
      'Referência',
      'Localidade',
      'Agrupamento',
    ];

    const rows = items.map((it) => [
      it.fileName || '',
      it.concessionaria || '',
      stripPunctuation ? (it.uc || '').replace(/[.\-\/\s]/g, '') : it.uc || '',
      it.ucAntiga || '',
      it.valor || '',
      it.ref || '',
      it.localidade || '',
      it.agrupamento || '',
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!cols'] = [
      { wch: 34 },
      { wch: 16 },
      { wch: 22 },
      { wch: 18 },
      { wch: 20 },
      { wch: 14 },
      { wch: 24 },
      { wch: 26 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'UC e Valor a Pagar');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="uc_valor_a_pagar.xlsx"',
      },
    });
  } catch (error) {
    console.error('export-uc-valor-excel:', error);
    return NextResponse.json({ error: 'Erro ao gerar Excel.' }, { status: 500 });
  }
}
