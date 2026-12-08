'use client';

import { useState, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  FileWarning,
  FilePlus2,
  Search,
  Download,
  Copy,
  Check,
  ArrowRight,
  Upload,
  Receipt,
} from 'lucide-react';
import type { EnergisaInvoiceData } from '@/lib/energisa-fields';
import type { UcValorFileResult } from '@/components/uc-valor-card';
import { canonicalUcKey, mapUcIfAntiga } from '@/lib/uc-mapping';

export interface MainInvoiceItem {
  fileName: string;
  data: EnergisaInvoiceData;
}

type ComparisonStatus = 'CONFERE' | 'DIVERGENTE' | 'SO_FATURAS' | 'SO_RESUMO';

interface ComparedRow {
  key: string;
  ucDisplay: string;
  ucDigits: string;
  ucAntiga: string;
  localidade: string;
  concessionaria: string;
  status: ComparisonStatus;
  valorFaturas: number | null;
  valorResumo: number | null;
  diferenca: number;
  qtdFaturas: number;
  qtdResumo: number;
}

interface ComparacaoCardProps {
  mainResults: MainInvoiceItem[];
  ucValorResults: UcValorFileResult[];
  onGoToUpload: () => void;
  onGoToUcValor: () => void;
}

const STATUS_META: Record<
  ComparisonStatus,
  { label: string; badge: string; rowBg: string; order: number }
> = {
  DIVERGENTE: {
    label: 'Valor Divergente',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    rowBg: 'bg-amber-50/30 hover:bg-amber-50/60',
    order: 0,
  },
  SO_RESUMO: {
    label: 'Só no Resumo',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    rowBg: 'bg-rose-50/25 hover:bg-rose-50/50',
    order: 1,
  },
  SO_FATURAS: {
    label: 'Só nas Faturas',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    rowBg: 'bg-sky-50/25 hover:bg-sky-50/50',
    order: 2,
  },
  CONFERE: {
    label: 'Confere',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    rowBg: 'bg-white hover:bg-slate-50/80',
    order: 3,
  },
};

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
  const rounded = Math.round(abs * 100) / 100;
  if (rounded === 0) return '0,00';
  const parts = rounded.toFixed(2).split('.');
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-' : '') + intPart + ',' + parts[1];
}

function normalizeUcKey(uc: string): string {
  const key = canonicalUcKey(uc);
  return key || (uc || '').trim();
}

export function ComparacaoCard({
  mainResults,
  ucValorResults,
  onGoToUpload,
  onGoToUcValor,
}: ComparacaoCardProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComparisonStatus>('ALL');
  const [search, setSearch] = useState('');
  const [stripPunctuation, setStripPunctuation] = useState(false);
  const [copied, setCopied] = useState(false);

  const resumoTotalItems = useMemo(
    () => ucValorResults.reduce((acc, f) => acc + f.items.length, 0),
    [ucValorResults]
  );

  const compared = useMemo(() => {
    const mainMap = new Map<
      string,
      { uc: string; ucAntiga: string; valor: number; count: number; localidade: string; concessionaria: string }
    >();

    for (const item of mainResults) {
      const rawUc = item.data.UC || '';
      const mapped = mapUcIfAntiga(rawUc);
      const effectiveUc = mapped.mapped ? mapped.uc : rawUc;
      const effectiveAntiga = item.data.UCAntiga || mapped.ucAntiga || '';
      const key = normalizeUcKey(effectiveUc);
      if (!key) continue;
      const val = parseBR(item.data.ValorTotal || '');
      const existing = mainMap.get(key);
      if (existing) {
        existing.valor += val;
        existing.count += 1;
        if (!existing.ucAntiga && effectiveAntiga) existing.ucAntiga = effectiveAntiga;
      } else {
        mainMap.set(key, {
          uc: effectiveUc,
          ucAntiga: effectiveAntiga,
          valor: val,
          count: 1,
          localidade: item.data.Cidade || '',
          concessionaria: item.data.Concessionaria || '',
        });
      }
    }

    const resumoMap = new Map<
      string,
      { uc: string; ucAntiga: string; valor: number; count: number; localidade: string; concessionaria: string }
    >();

    for (const file of ucValorResults) {
      for (const row of file.items) {
        const rawUc = row.uc || '';
        const mapped = mapUcIfAntiga(rawUc);
        const effectiveUc = mapped.mapped ? mapped.uc : rawUc;
        const effectiveAntiga = row.ucAntiga || mapped.ucAntiga || '';
        const key = normalizeUcKey(effectiveUc);
        if (!key) continue;
        const val = parseBR(row.valor || '');
        const existing = resumoMap.get(key);
        if (existing) {
          existing.valor += val;
          existing.count += 1;
          if (!existing.ucAntiga && effectiveAntiga) existing.ucAntiga = effectiveAntiga;
        } else {
          resumoMap.set(key, {
            uc: effectiveUc,
            ucAntiga: effectiveAntiga,
            valor: val,
            count: 1,
            localidade: row.localidade || '',
            concessionaria: file.concessionaria || '',
          });
        }
      }
    }

    const allKeys = new Set<string>([...mainMap.keys(), ...resumoMap.keys()]);
    const rows: ComparedRow[] = [];

    for (const key of allKeys) {
      const m = mainMap.get(key);
      const r = resumoMap.get(key);

      let status: ComparisonStatus;
      let diferenca = 0;
      if (m && r) {
        diferenca = Math.round((m.valor - r.valor) * 100) / 100;
        status = Math.abs(diferenca) < 0.005 ? 'CONFERE' : 'DIVERGENTE';
      } else if (m && !r) {
        status = 'SO_FATURAS';
        diferenca = Math.round(m.valor * 100) / 100;
      } else {
        status = 'SO_RESUMO';
        diferenca = Math.round(-(r?.valor ?? 0) * 100) / 100;
      }

      rows.push({
        key,
        ucDisplay: r?.uc || m?.uc || key,
        ucDigits: key,
        ucAntiga: r?.ucAntiga || m?.ucAntiga || '',
        localidade: r?.localidade || m?.localidade || '',
        concessionaria: r?.concessionaria || m?.concessionaria || '',
        status,
        valorFaturas: m ? m.valor : null,
        valorResumo: r ? r.valor : null,
        diferenca,
        qtdFaturas: m?.count ?? 0,
        qtdResumo: r?.count ?? 0,
      });
    }

    rows.sort((a, b) => {
      const ordDiff = STATUS_META[a.status].order - STATUS_META[b.status].order;
      if (ordDiff !== 0) return ordDiff;
      if (a.status === 'DIVERGENTE') {
        return Math.abs(b.diferenca) - Math.abs(a.diferenca);
      }
      return a.ucDigits.localeCompare(b.ucDigits, undefined, { numeric: true });
    });

    const counts: Record<ComparisonStatus, number> = {
      CONFERE: 0,
      DIVERGENTE: 0,
      SO_FATURAS: 0,
      SO_RESUMO: 0,
    };
    let sumFaturas = 0;
    let sumResumo = 0;

    for (const row of rows) {
      counts[row.status]++;
      if (row.valorFaturas !== null) sumFaturas += row.valorFaturas;
      if (row.valorResumo !== null) sumResumo += row.valorResumo;
    }

    return {
      rows,
      counts,
      sumFaturas,
      sumResumo,
      sumDiff: Math.round((sumFaturas - sumResumo) * 100) / 100,
    };
  }, [mainResults, ucValorResults]);

  const formatUc = useCallback(
    (row: ComparedRow) => (stripPunctuation ? row.ucDigits : row.ucDisplay),
    [stripPunctuation]
  );

  const hasAnyUcAntiga = useMemo(
    () => compared.rows.some((r) => Boolean(r.ucAntiga)),
    [compared.rows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return compared.rows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.ucDisplay.toLowerCase().includes(q) ||
        (qDigits && row.ucDigits.includes(qDigits)) ||
        (row.ucAntiga && row.ucAntiga.toLowerCase().includes(q)) ||
        (qDigits && row.ucAntiga.replace(/\D/g, '').includes(qDigits)) ||
        row.localidade.toLowerCase().includes(q) ||
        row.concessionaria.toLowerCase().includes(q) ||
        STATUS_META[row.status].label.toLowerCase().includes(q)
      );
    });
  }, [compared.rows, statusFilter, search]);

  const handleCopy = async () => {
    if (filteredRows.length === 0) return;
    const header = hasAnyUcAntiga
      ? 'Status\tNúmero da UC\tUC Antiga\tLocalidade\tValor Faturas (R$)\tValor Resumo (R$)\tDiferença (R$)'
      : 'Status\tNúmero da UC\tLocalidade\tValor Faturas (R$)\tValor Resumo (R$)\tDiferença (R$)';
    const body = filteredRows
      .map((r) =>
        (hasAnyUcAntiga
          ? [
              STATUS_META[r.status].label,
              formatUc(r),
              r.ucAntiga,
              r.localidade,
              r.valorFaturas !== null ? formatBR(r.valorFaturas) : '',
              r.valorResumo !== null ? formatBR(r.valorResumo) : '',
              formatBR(r.diferenca),
            ]
          : [
              STATUS_META[r.status].label,
              formatUc(r),
              r.localidade,
              r.valorFaturas !== null ? formatBR(r.valorFaturas) : '',
              r.valorResumo !== null ? formatBR(r.valorResumo) : '',
              formatBR(r.diferenca),
            ]
        ).join('\t')
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      setCopied(true);
      toast.success(`${filteredRows.length} linhas copiadas para a área de transferência.`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Erro ao copiar.');
    }
  };

  const handleExportExcel = async () => {
    if (filteredRows.length === 0) return;
    try {
      const payload = filteredRows.map((r) => ({
        statusLabel: STATUS_META[r.status].label,
        uc: formatUc(r),
        ucAntiga: r.ucAntiga,
        localidade: r.localidade,
        concessionaria: r.concessionaria,
        valorFaturas: r.valorFaturas !== null ? formatBR(r.valorFaturas) : '',
        valorResumo: r.valorResumo !== null ? formatBR(r.valorResumo) : '',
        diferenca: formatBR(r.diferenca),
        qtdFaturas: r.qtdFaturas,
        qtdResumo: r.qtdResumo,
      }));
      const res = await fetch('/api/export-comparacao-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: payload }),
      });
      if (!res.ok) {
        toast.error('Erro ao gerar Excel da comparação.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'comparacao_uc_valores.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Excel exportado: comparacao_uc_valores.xlsx');
    } catch {
      toast.error('Erro ao exportar Excel.');
    }
  };

  const hasBoth = mainResults.length > 0 && resumoTotalItems > 0;
  const hasAny = mainResults.length > 0 || resumoTotalItems > 0;

  return (
    <section className="rounded-2xl border border-indigo-200/80 bg-white shadow-sm overflow-hidden">
      {/* Top accent */}
      <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500" />

      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50/60 to-violet-50/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700">
            <Scale className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-800">
                Comparação entre Extrações — UC e Valores
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-semibold uppercase tracking-wide">
                Conciliação
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cruza automaticamente as UCs e Valores da <strong>Extração Principal (Faturas)</strong> com o card <strong>UC e Valor (Resumo / Agrupadas)</strong>
            </p>
          </div>
        </div>

        {filteredRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition-all"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar Tabela'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-all"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar Comparação (.xlsx)
            </button>
          </div>
        )}
      </div>

      <div className="p-6 space-y-5">
        {/* Source status cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
              mainResults.length > 0
                ? 'bg-blue-50/40 border-blue-200/80'
                : 'bg-slate-50 border-slate-200 border-dashed'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Upload className={`h-4 w-4 ${mainResults.length > 0 ? 'text-blue-600' : 'text-slate-400'}`} />
              <div>
                <p className="font-semibold text-slate-800">Extração Principal (Faturas)</p>
                <p className="text-[11px] text-slate-500">
                  {mainResults.length > 0
                    ? `${mainResults.length} fatura${mainResults.length !== 1 ? 's' : ''} · R$ ${formatBR(compared.sumFaturas)}`
                    : 'Nenhuma fatura individual extraída ainda'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToUpload}
              className="flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
            >
              {mainResults.length > 0 ? 'Adicionar' : 'Extrair'} <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs ${
              resumoTotalItems > 0
                ? 'bg-emerald-50/40 border-emerald-200/80'
                : 'bg-slate-50 border-slate-200 border-dashed'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Receipt className={`h-4 w-4 ${resumoTotalItems > 0 ? 'text-emerald-600' : 'text-slate-400'}`} />
              <div>
                <p className="font-semibold text-slate-800">Extração Independente (Resumo / Agrupadas)</p>
                <p className="text-[11px] text-slate-500">
                  {resumoTotalItems > 0
                    ? `${resumoTotalItems} UC${resumoTotalItems !== 1 ? 's' : ''} em ${ucValorResults.length} arquivo${ucValorResults.length !== 1 ? 's' : ''} · R$ ${formatBR(compared.sumResumo)}`
                    : 'Nenhum resumo/agrupada extraído ainda'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToUcValor}
              className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:text-emerald-700"
            >
              {resumoTotalItems > 0 ? 'Adicionar' : 'Extrair'} <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Missing one or both sides notice */}
        {!hasAny && (
          <div className="text-center py-12 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
            <Scale className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">
              Carregue as duas extrações para comparar UCs e Valores
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
              Faça a extração das faturas individuais na aba <strong>Upload</strong> ou <strong>Rede</strong> e do PDF agrupado/resumo no card <strong>UC e Valor</strong>.
            </p>
          </div>
        )}

        {hasAny && !hasBoth && (
          <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600" />
            <span>
              {mainResults.length === 0
                ? 'Falta carregar as faturas individuais (Upload ou Rede) para cruzar com o Resumo.'
                : 'Falta carregar o PDF de Resumo / Faturas Agrupadas (card UC e Valor) para cruzar com as Faturas.'}
            </span>
          </div>
        )}

        {hasAny && (
          <>
            {/* KPI filter buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`text-left p-3 rounded-xl border transition-all ${
                  statusFilter === 'ALL'
                    ? 'bg-slate-800 text-white border-slate-800 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wide ${statusFilter === 'ALL' ? 'text-slate-300' : 'text-slate-400'}`}>
                  Total UCs
                </p>
                <p className="text-lg font-bold font-mono mt-0.5">{compared.rows.length}</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('CONFERE')}
                className={`text-left p-3 rounded-xl border transition-all ${
                  statusFilter === 'CONFERE'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-50/50 border-emerald-200/80 hover:border-emerald-300 text-emerald-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className={`text-[10px] font-semibold uppercase tracking-wide ${statusFilter === 'CONFERE' ? 'text-emerald-100' : 'text-emerald-700'}`}>
                    Conferem
                  </p>
                  <CheckCircle2 className={`h-3.5 w-3.5 ${statusFilter === 'CONFERE' ? 'text-emerald-100' : 'text-emerald-600'}`} />
                </div>
                <p className="text-lg font-bold font-mono mt-0.5">{compared.counts.CONFERE}</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('DIVERGENTE')}
                className={`text-left p-3 rounded-xl border transition-all ${
                  statusFilter === 'DIVERGENTE'
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : 'bg-amber-50/60 border-amber-200/80 hover:border-amber-300 text-amber-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className={`text-[10px] font-semibold uppercase tracking-wide ${statusFilter === 'DIVERGENTE' ? 'text-amber-100' : 'text-amber-700'}`}>
                    Divergentes
                  </p>
                  <AlertTriangle className={`h-3.5 w-3.5 ${statusFilter === 'DIVERGENTE' ? 'text-amber-100' : 'text-amber-600'}`} />
                </div>
                <p className="text-lg font-bold font-mono mt-0.5">{compared.counts.DIVERGENTE}</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('SO_RESUMO')}
                className={`text-left p-3 rounded-xl border transition-all ${
                  statusFilter === 'SO_RESUMO'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-rose-50/60 border-rose-200/80 hover:border-rose-300 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className={`text-[10px] font-semibold uppercase tracking-wide ${statusFilter === 'SO_RESUMO' ? 'text-rose-100' : 'text-rose-700'}`}>
                    Só no Resumo
                  </p>
                  <FileWarning className={`h-3.5 w-3.5 ${statusFilter === 'SO_RESUMO' ? 'text-rose-100' : 'text-rose-600'}`} />
                </div>
                <p className="text-lg font-bold font-mono mt-0.5">{compared.counts.SO_RESUMO}</p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('SO_FATURAS')}
                className={`text-left p-3 rounded-xl border transition-all ${
                  statusFilter === 'SO_FATURAS'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-sky-50/60 border-sky-200/80 hover:border-sky-300 text-sky-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className={`text-[10px] font-semibold uppercase tracking-wide ${statusFilter === 'SO_FATURAS' ? 'text-sky-100' : 'text-sky-700'}`}>
                    Só nas Faturas
                  </p>
                  <FilePlus2 className={`h-3.5 w-3.5 ${statusFilter === 'SO_FATURAS' ? 'text-sky-100' : 'text-sky-600'}`} />
                </div>
                <p className="text-lg font-bold font-mono mt-0.5">{compared.counts.SO_FATURAS}</p>
              </button>

              <div className="p-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                  Diferença Total
                </p>
                <p
                  className={`text-sm font-bold font-mono mt-1 ${
                    Math.abs(compared.sumDiff) < 0.005 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {compared.sumDiff > 0 ? '+' : ''}R$ {formatBR(compared.sumDiff)}
                </p>
              </div>
            </div>

            {/* Filter & search bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <span className="text-xs text-slate-600">
                Exibindo <strong className="font-mono text-slate-800">{filteredRows.length}</strong> de{' '}
                <strong className="font-mono text-slate-800">{compared.rows.length}</strong> UCs
              </span>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={stripPunctuation}
                    onChange={(e) => setStripPunctuation(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/30"
                  />
                  UC apenas números
                </label>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar UC, cidade ou status..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 w-60"
                  />
                </div>
              </div>
            </div>

            {/* Comparison Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="max-h-[520px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 w-12 text-center">#</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">{hasAnyUcAntiga ? 'UC (Nova)' : 'Número da UC'}</th>
                      {hasAnyUcAntiga && <th className="py-2.5 px-3">UC Antiga</th>}
                      <th className="py-2.5 px-3">Localidade</th>
                      <th className="py-2.5 px-3 text-right">Valor Faturas (R$)</th>
                      <th className="py-2.5 px-3 text-right">Valor Resumo (R$)</th>
                      <th className="py-2.5 px-3 text-right">Diferença (R$)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row, idx) => {
                      const meta = STATUS_META[row.status];
                      const isZeroDiff = Math.abs(row.diferenca) < 0.005;
                      return (
                        <tr key={row.key} className={`${meta.rowBg} transition-colors`}>
                          <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                            <span>{formatUc(row)}</span>
                            {(row.qtdFaturas > 1 || row.qtdResumo > 1) && (
                              <span
                                className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 text-[10px]"
                                title={`Faturas: ${row.qtdFaturas} | Resumo: ${row.qtdResumo}`}
                              >
                                {row.qtdFaturas}x / {row.qtdResumo}x
                              </span>
                            )}
                          </td>
                          {hasAnyUcAntiga && (
                            <td className="py-2 px-3 font-mono text-slate-500">
                              {row.ucAntiga || '—'}
                            </td>
                          )}
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[180px]">
                            {row.localidade || '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-medium text-slate-800">
                            {row.valorFaturas !== null ? formatBR(row.valorFaturas) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-medium text-slate-800">
                            {row.valorResumo !== null ? formatBR(row.valorResumo) : <span className="text-slate-300">—</span>}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-semibold ${
                              isZeroDiff
                                ? 'text-emerald-600'
                                : row.diferenca > 0
                                ? 'text-amber-700'
                                : 'text-rose-600'
                            }`}
                          >
                            {isZeroDiff
                              ? '0,00'
                              : `${row.diferenca > 0 ? '+' : ''}${formatBR(row.diferenca)}`}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={hasAnyUcAntiga ? 8 : 7} className="py-8 text-center text-slate-400">
                          Nenhum registro encontrado com o filtro atual.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
