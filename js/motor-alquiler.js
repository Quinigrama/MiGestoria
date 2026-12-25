// =====================================================================
// Cuentas de los alquileres de Mi Gestoría
// COPIADAS de Mi Alquiler con herramientas/extraer-alquiler.py (con el ARREGLO de la vivienda habitual).
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {
"use strict";
let db = null;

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

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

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
const MotorAlquiler = { cuentasPiso, paraDeclaracion, anios, conF, vacio, F, normalize:d => normalize(JSON.parse(JSON.stringify(d))) };
raiz.MotorAlquiler = MotorAlquiler;
if (typeof module !== "undefined" && module.exports) module.exports = MotorAlquiler;
})(typeof globalThis !== "undefined" ? globalThis : this);
