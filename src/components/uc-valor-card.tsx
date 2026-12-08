'use client';

import { useState, useRef, useMemo, useCallback } from 'react';
import { toast } from 'sonner';
import {
  Upload,
  FileText,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Copy,
  Check,
  Receipt,
  FileSpreadsheet,
  X,
  GitCompareArrows,
} from 'lucide-react';

export interface UcValorRow {
  uc: string;
  ucAntiga?: string;
  valor: string;
  ref: string;
  localidade: string;
  agrupamento: string;
  page: number;
}

export interface UcValorFileResult {
  fileName: string;
  docType: string;
  concessionaria: string;
  items: UcValorRow[];
  summary: {
    totalCount: number;
    totalValor: string;
    documentTotal: string;
    pageCount: number;
    processingTimeMs: number;
  };
}

interface UcValorCardProps {
  fileResults: UcValorFileResult[];
  onChangeFileResults: React.Dispatch<React.SetStateAction<UcValorFileResult[]>>;
  canCompare?: boolean;
  onCompare?: () => void;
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

function docTypeLabel(docType: string): string {
  if (docType === 'ELEKTRO_AGRUPADA') return 'Elektro Agrupada';
  if (docType === 'ENERGISA_RESUMO') return 'Energisa Resumo';
  if (docType === 'FATURA_INDIVIDUAL') return 'Fatura Individual';
  return docType;
}

export function UcValorCard({ fileResults, onChangeFileResults, canCompare, onCompare }: UcValorCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [search, setSearch] = useState('');
  const [stripPunctuation, setStripPunctuation] = useState(false);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const formatUc = useCallback(
    (uc: string) => (stripPunctuation ? uc.replace(/[.\-\/\s]/g, '') : uc),
    [stripPunctuation]
  );

  const processFiles = useCallback(
    async (files: File[]) => {
      const pdfs = files.filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (pdfs.length === 0) {
        toast.error('Selecione apenas arquivos PDF.');
        return;
      }

      setIsProcessing(true);
      const added: UcValorFileResult[] = [];
      let failed = 0;

      for (let i = 0; i < pdfs.length; i++) {
        const file = pdfs[i];
        setProcessingLabel(`Processando ${i + 1}/${pdfs.length}: ${file.name}`);
        try {
          const fd = new FormData();
          fd.append('file', file);
          const res = await fetch('/api/extract-uc-valor', {
            method: 'POST',
            body: fd,
          });
          const data = await res.json();
          if (res.ok && data.success) {
            added.push({
              fileName: data.fileName || file.name,
              docType: data.docType,
              concessionaria: data.concessionaria,
              items: data.items,
              summary: data.summary,
            });
          } else {
            failed++;
            toast.error(`${file.name}: ${data.error || 'Falha na extração.'}`);
          }
        } catch {
          failed++;
          toast.error(`${file.name}: Erro de conexão.`);
        }
      }

      if (added.length > 0) {
        onChangeFileResults((prev) => {
          const map = new Map<string, UcValorFileResult>();
          for (const r of prev) map.set(r.fileName, r);
          for (const r of added) map.set(r.fileName, r);
          return Array.from(map.values());
        });
        const totalAdded = added.reduce((acc, r) => acc + r.items.length, 0);
        toast.success(
          `${totalAdded} UC${totalAdded !== 1 ? 's' : ''} extraída${totalAdded !== 1 ? 's' : ''} de ${added.length} arquivo${added.length !== 1 ? 's' : ''}!`
        );
      } else if (failed === 0) {
        toast.info('Nenhum dado encontrado.');
      }

      setIsProcessing(false);
      setProcessingLabel('');
    },
    [onChangeFileResults]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (isProcessing) return;
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) processFiles(files);
    },
    [isProcessing, processFiles]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length > 0) processFiles(files);
    },
    [processFiles]
  );

  const allRows = useMemo(() => {
    const out: Array<UcValorRow & { fileName: string; concessionaria: string }> = [];
    for (const fr of fileResults) {
      for (const item of fr.items) {
        out.push({
          ...item,
          fileName: fr.fileName,
          concessionaria: fr.concessionaria,
        });
      }
    }
    return out;
  }, [fileResults]);

  const hasAnyUcAntiga = useMemo(
    () => allRows.some((r) => Boolean(r.ucAntiga)),
    [allRows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRows;
    const qDigits = q.replace(/[.\-\/\s]/g, '');
    return allRows.filter((r) => {
      const ucClean = r.uc.replace(/[.\-\/\s]/g, '').toLowerCase();
      const ucAntigaClean = (r.ucAntiga || '').replace(/[.\-\/\s]/g, '').toLowerCase();
      return (
        r.uc.toLowerCase().includes(q) ||
        (qDigits && ucClean.includes(qDigits)) ||
        (r.ucAntiga && r.ucAntiga.toLowerCase().includes(q)) ||
        (qDigits && ucAntigaClean.includes(qDigits)) ||
        r.valor.toLowerCase().includes(q) ||
        r.localidade.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        r.concessionaria.toLowerCase().includes(q)
      );
    });
  }, [allRows, search]);

  const totalSum = useMemo(() => {
    const sum = filteredRows.reduce((acc, r) => acc + parseBR(r.valor), 0);
    return formatBR(sum);
  }, [filteredRows]);

  const removeFile = (fileName: string) => {
    onChangeFileResults((prev) => prev.filter((r) => r.fileName !== fileName));
  };

  const handleClear = () => {
    onChangeFileResults([]);
    setSearch('');
  };

  const handleCopy = async () => {
    if (filteredRows.length === 0) return;
    const header = hasAnyUcAntiga
      ? 'Número da UC\tUC Antiga\tValor a Pagar (R$)'
      : 'Número da UC\tValor a Pagar (R$)';
    const body = filteredRows
      .map((r) =>
        hasAnyUcAntiga
          ? `${formatUc(r.uc)}\t${r.ucAntiga || ''}\t${r.valor}`
          : `${formatUc(r.uc)}\t${r.valor}`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      setCopied(true);
      toast.success(`${filteredRows.length} linhas copiadas (pronto para colar no Excel).`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleExportExcel = async () => {
    if (filteredRows.length === 0) return;
    try {
      const res = await fetch('/api/export-uc-valor-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: filteredRows,
          stripPunctuation,
        }),
      });
      if (!res.ok) {
        toast.error('Erro ao gerar Excel.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'uc_valor_a_pagar.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Excel exportado: uc_valor_a_pagar.xlsx');
    } catch {
      toast.error('Erro ao exportar Excel.');
    }
  };

  return (
    <section className="rounded-2xl border border-emerald-200/80 bg-white shadow-sm overflow-hidden">
      {/* Accent bar */}
      <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

      {/* Card Header */}
      <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-emerald-50/60 to-teal-50/40 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-700">
            <Receipt className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-800">
                Extração de UC e Valor a Pagar
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold uppercase tracking-wide">
                Independente
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Suporta Resumo Energisa, Relação de Faturas Agrupadas Elektro (CFERAGP0) e faturas individuais
            </p>
          </div>
        </div>

        {allRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {canCompare && onCompare && (
              <button
                type="button"
                onClick={onCompare}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-sm"
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                Comparar com Faturas
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition-all"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar UC + Valor'}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-all"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar Excel
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-all"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </button>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-6 space-y-5">
        {/* Independent Dropzone */}
        <div
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onClick={() => !isProcessing && inputRef.current?.click()}
          className={`
            cursor-pointer rounded-xl border border-dashed transition-all duration-200 px-6 py-7
            flex flex-col sm:flex-row items-center justify-center gap-4
            ${
              isProcessing
                ? 'pointer-events-none opacity-60 border-emerald-300 bg-emerald-50/40'
                : isDragging
                ? 'border-emerald-500 bg-emerald-50/70 scale-[1.005]'
                : 'border-slate-300 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/30'
            }
          `}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          {isProcessing ? (
            <div className="flex items-center gap-3 text-emerald-700 text-xs font-medium">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{processingLabel || 'Extraindo UCs e Valores...'}</span>
            </div>
          ) : (
            <>
              <div className="h-11 w-11 rounded-xl bg-emerald-100/80 border border-emerald-200 flex items-center justify-center text-emerald-600 flex-shrink-0">
                <Upload className="h-5 w-5" />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-xs sm:text-sm font-medium text-slate-700">
                  Arraste o PDF de Resumo / Faturas Agrupadas aqui ou clique para selecionar
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Extrai apenas Número da UC e Valor a Pagar de forma independente da extração principal
                </p>
              </div>
            </>
          )}
        </div>

        {/* Processed files chips */}
        {fileResults.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {fileResults.map((fr) => {
              const matchesTotal =
                fr.summary.documentTotal &&
                fr.summary.totalValor === fr.summary.documentTotal;
              return (
                <div
                  key={fr.fileName}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
                  <span className="font-medium text-slate-700 max-w-[200px] truncate" title={fr.fileName}>
                    {fr.fileName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-700 text-[10px] font-semibold">
                    {docTypeLabel(fr.docType)}
                  </span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    {fr.summary.totalCount} UCs · R$ {fr.summary.totalValor}
                  </span>
                  {fr.summary.documentTotal && (
                    <span
                      title={
                        matchesTotal
                          ? `Conferido com total do PDF: R$ ${fr.summary.documentTotal}`
                          : `Total informado no PDF: R$ ${fr.summary.documentTotal}`
                      }
                      className="flex items-center"
                    >
                      {matchesTotal ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                      )}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeFile(fr.fileName)}
                    title="Remover arquivo"
                    className="p-0.5 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Results summary & table */}
        {allRows.length > 0 && (
          <div className="space-y-3">
            {/* KPI + Filter bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-slate-500">UCs:</span>
                  <strong className="font-mono text-slate-800">
                    {filteredRows.length}
                    {filteredRows.length !== allRows.length && ` / ${allRows.length}`}
                  </strong>
                </div>
                <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">Valor Total a Pagar:</span>
                  <strong className="font-mono text-emerald-700 text-sm">
                    R$ {totalSum}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={stripPunctuation}
                    onChange={(e) => setStripPunctuation(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500/30"
                  />
                  UC apenas números
                </label>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar UC, cidade ou valor..."
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 w-56"
                  />
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="max-h-[460px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100/95 backdrop-blur border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3.5 w-14 text-center">#</th>
                      <th className="py-2.5 px-3.5">{hasAnyUcAntiga ? 'UC (Nova)' : 'Número da UC'}</th>
                      {hasAnyUcAntiga && <th className="py-2.5 px-3.5">UC Antiga</th>}
                      <th className="py-2.5 px-3.5 text-right">Valor a Pagar (R$)</th>
                      <th className="py-2.5 px-3.5">Ref.</th>
                      <th className="py-2.5 px-3.5">Localidade</th>
                      <th className="py-2.5 px-3.5">Concessionária</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredRows.map((row, idx) => (
                      <tr
                        key={`${row.fileName}-${row.uc}-${row.page}-${idx}`}
                        className="hover:bg-emerald-50/40 transition-colors"
                      >
                        <td className="py-2 px-3.5 text-center font-mono text-[11px] text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3.5 font-mono font-semibold text-slate-800">
                          {formatUc(row.uc)}
                        </td>
                        {hasAnyUcAntiga && (
                          <td className="py-2 px-3.5 font-mono text-slate-500">
                            {row.ucAntiga || '—'}
                          </td>
                        )}
                        <td className="py-2 px-3.5 text-right font-mono font-semibold text-emerald-700">
                          {row.valor}
                        </td>
                        <td className="py-2 px-3.5 font-mono text-slate-500">
                          {row.ref || '—'}
                        </td>
                        <td className="py-2 px-3.5 text-slate-600 truncate max-w-[200px]">
                          {row.localidade || '—'}
                        </td>
                        <td className="py-2 px-3.5">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              row.concessionaria === 'ELEKTRO'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                : 'bg-blue-50 text-blue-700 border border-blue-200/80'
                            }`}
                          >
                            {row.concessionaria || '—'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          Nenhum registro encontrado para &ldquo;{search}&rdquo;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
