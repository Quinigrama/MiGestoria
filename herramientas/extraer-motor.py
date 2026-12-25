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

# AÑADIDO de Mi Gestoría (fase 5d): reducción por tributación conjunta (art. 84.2.3º Ley IRPF, 3.400 €):
# primero a la base imponible general y, lo que sobre, a la del ahorro. Solo si settings.conjunta.
# En una individual no cambia nada (la reducción es 0).
viejo = "  const BLG = Math.max(0, trabNeto + alqNetoRed + alqImp);\n  const BA = Math.max(0,rcm) + Math.max(0,gp);\n"
assert cuerpo.count(viejo) == 1, "no encuentro las bases en compute()"
cuerpo = cuerpo.replace(viejo, """  const BIG = Math.max(0, trabNeto + alqNetoRed + alqImp);      // base imponible general
  const BIA = Math.max(0,rcm) + Math.max(0,gp);                   // base imponible del ahorro
  // AÑADIDO (Mi Gestoría): reducción por tributación conjunta, primero a la general y el resto a la del ahorro
  const redConj = s.conjunta ? Math.min(s.redConjunta ?? 3400, BIG + BIA) : 0;
  const redConjG = Math.min(redConj, BIG), redConjA = redConj - redConjG;
  const BLG = BIG - redConjG, BA = BIA - redConjA;
""")
viejo2 = "RN, red, trabNeto, BLG, BA, otrasRentas,"
assert cuerpo.count(viejo2) == 1
cuerpo = cuerpo.replace(viejo2, "RN, red, trabNeto, BIG, BIA, redConj, redConjG, redConjA, BLG, BA, otrasRentas,")
salida = f"""// =====================================================================
// Motor del IRPF de Mi Gestoría (Madrid)
// COPIADO de Mi Renta con herramientas/extraer-motor.py (con un AÑADIDO: la reducción por tributación conjunta).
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
