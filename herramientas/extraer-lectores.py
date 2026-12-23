#!/usr/bin/env python3
"""Copia de Mi Renta (index.html) los LECTORES de documentos a js/lectores.js, sin tocarlos:
nóminas en PDF, certificado de retenciones, extractos de bancos (PDF, Excel, CSV),
extractos de patrimonio y la hoja FIFO de ventas.
Uso: python3 herramientas/extraer-lectores.py RUTA/MiRenta/index.html js/lectores.js
Así Mi Gestoría lee los documentos exactamente igual que Mi Renta (fase 3)."""
import re, sys
src, dst = sys.argv[1], sys.argv[2]
L = open(src, encoding="utf-8").read().split("\n")

def idx(inicio, desde=0):
    return next(k for k in range(desde, len(L)) if L[k].startswith(inicio))

def bloque(inicio, fin_regex=None, una_linea=False):
    """Desde la línea que empieza por `inicio` hasta la primera que case con `fin_regex` (incluida)."""
    i = idx(inicio)
    if una_linea: return L[i]
    j = next(k for k in range(i + 1, len(L)) if re.match(fin_regex, L[k]))
    return "\n".join(L[i:j + 1])

def tramo(inicio, antes_de):
    """Desde `inicio` hasta la línea anterior a la que empieza por `antes_de`."""
    i = idx(inicio); j = idx(antes_de, i + 1)
    return "\n".join(L[i:j]).rstrip()

partes = [
    "// --- Lector de nóminas ---",
    bloque("window.NominaParser = (() => {", r"^\}\)\(\);"),
    "// --- Formato y utilidades ---",
    bloque("const fmt = (n, dec=2) => {", r"^};"),
    bloque("const eur =", una_linea=True),
    bloque("const parseEs = s => {", r"^};"),
    bloque("const esc =", una_linea=True),
    bloque("const DEFAULT_LABELS = {", r"^};"),
    bloque("const DEFAULT_SETTINGS =", una_linea=True),
    bloque("const uid =", una_linea=True),
    bloque("function normInm(", r"^}"),
    "// --- PDF y nóminas ---",
    bloque("async function pdfLines(", r"^}"),
    bloque("const rowLines =", una_linea=True),
    bloque("const parseRow =", una_linea=True),
    bloque("function addParsed(", r"^}"),
    bloque("const sortRows =", una_linea=True),
    "// --- Bancos ---",
    tramo("const BANKS =", "function renderBank("),
    tramo("const normC =", "const niceStep ="),
    "// --- Ventas (hoja FIFO) ---",
    tramo("const fechaDMY =", "async function importFifoFile("),
    "// --- Patrimonio ---",
    tramo("const valOf =", "function renderPatDocs("),
    "// --- Certificado de retenciones ---",
    tramo("const RE_CERT =", "// ---------- Comparar con las rebajas"),
    "// --- Reconocer y repartir documentos ---",
    tramo("async function fileHash(", "function showRoute("),
]
cuerpo = "\n\n".join(partes)
# Mi Renta busca elementos de su página para escribir «Leyendo…»; aquí no hay página: se ignoran.
cuerpo = cuerpo.replace("const $ = id => document.getElementById(id);", "const $ = () => ({ textContent:\"\" });")
assert "document." not in cuerpo.replace("document.getElementById", ""), "queda código de la página de Mi Renta"

salida = f"""// =====================================================================
// Lectores de documentos de Mi Gestoría
// COPIADOS SIN CAMBIOS de Mi Renta con herramientas/extraer-lectores.py.
// No editar a mano. Necesitan pdf.js (pdfjsLib) y SheetJS (XLSX) cargados antes.
// =====================================================================
(function (raiz) {{
"use strict";
const window = raiz;   // en el navegador es el mismo objeto; en las pruebas con Node, el global
const P = raiz.MotorIRPF.P;
let state, curYear, store;
// En Mi Renta estas funciones guardaban y repintaban la página; aquí lo hace Mi Gestoría al terminar.
const save = () => {{}}, render = () => {{}}, renderYear = () => {{}}, writeStore = () => {{}};
const GD = {{ addDoc: () => false }};
let pedirClave = async () => null;

{cuerpo}

// Documento con contraseña (la nómina suele tenerla con el DNI): se pide hasta 3 veces
async function tryOpen(name, buf){{
  for (let intento = 0; intento < 3; intento++){{
    const pw = await pedirClave(name, intento > 0);
    if (!pw) return false;
    try {{ addParsed(name, await pdfLines(buf.slice(0), pw)); return true; }}
    catch (e) {{ if (!(e && e.name === "PasswordException")) return false; }}
  }}
  return false;
}}

const vacio = () => ({{ rows:[], settings:{{ ...DEFAULT_SETTINGS }}, labels:JSON.parse(JSON.stringify(DEFAULT_LABELS)), bank:{{ rows:[], files:[], all:[], alias:{{}} }} }});
const copia = x => JSON.parse(JSON.stringify(x));
function cargar(d){{
  d = d || {{}};
  state = {{ rows:d.rows || [], settings:{{ ...DEFAULT_SETTINGS, ...(d.settings || {{}}) }}, labels:{{ ...copia(DEFAULT_LABELS), ...(d.labels || {{}}) }},
            bank:{{ rows:d.bank?.rows || [], files:d.bank?.files || [], all:d.bank?.all || [], alias:d.bank?.alias || {{}} }} }};
  normInm();
}}
const foto = () => copia({{ rows:state.rows.filter(r => !r.example), settings:state.settings, labels:state.labels,
  bank:{{ rows:state.bank.rows.filter(r => !r.example), files:state.bank.files, all:state.bank.all || [], alias:state.bank.alias || {{}} }} }});

// Sube documentos a un ejercicio. `anios` son los datos por año de la declaración ({{ "2026": datos, … }});
// se devuelve una copia nueva (con lo que haya ido a otros años, como un certificado de otro ejercicio).
async function subir(archivos, anios, ejercicio, opciones = {{}}){{
  pedirClave = opciones.pedirClave || (async () => null);
  const nuevos = copia(anios || {{}});
  curYear = +ejercicio;
  store = {{ saved:{{}}, drafts:Object.fromEntries(Object.entries(nuevos).map(([y, d]) => [y, {{ data:d }}])) }};
  cargar(nuevos[curYear]);
  const out = await routeFiles(archivos);
  nuevos[curYear] = foto();
  for (const [y, e] of Object.entries(store.drafts)) if (+y !== curYear) nuevos[y] = e.data;
  return {{ anios:nuevos, out }};
}}

// Cambia un ejercicio con una función que recibe el estado de Mi Renta (para editar a mano)
function editar(datos, ejercicio, cambio){{
  curYear = +ejercicio; cargar(copia(datos || vacio())); cambio(state, {{ uid, sortRows, parseEs, P, DEFAULT_SETTINGS }}); sortRows();
  return foto();
}}

const Lectores = {{ subir, editar, vacio, parseEs, NominaParser: raiz.NominaParser }};
raiz.MGLectores = Lectores;
if (typeof module !== "undefined" && module.exports) module.exports = Lectores;
}})(typeof globalThis !== "undefined" ? globalThis : this);
"""
open(dst, "w", encoding="utf-8").write(salida)
print("lectores:", len(salida.splitlines()), "líneas")
