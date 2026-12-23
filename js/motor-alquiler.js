// =====================================================================
// Cuentas de los alquileres de Mi Gestoría
// COPIADAS de Mi Alquiler con herramientas/extraer-alquiler.py (con el ARREGLO de la vivienda habitual).
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {
"use strict";
let db = null;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;

const toDate = s => { if (!s) return null; const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); };

function addYears(s, n){
  const d = toDate(s); if (!d) return null;
  const t = new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
  if (t.getMonth() !== d.getMonth()) t.setDate(0); // 29 de febrero
  return iso(t);
}

const label = (list, v) => (list.find(x => x[0] === v) || [, v || ""])[1];

const PR80_DESDE = "2026-12-02";

const limiteRef = c => { const m = c && iById(c.inmueble); return m?.indice?.max > 0 ? m.indice : null; };

const bajoLimite = c => { const l = limiteRef(c); return l && c.renta > 0 ? c.renta <= l.max : c.bajoIndice !== false; };

const pr80Desde = c => c && c.pr80 !== false && bajoLimite(c) && c.regimen !== "antiguo" && c.inicio ? addYears(c.inicio, 5) : null;

const pr80Aplica = c => { const p = pr80Desde(c); return p && p >= PR80_DESDE ? p : null; };

function normalize(d){
  d.titulares ||= []; d.inmuebles ||= []; d.contratos ||= []; d.declaracion ||= { tipo:"conjunta", miembros:d.titulares.map(t => t.id) };
  for (const m of d.inmuebles){ m.tit ||= []; m.adq ||= {}; m.cat ||= {}; }
  for (const c of d.contratos){ c.inquilinos ||= []; c.historial ||= []; c.fianza ||= {}; c.docs ||= []; c.cartas ||= []; c.prorrogas ||= []; }
  d.movs ||= []; d.arrastres ||= {}; d.reglas ||= []; d.reglasBanco ||= []; d.archivo ||= []; d.bienes ||= [];
  for (const m of d.inmuebles){ m.accesorios ||= []; m.docs ||= []; if (!m.amort && /ya no se amortiza/i.test(m.notas || "")) m.amort = { completo:true }; }
  for (const x of d.movs) x.docs ||= [];
  return d;
}

const tById = id => db.titulares.find(t => t.id === id);

const iById = id => db.inmuebles.find(m => m.id === id);

const ctsOf = m => db.contratos.filter(c => c.inmueble === m.id);

function finContrato(c){
  if (c.fin) return c.fin;
  // 5 años desde el 1/11/2021 terminan el 31/10/2026
  if (c.inicio && +c.duracion > 0){ const f = toDate(addYears(c.inicio, +c.duracion)); return iso(new Date(f.getFullYear(), f.getMonth(), f.getDate() - 1)); }
  return null;
}

function amortUno(o){
  const coste = (+o.adq?.precio || 0) + (+o.adq?.gastos || 0);
  const tot = +o.cat?.total || 0, con = +o.cat?.constr || 0;
  if (!con) return null;
  const base = Math.max(tot > 0 ? coste * con / tot : 0, con);
  return { base, anual: base * 0.03, pctConstr: tot > 0 ? con / tot : null, porCoste: tot > 0 && coste * con / tot > con };
}

function amortInm(m){
  const partes = [m, ...(m.accesorios || [])].map(amortUno).filter(Boolean);
  if (!partes.length) return null;
  const p0 = amortUno(m) || partes[0];
  return { ...p0, base:partes.reduce((a, x) => a + x.base, 0), anual:partes.reduce((a, x) => a + x.anual, 0), partes:partes.length };
}

const CATS_G = [
  ["comunidad", "Comunidad de propietarios", "Gastos de comunidad", true],
  ["ibi", "IBI", "Tributos, recargos y tasas", true],
  ["tasas", "Basuras y otras tasas", "Tributos, recargos y tasas", true],
  ["seguro", "Seguro del hogar o de impago", "Primas de contratos de seguro", true],
  ["intereses", "Intereses de la hipoteca", "Intereses y gastos de financiación (con límite)", true],
  ["reparacion", "Reparación y conservación", "Reparación y conservación (con límite)", false],
  ["suministros", "Luz, agua, gas… (los paga el propietario)", "Servicios y suministros", false],
  ["servicios", "Administración, gestoría, portería", "Servicios personales", false],
  ["juridico", "Abogado, procurador, desahucio", "Defensa jurídica", false],
  ["formalizacion", "Agencia, formalización del contrato", "Formalización del arrendamiento", false],
  ["dudoso", "Rentas impagadas (saldo de dudoso cobro)", "Saldos de dudoso cobro", false],
  ["otros", "Otros gastos deducibles", "Otros gastos fiscalmente deducibles", false],
  ["mueble", "Mueble o electrodoméstico (se amortiza)", "No es gasto del año: se amortiza al 10 % (fase 2)", false],
  ["mejora", "Mejora u obra (se amortiza)", "No es gasto del año: se amortiza al 3 % (fase 2)", false],
  ["noded", "No deducible", "No cuenta para la Renta", false]
];
const CATS_I = [["renta", "Renta mensual"], ["repercutido", "Gastos repercutidos al inquilino (IBI, comunidad…)"], ["otro_ing", "Otros ingresos del alquiler"]];
const NO_GASTO = new Set(["mueble", "mejora", "noded"]);
const LIMITADOS = new Set(["intereses", "reparacion"]);
const catG = k => CATS_G.find(x => x[0] === k) || ["otros", k, "Otros", false];
const catLabel = (tipo, k) => tipo === "ingreso" ? label(CATS_I, k) : catG(k)[1];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
let curYear = (() => { try { return +localStorage.getItem("miAlquiler:year") || new Date().getFullYear(); } catch(e){ return new Date().getFullYear(); } })();
let curInm = "todos";
const setYear = y => { curYear = y; try { localStorage.setItem("miAlquiler:year", y); } catch(e){} };
const movsOf = (y, inm) => db.movs.filter(x => x.fecha && +x.fecha.slice(0, 4) === y && (inm === "todos" || x.inm === inm));

// Renta de un contrato en una fecha, según el historial de subidas
function rentaEn(c, d){
  const h = [...c.historial].sort((a, b) => a.desde.localeCompare(b.desde));
  let r = h.length ? (h[0].antes || c.renta) : c.renta;
  for (const x of h) if (x.desde <= d) r = x.renta;
  return r || 0;
}
// Días de un año en que el inmueble estuvo alquilado (unión de los periodos de sus contratos)
function diasAlquilado(m, y){
  const a = new Date(y, 0, 1), z = new Date(y, 11, 31), tot = Math.round((z - a) / 86400000) + 1;
  const tramos = []; let supuesto = false;
  for (const c of ctsOf(m)){
    let ini = c.inicio ? toDate(c.inicio) : null;
    if (!ini){ if (c.estado !== "vigente") continue; ini = a; supuesto = true; }
    // Un contrato vigente sigue (en prórroga) aunque haya pasado su fecha de fin; uno finalizado acaba en su fecha de fin
    const ff = c.estado === "vigente" ? null : (c.fin || finContrato(c));
    const fin = ff ? toDate(ff) : z;
    const s = ini > a ? ini : a, e = fin < z ? fin : z;
    if (e >= s) tramos.push([s, e]);
  }
  tramos.sort((p, q) => p[0] - q[0]);
  let dias = 0, cur = null; const unidos = [];
  for (const t of tramos){
    if (!cur){ cur = [...t]; continue; }
    if (t[0] <= new Date(cur[1].getTime() + 86400000)){ if (t[1] > cur[1]) cur[1] = t[1]; }
    else { unidos.push(cur); dias += Math.round((cur[1] - cur[0]) / 86400000) + 1; cur = [...t]; }
  }
  if (cur){ unidos.push(cur); dias += Math.round((cur[1] - cur[0]) / 86400000) + 1; }
  return { dias, tot, supuesto, tramos:unidos };
}
// Reducción del año: media de los porcentajes de cada contrato (y de su prórroga tácita al 80 %) ponderada por días
function redAnio(m, y){
  if (m.tipo !== "vivienda") return { pct:0, mixto:false, red:"0" };
  const a = new Date(y, 0, 1), z = new Date(y, 11, 31); let d = 0, w = 0; const vistos = new Set();
  for (const c of ctsOf(m)){
    let ini = c.inicio ? toDate(c.inicio) : (c.estado === "vigente" ? a : null); if (!ini) continue;
    const ff = c.estado === "vigente" ? null : (c.fin || finContrato(c)), fin = ff ? toDate(ff) : z;
    const s0 = ini > a ? ini : a, e0 = fin < z ? fin : z; if (e0 < s0) continue;
    const p = c.habitual ? pr80Aplica(c) : null, corte = p ? toDate(p) : null;
    const base = c.habitual ? parseFloat(c.red) || 0 : 0;
    const tramo = (s1, e1, r) => { if (e1 < s1) return; const n = Math.round((e1 - s1) / DAY) + 1; d += n; w += n * r; vistos.add(r); };
    if (corte && corte <= e0){ tramo(s0, new Date(Math.min(e0, corte.getTime() - DAY)), base); tramo(corte > s0 ? corte : s0, e0, Math.max(base, 0.8)); }
    else tramo(s0, e0, base);
  }
  const pct = d ? Math.round(w / d * 10000) / 10000 : 0;
  const ct = ctsOf(m).find(c => c.estado === "vigente") || ctsOf(m)[0];
  const mixto = vistos.size > 1;
  return { pct, mixto, red: mixto ? String(pct) : (ct && ct.habitual ? (pct >= 0.8 && (parseFloat(ct.red) || 0) < 0.8 ? "0.8" : ct.red) : "0") };
}
// Cuentas de un inmueble en un año: lo que irá a la declaración (antes de amortizaciones)
function cuentas(m, y){
  const ms = movsOf(y, m.id), { dias, tot, supuesto } = diasAlquilado(m, y);
  const prop = tot ? dias / tot : 0;
  const ingresos = ms.filter(x => x.tipo === "ingreso").reduce((a, x) => a + (+x.importe || 0), 0);
  const grupos = new Map(); let limit = 0, aparte = 0, prorrateado = 0;
  for (const x of ms.filter(x => x.tipo === "gasto" && m.situacion !== "habitual")){   // ARREGLO: vivienda habitual sin gastos
    const [k, , g, anual] = catG(x.cat); const imp = +x.importe || 0;
    if (NO_GASTO.has(k)){ aparte += imp; continue; }
    const ded = anual && x.prorratear !== false ? imp * prop : imp;
    if (anual && x.prorratear !== false) prorrateado += imp - ded;
    if (LIMITADOS.has(k)) limit += ded;
    else grupos.set(g, (grupos.get(g) || 0) + ded);
  }
  const pendAnt = +(db.arrastres?.[m.id]?.[y] || 0);
  const limTot = limit + pendAnt, limDed = Math.min(limTot, Math.max(0, ingresos)), exceso = limTot - limDed;
  const otros = [...grupos.values()].reduce((a, v) => a + v, 0);
  const neto = ingresos - limDed - otros;
  const amI = amortInmAnio(m, y).v, amM = amortMuebles(m, y);
  const netoAm = neto - amI - amM;
  const rA = redAnio(m, y), redPct = rA.pct;
  const reduccion = netoAm > 0 ? Math.round(netoAm * redPct * 100) / 100 : 0;
  const vacio = Math.max(0, tot - dias);
  const imputacion = m.situacion !== "habitual" && vacio && +m.cat.total ? Math.round(m.cat.total * (m.cat.revisado !== false ? 0.011 : 0.02) * vacio / tot * 100) / 100 : 0;
  return { ingresos, grupos, limit, pendAnt, limDed, exceso, otros, neto, amI, amM, netoAm, redPct, redKey:rA.red, redMixto:rA.mixto, reduccion, netoRed:netoAm - reduccion, imputacion, vacio, aparte, prorrateado, dias, tot, supuesto, n:ms.length };
}

const TIPOS_BIEN = [["mueble","Mueble o electrodoméstico (10 %)"],["mejora","Mejora u obra en el inmueble (3 %)"],["instalacion","Instalación: caldera, aire, ascensor… (10 %)"],["otro","Otro"]];
const COEF_DEF = { mueble:10, mejora:3, instalacion:10, otro:10 };
const DAY = 86400000;
const diasAnio = y => Math.round((new Date(y, 11, 31) - new Date(y, 0, 1)) / DAY) + 1;
// Días de un periodo [a, b] (fechas ISO, b incluida) que caen en los tramos alquilados del año
function diasAlquiladoEntre(m, y, a, b){
  const { tramos } = diasAlquilado(m, y);
  const s0 = a ? toDate(a) : new Date(y, 0, 1), e0 = b ? toDate(b) : new Date(y, 11, 31);
  let n = 0;
  for (const [s, e] of tramos){ const ss = s > s0 ? s : s0, ee = e < e0 ? e : e0; if (ee >= ss) n += Math.round((ee - ss) / DAY) + 1; }
  return n;
}
const altaYear = b => +String(b.alta || "").slice(0, 4) || null;
const bajaYear = b => b.baja?.fecha ? +b.baja.fecha.slice(0, 4) : null;
// Amortización de un bien en un año. Si está en el historial (lo que se declaró), manda el historial.
// Los años anteriores a usar la app de un bien importado se calculan como en tu hoja: el % entero cada año.
function amortBien(b, y, memo = {}){
  if (y in memo) return memo[y];
  const ay = altaYear(b), m = iById(b.inm);
  let v = 0;
  if (!ay || y < ay || !m || !(+b.importe > 0)) v = 0;
  else if (b.hist && b.hist[y] != null) v = +b.hist[y];
  else {
    const by = bajaYear(b);
    if (by != null && y > by) v = 0;
    else {
      const anual = (+b.importe) * (+b.coef || COEF_DEF[b.tipo] || 10) / 100;
      const primeroApp = b.importado ? Math.min(...Object.keys(b.hist || {}).map(Number).concat([new Date().getFullYear()])) : -Infinity;
      if (b.importado && y < primeroApp) v = (by != null && y === by) ? 0 : anual;
      else {
        const finUso = b.baja?.fecha ? iso(new Date(toDate(b.baja.fecha).getTime() - DAY)) : null;
        v = anual * diasAlquiladoEntre(m, y, b.alta, finUso) / diasAnio(y);
      }
      const acum = acumBien(b, y, memo);
      v = Math.max(0, Math.min(v, (+b.importe) - acum));
    }
  }
  return memo[y] = Math.round(v * 100) / 100;
}
function acumBien(b, y, memo = {}){ let s = 0; const ay = altaYear(b); if (!ay) return 0; for (let k = ay; k < y; k++) s += amortBien(b, k, memo); return s; }
function estadoBien(b, y){
  const memo = {}, acum = acumBien(b, y, memo), este = amortBien(b, y, memo), pend = Math.max(0, (+b.importe || 0) - acum - este);
  const by = bajaYear(b);
  const est = by != null && y >= by ? "baja" : pend < 0.01 && acum + este > 0 ? (este > 0 ? "ultimo" : "amortizado") : "activo";
  return { acum, este, pend, est, pendBaja: b.baja ? Math.max(0, (+b.importe || 0) - acumBien(b, by + 1, {})) : 0 };
}
// Inmueble: calculado (3 % de la base) o la cifra fija de tu hoja; prorrateado por días alquilado
function amortInmAnio(m, y){
  const a = m.amort || {};
  if (a.completo) return { v:0, anual:0, fuente:"Ya amortizado" };
  if (a.hist && a.hist[y] != null) return { v:+a.hist[y], anual:+a.hist[y], fuente:"Lo declarado ese año" };
  const anual = a.modo === "manual" ? +a.anual || 0 : amortInm(m)?.anual || 0;
  if (!anual) return { v:0, anual:0, fuente:"Faltan datos" };
  const { dias, tot } = diasAlquilado(m, y);
  return { v:Math.round(anual * dias / tot * 100) / 100, anual, fuente:a.modo === "manual" ? "Cifra fija" : "3 % calculado", dias, tot };
}
const bienesOf = inm => (db.bienes || []).filter(b => b.inm === inm);
function amortMuebles(m, y){ return Math.round(bienesOf(m.id).reduce((s, b) => s + amortBien(b, y), 0) * 100) / 100; }

function declaraciones(){
  const d = db.declaracion;
  if (d.tipo === "conjunta"){ const ms = d.miembros.filter(tById); return [{ id:"conjunta", nombre:"Declaración conjunta" + (ms.length ? " · " + ms.map(t => tById(t).nombre).join(" y ") : ""), miembros:ms }]; }
  return db.titulares.map(t => ({ id:t.id, nombre:`Declaración de ${t.nombre}`, miembros:[t.id] }));
}
const pctEn = (m, miembros) => m.tit.filter(x => miembros.includes(x.t)).reduce((a, x) => a + (+x.pct || 0), 0);
const contratosAnio = (m, y) => ctsOf(m).filter(c => { const a = `${y}-01-01`, z = `${y}-12-31`; const f = c.estado === "vigente" ? null : (c.fin || finContrato(c)); return (!c.inicio || c.inicio <= z) && (!f || f >= a); });
function fiscal(y){
  return declaraciones().map(dc => {
    const inms = db.inmuebles.map(m => ({ m, pct:pctEn(m, dc.miembros) })).filter(x => x.pct > 0).map(({ m, pct }) => {
      const r = cuentas(m, y), p = pct / 100, cts = contratosAnio(m, y);
      return { m, pct, p, r, cts, nifs:[...new Set(cts.flatMap(c => c.inquilinos.map(q => q.nif).filter(Boolean)))] };
    });
    const sum = k => inms.reduce((a, x) => a + (x.r[k] || 0) * x.p, 0);
    return { ...dc, inms, netoRed:sum("netoRed"), imputacion:sum("imputacion"), ingresos:sum("ingresos") };
  });
}
// Lo que se manda a Mi Renta (las dos apps están en la misma web, así que lo lee directamente)
function paraMiRenta(soloAnio){
  const years = {}, y0 = new Date().getFullYear();
  const ys = new Set(db.movs.map(x => +x.fecha?.slice(0, 4)).filter(Boolean)); ys.add(y0); ys.add(y0 - 1);
  for (const y of soloAnio ? [soloAnio] : ys){
    years[y] = { declaraciones:fiscal(y).map(dc => ({ id:dc.id, nombre:dc.nombre, inmuebles:dc.inms.map(x => {
      const ct = x.cts.find(c => c.estado === "vigente") || x.cts[0];
      return { id:x.m.id, nombre:x.m.alias, rc:x.m.rc || "", ing:x.r.ingresos, intRep:x.r.limDed, gastos:x.r.otros, amort:Math.round((x.r.amI + x.r.amM) * 100) / 100, amortInm:x.r.amI, amortMue:x.r.amM,
        pct:x.pct, red:x.r.redKey, redPct:x.r.redPct, valor:[x.m, ...(x.m.accesorios || [])].reduce((a, o) => a + Math.max(+o.cat?.total || 0, +o.cat?.ref || 0, +o.adq?.precio || 0), 0) || null, imputacion:x.r.imputacion, exceso:x.r.exceso, dias:x.r.dias };
    }) })) };
  }
  return { app:"miAlquiler-miRenta", v:1, at:new Date().toISOString(), tipo:db.declaracion.tipo, years };
}

// Ejecuta un cálculo con los datos de un usuario de Mi Alquiler (las funciones leen «db»)
function con(datos, fn){ const antes = db; db = normalize(JSON.parse(JSON.stringify(datos))); try { return fn(); } finally { db = antes; } }
// Cuentas de un piso en un año
function cuentasPiso(datos, pisoId, anio){ return con(datos, () => { const m = iById(pisoId); return m ? cuentas(m, +anio) : null; }); }
// Lo que pasa a la declaración: los inmuebles de cada declaración (conjunta o de cada titular) en un año
function paraDeclaracion(datos, anio){ return con(datos, () => paraMiRenta(+anio).years[+anio]); }
// Años con movimientos
function anios(datos){ return con(datos, () => [...new Set(db.movs.map(x => +x.fecha?.slice(0, 4)).filter(Boolean))].sort()); }

const MotorAlquiler = { cuentasPiso, paraDeclaracion, anios, normalize:d => normalize(JSON.parse(JSON.stringify(d))) };
raiz.MotorAlquiler = MotorAlquiler;
if (typeof module !== "undefined" && module.exports) module.exports = MotorAlquiler;
})(typeof globalThis !== "undefined" ? globalThis : this);
