import { NextRequest, NextResponse } from 'next/server';

interface ComparisonExportRow {
  statusLabel: string;
  uc: string;
  ucAntiga?: string;
  localidade: string;
  concessionaria: string;
  valorFaturas: string;
  valorResumo: string;
  diferenca: string;
  qtdFaturas: number;
  qtdResumo: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { rows } = body as { rows: ComparisonExportRow[] };

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ error: 'Nenhum dado para exportar.' }, { status: 400 });
    }

    const XLSX = await import('xlsx');

    const headers = [
      'Status',
      'Número da UC',
      'UC Antiga',
      'Localidade',
      'Concessionária',
      'Valor Faturas (R$)',
      'Valor Resumo (R$)',
      'Diferença (R$)',
      'Qtd. Faturas',
      'Qtd. Resumo',
    ];

    const dataRows = rows.map((r) => [
      r.statusLabel || '',
      r.uc || '',
      r.ucAntiga || '',
      r.localidade || '',
      r.concessionaria || '',
      r.valorFaturas || '',
      r.valorResumo || '',
      r.diferenca || '',
      r.qtdFaturas ?? 0,
      r.qtdResumo ?? 0,
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    ws['!cols'] = [
      { wch: 18 },
      { wch: 22 },
      { wch: 18 },
      { wch: 24 },
      { wch: 16 },
      { wch: 20 },
      { wch: 20 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Comparação UC e Valores');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="comparacao_uc_valores.xlsx"',
      },
    });
  } catch (error) {
    console.error('export-comparacao-excel:', error);
    return NextResponse.json({ error: 'Erro ao gerar Excel de comparação.' }, { status: 500 });
  }
}
