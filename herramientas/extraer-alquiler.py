#!/usr/bin/env python3
"""Copia de Mi Alquiler (index.html) las CUENTAS de los alquileres a js/motor-alquiler.js:
días alquilado, gastos con límite, amortizaciones, reducción por vivienda, imputación por días vacío
y el reparto por titulares (lo que Mi Alquiler mandaba a Mi Renta).
Uso: python3 herramientas/extraer-alquiler.py RUTA/MiAlquiler/index.html js/motor-alquiler.js

Se copia sin tocar, con UN arreglo a propósito (fase 4), marcado como ARREGLO:
  la vivienda habitual del propietario no tiene gastos deducibles (antes restaba IBI, comunidad…)."""
import re, sys
src, dst = sys.argv[1], sys.argv[2]
L = open(src, encoding="utf-8").read().split("\n")

def idx(inicio, desde=0):
    return next(k for k in range(desde, len(L)) if L[k].startswith(inicio))
def bloque(inicio, fin_regex=None, una_linea=False):
    i = idx(inicio)
    if una_linea: return L[i]
    j = next(k for k in range(i + 1, len(L)) if re.match(fin_regex, L[k]))
    return "\n".join(L[i:j + 1])
def tramo(inicio, antes_de):
    i = idx(inicio); j = idx(antes_de, i + 1)
    return "\n".join(L[i:j]).rstrip()

partes = [
    # Utilidades de formato, fechas y comprobaciones (NIF, referencia catastral)
    bloque("const esc =", una_linea=True),
    bloque("const fmt = (n, d = 2) => {", r"^};"),
    bloque("const eur =", una_linea=True),
    bloque("function parseEs(", r"^}"),
    bloque("const todayIso =", una_linea=True),
    bloque("const fdate =", una_linea=True),
    bloque("const fdateLong =", una_linea=True),
    bloque("const daysTo =", una_linea=True),
    bloque("const plural =", una_linea=True),
    bloque("function nifOk(", r"^}"),
    bloque("function rcOk(", r"^}"),
    # Listas: situaciones, tipos, régimen, índices, reducciones
    tramo("const SITUACIONES =", "// Prórroga tácita (art. 10.1 LAU)"),
    bloque("const uid =", una_linea=True),
    bloque("const iso =", una_linea=True),
    bloque("const toDate =", una_linea=True),
    bloque("function addYears(", r"^}"),
    bloque("const label =", una_linea=True),
    bloque("const PR80_DESDE =", una_linea=True),
    bloque("const limiteRef =", una_linea=True),
    bloque("const bajoLimite =", una_linea=True),
    bloque("const pr80Desde =", una_linea=True),
    bloque("const pr80Aplica =", una_linea=True),
    bloque("function normalize(", r"^}"),
    bloque("function preaviso(", r"^}"),
    bloque("const redCt =", una_linea=True),
    bloque("const FIANZA_ORG =", una_linea=True),
    bloque("const tById =", una_linea=True),
    bloque("const cById =", una_linea=True),
    bloque("const vigente =", una_linea=True),
    bloque("function actualizaciones(", r"^}"),
    bloque("function rentaActual(", r"^}", una_linea=True),
    bloque("function avisos(", r"^}"),
    bloque("const iById =", una_linea=True),
    bloque("const ctsOf =", una_linea=True),
    bloque("function finContrato(", r"^}"),
    bloque("function amortUno(", r"^}"),
    bloque("function amortInm(", r"^}"),
    tramo("const CATS_G = [", "// ====================================================================="),
    bloque("function seguros(", r"^}"),
    bloque("function duplicado(", r"^}"),
    tramo("const TIPOS_BIEN =", "function renderAmort("),
    # Bandeja: leer extractos del banco y facturas, y proponer piso y categoría (fase 5b)
    bloque("async function sha(", una_linea=True),
    tramo("async function pdfLines(", "let bandeja = [], bandejaMsg"),
    bloque("function dupFind(", r"^}"),
    bloque("function propuesta(", r"^}"),
    bloque("function ibiCuota(", r"^}"),
    bloque("function recheckDup(", r"^}"),
    bloque("function conciliar(", r"^}"),
    bloque("function aprender(", r"^}"),
    tramo("function declaraciones(", "function paraMiRentaTodos("),
]
cuerpo = "\n\n".join(partes)

# ARREGLO (fase 4): en la vivienda habitual del propietario no hay rendimiento del capital inmobiliario,
# así que sus gastos (IBI, comunidad, seguro…) no se deducen. Mi Alquiler los restaba y salía un neto negativo.
viejo = 'for (const x of ms.filter(x => x.tipo === "gasto")){'
assert cuerpo.count(viejo) == 1, "no encuentro el bucle de gastos de cuentas()"
cuerpo = cuerpo.replace(viejo, 'for (const x of ms.filter(x => x.tipo === "gasto" && m.situacion !== "habitual")){   // ARREGLO: vivienda habitual sin gastos')
# Adaptación (no cambia cifras): poder pedir un solo año, aunque no tenga movimientos (p. ej. la imputación de un piso vacío)
v2 = "  for (const y of ys){\n    years[y] = { declaraciones:fiscal(y)"
assert cuerpo.count(v2) == 1, "no encuentro el bucle de años de paraMiRenta()"
cuerpo = cuerpo.replace("function paraMiRenta(){", "function paraMiRenta(soloAnio){").replace(v2, "  for (const y of soloAnio ? [soloAnio] : ys){\n    years[y] = { declaraciones:fiscal(y)")
# Fuera una limpieza de reglas del banco de Mi Alquiler que lleva una dirección dentro (aquí no se usan esas reglas)
cuerpo = re.sub(r'd\.reglasBanco = \(d\.reglasBanco \|\| \[\]\)\.filter\([^;]*\);', "d.reglasBanco ||= [];", cuerpo)
cuerpo = cuerpo.replace(" // (esa regla cogía también los recibos de comunidad)", "")
assert "document." not in cuerpo, "queda código de la página de Mi Alquiler"

salida = f"""// =====================================================================
// Cuentas de los alquileres de Mi Gestoría
// COPIADAS de Mi Alquiler con herramientas/extraer-alquiler.py (con el ARREGLO de la vivienda habitual).
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {{
"use strict";
@@CABECERA@@

{cuerpo}

// Ejecuta un cálculo con los datos de un usuario de Mi Alquiler (las funciones leen «db»)
function con(datos, fn){{ const antes = db; db = normalize(JSON.parse(JSON.stringify(datos))); try {{ return fn(); }} finally {{ db = antes; }} }}
// Cuentas de un piso en un año
function cuentasPiso(datos, pisoId, anio){{ return con(datos, () => {{ const m = iById(pisoId); return m ? cuentas(m, +anio) : null; }}); }}
// Lo que pasa a la declaración: los inmuebles de cada declaración (conjunta o de cada titular) en un año
function paraDeclaracion(datos, anio){{ return con(datos, () => paraMiRenta(+anio).years[+anio]); }}
// Años con movimientos
function anios(datos){{ return con(datos, () => [...new Set(db.movs.map(x => +x.fecha?.slice(0, 4)).filter(Boolean))].sort()); }}

@@BANDEJA@@
// Para la interfaz: listas y funciones de Mi Alquiler, siempre llamadas dentro de con(datos, F => …)
const F = {{ avisos, vigente, ctsOf, finContrato, actualizaciones, preaviso, amortInm, amortMuebles, bienesOf, estadoBien, duplicado, cuentas, seguros,
  catG, catLabel, nifOk, rcOk, fmt, eur, parseEs, fdate, fdateLong, daysTo, todayIso, uid, label, redOptsHtml, limiteRef, pr80Desde, pr80Aplica, bajoLimite,
  SITUACIONES, TIPOS_INM, ADQ, REGIMEN, REGIMEN_CT, INDICES, RED_OPTS, CATS_G, CATS_I, TIPOS_BIEN, COEF_DEF, FIANZA_ORG, iById, tById, cById }};
function conF(datos, fn){{ return con(datos, () => fn(F)); }}
function vacio(nombres){{
  const tit = (nombres && nombres.length ? nombres : ["Titular"]).map(n => ({{ id:"t-" + uid(), nombre:n, nif:"", rel:"" }}));
  return normalize({{ app:"miAlquiler", v:1, seed:false, updated:0, movs:[], arrastres:{{}}, reglas:[], reglasBanco:[], archivo:[], bienes:[], titulares:tit,
    declaracion:{{ tipo:tit.length > 1 ? "conjunta" : "individual", miembros:tit.map(t => t.id) }}, inmuebles:[], contratos:[] }});
}}
const MotorAlquiler = {{ cuentasPiso, paraDeclaracion, anios, conF, vacio, F, leerDocumentos, guardarPropuestas, revisarRepetido, normalize:d => normalize(JSON.parse(JSON.stringify(d))) }};
raiz.MotorAlquiler = MotorAlquiler;
if (typeof module !== "undefined" && module.exports) module.exports = MotorAlquiler;
}})(typeof globalThis !== "undefined" ? globalThis : this);
"""
import os
pie = open(os.path.join(os.path.dirname(__file__), "motor-alquiler-bandeja.js"), encoding="utf-8").read().split("\n", 1)[1]
salida = salida.replace("@@CABECERA@@", 'let db = null, bandeja = [];\nconst pid = () => "p-" + uid();\nconst needPdf = async () => {}, needXlsx = async () => {};   // en Mi Gestoría pdf.js y SheetJS ya están cargados').replace("@@BANDEJA@@", pie)
open(dst, "w", encoding="utf-8").write(salida)
print("motor de alquileres:", len(salida.splitlines()), "líneas")
