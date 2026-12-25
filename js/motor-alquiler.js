// =====================================================================
// Cuentas de los alquileres de Mi Gestoría
// COPIADAS de Mi Alquiler con herramientas/extraer-alquiler.py (con el ARREGLO de la vivienda habitual).
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {
"use strict";
let db = null, bandeja = [];
const pid = () => "p-" + uid();
const needPdf = async () => {}, needXlsx = async () => {};   // en Mi Gestoría pdf.js y SheetJS ya están cargados

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const fmt = (n, d = 2) => {
  if (n == null || isNaN(n)) return "";
  const neg = n < 0, [ent, dec] = Math.abs(Number(n)).toFixed(d).split(".");
  return (neg && Number(ent + "." + (dec || 0)) !== 0 ? "-" : "") + ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (d ? "," + dec : "");
};

const eur = n => fmt(n || 0) + " €";

function parseEs(s){
  if (s == null) return null;
  s = String(s).replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const v = parseFloat(s);
  return isNaN(v) ? null : v;
}

const todayIso = () => { const d = new Date(); return iso(d); };

const fdate = s => { const d = toDate(s); return d ? d.toLocaleDateString("es-ES", { day:"2-digit", month:"2-digit", year:"numeric" }) : ""; };

const fdateLong = s => { const d = toDate(s); return d ? d.toLocaleDateString("es-ES", { day:"numeric", month:"long", year:"numeric" }) : ""; };

const daysTo = s => Math.round((toDate(s) - toDate(todayIso())) / 86400000);

const plural = (n, a, b) => n === 1 ? a : b;

function nifOk(v){
  v = String(v||"").toUpperCase().replace(/[\s.-]/g, "");
  if (!v) return null;
  const L = "TRWAGMYFPDXBNJZSQVHLCKE";
  let m = v.match(/^(\d{8})([A-Z])$/);
  if (m) return L[+m[1] % 23] === m[2];
  m = v.match(/^([XYZ])(\d{7})([A-Z])$/);
  if (m) return L[+(("XYZ".indexOf(m[1])) + m[2]) % 23] === m[3];
  return null;
}

function rcOk(rc){
  rc = String(rc||"").toUpperCase().replace(/\s/g, "");
  if (!rc) return null;
  if (!/^[0-9A-ZÑ]{18}[A-Z]{2}$/.test(rc)) return false;
  const P = [13,15,12,5,4,17,9,21,3,7,1], L = "MQWERTYUIOPASDFGHJKLBZX";
  const val = c => /\d/.test(c) ? +c : ("ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".indexOf(c) + 1);
  const dc = s => { let t = 0; for (let i = 0; i < 11; i++) t += P[i] * val(s[i]); return L[t % 23]; };
  return dc(rc.slice(0,7) + rc.slice(14,18)) + dc(rc.slice(7,14) + rc.slice(14,18)) === rc.slice(18);
}

const SITUACIONES = [["arrendado","Arrendado"],["disposicion","A disposición (vacío)"],["habitual","Vivienda habitual"],["otro","Otro uso"]];
const TIPOS_INM = [["vivienda","Vivienda"],["local","Local"],["garaje","Garaje / trastero"],["otro","Otro"]];
const ADQ = [["compra","Compra"],["herencia","Herencia"],["donacion","Donación"],["otro","Otra"]];
const REGIMEN = [["ganancial","Gananciales"],["privativo","Privativo"],["proindiviso","Proindiviso"]];
const REGIMEN_CT = [["antiguo","Anterior al 9/05/1985 (renta antigua)"],["lau94","LAU de 1994 (1995–feb. 2019)"],["lau19","Desde el 6/03/2019"],["ley23","Desde el 26/05/2023 (Ley de vivienda)"]];
const INDICES = [["IPC","IPC (INE)"],["IRAV","IRAV (INE)"],["fijo","% fijo pactado"],["ninguno","Sin actualización"]];
// Reducción del rendimiento neto por alquiler de vivienda (art. 23.2 LIRPF). Desde el 1/12/2026, RDL 29/2026.
const RED_GRUPOS = [
  ["Contratos firmados hasta el 30/11/2026", [["0.6","60 %: contrato firmado antes del 26/05/2023"],["0.5","50 %: contrato desde el 26/05/2023 (caso general)"],["0.7","70 %: zona tensionada, primer alquiler a joven de 18 a 35 años"],["0.6r","60 %: obras de rehabilitación en los 2 años anteriores"],["0.9","90 %: zona tensionada, bajada de renta de más del 5 %"]]],
  ["Contratos firmados desde el 1/12/2026 (si no eres gran tenedor)", [
    ["1n","100 %: renta más de un 5 % más baja, al renovar con el mismo inquilino tras los 5 años (o con otro, por debajo del límite)"],
    ["0.85n","85 %: renta más de un 5 % más baja, inquilino de 18 a 35 años"],
    ["0.7n","70 %: renta más de un 5 % más baja (resto de casos)"],
    ["0.5n","50 %: renta igual o más baja que la anterior (hasta un 5 %)"],
    ["0.4n","40 %: renta que sube hasta un 5 %"],["0.3n","30 %: sube entre el 5 % y el 10 %"],["0.25n","25 %: sube entre el 10 % y el 15 %"],["0.2n","20 %: sube entre el 15 % y el 20 %"],["0.15n","15 %: sube más del 20 %"],
    ["1p","100 %: primer alquiler de la vivienda, renta por debajo del límite de referencia"],["0.5p","50 %: primer alquiler, renta en o por encima del límite"],
    ["0.7s","70 %: alquiler social (inquilino Administración o entidad sin ánimo de lucro)"],["0.6rn","60 %: obras de rehabilitación en los 2 años anteriores"]]],
  ["Sin reducción", [["0","0 %: no es vivienda habitual del inquilino"]]]
];
const RED_OPTS = RED_GRUPOS.flatMap(g => g[1]);
const redOptsHtml = v => RED_GRUPOS.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([k, t]) => `<option value="${esc(k)}"${String(v ?? "") === k ? " selected" : ""}>${esc(t)}</option>`).join("")}</optgroup>`).join("");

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

function preaviso(c){
  if (!c || c.estado !== "vigente" || c.regimen === "antiguo" || !c.inicio) return null;
  const dur = Math.max(1, +c.duracion || 5), hoy = todayIso();
  for (const k of [0, 3]){
    const fin = iso(new Date(toDate(addYears(c.inicio, dur + k)).getTime() - DAY));
    if (fin < hoy) continue;
    const f = toDate(fin), lim = new Date(f.getFullYear(), f.getMonth() - 4, f.getDate());
    if (lim.getDate() !== f.getDate()) lim.setDate(0);
    return { fin, limite:iso(lim), k, tipo: k === 0 ? `los ${dur} años obligatorios` : `los 3 años de prórroga tácita`,
      sigue: k === 0 ? iso(new Date(toDate(addYears(c.inicio, dur + 3)).getTime() - DAY)) : null };
  }
  return null;
}

const redCt = (c, d) => { const base = parseFloat(c.red) || 0, p = pr80Aplica(c); return p && d >= p ? Math.max(base, 0.8) : base; };

const FIANZA_ORG = ["Agencia de Vivienda Social (Comunidad de Madrid)","AVRA (Junta de Andalucía)","Otro organismo"];

const tById = id => db.titulares.find(t => t.id === id);

const cById = id => db.contratos.find(c => c.id === id);

const vigente = m => ctsOf(m).find(c => c.estado === "vigente");

function actualizaciones(c){
  if (c.estado !== "vigente" || c.indice === "ninguno") return null;
  const ref = c.actRef || c.inicio; if (!ref) return null;
  const r = toDate(ref), hoy = toDate(todayIso());
  const at = y => { const t = new Date(y, r.getMonth(), r.getDate()); if (t.getMonth() !== r.getMonth()) t.setDate(0); return t; };
  let next = at(hoy.getFullYear()); if (next <= hoy) next = at(hoy.getFullYear() + 1);
  let last = at(next.getFullYear() - 1);
  const inicio = toDate(c.inicio);
  if (inicio && last <= inicio) last = null;               // aún no ha cumplido el primer año
  if (inicio && next <= inicio) next = at(inicio.getFullYear() + 1);
  const hecha = last && c.ultAct && toDate(c.ultAct) >= new Date(last.getFullYear(), last.getMonth(), last.getDate() - 45);
  return { next:iso(next), last:last ? iso(last) : null, pendiente: !!last && !hecha };
}

function rentaActual(c){ return c.renta || 0; }

function avisos(){
  const out = [];
  const add = (nivel, ic, titulo, texto, go) => out.push({ nivel, ic, titulo, texto, go });
  for (const m of db.inmuebles){
    const v = vigente(m);
    if (m.situacion === "arrendado" && !v) add("media", "🏚️", `${m.alias}: sin contrato vigente`, "Está marcado como arrendado pero no tiene ningún contrato en vigor.", { tab:"contratos" });
    if (!m.rc) add("info", "🧾", `${m.alias}: falta la referencia catastral`, "La pide la declaración. Está en el recibo del IBI.", { inm:m.id });
    else if (rcOk(m.rc) === false) add("media", "🧾", `${m.alias}: revisa la referencia catastral`, "Las dos letras de control no cuadran con el resto. Puede haber un carácter mal copiado.", { inm:m.id });
    const sum = m.tit.reduce((a, x) => a + (+x.pct || 0), 0);
    if (Math.abs(sum - 100) > 0.01) add("media", "👫", `${m.alias}: la titularidad suma ${fmt(sum, 0)} %`, "Los porcentajes de los titulares tienen que sumar 100 %.", { inm:m.id });
  }
  for (const c of db.contratos){
    if (c.estado !== "vigente") continue;
    const m = iById(c.inmueble), name = m ? m.alias : "Contrato";
    const fin = finContrato(c);
    if (fin){
      const d = daysTo(fin);
      if (d < 0) add("alta", "📅", `${name}: el contrato venció el ${fdate(fin)}`, "Si sigue en prórroga, apunta la nueva fecha de fin o marca el contrato como finalizado.", { ct:c.id });
      else if (d <= 150) add(d <= 60 ? "alta" : "media", "📅", `${name}: el contrato vence el ${fdate(fin)}`, `Quedan ${d} ${plural(d,"día","días")}. Revisa si se prorroga o se renueva y los plazos de preaviso del contrato.`, { ct:c.id });
    }
    const p80 = c.habitual && m?.tipo === "vivienda" ? pr80Aplica(c) : null;
    if (p80){ const d = daysTo(p80);
      if (d > 0 && d <= 400) add("media", "💡", `${name}: el ${fdate(p80)} cumple 5 años. No firméis un contrato nuevo`, `Si nadie avisa, sigue solo en prórroga tácita y la reducción de la Renta sube del ${fmt((parseFloat(c.red) || 0) * 100, 0)} % al 80 % (RDL 29/2026). Un contrato nuevo con la misma renta bajaría al 50 %, y subiendo la renta, al 40 % o menos.`, { ct:c.id }); }
    const pv = preaviso(c);
    if (pv){ const d = daysTo(pv.limite);
      if (d >= 0 && d <= 120) add(d <= 30 ? "alta" : "media", "📮", `${name}: si queréis recuperar el piso, avisad antes del ${fdate(pv.limite)}`,
        `El ${fdate(pv.fin)} acaban ${pv.tipo}. Para que no se prorrogue, el arrendador tiene que avisar al inquilino con al menos 4 meses de antelación (art. 10 LAU), por un medio que deje constancia, como un burofax. ${pv.k === 0 ? `Si no avisáis, el contrato sigue obligatoriamente hasta el ${fdate(pv.sigue)} (3 años más; el inquilino sí puede irse antes avisando con un mes)${p80 && pv.fin >= p80 ? "" : p80 ? ", con el 80 % de reducción" : ""}.` : "Si no avisáis, ya no quedan prórrogas de la ley: si el inquilino sigue y nadie dice nada, el alquiler continúa mes a mes y se puede terminar avisando."}${pv.fin < "2029-01-01" ? " Ojo: aunque aviséis, como este plazo acaba antes del 31/12/2028, el inquilino puede pedir una prórroga extraordinaria de hasta 2 años (RDL 29/2026), salvo excepciones como necesitar el piso para vosotros o un familiar de primer grado comunicado a tiempo." : ""} Si queréis que sigan, no hay que hacer nada.`, { ct:c.id }); }
    if (c.habitual && m?.tipo === "vivienda" && c.regimen !== "antiguo"){
      const lim = limiteRef(c);
      if (lim && c.renta > lim.max) add("alta", "📊", `${name}: renta por encima del índice de referencia`, `Cobráis ${eur(c.renta)} y el máximo del certificado es ${eur(lim.max)}. Así no hay 80 % en la prórroga tácita ni 100 % en un contrato nuevo.`, { ct:c.id });
      else if (!lim && pr80Aplica(c) && daysTo(pr80Aplica(c)) <= 400) add("info", "📊", `${name}: falta el certificado del índice de referencia`, "Para aplicar el 80 % de la prórroga tácita la renta tiene que estar por debajo del límite. Descarga el certificado en el Ministerio de Vivienda y súbelo a la Bandeja.", { inm:m.id });
    }
    const a = actualizaciones(c);
    if (!a && c.indice !== "ninguno" && !c.inicio && !c.actRef) add("info", "📈", `${name}: ¿cuándo toca la subida?`, "Pon la fecha de inicio del contrato o la de referencia de la subida para avisarte cada año.", { ct:c.id });
    if (a){
      const idx = label(INDICES, c.indice);
      if (a.pendiente) add("alta", "📈", `${name}: actualización pendiente desde el ${fdate(a.last)}`, `Toca aplicar la subida (${idx}). Calcúlala en la web del INE y regístrala en el contrato.`, { ct:c.id, ine:true });
      else { const d = daysTo(a.next); if (d <= 45) add("media", "📈", `${name}: subida (${idx}) el ${fdate(a.next)}`, `Quedan ${d} ${plural(d,"día","días")}. Avisa al inquilino con la nueva renta.`, { ct:c.id, ine:true }); }
    }
    if (c.indice === "IPC" && c.firma && c.firma >= "2023-05-26")
      add("info", "ℹ️", `${name}: contrato posterior al 26/05/2023`, "Para estos contratos la subida anual suele estar limitada por el IRAV en lugar del IPC. Compruébalo en la calculadora del INE.", { ct:c.id, ine:true });
    if (c.regimen !== "antiguo" && c.fianza && !c.fianza.fecha) add("info", "🔐", `${name}: fianza sin depósito anotado`, "Apunta dónde y cuándo se depositó la fianza y el número de resguardo.", { ct:c.id });
    const malos = c.inquilinos.filter(p => p.nif && nifOk(p.nif) === false).length;
    const sinNif = c.inquilinos.filter(p => !p.nif).length;
    if (malos) add("media", "🪪", `${name}: NIF de inquilino incorrecto`, "La letra no cuadra con el número. La declaración pide el NIF de cada arrendatario.", { ct:c.id });
    else if (sinNif) add("info", "🪪", `${name}: ${sinNif === 1 ? "falta el NIF de un inquilino" : `faltan ${sinNif} NIF de inquilinos`}`, "La declaración pide el NIF de cada arrendatario.", { ct:c.id });
  }
  { const y = new Date().getFullYear();
    for (const m of db.inmuebles){ const a = amortMuebles(m, y), b = amortMuebles(m, y + 1); if (a - b >= 100) add("media", "📉", `${m.alias}: en ${y + 1} la amortización de muebles baja ${eur(a - b)}`, `Este año terminan de amortizarse algunos muebles. Pasará de ${eur(a)} a ${eur(b)}: el alquiler tributará un poco más.`, { tab:"amort" }); } }
  for (const s of seguros()){
    const d = daysTo(s.renueva);
    if (d >= 0 && d <= 60) add("media", "🛡️", `${iById(s.inm)?.alias || "Seguro"}: el seguro renueva el ${fdate(s.renueva)}`,
      `La última prima fue de ${eur(s.importe)}${s.antes ? ` (${s.pct >= 0 ? "+" : ""}${fmt(s.pct, 1)} % frente a la anterior, ${eur(s.antes)})` : ""}. Buen momento para pedir otros presupuestos.`, { tab:"comparar" });
  }
  const rank = { alta:0, media:1, info:2 };
  return out.sort((a, b) => rank[a.nivel] - rank[b.nivel]);
}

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

function seguros(){
  const pol = new Map();
  for (const x of db.movs.filter(x => x.tipo === "gasto" && x.cat === "seguro")){
    const per = String(x.concepto).match(/del\s*(\d{2})(\d{2})(\d{4})\s*al\s*(\d{2})(\d{2})(\d{4})/i);
    const num = (String(x.concepto).match(/p[oó]liza:?\s*([0-9A-Z]{5,})/i) || [])[1] || norm(x.concepto).split(" ").slice(0, 3).join(" ");
    const k = x.inm + "|" + num;
    (pol.get(k) || pol.set(k, []).get(k)).push({ x, renueva:per ? `${per[6]}-${per[5]}-${per[4]}` : addYears(x.fecha, 1) });
  }
  const out = [];
  for (const l of pol.values()){
    l.sort((a, b) => a.x.fecha.localeCompare(b.x.fecha));
    const u = l.at(-1), p = l.at(-2);
    out.push({ inm:u.x.inm, concepto:u.x.concepto, fecha:u.x.fecha, importe:+u.x.importe, renueva:u.renueva, antes:p ? +p.x.importe : null, pct:p && +p.x.importe ? (u.x.importe / p.x.importe - 1) * 100 : null });
  }
  return out.sort((a, b) => a.renueva.localeCompare(b.renueva));
}

function duplicado(x){
  const d0 = toDate(x.fecha);
  return db.movs.find(o => o.id !== x.id && o.inm === x.inm && o.tipo === x.tipo && Math.abs((+o.importe || 0) - (+x.importe || 0)) < 0.005 && o.fecha && Math.abs(toDate(o.fecha) - d0) <= 5 * 86400000);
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

async function sha(blob){ try { const b = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()); return [...new Uint8Array(b)].slice(0,16).map(x => x.toString(16).padStart(2,"0")).join(""); } catch(e){ return ""; } }

async function pdfLines(buf, password){
  const pdf = await pdfjsLib.getDocument({ data:buf.slice(0), password }).promise;
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++){
    const page = await pdf.getPage(p), tc = await page.getTextContent(), rows = [];
    for (const it of tc.items){
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find(r => Math.abs(r.y - y) < 3);
      if (!r){ r = { y, items:[] }; rows.push(r); }
      r.items.push([Math.round(x * 10) / 10, Math.round((it.width || 0) * 10) / 10, it.str]);
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows){ r.items.sort((a, b) => a[0] - b[0]); out.push(r.items); }
  }
  return out;
}
const parseAny = v => {
  if (typeof v === "number") return v;
  let s = String(v ?? "").replace(/[€\s ]|EUR/gi, ""); if (!s) return NaN;
  const neg = /^-|-$|^\(.*\)$/.test(s); s = s.replace(/[()+\-]/g, "");
  const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
  if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (c > -1) s = s.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s); return isNaN(n) ? NaN : (neg ? -n : n);
};
const RE_DATE = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)|(\d{4})-(\d{2})-(\d{2})/;
const MES3 = { ene:1, jan:1, feb:2, mar:3, abr:4, apr:4, may:5, jun:6, jul:7, ago:8, aug:8, sep:9, set:9, oct:10, nov:11, dic:12, dec:12 };
const RE_DATE_TXT = /(?<![\d.,])(\d{1,2})\.?\s*(?:de\s+)?(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:tiembre)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\.?(?![a-z])(?:,?\s*(?:de\s+)?(20\d{2}))?/i;
// Fecha a ISO (aaaa-mm-dd)
function getDateIso(t, defY){
  const s = String(t ?? ""), m = s.match(RE_DATE);
  if (m){
    if (m[4]) return `${m[4]}-${m[5]}-${m[6]}`;
    let y = m[3]; if (y.length === 2) y = "20" + y;
    const d = +m[1], mo = +m[2]; if (d < 1 || d > 31 || mo < 1 || mo > 12) return "";
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const n = s.match(RE_DATE_TXT);
  if (n && +n[1] >= 1 && +n[1] <= 31){ const mo = MES3[n[2].slice(0, 3).toLowerCase()]; return `${n[3] || defY || curYear}-${String(mo).padStart(2, "0")}-${n[1].padStart(2, "0")}`; }
  return "";
}
const RE_AMT = /(?<![\d.,])-?\d{1,3}(?:[.\s]\d{3})*,\d{1,2}(?![\d.,])|(?<![\d.,])-?\d+[.,]\d{1,2}(?![\d.,])/g;
const cleanConcept = t => String(t).replace(RE_AMT, "").replace(new RegExp(RE_DATE.source, "g"), "").replace(new RegExp(RE_DATE_TXT.source, "gi"), "").replace(/\s{2,}/g, " ").trim().slice(0, 120);
const fileYear = txt => { const c = {}; for (const m of String(txt).matchAll(/\b(20\d{2})\b/g)) c[m[1]] = (c[m[1]] || 0) + 1; const b = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return b ? +b[0] : curYear; };
function lineAmounts(items){
  const out = [];
  items.forEach((it, i) => {
    const s = String(it[2]), next = String(items[i + 1]?.[2] || "");
    for (const m of s.matchAll(RE_AMT)){
      const after = s.slice(m.index + m[0].length);
      if (/^\s*%/.test(after) || (!after.trim() && /^\s*%/.test(next))) continue;
      const n = parseAny(m[0]); if (!isNaN(n)) out.push({ n, c:it[0] + it[1] / 2, r:it[0] + it[1] });
    }
  });
  return out;
}
const dist = (a, col) => col ? Math.min(Math.abs(a.c - col.c), Math.abs(a.r - col.r)) : Infinity;
function headerCols(items, text){
  const low = text.toLowerCase();
  if (!/saldo|balance/.test(low) || !/importe|cantidad|abono|haber|cargo|debe|entrada|salida/.test(low) || text.match(RE_AMT)) return null;
  const pos = re => { const it = items.find(i => re.test(String(i[2]).toLowerCase())); return it ? { c:it[0] + it[1] / 2, r:it[0] + it[1] } : null; };
  return { imp:pos(/importe|cantidad/), abono:pos(/abono|haber|entrada/), cargo:pos(/cargo|debe|salida/), saldo:pos(/saldo|balance/) };
}
function pickAmount(am, cols){
  const money = cols ? [["imp", cols.imp], ["abono", cols.abono], ["cargo", cols.cargo]].filter(x => x[1]) : [];
  if (!money.length) return am.length >= 2 ? { n:am[am.length - 2].n, saldo:am[am.length - 1].n, dudoso:false } : { n:am[0].n, saldo:null, dudoso:false };
  const dm = a => Math.min(...money.map(([, c]) => dist(a, c)));
  const ds = a => cols.saldo ? dist(a, cols.saldo) : Infinity;
  const cand = am.filter(a => dm(a) <= ds(a));
  const best = (cand.length ? cand : am).reduce((b, a) => dm(a) < dm(b) ? a : b);
  let n = best.n;
  const which = money.reduce((b, x) => dist(best, x[1]) < dist(best, b[1]) ? x : b)[0];
  if (which === "cargo" && cols.abono && n > 0) n = -n;
  return { n, dudoso:!cand.length };
}
function movsFromItems(rawLines, defY){
  let cols = null, last = null; const out = [];
  const SKIP = /saldo (inicial|final|anterior|a fecha|al )|^\s*total|resumen|p[aá]gina \d|page \d/i;
  for (const items of rawLines){
    const text = items.map(i => i[2]).join("  ");
    const h = headerCols(items, text); if (h){ cols = h; last = null; continue; }
    const am = lineAmounts(items);
    const fecha = getDateIso(items.slice(0, 2).map(i => i[2]).join(" "), defY);
    if (!fecha){
      if (!/[a-záéíóúñ]{3,}/i.test(text)) continue;
      if (last && !am.length && text.length < 70 && last.concepto.length < 90 && !/p[aá]gina|page|iban|bic|saldo|fecha/i.test(text)) last.concepto = (last.concepto + " " + cleanConcept(text)).trim();
      else last = null;
      continue;
    }
    if (!am.length || SKIP.test(text)){ last = null; continue; }
    const p = pickAmount(am, cols);
    if (p.dudoso){ last = null; continue; }
    last = { fecha, concepto:cleanConcept(text) || "Movimiento", importe:p.n };
    out.push(last);
  }
  return out;
}
function tableCols(tab){
  const low = r => r.map(c => String(c).toLowerCase().trim());
  let hi = tab.findIndex(r => { const t = low(r); return t.some(c => /fecha|date/.test(c)) && t.some(c => /importe|amount|cantidad|abono|cargo|haber|debe|entrada|salida/.test(c)) && r.filter(c => String(c).trim()).length >= 3; });
  if (hi < 0) return null;
  const h = low(tab[hi]);
  const ci = (re, ex = []) => h.findIndex((c, i) => re.test(c) && !ex.includes(i));
  const cF = ci(/fecha|date/), cSaldo = ci(/saldo|balance/);
  const cAmt = ci(/importe|amount|cantidad|^valor$/, [cSaldo]);
  const cAbono = ci(/abono|haber|entrada|ingreso|credit/, [cSaldo]), cCargo = ci(/cargo|debe|salida|gasto|debit/, [cSaldo]);
  let cTxt = ci(/concepto|descrip|detalle/, [cF]); if (cTxt < 0) cTxt = ci(/movimiento|operaci|tipo/, [cF, cAmt]);
  if (cAmt < 0 && cAbono < 0 && cCargo < 0) return null;
  const extra = h.map((c, i) => i).filter(i => /observ|m[aá]s datos|referencia|beneficiario|ordenante|remitente/.test(h[i]) && i !== cTxt);
  // Lista de recibos domiciliados («Últimos recibos» de La Caixa): los importes vienen en positivo, pero son cargos
  const cEmisor = h.findIndex(c => /^emisor/.test(c));
  const recibos = cSaldo < 0 && cAbono < 0 && cCargo < 0 && (cEmisor >= 0 || /recibos/i.test(tab.slice(Math.max(0, hi - 5), hi).flat().join(" ")));
  if (cEmisor >= 0 && cEmisor !== cTxt) extra.unshift(cEmisor);
  return { hi, cF, cAmt, cAbono, cCargo, cTxt, extra, recibos };
}
// Cada hoja por su lado. Si varias hojas traen el mismo movimiento (por ejemplo, hojas de resumen copiadas del extracto),
// cuenta una sola vez; dos movimientos iguales dentro de la misma hoja sí se mantienen
function movsFromSheets(sheets, defY){
  const out = [], visto = new Map();
  sheets.forEach((t, hoja) => {
    const ms = movsFromTable(t, defY) || [], aqui = new Map();
    for (const m of ms){
      m.hoja = hoja;
      const k = m.fecha + "|" + m.importe.toFixed(2) + "|" + norm(m.concepto).slice(0, 24);
      const n = (aqui.get(k) || 0) + 1; aqui.set(k, n);
      if (n > (visto.get(k) || 0)){ visto.set(k, n); out.push(m); }
    }
  });
  return out;
}
function movsFromTable(tab, defY){
  const c = tableCols(tab); if (!c) return null;
  const out = [];
  for (const r of tab.slice(c.hi + 1)){
    const fecha = getDateIso(c.cF >= 0 ? r[c.cF] : r.join(" "), defY); if (!fecha) continue;
    let imp;
    if (c.cAmt >= 0) imp = parseAny(r[c.cAmt]);
    else { const a = c.cAbono >= 0 ? parseAny(r[c.cAbono]) : NaN, b = c.cCargo >= 0 ? parseAny(r[c.cCargo]) : NaN; imp = (isNaN(a) && isNaN(b)) ? NaN : (isNaN(a) ? 0 : Math.abs(a)) - (isNaN(b) ? 0 : Math.abs(b)); }
    if (isNaN(imp) || !imp) continue;
    if (c.recibos) imp = -Math.abs(imp);
    const con = [c.cTxt >= 0 ? r[c.cTxt] : cleanConcept(r.join(" ")), ...c.extra.map(i => r[i])].map(x => String(x || "").trim()).filter(Boolean).join(" · ");
    out.push({ fecha, concepto:con.slice(0, 160) || "Movimiento", importe:imp });
  }
  return out;
}
async function readFile(f){
  const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
  const isSheet = /\.(csv|txt|xls|xlsx|ods)$/i.test(f.name);
  if (isPdf){
    await needPdf();
    const items = await pdfLines(await f.arrayBuffer());
    return { kind:"pdf", items, lines:items.map(it => it.map(i => i[2]).join("  ")) };
  }
  if (isSheet){
    await needXlsx();
    let wb;
    if (/\.(csv|txt)$/i.test(f.name)){
      const buf = await f.arrayBuffer(); let txt;
      try { txt = new TextDecoder("utf-8", { fatal:true }).decode(buf); } catch(e){ txt = new TextDecoder("windows-1252").decode(buf); }
      wb = XLSX.read(txt, { type:"string", raw:true });
    } else wb = XLSX.read(await f.arrayBuffer(), { type:"array", cellDates:true, dateNF:"dd/mm/yyyy" });
    const sheets = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header:1, raw:false, defval:"", dateNF:"dd/mm/yyyy" })).filter(t => t.length);
    const table = sheets.flat();
    return { kind:"sheet", table, sheets, lines:table.map(r => r.join("  ")) };
  }
  if (/^image\//.test(f.type)) return { kind:"image", lines:[] };
  throw new Error("formato no admitido (usa PDF, Excel, CSV o una foto)");
}

// --- Reconocimiento: qué es, de qué piso y de qué categoría ---
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const KW = [
  ["ibi", /\bibi\b|\bi b i\b|bienes inmuebles|contribucion urbana|impuesto sobre bienes|gestrisam|recaudacion (municipal|ejecutiva)|agencia tributaria madrid|suma gestion tributaria|ayuntamiento/],
  ["tasas", /basura|residuos|tasa de paso|\bvado\b|tasa recogida/],
  ["comunidad", /comunidad|\bcdad\b|\bcmdad\b|\bccpp\b|cuota comunid|propietarios|administracion de fincas|admon fincas|adm fincas|recibo de fincas|\bcom prop\b|^c ?p [a-z]/],
  ["seguro", /seguro|poliza|mapfre|\baxa\b|allianz|mutua|generali|ocaso|santalucia|santa lucia|\breale\b|linea directa|zurich|\bcaser\b|liberty|catalana occidente|segurcaixa|helvetia|pelayo|\bfiatc\b|plus ultra/],
  ["intereses", /intereses? (del? )?(prestamo|hipoteca)|liquidacion (de )?(prestamo|hipoteca)|cuota (de )?(prestamo|hipoteca)/],
  ["suministros", /iberdrola|endesa|naturgy|holaluz|totalenergies|canal de isabel|\bemasa\b|aguas de|electricidad|gas natural|\bluz\b|suministro/],
  ["juridico", /abogad|procurador|bufete|desahucio/],
  ["formalizacion", /inmobiliaria|honorarios (de )?(alquiler|arrendamiento)/],
  ["servicios", /gestoria|asesoria|administrador/],
  ["reparacion", /reparacion|averia|fontaner|electricista|cerrajer|pintura|reforma|caldera|revision (de )?gas|persiana|albanil|mantenimiento/],
  ["mueble", /media ?markt|el corte ingles|ikea|conforama|electrodomestic|lavadora|frigorifico|lavavajillas|microondas|televisor|calefactor|\bsofa\b|colchon/]
];
const RENTA_KW = /alquiler|\brenta\b|mensualidad|arrendamiento|arrendatari/;
const STOP = new Set(["calle","avenida","avda","plaza","paseo","camino","carretera","piso","puerta","bajo","izquierda","derecha","escalera","numero","madrid","malaga","espana","recibo","transferencia","traspaso","adeudo","cargo","abono","pago","favor","cuenta","fecha","valor"]);
const words = s => norm(s).split(" ").filter(w => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w));
function detectCat(txt, tipo){
  const t = norm(txt);
  if (tipo === "ingreso") return /ibi|comunidad|repercut/.test(t) && !RENTA_KW.test(t) ? "repercutido" : "renta";
  for (const [k, re] of KW) if (re.test(t)) return k;
  return null;
}
const STOP_REGLA = new Set(["inmediata","concepto","del","las","los","por","para","con"]);
function ruleKey(concepto){ return norm(concepto).split(" ").filter(w => w.length >= 3 && !/\d/.test(w) && !STOP.has(w) && !STOP_REGLA.has(w)).slice(0, 4).join(" "); }
// Reglas que escribes tú: si el concepto contiene un texto, va a tal piso y categoría (o no se declara)
function reglaManual(txt, tipo){
  const t = " " + norm(txt) + " ";
  return (db.reglasBanco || []).filter(r => r.texto && (!r.tipo || r.tipo === tipo) && t.includes(" " + norm(r.texto) + " "))
    .sort((a, b) => norm(b.texto).length - norm(a.texto).length)[0] || null;
}
// Regla aprendida para un concepto. Si el mismo concepto va a pisos distintos (dos IBI del mismo ayuntamiento),
// decide el importe más parecido; si no se parece ninguno, no se arriesga
function ruleFor(txt, importe){
  const t = " " + norm(txt) + " ";
  const ok = (db.reglas || []).filter(r => r.key && r.key.split(" ").every(w => t.includes(" " + w + " ")));
  if (!ok.length) return null;
  const top = Math.max(...ok.map(r => r.key.length)), best = ok.filter(r => r.key.length === top);
  if (new Set(best.map(r => r.inm)).size === 1) return best[0];
  const near = best.filter(r => r.importe && importe && Math.abs(r.importe - importe) / r.importe <= 0.15).sort((a, b) => Math.abs(a.importe - importe) - Math.abs(b.importe - importe));
  return near[0] || null;
}
function detectInm(txt){
  const t = norm(txt), tt = " " + t + " ", raw = String(txt).toUpperCase().replace(/\s/g, "");
  const tw = t.split(" ").filter(x => x.length >= 6);
  const has = w => tt.includes(" " + w + " ") || (w.length >= 7 && tw.some(x => x.length < w.length && w.startsWith(x)));
  const scores = db.inmuebles.map(m => {
    let s = 0, why = "";
    const rc = (m.rc || "").toUpperCase();
    if (rc && raw.includes(rc)){ s += 100; why = "referencia catastral"; }
    else if (rc.length >= 14 && raw.includes(rc.slice(0, 14))){ s += 60; why = "referencia catastral"; }
    const dir = words(m.direccion), al = words(m.alias);
    const hitD = dir.filter(has).length, hitA = al.filter(has).length;
    if (hitD){ s += 15 * hitD; why ||= "dirección"; }
    if (hitA){ s += 12 * hitA; why ||= "nombre del piso"; }
    if (m.cp && new RegExp("\\b" + m.cp + "\\b").test(t)){ s += 8; why ||= "código postal"; }
    for (const c of ctsOf(m)) for (const q of c.inquilinos){ const ap = words(q.nombre); const h = ap.filter(w => tt.includes(" " + w + " ")).length; if (h && (h >= Math.min(2, ap.length) || RENTA_KW.test(t))){ s += 25 * h; why ||= "inquilino"; } }
    return { m, s, why };
  }).sort((a, b) => b.s - a.s);
  const [a, b] = scores;
  if (a && a.s >= 12 && (!b || a.s >= b.s * 1.5 + 5)) return { inm:a.m.id, why:a.why };
  return { inm:null, why:"" };
}
// Para un recibo o una factura: importe total, fecha, NIF del emisor y número
function docData(lines, defY){
  const exclNif = new Set([...db.titulares.map(t => t.nif), ...db.contratos.flatMap(c => c.inquilinos.map(q => q.nif))].filter(Boolean));
  const BAD = /valor catastral|base liquidable|base imponible|bonificaci|reducci[oó]n|tipo de gravamen|valor de referencia|\biva\b\s*\d|cuota (integra|íntegra)|superficie|%/i;
  const GOOD = /total|a pagar|importe|l[ií]quido|cuota|deuda|cargo|recibo|pagado/i;
  let best = null, fallback = null;
  for (const l of lines){
    const ams = [...String(l).matchAll(RE_AMT)].map(m => parseAny(m[0])).filter(n => !isNaN(n) && Math.abs(n) > 0);
    if (!ams.length) continue;
    if (BAD.test(l) && !/total/i.test(l)) continue;
    const v = Math.max(...ams.map(Math.abs));
    if (GOOD.test(l)){ const pr = /total (a pagar|factura|recibo|importe)|importe total|total$|a pagar/i.test(l) ? 3 : /total/i.test(l) ? 2 : 1; if (!best || pr > best.pr || (pr === best.pr && v > best.v)) best = { v, pr }; }
    fallback = v;
  }
  const text = lines.join("\n");
  let fecha = "";
  for (const l of lines) if (/fecha (de )?(emisi|factura|expedici|cargo|pago|recibo|adeudo)/i.test(l)){ fecha = getDateIso(l, defY); if (fecha) break; }
  if (!fecha) for (const l of lines){ fecha = getDateIso(l, defY); if (fecha) break; }
  const nifs = [...text.toUpperCase().matchAll(/\b([ABCDEFGHJNPQRSUVW][-\s]?\d{7}[0-9A-J]|\d{8}[A-Z]|[XYZ]\d{7}[A-Z])\b/g)].map(m => m[1].replace(/[-\s]/g, "")).filter(n => !exclNif.has(n));
  const fra = (text.match(/(?:factura|fra\.?|n[º°o]\.?\s*(?:de\s*)?(?:factura|recibo)|n[uú]mero(?: de)? (?:factura|recibo))\s*(?:n[º°o]\.?|num\.?|:)?\s*([A-Z0-9][A-Z0-9\/\-.]{3,})/i) || [])[1] || "";
  const ej = (text.match(/ejercicio\s*(20\d{2})/i) || [])[1];
  return { importe:best ? best.v : fallback, fecha, nif:nifs[0] || "", factura:fra, ejercicio:ej ? +ej : null };
}

// --- Certificado informativo de referencia de precios de alquiler (Ministerio de Vivienda) ---
const esCertIndice = t => /certificado informativo de referencia de precios de alquiler|rango de valores del alquiler de vivienda/i.test(t);
function leerCertIndice(t){
  const rango = t.match(/entre\s+([\d.]+,\d{2})\s+y\s+([\d.]+,\d{2})\s+euros/i);
  const fe = t.match(/fecha de generaci[oó]n\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i);
  const ten = t.match(/residencial tensionado\s*:?\s*(s[ií]|no)\b/i);
  return { rc:(t.toUpperCase().replace(/\s/g, " ").match(RE_RC) || [""])[0], min:rango ? parseAny(rango[1]) : null, max:rango ? parseAny(rango[2]) : null,
    fecha:fe ? getDateIso(fe[1]) : todayIso(), tensionada:ten ? /^s/i.test(ten[1]) : false,
    sup:+((t.match(/superficie construida\s*:?\s*(\d+)/i) || [])[1] || 0) || null, informe:(t.match(/id\.?\s*informe\s*:?\s*([0-9a-f-]{20,})/i) || [])[1] || "" };
}
async function importarCertIndice(t, f, hash){
  const c = leerCertIndice(t);
  if (!c.max) return `${f.name}: es un certificado del índice de referencia, pero no he encontrado el rango de precios.`;
  let m = c.rc && db.inmuebles.find(x => x.rc === c.rc || (x.accesorios || []).some(a => a.rc === c.rc));
  let por = m ? "referencia catastral" : "";
  if (!m){ const di = detectInm(t); m = di.inm ? iById(di.inm) : null; por = di.why; }
  const guardar = async inm => {
    if (!inm.rc && c.rc) inm.rc = c.rc;
    inm.indice = { min:c.min, max:c.max, fecha:c.fecha, tensionada:c.tensionada, sup:c.sup, informe:c.informe };
    const d = { id:"d-" + uid(), name:f.name, type:f.type || "application/pdf", size:f.size, hash, added:todayIso(), kind:"certificado" };
    await IDB.put(d.id, f); (inm.docs ||= []).push(d);
    save();
    const ct = vigente(inm);
    return `${f.name}: índice de referencia de ${inm.alias}, de ${eur(c.min)} a ${eur(c.max)} al mes${c.tensionada ? " (zona tensionada)" : ""}.` + (ct?.renta ? (ct.renta <= c.max ? ` La renta (${eur(ct.renta)}) está por debajo del límite ✅` : ` ⚠️ La renta (${eur(ct.renta)}) está por encima del límite.`) : "");
  };
  if (m) return guardar(m);
  // No sé de qué piso es: lo pregunto
  return new Promise(ok => {
    openDlg("¿De qué inmueble es?", `<p class="note">Certificado del índice de referencia${c.rc ? ` (ref. catastral ${esc(c.rc)})` : ""}: de ${eur(c.min)} a ${eur(c.max)} al mes.</p>
      <label class="field">Inmueble<select id="ci-inm">${db.inmuebles.map(x => `<option value="${x.id}">${esc(x.alias)}</option>`).join("")}</select></label>`, () => { guardar(iById(val("ci-inm"))).then(ok); });
    $("dlg").addEventListener("close", () => setTimeout(() => ok(`${f.name}: certificado del índice de referencia.`), 50), { once:true });
  });
}
// --- Bandeja en curso (en memoria hasta que pulses «Guardar») ---

function dupFind(p, days){
  const d0 = toDate(p.fecha); if (!d0 || !p.importe) return null;
  const near = o => o.inm === p.inm && o.tipo === p.tipo && Math.abs((+o.importe || 0) - p.importe) < 0.005 && o.fecha && Math.abs(toDate(o.fecha) - d0) <= days * 86400000;
  const inDb = db.movs.find(near); if (inDb) return { where:"db", id:inDb.id, x:inDb };
  // Dos movimientos iguales en la misma hoja del mismo extracto son dos movimientos de verdad (dos meses pagados el mismo día)
  const misma = o => o.origen === "extracto" && p.origen === "extracto" && o.file && o.file === p.file && (o.hoja ?? 0) === (p.hoja ?? 0);
  const inB = bandeja.find(o => o.pid !== p.pid && o.accion === "nuevo" && !misma(o) && near(o)); if (inB) return { where:"lote", id:inB.pid, x:inB };
  return null;
}

function propuesta(base){
  const p = { pid:pid(), incluir:true, accion:"nuevo", nif:"", factura:"", ...base };
  const txt = [p.concepto, p.texto || ""].join(" ");
  const man = p.origen === "extracto" ? reglaManual(p.concepto, p.tipo) : null;
  if (man){
    p.inm = man.inm || null; p.cat = man.cat || (p.tipo === "ingreso" ? "renta" : "otros"); p.por = "tu regla «" + man.texto + "»"; p.relevante = true;
    if (man.ignorar){ p.incluir = false; p.ignorada = true; p.por = "tu regla «" + man.texto + "»: no se declara"; }
    return ibiCuota(p);
  }
  const regla = ruleFor(p.concepto, p.importe);
  if (regla){ p.inm = regla.inm; p.cat = regla.cat; p.por = "regla aprendida"; }
  else {
    const di = detectInm(txt); p.inm = di.inm; p.por = di.why;
    p.cat = detectCat(txt, p.tipo);
  }
  if (!p.inm && db.inmuebles.length === 1) p.inm = db.inmuebles[0].id;
  // De un extracto solo marco lo que sé de qué piso es: en una cuenta personal hay muchos recibos de casa que no son de los pisos
  p.relevante = p.origen === "extracto" ? !!(regla || p.inm && (p.cat || p.tipo === "ingreso"))
    : !!(regla || p.cat && (p.tipo === "gasto" || p.inm) || (p.tipo === "ingreso" && (p.inm || RENTA_KW.test(norm(txt)))));
  p.cat ||= p.tipo === "ingreso" ? "renta" : "otros";
  return ibiCuota(p);
}

function ibiCuota(p){
  if (p.origen !== "extracto" || p.cat !== "ibi" || !p.inm) return p;
  const m = String(p.concepto).match(/pagado a cuenta:?\s*([\d.]+,\d{2}).*?cuota:?\s*([\d.]+,\d{2})/i);
  if (m){ const cuota = parseAny(m[2]); if (cuota > p.importe){ p.cargado = p.importe; p.importe = cuota; p.concepto = `IBI: cuota del año ${eur(cuota)} (${eur(parseAny(m[1]))} pagados a cuenta y ${eur(p.cargado)} en este recibo) · ` + p.concepto; } }
  return p;
}

function recheckDup(p){
  if (!p.inm || p.accion === "ignorar" && !p.dup) { p.dup = null; return; }
  const dup = dupFind(p, p.origen === "documento" ? 25 : 5);
  p.dup = dup;
  if (dup && p.accion === "nuevo") p.accion = p.origen === "documento" ? "adjuntar" : "ignorar";
}

function conciliar(){
  let n = 0;
  for (const d of bandeja.filter(p => p.origen === "documento" && p.importe && p.accion !== "ignorar" && !(p.dup && p.dup.where === "db"))){
    const d0 = toDate(d.fecha);
    const cargo = bandeja.filter(e => e.origen === "extracto" && e.tipo === d.tipo && Math.abs(e.importe - d.importe) < 0.005 && (!e.inm || !d.inm || e.inm === d.inm) && d0 && Math.abs(toDate(e.fecha) - d0) <= 25 * 86400000 && !(e.dup && e.dup.where === "db"))
      .sort((a, b) => Math.abs(toDate(a.fecha) - d0) - Math.abs(toDate(b.fecha) - d0))[0];
    if (!cargo) continue;
    if (!cargo.inm && d.inm){ cargo.inm = d.inm; cargo.por = "por el " + (d.cat === "ibi" ? "recibo del IBI" : "documento"); }
    if (d.cat && (cargo.cat === "otros" || !cargo.relevante)) cargo.cat = d.cat;
    cargo.incluir = true; cargo.relevante = true; cargo.accion = "nuevo"; cargo.dup = null;
    if (!cargo.nif && d.nif) cargo.nif = d.nif; if (!cargo.factura && d.factura) cargo.factura = d.factura;
    d.inm ||= cargo.inm;
    d.dup = { where:"lote", id:cargo.pid, x:cargo }; d.accion = "adjuntar";
    n++;
  }
  return n;
}

function aprender(p){
  if (p.origen !== "extracto" || !p.inm) return;
  const cambiado = (p.inm0 !== undefined && p.inm0 !== p.inm) || (p.cat0 !== undefined && p.cat0 !== p.cat);
  if (!cambiado) return;
  const key = ruleKey(p.concepto); if (!key || key.split(" ").length < 2) return;
  db.reglas ||= [];
  const mismo = db.reglas.find(r => r.key === key && r.inm === p.inm);
  if (mismo){ mismo.cat = p.cat; mismo.importe = p.importe; mismo.n = (mismo.n || 0) + 1; return; }
  db.reglas.push({ id:"r-" + uid(), key, inm:p.inm, cat:p.cat, importe:p.importe, n:1 });
}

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

// ---- Bandeja (fase 5b): lo mismo que procesar() y guardarBandeja() de Mi Alquiler, sin la página ----
// Lee documentos y devuelve propuestas de apuntes (sin guardar nada)
async function leerDocumentos(archivos, datos){
  db = normalize(JSON.parse(JSON.stringify(datos))); bandeja = [];
  const res = [], ya = new Set([...(db.archivo || []).map(a => a.hash), ...db.movs.flatMap(x => (x.docs || []).map(d => d.hash))].filter(Boolean));
  try {
    for (const f of archivos){
      const hash = await sha(f);
      if (hash && ya.has(hash)){ res.push({ f:f.name, ya:true }); continue; }
      let r; try { r = await readFile(f); } catch (e){ res.push({ f:f.name, error:e.message }); continue; }
      const joined = r.lines.join(" "), defY = fileYear(joined);
      if (esCertIndice(joined)){ res.push({ f:f.name, certIndice:true }); continue; }
      const movs = r.kind === "sheet" ? movsFromSheets(r.sheets || [r.table], defY) : r.kind === "pdf" ? movsFromItems(r.items, defY) : [];
      if (movs.length >= 3){
        const file = { id:"d-" + uid(), name:f.name, type:f.type, size:f.size, hash, added:todayIso(), kind:"extracto" };
        let n = 0, rel = 0;
        for (const m of movs){
          const p = propuesta({ origen:"extracto", file, hoja:m.hoja ?? 0, fecha:m.fecha, concepto:m.concepto, importe:Math.round(Math.abs(m.importe) * 100) / 100, tipo:m.importe < 0 ? "gasto" : "ingreso" });
          if (!p.relevante) p.incluir = false;
          p.inm0 = p.inm; p.cat0 = p.cat;
          bandeja.push(p); recheckDup(p); n++; if (p.relevante) rel++;
        }
        res.push({ f:f.name, extracto:true, n, rel });
      } else {
        const d = r.kind === "image" ? { importe:null, fecha:"", nif:"", factura:"" } : docData(r.lines, defY);
        const tit0 = cleanConcept(r.lines.find(l => /recibo|factura|impuesto|liquidaci|p[oó]liza|justificante/i.test(l)) || f.name.replace(/\.[a-z0-9]+$/i, ""));
        const emisor = cleanConcept((r.lines[0] || "").replace(/\b(CIF|NIF)\b.*$/i, "")).replace(/\s*-\s*$/, "");
        const titulo = (emisor && emisor !== tit0 && !norm(tit0).includes(norm(emisor)) ? emisor + " · " + tit0 : tit0).slice(0, 90);
        const file = { id:"d-" + uid(), name:f.name, type:f.type, size:f.size, hash, added:todayIso(), kind:"documento" };
        const p = propuesta({ origen:"documento", file, texto:joined.slice(0, 4000), fecha:d.fecha || todayIso(), concepto:titulo || f.name, importe:d.importe ? Math.round(d.importe * 100) / 100 : null, tipo:"gasto", nif:d.nif, factura:d.factura });
        p.incluir = true; p.inm0 = p.inm; p.cat0 = p.cat;
        if (d.ejercicio && p.cat === "ibi") p.concepto = `IBI ${d.ejercicio}${titulo && !/ibi/i.test(titulo) ? " · " + titulo : ""}`;
        bandeja.push(p); recheckDup(p);
        res.push({ f:f.name, documento:true, importe:p.importe, inm:p.inm, imagen:r.kind === "image", dup:!!p.dup });
      }
    }
    const conciliados = conciliar();
    return { propuestas:bandeja, res, conciliados };
  } finally { db = null; bandeja = []; }
}
// Guarda en los datos (los cambia) las propuestas marcadas; devuelve cuántos apuntes y justificantes
function guardarPropuestas(datos, props){
  db = datos; bandeja = props;
  try {
    const sel = props.filter(p => p.incluir && p.accion !== "ignorar");
    const falta = sel.find(p => !p.inm || !p.importe || !p.fecha);
    if (falta) return { error:`Falta ${!falta.inm ? "el piso" : !falta.importe ? "el importe" : "la fecha"} en «${falta.concepto}».` };
    const creado = new Map(); let nuevos = 0, adj = 0;
    const meta = f => ({ id:f.id, name:f.name, type:f.type, size:f.size, hash:f.hash, added:f.added });
    for (const p of sel.filter(p => p.accion === "nuevo")){
      const x = { id:"g-" + uid(), tipo:p.tipo, inm:p.inm, cat:p.cat, fecha:p.fecha, importe:p.importe, concepto:p.concepto, proveedor:"", nif:p.nif || "", factura:p.factura || "", notas:"", origen:p.origen, fuente:p.file?.name || "", docs:[] };
      if (p.origen === "documento") x.docs.push(meta(p.file));
      db.movs.push(x); creado.set(p.pid, x); nuevos++; aprender(p);
    }
    for (const p of sel.filter(p => p.accion === "adjuntar" && p.dup)){
      const x = p.dup.where === "db" ? db.movs.find(o => o.id === p.dup.id) : creado.get(p.dup.id);
      if (!x) continue;
      (x.docs ||= []).push(meta(p.file)); if (!x.nif && p.nif) x.nif = p.nif; if (!x.factura && p.factura) x.factura = p.factura; adj++;
    }
    db.archivo ||= [];
    const files = new Map(); for (const p of props) if (p.origen === "extracto") files.set(p.file.id, p.file);
    for (const f of files.values()){ if (db.archivo.some(a => a.hash && a.hash === f.hash)) continue; db.archivo.push({ ...meta(f), kind:"extracto", year:+(props.find(p => p.file.id === f.id)?.fecha || "").slice(0, 4) || null }); }
    return { nuevos, adj };
  } finally { db = null; bandeja = []; }
}
// Vuelve a mirar repetidos de una propuesta tras cambiarle el piso o el importe
function revisarRepetido(datos, props, p){ db = datos; bandeja = props; try { recheckDup(p); } finally { db = null; bandeja = []; } }


// Para la interfaz: listas y funciones de Mi Alquiler, siempre llamadas dentro de con(datos, F => …)
const F = { avisos, vigente, ctsOf, finContrato, actualizaciones, preaviso, amortInm, amortMuebles, bienesOf, estadoBien, duplicado, cuentas, seguros,
  catG, catLabel, nifOk, rcOk, fmt, eur, parseEs, fdate, fdateLong, daysTo, todayIso, uid, label, redOptsHtml, limiteRef, pr80Desde, pr80Aplica, bajoLimite,
  SITUACIONES, TIPOS_INM, ADQ, REGIMEN, REGIMEN_CT, INDICES, RED_OPTS, CATS_G, CATS_I, TIPOS_BIEN, COEF_DEF, FIANZA_ORG, iById, tById, cById };
function conF(datos, fn){ return con(datos, () => fn(F)); }
function vacio(nombres){
  const tit = (nombres && nombres.length ? nombres : ["Titular"]).map(n => ({ id:"t-" + uid(), nombre:n, nif:"", rel:"" }));
  return normalize({ app:"miAlquiler", v:1, seed:false, updated:0, movs:[], arrastres:{}, reglas:[], reglasBanco:[], archivo:[], bienes:[], titulares:tit,
    declaracion:{ tipo:tit.length > 1 ? "conjunta" : "individual", miembros:tit.map(t => t.id) }, inmuebles:[], contratos:[] });
}
const MotorAlquiler = { cuentasPiso, paraDeclaracion, anios, conF, vacio, F, leerDocumentos, guardarPropuestas, revisarRepetido, normalize:d => normalize(JSON.parse(JSON.stringify(d))) };
raiz.MotorAlquiler = MotorAlquiler;
if (typeof module !== "undefined" && module.exports) module.exports = MotorAlquiler;
})(typeof globalThis !== "undefined" ? globalThis : this);
