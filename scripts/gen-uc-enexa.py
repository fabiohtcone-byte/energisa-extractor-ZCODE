#!/usr/bin/env python3
"""Gera src/lib/uc-enexa.ts a partir da planilha ENEXA (upload/UCs Novas e Antigas - ELEKTRO.xlsx).

A planilha tem os pares em Plan1, colunas B (UC - Nova) e C (UC - Antiga), a partir da linha 3.
O módulo TS exporta mapas bidirecionais e funções de consulta com normalização de dígitos.
"""
import openpyxl

SRC = '/home/z/my-project/upload/UCs Novas e Antigas - ELEKTRO.xlsx'
OUT = '/home/z/my-project/src/lib/uc-enexa.ts'

wb = openpyxl.load_workbook(SRC, data_only=True)
ws = wb['Plan1']
pairs = []
for row in ws.iter_rows(min_row=3, values_only=True):
    nova, antiga = row[1], row[2]
    if nova is not None and antiga is not None:
        pairs.append((str(int(nova)), str(int(antiga))))

assert len(pairs) == 72, f'esperado 72 pares, obtido {len(pairs)}'
assert len(set(p[0] for p in pairs)) == 72, 'UCs novas duplicadas'
assert len(set(p[1] for p in pairs)) == 72, 'UCs antigas duplicadas'

lines = []
lines.append('// Relation ENEXA between UCs (ELEKTRO): UC Nova <-> UC Antiga')
lines.append('// Source: "UCs Novas e Antigas - ELEKTRO.xlsx" (72 pairs), provided by the user')
lines.append('// Fields are digit-normalized at lookup time (dots/dashes/leading zeros ignored)')
lines.append('')
lines.append('const UC_NOVA_PARA_ANTIGA: Record<string, string> = {')
for nova, antiga in pairs:
    lines.append(f"  '{nova}': '{antiga}',")
lines.append('};')
lines.append('')
lines.append('const UC_ANTIGA_PARA_NOVA: Record<string, string> = {')
for nova, antiga in pairs:
    lines.append(f"  '{antiga}': '{nova}',")
lines.append('};')
lines.append('')
lines.append('function normalizaUC(uc: string): string {')
lines.append('  const digits = String(uc || \'\').replace(/\\D/g, \'\');')
lines.append('  // strip leading zeros so 0913618 and 913618 resolve the same')
lines.append('  return digits.replace(/^0+/, \'\') || digits;')
lines.append('}')
lines.append('')
lines.append('const NOVA_IDX: Record<string, string> = {};')
lines.append('for (const k of Object.keys(UC_NOVA_PARA_ANTIGA)) NOVA_IDX[normalizaUC(k)] = k;')
lines.append('const ANTIGA_IDX: Record<string, string> = {};')
lines.append('for (const k of Object.keys(UC_ANTIGA_PARA_NOVA)) ANTIGA_IDX[normalizaUC(k)] = k;')
lines.append('')
lines.append('/** Given a UC (new or old), returns the corresponding OLD UC (ENEXA relation). Empty if not found. */')
lines.append('export function getUCAntigaEnexa(uc: string): string {')
lines.append('  const n = normalizaUC(uc);')
lines.append('  if (!n) return \'\';')
lines.append('  const orig = NOVA_IDX[n];')
lines.append('  return orig ? UC_NOVA_PARA_ANTIGA[orig] : \'\';')
lines.append('}')
lines.append('')
lines.append('/** Given a UC (new or old), returns the corresponding NEW UC (ENEXA relation). Empty if not found. */')
lines.append('export function getUCNovaEnexa(uc: string): string {')
lines.append('  const n = normalizaUC(uc);')
lines.append('  if (!n) return \'\';')
lines.append('  const orig = ANTIGA_IDX[n];')
lines.append('  return orig ? UC_ANTIGA_PARA_NOVA[orig] : \'\';')
lines.append('}')
lines.append('')

content = '\n'.join(lines) + '\n'
with open(OUT, 'w') as f:
    f.write(content)
print(f'OK: {OUT} ({len(pairs)} pares)')
