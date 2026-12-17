'use client'

import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { FIELD_LABELS, FIELD_CATEGORIES, type EnergisaInvoiceData } from '@/lib/energisa-fields';
import { NetworkImport } from '@/components/network-import';
import { UcValorCard, type UcValorFileResult } from '@/components/uc-valor-card';
import { ComparacaoCard } from '@/components/comparacao-card';
import {
  Upload,
  FileText,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Zap,
  BarChart3,
  FileSpreadsheet,
  Bug,
  Loader2,
  Calendar,
  Receipt,
  DollarSign,
  MapPin,
  Tag,
  TrendingUp,
  Shield,
  ArrowUpRight,
  Sparkles,
  Building2,
  Hash,
  Clock,
  Gauge,
  CircleDot,
  BatteryCharging,
  Sun,
  PiggyBank,
  CircleDollarSign,
  Minus,
  Plus,
  X,
  Table2,
  GitCompareArrows,
} from 'lucide-react';

interface FileProgress {
  fileName: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  result?: ExtractionResult;
  errorMsg?: string;
}

interface ExtractionResult {
  fileName: string;
  /** "<Pasta>_<AAAAMM>" when imported from the network share (used to name exports). */
  source?: string;
  data: EnergisaInvoiceData;
  stats: {
    extractedCount: number;
    totalFields: number;
    extractionRate: number;
    pageCount: number;
  };
  rawText?: string;
}

/* ── Category visual config ── */
const CAT_CFG: Record<string, { icon: React.ReactNode; accent: string; soft: string; ring: string }> = {
  'Identificação':                    { icon: <Building2 className="h-3.5 w-3.5" />,  accent: 'text-blue-700',    soft: 'bg-blue-50',    ring: 'ring-blue-200' },
  'Datas e Documentos':              { icon: <Calendar className="h-3.5 w-3.5" />,   accent: 'text-violet-700',  soft: 'bg-violet-50',  ring: 'ring-violet-200' },
  'Tarifa':                           { icon: <Tag className="h-3.5 w-3.5" />,        accent: 'text-indigo-700',  soft: 'bg-indigo-50',  ring: 'ring-indigo-200' },
  'Consumo (kWh)':                    { icon: <Zap className="h-3.5 w-3.5" />,       accent: 'text-emerald-700', soft: 'bg-emerald-50', ring: 'ring-emerald-200' },
  'Demanda Contratada (kW)':         { icon: <Shield className="h-3.5 w-3.5" />,    accent: 'text-sky-700',     soft: 'bg-sky-50',     ring: 'ring-sky-200' },
  'Demanda Medida (kW)':             { icon: <Gauge className="h-3.5 w-3.5" />,     accent: 'text-teal-700',    soft: 'bg-teal-50',    ring: 'ring-teal-200' },
  'Ultrapassagem (kW)':              { icon: <ArrowUpRight className="h-3.5 w-3.5" />, accent: 'text-orange-700', soft: 'bg-orange-50',  ring: 'ring-orange-200' },
  'Demanda Não Consumida (kW)':      { icon: <Minus className="h-3.5 w-3.5" />,     accent: 'text-rose-700',    soft: 'bg-rose-50',    ring: 'ring-rose-200' },
  'Reativa Excedente (kWh)':         { icon: <BatteryCharging className="h-3.5 w-3.5" />, accent: 'text-amber-700', soft: 'bg-amber-50',  ring: 'ring-amber-200' },
  'Valores - Consumo (R$)':          { icon: <CircleDollarSign className="h-3.5 w-3.5" />, accent: 'text-green-700', soft: 'bg-green-50', ring: 'ring-green-200' },
  'Valores - Demanda (R$)':          { icon: <CircleDollarSign className="h-3.5 w-3.5" />, accent: 'text-emerald-700', soft: 'bg-emerald-50', ring: 'ring-emerald-200' },
  'Valores - Ultrapassagem (R$)':    { icon: <CircleDollarSign className="h-3.5 w-3.5" />, accent: 'text-orange-700', soft: 'bg-orange-50', ring: 'ring-orange-200' },
  'Valores - Demanda Não Consumida (R$)': { icon: <CircleDollarSign className="h-3.5 w-3.5" />, accent: 'text-rose-700', soft: 'bg-rose-50', ring: 'ring-rose-200' },
  'Valores - Reativa Excedente (R$)':{ icon: <CircleDollarSign className="h-3.5 w-3.5" />, accent: 'text-amber-700', soft: 'bg-amber-50', ring: 'ring-amber-200' },
  'Tributos e Encargos (R$)':        { icon: <PiggyBank className="h-3.5 w-3.5" />,  accent: 'text-red-700',     soft: 'bg-red-50',     ring: 'ring-red-200' },
  'Energia Injetada GDI oUC':        { icon: <Sun className="h-3.5 w-3.5" />,        accent: 'text-lime-700',    soft: 'bg-lime-50',    ring: 'ring-lime-200' },
  'Energia Injetada GDI mUC':        { icon: <Sun className="h-3.5 w-3.5" />,        accent: 'text-lime-700',    soft: 'bg-lime-50',    ring: 'ring-lime-200' },
  'Saldo Acumulado GD':               { icon: <Sparkles className="h-3.5 w-3.5" />,   accent: 'text-green-700',   soft: 'bg-green-50',   ring: 'ring-green-200' },
  'Indicadores de Continuidade':     { icon: <AlertCircle className="h-3.5 w-3.5" />, accent: 'text-fuchsia-700', soft: 'bg-fuchsia-50', ring: 'ring-fuchsia-200' },
  'Total':                           { icon: <DollarSign className="h-3.5 w-3.5" />,  accent: 'text-slate-800',   soft: 'bg-slate-100',  ring: 'ring-slate-300' },
};
const FALLBACK_CFG = { icon: <Tag className="h-3.5 w-3.5" />, accent: 'text-slate-700', soft: 'bg-slate-50', ring: 'ring-slate-200' };

/* ── Helpers ── */
function shortenLabel(label: string): string {
  return label
    .replace(/^Demanda Todos os Períodos/, 'Todos os Períodos')
    .replace(/^Demanda (Contratada|Medida|Faturada) /, '')
    .replace(/^Demanda Potência Não Consumida - /, 'Não Consumida ')
    .replace(/^Valor (Consumo|Demanda|Ultrapassagem|Reativa Excedente|Não Consumida) /, '')
    .replace(/^Energia Atv Injetada GDI /, '')
    .replace(/^Consumo em kWh \(Grupo B\)/, 'Consumo kWh')
    .replace(/^Consumo \(R\$\) \(Grupo B\)/, 'Consumo R$')
    .replace(/^Ultrapassagem /, '')
    .replace(/^Reativa Excedente /, '')
    .replace(/^Energia Reativa Total/, 'Total')
    .replace(/^Saldo Acumulado GD/, 'Saldo GD')
    .replace(/^(DIC|FIC|DMIC) - Apurado.*$/, '$1')
    .replace(/\s*\(kWh\)\s*/, '')
    .replace(/\s*\(kW\)\s*/, '')
    .replace(/\s*\(R\$\)\s*/, '')
    .trim();
}

/* ═══════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════ */
export default function Home() {
  const [results, setResults] = useState<ExtractionResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  [isDragging]; // used in className
  const [activeTab, setActiveTab] = useState<'upload' | 'network' | 'uc-valor' | 'compare' | 'results'>('upload');
  const [ucValorResults, setUcValorResults] = useState<UcValorFileResult[]>([]);
  const ucValorCount = ucValorResults.reduce((acc, r) => acc + r.items.length, 0);
  const [debugMode, setDebugMode] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [fileProgress, setFileProgress] = useState<FileProgress[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /* ── merge new results (dedupe by UC + source) ── */
  const mergeResults = useCallback((newResults: ExtractionResult[]) => {
    // Same UC from different network folders/months are distinct invoices
    const keyOf = (r: ExtractionResult) => {
      const uc = r.data.UC.replace(/\D/g, '');
      return uc ? `${uc}|${r.source ?? ''}` : '';
    };
    setResults((prev) => {
      const updated = [...newResults];
      for (const e of prev) {
        const k = keyOf(e);
        if (k && !updated.some((r) => keyOf(r) === k)) updated.push(e);
      }
      for (const n of newResults) {
        const k = keyOf(n);
        if (k && prev.some((r) => keyOf(r) === k)) toast.info(`UC ${n.data.UC} atualizada.`);
      }
      return updated;
    });
    if (newResults.length > 0) setActiveTab('results');
  }, []);

  /* ── stage files (queue without auto-processing) ── */
  const addFiles = useCallback((files: FileList | File[]) => {
    // Accept PDFs by MIME type OR by .pdf extension (some browsers report empty type)
    const pdfFiles = Array.from(files).filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
    if (pdfFiles.length === 0) { toast.error('Selecione ao menos um arquivo PDF.'); return; }
    setStagedFiles((prev) => {
      const next = [...prev];
      let addedCount = 0;
      for (const file of pdfFiles) {
        const exists = next.some((f) => f.name === file.name && f.size === file.size);
        if (!exists) {
          next.push(file);
          addedCount++;
        }
      }
      if (addedCount > 0) {
        toast.info(`${addedCount} fatura${addedCount > 1 ? 's' : ''} carregada${addedCount > 1 ? 's' : ''} na fila (${next.length} no total).`);
      } else {
        toast.info('Os arquivos selecionados já estão na fila.');
      }
      return next;
    });
  }, []);

  const removeStagedFile = useCallback((idx: number) => {
    setStagedFiles((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const clearStagedFiles = useCallback(() => {
    setStagedFiles([]);
    toast.info('Fila de faturas limpa.');
  }, []);

  /* ── file processing (triggered on user command) ── */
  const processStagedFiles = useCallback(async () => {
    if (stagedFiles.length === 0) { toast.error('Carregue ao menos um arquivo PDF antes de processar.'); return; }
    const pdfFiles = [...stagedFiles];
    setIsProcessing(true);
    const newResults: ExtractionResult[] = [];
    setFileProgress(pdfFiles.map((f) => ({ fileName: f.name, status: 'pending' as const })));

    try {
      for (let i = 0; i < pdfFiles.length; i++) {
        const file = pdfFiles[i];
        setFileProgress((p) => p.map((x, idx) => idx === i ? { ...x, status: 'processing' as const } : x));
        try {
          const fd = new FormData(); fd.append('file', file);
          // Timeout: abort fetch after 30 seconds to prevent UI from hanging forever
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 30000);
          let res: Response;
          try {
            res = await fetch('/api/extract-pdf', { method: 'POST', body: fd, signal: controller.signal });
          } finally {
            clearTimeout(timeoutId);
          }
          const json = await res.json();
          if (!res.ok) {
            setFileProgress((p) => p.map((x, idx) => idx === i ? { ...x, status: 'error' as const, errorMsg: json.error } : x));
            toast.error(`${file.name}: ${json.error}`);
          } else {
            const er: ExtractionResult = { fileName: file.name, data: json.data, stats: json.stats, rawText: json.rawText };
            newResults.push(er);
            setFileProgress((p) => p.map((x, idx) => idx === i ? { ...x, status: 'done' as const, result: er } : x));
            toast.success(`${file.name}: ${json.stats.extractedCount}/${json.stats.totalFields} campos (${json.stats.extractionRate}%)`);
          }
        } catch (err) {
          const isTimeout = err instanceof DOMException && err.name === 'AbortError';
          const msg = isTimeout ? 'Tempo esgotado (30s)' : 'Erro ao processar';
          setFileProgress((p) => p.map((x, idx) => idx === i ? { ...x, status: 'error' as const, errorMsg: msg } : x));
          toast.error(`${file.name}: ${msg}.`);
        }
      }

      if (newResults.length > 0) {
        setStagedFiles([]);
        mergeResults(newResults);
      }
    } finally {
      // ALWAYS reset processing state, even if something unexpected happens
      setIsProcessing(false);
      setFileProgress([]);
    }
  }, [stagedFiles, mergeResults]);

  const handleDrop = useCallback((e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files); }, [addFiles]);
  const handleDragOver = useCallback((e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); }, []);
  const handleDragLeave = useCallback(() => setIsDragging(false), []);
  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.length) { addFiles(e.target.files); e.target.value = ''; } }, [addFiles]);
  const clearAll = useCallback(() => { setResults([]); setActiveTab('upload'); toast.info('Faturas removidas.'); }, []);
  const removeResult = useCallback((i: number) => { setResults((p) => p.filter((_, x) => x !== i)); toast.info('Fatura removida.'); }, []);

  const exportToExcel = useCallback(async () => {
    if (!results.length) { toast.error('Nenhuma fatura.'); return; }
    // One file per source folder (e.g. Energisa_202609); manual uploads keep the default name
    const groups = new Map<string, ExtractionResult[]>();
    for (const r of results) {
      const name = r.source ? r.source.replace(/[\\/:*?"<>|]/g, '_') : 'faturas_energisa';
      groups.set(name, [...(groups.get(name) ?? []), r]);
    }
    try {
      for (const [name, items] of groups) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        let res: Response;
        try {
          res = await fetch('/api/export-excel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invoices: items.map((r) => ({ ...r.data, _fileName: r.fileName })) }), signal: controller.signal });
        } finally { clearTimeout(timeoutId); }
        if (!res.ok) { toast.error(`Erro ao gerar Excel (${name}).`); return; }
        const blob = await res.blob(); const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `${name}.xlsx`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
        toast.success(`Excel exportado: ${name}.xlsx`);
        if (groups.size > 1) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      }
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      toast.error(isTimeout ? 'Tempo esgotado ao exportar.' : 'Erro ao exportar.');
    }
  }, [results]);

  /* ═══════════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">

      {/* ══════════ HEADER ══════════ */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/80 backdrop-blur-xl">
        <div className="max-w-[1400px] mx-auto px-6 h-14 flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="relative h-8 w-8 rounded-lg bg-gradient-to-br from-blue-500 to-sky-500 flex items-center justify-center shadow-lg shadow-blue-500/25">
              <Zap className="h-4 w-4 text-white" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold tracking-tight text-slate-800">ENERGISA</span>
              <span className="text-[11px] text-slate-400 font-medium">Extractor</span>
            </div>
          </div>

          {/* Nav pills */}
          <nav className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 border border-slate-200">
            <button
              onClick={() => setActiveTab('upload')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'upload'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Upload
            </button>
            <button
              onClick={() => setActiveTab('network')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'network'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              Rede
            </button>
            <button
              onClick={() => setActiveTab('uc-valor')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'uc-valor'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              UC e Valor {ucValorCount > 0 && <span className="ml-1 text-emerald-600">({ucValorCount})</span>}
            </button>
            <button
              onClick={() => setActiveTab('compare')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all inline-flex items-center gap-1 ${
                activeTab === 'compare'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <GitCompareArrows className="h-3 w-3" />
              Comparar
              {results.length > 0 && ucValorCount > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              )}
            </button>
            <button
              onClick={() => results.length > 0 && setActiveTab('results')}
              disabled={results.length === 0}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === 'results'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed'
              }`}
            >
              Resultados {results.length > 0 && <span className="ml-1 text-blue-600">({results.length})</span>}
            </button>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {results.length > 0 && ucValorCount > 0 && activeTab !== 'compare' && (
              <button
                onClick={() => setActiveTab('compare')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-600 border border-indigo-200 hover:bg-indigo-100 transition-all"
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Comparar</span>
              </button>
            )}
            {results.length > 0 && (
              <button
                onClick={exportToExcel}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 transition-all"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Excel</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ══════════ MAIN ══════════ */}
      <main className="flex-1 max-w-[1400px] mx-auto w-full px-6 py-8">

        {/* ══════════ NETWORK TAB ══════════ */}
        {activeTab === 'network' && <NetworkImport onDone={mergeResults} />}

        {/* ══════════ UC E VALOR TAB (INDEPENDENTE) ══════════ */}
        {activeTab === 'uc-valor' && (
          <UcValorCard
            fileResults={ucValorResults}
            onChangeFileResults={setUcValorResults}
            canCompare={results.length > 0}
            onCompare={() => setActiveTab('compare')}
          />
        )}

        {/* ══════════ COMPARAÇÃO TAB ══════════ */}
        {activeTab === 'compare' && (
          <ComparacaoCard
            mainResults={results}
            ucValorResults={ucValorResults}
            onGoToUpload={() => setActiveTab('upload')}
            onGoToUcValor={() => setActiveTab('uc-valor')}
          />
        )}

        {/* ══════════ UPLOAD TAB ══════════ */}
        {activeTab === 'upload' && (
          <div className="space-y-8">
            {/* Hero */}
            <div className="text-center max-w-xl mx-auto pt-8 pb-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-600 text-[11px] font-medium mb-6">
                <Sparkles className="h-3 w-3" />
                Extração automática de 40+ campos
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-800 mb-3">
                Extraia dados de faturas<br />
                <span className="bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent">ENERGISA</span> em segundos
              </h1>
              <p className="text-sm text-slate-500 leading-relaxed">
                Arraste PDFs de faturas de energia e obtenha consumo, demanda, tributos e mais — pronto para Excel.
              </p>
            </div>

            {/* Upload zone */}
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
              className={`
                relative group cursor-pointer rounded-2xl border border-dashed transition-all duration-300
                ${isProcessing ? 'pointer-events-none opacity-50 border-slate-300' : isDragging ? 'border-blue-400 bg-blue-50/50 scale-[1.01]' : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/30'}
              `}
            >
              <input ref={fileInputRef} type="file" accept="application/pdf" multiple onChange={handleFileChange} className="hidden" />
              <div className="p-12 sm:p-16 flex flex-col items-center gap-4">
                {!isProcessing && (
                  <>
                    <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-100 to-sky-100 border border-blue-200 flex items-center justify-center">
                      <Upload className="h-6 w-6 text-blue-500" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium text-slate-700">Arraste faturas PDF aqui</p>
                      <p className="text-xs text-slate-400 mt-1">ou clique para adicionar à fila de extração</p>
                    </div>
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 mt-2 cursor-pointer select-none"
                    >
                      <input type="checkbox" checked={debugMode} onChange={(e) => setDebugMode(e.target.checked)} className="rounded border-slate-300 bg-white text-blue-500 focus:ring-blue-500/30" />
                      <Bug className="h-3 w-3 text-slate-400" />
                      <span className="text-[11px] text-slate-400">Debug</span>
                    </label>
                  </>
                )}

                {/* Processing */}
                {isProcessing && fileProgress.length > 0 && (
                  <div className="w-full max-w-lg mx-auto space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 font-medium">Processando faturas</span>
                      <span className="text-blue-600 font-mono">
                        {fileProgress.filter((p) => p.status === 'done' || p.status === 'error').length}/{fileProgress.length}
                      </span>
                    </div>
                    <Progress
                      value={(fileProgress.filter((p) => p.status === 'done' || p.status === 'error').length / fileProgress.length) * 100}
                      className="h-1 bg-slate-200 [&>div]:bg-gradient-to-r [&>div]:from-blue-500 [&>div]:to-sky-400 [&>div]:rounded-full"
                    />
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {fileProgress.map((fp, i) => (
                        <div key={i} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-xs ${
                          fp.status === 'processing' ? 'bg-blue-50 border border-blue-200' :
                          fp.status === 'error' ? 'bg-red-50 border border-red-200' :
                          fp.status === 'done' ? 'bg-slate-50' : 'bg-white'
                        }`}>
                          <div className="flex-shrink-0">
                            {fp.status === 'pending' && <div className="h-4 w-4 rounded-full border border-slate-300" />}
                            {fp.status === 'processing' && <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />}
                            {fp.status === 'done' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                            {fp.status === 'error' && <AlertCircle className="h-4 w-4 text-red-500" />}
                          </div>
                          <span className={`flex-1 truncate ${fp.status === 'processing' ? 'text-blue-700' : fp.status === 'error' ? 'text-red-600' : 'text-slate-600'}`}>
                            {fp.fileName}
                          </span>
                          {fp.status === 'done' && fp.result && (
                            <span className="text-emerald-600 font-mono">{fp.result.stats.extractionRate}%</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Staged files queue — waiting for user command to process */}
            {!isProcessing && stagedFiles.length > 0 && (
              <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-blue-600" />
                    <span className="text-xs font-semibold text-slate-800">
                      Faturas carregadas aguardando comando
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[11px] font-semibold">
                      {stagedFiles.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" /> Adicionar mais
                    </button>
                    <button
                      type="button"
                      onClick={clearStagedFiles}
                      className="text-xs text-red-500/80 hover:text-red-600 flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Limpar fila
                    </button>
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {stagedFiles.map((file, idx) => (
                    <div key={`${file.name}-${file.size}-${idx}`} className="flex items-center gap-3 px-5 py-2.5 text-xs hover:bg-slate-50/80 transition-colors">
                      <FileText className="h-4 w-4 text-slate-400 flex-shrink-0" />
                      <span className="flex-1 truncate font-mono text-slate-700">{file.name}</span>
                      <span className="text-slate-400 font-mono text-[11px]">
                        {file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeStagedFile(idx)}
                        title="Remover da fila"
                        className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
                  <span className="text-xs text-slate-500">
                    Pronto para extrair <strong className="text-slate-700">{stagedFiles.length}</strong> fatura{stagedFiles.length !== 1 ? 's' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={processStagedFiles}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-500/20 hover:shadow-blue-500/30 hover:from-blue-700 hover:to-sky-600 transition-all"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Processar Extração ({stagedFiles.length})
                  </button>
                </div>
              </div>
            )}

            {/* Feature pills */}
            <div className="flex flex-wrap justify-center gap-3">
              {[
                { icon: <Zap className="h-3.5 w-3.5" />, label: '40+ Campos', desc: 'UC, consumo, demanda, tributos' },
                { icon: <FileSpreadsheet className="h-3.5 w-3.5" />, label: 'Exportar Excel', desc: 'Com Gerência e LOCINS' },
                { icon: <Sparkles className="h-3.5 w-3.5" />, label: 'Multi-modelo', desc: 'Conv., Azul, Verde, GDI' },
              ].map((f, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white border border-slate-200 shadow-sm">
                  <div className="text-slate-500">{f.icon}</div>
                  <div>
                    <p className="text-xs font-medium text-slate-700">{f.label}</p>
                    <p className="text-[10px] text-slate-400">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Independent Card: UC and Valor a Pagar */}
            <UcValorCard
              fileResults={ucValorResults}
              onChangeFileResults={setUcValorResults}
            />

            {/* Existing results quick bar */}
            {results.length > 0 && (
              <div className="flex items-center justify-between px-5 py-3 rounded-xl bg-white border border-slate-200 shadow-sm">
                <span className="text-xs text-slate-500">{results.length} fatura{results.length !== 1 ? 's' : ''} processada{results.length !== 1 ? 's' : ''}</span>
                <div className="flex gap-3">
                  <button onClick={exportToExcel} className="text-xs text-emerald-600 hover:text-emerald-700 transition-colors flex items-center gap-1 font-medium">
                    <Table2 className="h-3 w-3" /> Excel Completo
                  </button>
                  <button onClick={clearAll} className="text-xs text-red-500/70 hover:text-red-500 transition-colors flex items-center gap-1">
                    <Trash2 className="h-3 w-3" /> Limpar
                  </button>
                  <button onClick={() => setActiveTab('results')} className="text-xs text-blue-600 hover:text-blue-700 transition-colors flex items-center gap-1">
                    Ver resultados <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════ RESULTS TAB ══════════ */}
        {activeTab === 'results' && (
          <div className="space-y-8">
            {results.length === 0 ? (
              <div className="text-center py-20">
                <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <p className="text-sm text-slate-400">Nenhuma fatura processada.</p>
              </div>
            ) : (
              <>
                {/* Export bar — at the TOP */}
                {results.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-5 py-4 rounded-xl bg-white border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <FileSpreadsheet className="h-4 w-4" />
                      <span><strong className="text-slate-700">{results.length}</strong> fatura{results.length !== 1 ? 's' : ''} pronta{results.length !== 1 ? 's' : ''} para exportação</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={exportToExcel}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Exportar Excel
                      </button>
                      <button
                        onClick={exportToExcel}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-gradient-to-r from-emerald-600 to-green-500 text-white shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30 transition-all"
                      >
                        <Table2 className="h-3.5 w-3.5" />
                        Excel Completo
                      </button>
                    </div>
                  </div>
                )}

                {results.map((result, idx) => {
                const d = result.data;
                const rate = result.stats.extractionRate;
                const isGood = rate >= 70;
                const isMid = rate >= 40 && !isGood;

                return (
                  <div key={`${result.fileName}-${idx}`} className="space-y-5">

                    {/* ─── INVOICE HEADER ─── */}
                    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                      {/* Top accent line */}
                      <div className={`h-0.5 w-full ${
                        isGood ? 'bg-gradient-to-r from-blue-500 to-sky-400' :
                        isMid ? 'bg-gradient-to-r from-amber-400 to-yellow-400' :
                        'bg-gradient-to-r from-red-400 to-rose-400'
                      }`} />

                      <div className="p-6">
                        {/* Row 1: file + key info */}
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0">
                            <div className="h-10 w-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center flex-shrink-0">
                              <FileText className="h-5 w-5 text-slate-500" />
                            </div>
                            <div className="min-w-0">
                              <h2 className="text-sm font-semibold text-slate-800 truncate">{result.fileName}</h2>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                                {d.UC && (
                                  <span className="inline-flex items-center gap-1 text-xs text-blue-600">
                                    <MapPin className="h-3 w-3" />
                                    <span className="font-mono">{d.UC}</span>
                                  </span>
                                )}
                                {d.Cidade && <span className="text-xs text-slate-500">{d.Cidade}</span>}
                                {d.MesReferencia && (
                                  <span className="inline-flex items-center gap-1 text-xs text-violet-600">
                                    <Calendar className="h-3 w-3" />{d.MesReferencia}
                                  </span>
                                )}
                                {d.ModalidadeTarifaria && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {d.ModalidadeTarifaria}
                                  </span>
                                )}
                                {d.Subgrupo && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    {d.Subgrupo}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: KPIs */}
                          <div className="flex items-center gap-5 flex-shrink-0">
                            {d.ValorTotal && (
                              <div className="text-right">
                                <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-0.5">Valor Total</p>
                                <p className="text-xl font-bold font-mono bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent">
                                  R$ {d.ValorTotal}
                                </p>
                              </div>
                            )}
                            <div className="text-right">
                              <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-0.5">Extração</p>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 rounded-full bg-slate-200 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      isGood ? 'bg-emerald-500' : isMid ? 'bg-amber-500' : 'bg-red-500'
                                    }`}
                                    style={{ width: `${rate}%` }}
                                  />
                                </div>
                                <span className={`text-sm font-bold font-mono ${
                                  isGood ? 'text-emerald-600' : isMid ? 'text-amber-600' : 'text-red-600'
                                }`}>
                                  {rate}%
                                </span>
                              </div>
                            </div>
                            <button
                              onClick={() => removeResult(idx)}
                              className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Quick stats strip */}
                        <div className="flex flex-wrap gap-4 mt-5 pt-4 border-t border-slate-100">
                          {[
                            { v: d.ConsumoTotal, l: 'Consumo', u: 'kWh', icon: <Zap className="h-3 w-3 text-blue-500" /> },
                            { v: d.ConsumoPonta, l: 'Ponta', u: 'kWh', icon: null },
                            { v: d.ConsumoForaPonta, l: 'FP', u: 'kWh', icon: null },
                            { v: d.Vencimento, l: 'Vencimento', u: '', icon: <Clock className="h-3 w-3 text-violet-500" /> },
                            { v: d.NotaFiscal, l: 'NF', u: '', icon: <Hash className="h-3 w-3 text-slate-400" /> },
                          ].filter(x => x.v).map((s, i) => (
                            <div key={i} className="flex items-center gap-1.5 text-xs">
                              {s.icon}
                              <span className="text-slate-400">{s.l}:</span>
                              <span className="font-mono text-slate-700">{s.v}{s.u && <span className="text-slate-400 ml-0.5">{s.u}</span>}</span>
                            </div>
                          ))}
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <FileText className="h-3 w-3" />{result.stats.pageCount} pág.
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ─── CATEGORY GRID ─── */}
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {FIELD_CATEGORIES.map((cat) => {
                        const cfg = CAT_CFG[cat.category] || FALLBACK_CFG;
                        const extracted = cat.fields.filter((f) => d[f]).length;
                        const total = cat.fields.length;
                        const catRate = Math.round((extracted / total) * 100);
                        const hasData = extracted > 0;

                        return (
                          <div
                            key={cat.category}
                            className={`rounded-xl border p-4 transition-all duration-200 ${
                              hasData
                                ? `bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm`
                                : `bg-slate-50/50 border-slate-100 opacity-40`
                            }`}
                          >
                            {/* Cat header */}
                            <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <span className={cfg.accent}>{cfg.icon}</span>
                                <span className={`text-xs font-semibold ${cfg.accent}`}>{cat.category}</span>
                              </div>
                              <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded-md ${
                                catRate === 100 ? 'bg-emerald-50 text-emerald-600' :
                                catRate > 0 ? 'bg-amber-50 text-amber-600' :
                                'bg-slate-100 text-slate-400'
                              }`}>
                                {extracted}/{total}
                              </span>
                            </div>

                            {/* Fields */}
                            <div className="space-y-1">
                              {cat.fields.map((fk) => {
                                const val = d[fk];
                                const empty = !val;
                                const label = shortenLabel(FIELD_LABELS[fk]);
                                return (
                                  <div
                                    key={fk}
                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs ${
                                      empty ? 'bg-slate-50/50' : 'bg-slate-50'
                                    }`}
                                  >
                                    <span className={`truncate ${empty ? 'text-slate-300' : 'text-slate-600'}`}>
                                      {label}
                                    </span>
                                    {empty ? (
                                      <span className="text-slate-300 flex-shrink-0">—</span>
                                    ) : (
                                      <span className="font-mono text-[11px] font-medium text-slate-800 bg-white px-1.5 py-0.5 rounded border border-slate-200 flex-shrink-0">
                                        {val}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* ─── CAMPOS MANUAIS ─── */}
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-4">
                      <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0" />
                      <span className="text-xs text-amber-700">
                        Campos para preenchimento manual no Excel:
                      </span>
                      <div className="flex gap-2">
                        <span className="text-[10px] font-medium px-2 py-1 rounded-md bg-amber-100 text-amber-800 border border-amber-200">Gerência</span>
                        <span className="text-[10px] font-medium px-2 py-1 rounded-md bg-amber-100 text-amber-800 border border-amber-200">LOCINS</span>
                      </div>
                    </div>

                    {/* Debug raw text */}
                    {debugMode && result.rawText && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <p className="text-xs font-medium text-amber-700 mb-2 flex items-center gap-1.5">
                          <Bug className="h-3 w-3" /> Texto Bruto
                        </p>
                        <pre className="text-[10px] leading-tight text-slate-600 bg-slate-800 rounded-lg p-3 overflow-auto max-h-72 font-mono whitespace-pre-wrap break-all border border-slate-700">
                          {result.rawText}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })
            }
              </>
            )}
          </div>
        )}
      </main>

      {/* ══════════ FOOTER ══════════ */}
      <footer className="border-t border-slate-200 mt-auto">
        <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] text-slate-400">ENERGISA Extractor</span>
          <span className="text-[10px] text-slate-400">Colunas em amarelo no Excel devem ser preenchidas manualmente</span>
        </div>
      </footer>
    </div>
  );
}
