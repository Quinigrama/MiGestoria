#!/usr/bin/env python3
"""Copia el cálculo del IRPF de Mi Renta (index.html) a js/motor-irpf.js, sin tocarlo.
Uso: python3 herramientas/extraer-motor.py RUTA/MiRenta/index.html js/motor-irpf.js
Así Mi Gestoría calcula exactamente igual que Mi Renta mientras se pasa todo (fase 2)."""
import re, sys
src, dst = sys.argv[1], sys.argv[2]
L = open(src, encoding="utf-8").read().split("\n")
def bloque(inicio, fin_regex=None, una_linea=False):
    i = next(k for k, l in enumerate(L) if l.startswith(inicio))
    if una_linea: return L[i]
    j = next(k for k in range(i + 1, len(L)) if re.match(fin_regex, L[k]))
    return "\n".join(L[i:j + 1])
partes = [
    bloque("const P = {", r"^};"),
    bloque("const escala =", una_linea=True),
    bloque("const reduccionTrabajo =", una_linea=True),
    bloque("const DEFAULT_SETTINGS =", una_linea=True),
    bloque("const uid =", una_linea=True),
    bloque("const EFI = {", r'^\s+"60":'),
    bloque("function calcEfi(", r"^}"),
    bloque("function bankTotals(", r"^}"),
    bloque("const certsOf =", una_linea=True),
    bloque("function normInm(", r"^}"),
    bloque("function compute(", r"^}"),
]
cuerpo = "\n\n".join(partes)
salida = f"""// =====================================================================
// Motor del IRPF de Mi Gestoría (Madrid)
// COPIADO SIN CAMBIOS de Mi Renta con herramientas/extraer-motor.py.
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {{
"use strict";
let state = {{ rows:[], settings:{{}}, bank:{{ rows:[], files:[], all:[], alias:{{}} }} }};
let curYear = 2026;

{cuerpo}

// Calcula un ejercicio a partir de sus datos (los mismos que guardaba Mi Renta para ese año)
function calcular(datos, ejercicio, over = {{}}){{
  const d = JSON.parse(JSON.stringify(datos || {{}}));
  state = {{ rows: d.rows || [], settings: {{ ...DEFAULT_SETTINGS, ...(d.settings || {{}}) }},
            bank: {{ rows: d.bank?.rows || [], files: d.bank?.files || [], all: d.bank?.all || [], alias: d.bank?.alias || {{}} }} }};
  normInm(); curYear = +ejercicio;
  return compute(over);
}}
const Motor = {{ calcular, P, escala }};
raiz.MotorIRPF = Motor;
if (typeof module !== "undefined" && module.exports) module.exports = Motor;
}})(typeof globalThis !== "undefined" ? globalThis : this);
"""
open(dst, "w", encoding="utf-8").write(salida)
print("motor:", len(salida.splitlines()), "líneas")
