// =====================================================================
// Motor del IRPF de Mi Gestoría (Madrid)
// COPIADO de Mi Renta con herramientas/extraer-motor.py (con un AÑADIDO: la reducción por tributación conjunta).
// No editar a mano: cualquier cambio de cálculo se hace con su prueba (pruebas/).
// =====================================================================
(function (raiz) {
"use strict";
let state = { rows:[], settings:{}, bank:{ rows:[], files:[], all:[], alias:{} } };
let curYear = 2026;

const P = {
  estatal: [[12450,.095],[20200,.12],[35200,.15],[60000,.185],[300000,.225],[Infinity,.245]],
  madrid:  [[13362.22,.085],[19004.63,.107],[35425.68,.128],[57320.40,.174],[Infinity,.205]],
  ahorro:  [[6000,.19],[50000,.21],[200000,.23],[300000,.27],[Infinity,.30]],
  otrosGastos: 2000, smi: 17094, dedSmi: 590.89, dedSmiTope: 20048.45, minE: 5550, minA: 5956.65,
  convenioMax: 0.15 // tope habitual de retención en origen deducible según los convenios (EE. UU., Alemania, Francia…)
};

const escala = (x, tr) => { let t=0, prev=0; for (const [lim,r] of tr){ if (x<=prev) break; t += (Math.min(x,lim)-prev)*r; prev=lim; } return t; };

const reduccionTrabajo = rn => rn<=14852 ? 7302 : rn<=17673.52 ? 7302-1.75*(rn-14852) : rn<=19747.5 ? 2364.34-1.14*(rn-17673.52) : 0;

const DEFAULT_SETTINGS = { proj:true, extraN:0, extraImp:null, exentos:0, otrosG:0, ahorro:0, retAh:0, gp:0, perdAnt:0, resc:0, resc40:0, retResc:0, minE:P.minE, minA:P.minA };

const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);

const EFI = { "20":{pct:0.20, max:5000, txt:"20 % · tu vivienda (−7 % demanda)"},
              "40":{pct:0.40, max:7500, txt:"40 % · tu vivienda (−30 % o clase A/B)"},
              "60":{pct:0.60, max:5000, acum:15000, txt:"60 % · edificio de la comunidad"} };

function calcEfi(obras, estRest){
  const items = (obras||[]).map(o => {
    const t = EFI[o.tipo] || EFI["20"];
    const neto = Math.max(0, (o.pagado||0) - (o.subv||0));
    if (o.tipo==="60"){
      const tuParte = neto * Math.min(100, Math.max(0, o.coef ?? 100))/100;
      const disponible = tuParte + Math.max(0, o.pend||0);              // lo de este año + lo arrastrado de años anteriores
      const quedaAcum = Math.max(0, t.acum - Math.max(0, o.usada||0));   // tope de 15.000 € en todos los años
      const base = Math.min(t.max, disponible, quedaAcum);
      const arrastre = Math.max(0, Math.min(disponible, quedaAcum) - base);
      const sinTope = Math.max(0, disponible - quedaAcum);
      return { id:o.id, tipo:o.tipo, tuParte, base, ded:base*t.pct, arrastre, fueraTope:sinTope };
    }
    const base = Math.min(t.max, neto);
    return { id:o.id, tipo:o.tipo, tuParte:neto, base, ded:base*t.pct, arrastre:0, fueraTope:Math.max(0, neto - t.max) };
  });
  const total = items.reduce((a,x)=>a+x.ded, 0);
  const aplicada = Math.min(total, Math.max(0, estRest||0));
  return { items, total, aplicada, perdida: total - aplicada };
}

function bankTotals(withEx){
  const rs = state.bank.rows.filter(r => r.inc && (withEx || !r.example));
  if (!rs.length) return null;
  const t = {div:0, int:0, cus:0, ret:0, ventas:0, foreignRet:0, foreignRetDed:0, foreignGross:0, foreignExc:0, by:{}, n:rs.length};
  for (const r of rs){
    const b = t.by[r.banco] = t.by[r.banco] || {g:0, r:0};
    const imp = r.importe || 0;
    if (r.tipo==="div" || r.tipo==="int"){
      // Neto: llega tras la retención de origen (si la hay) y el 19 % español sobre lo que llega
      const ro = r.tipo==="div" ? Math.max(0, r.retOrigen||0) : 0;
      let g = imp, rt = 0; if (r.modo==="neto"){ const tras = imp/0.81; rt = tras-imp; g = tras + ro; }
      t[r.tipo] += g; t.ret += rt; b.g += g; b.r += rt;
      if (ro>0){
        const ded = Math.min(ro, g*P.convenioMax);
        t.foreignRet += ro; t.foreignRetDed += ded; t.foreignExc += ro - ded; t.foreignGross += g;
      }
    } else if (r.tipo==="ret"){ t.ret += imp; b.r += imp; }
    else if (r.tipo==="cus") t.cus += imp;
    else if (r.tipo==="venta") t.ventas += imp;
  }
  t.rcm = t.div + t.int - t.cus;
  return t;
}

const certsOf = s => Array.isArray(s?.certs) ? s.certs : [];

function normInm(){
  const st = state.settings;
  if (!Array.isArray(st.inmuebles)){
    st.inmuebles = st.alqIng>0 ? [{id:uid(), nombre:"Vivienda alquilada", ing:st.alqIng, intRep:st.alqIntRep||0, gastos:st.alqGastos||0, vc:st.alqVc||0, pct:100, red:st.alqRed ?? "0.6"}] : [];
  }
  st.inmuebles = st.inmuebles.map(m => ({...m}));
  st.cartera = Array.isArray(st.cartera) ? st.cartera.map(x => ({...x})) : [];
  st.ventas = Array.isArray(st.ventas) ? st.ventas.map(x => ({...x})) : [];
  st.patDocs = Array.isArray(st.patDocs) ? st.patDocs.map(x => ({...x})) : [];
}

function compute(over={}){
  const rows = state.rows, s = {...state.settings, ...over};
  const sum = k => rows.reduce((t,r)=>t+(r[k]||0),0);
  const real = { dev:sum("dev"), ss:sum("ss"), irpf:sum("irpf"), liq:sum("liq") };
  const ord = rows.filter(r=>!r.extra && r.dev);
  const base = ord.length ? ord : rows.filter(r=>r.dev);
  const nMeses = new Set(base.map(r=>r.mes ?? ("x"+r.id))).size;
  const avg = k => nMeses ? base.reduce((t,r)=>t+(r[k]||0),0)/nMeses : 0;
  const monthsCovered = new Set(rows.filter(r=>!r.extra || r.mes==null).map(r=>r.mes ?? ("x"+r.id))).size;
  const remaining = Math.max(0, 12 - monthsCovered);
  const tipoMedioIrpf = avg("dev") ? avg("irpf")/avg("dev") : 0;
  const extraImp = s.extraImp!=null ? s.extraImp : avg("dev");
  // Certificado de retenciones de la empresa: manda sobre la proyección y completa lo que falte
  const certs = certsOf(s).filter(x => x.dev>0);
  const cert = s.certUse!==false && certs.length ? {
    dev: certs.reduce((t,x)=>t+(x.dev||0),0), irpf: certs.reduce((t,x)=>t+(x.irpf||0),0),
    ss: certs.every(x => x.ss!=null) ? certs.reduce((t,x)=>t+(x.ss||0),0) : null } : null;
  let proj; const projMonths = [];
  if (cert){
    const used = new Set(rows.filter(r=>r.mes!=null).map(r=>r.mes));
    for (let m=0; m<12; m++) if (!used.has(m)) projMonths.push(m);
    proj = { cert:true, meses:projMonths.length, extras:0, dev:cert.dev - real.dev, irpf:cert.irpf - real.irpf,
      ss: cert.ss!=null ? cert.ss - real.ss : projMonths.length*avg("ss") };
  } else {
    proj = { meses: s.proj?remaining:0, extras: s.proj?(s.extraN||0):0 };
    proj.dev = proj.meses*avg("dev") + proj.extras*extraImp;
    proj.ss = proj.meses*avg("ss");
    proj.irpf = proj.meses*avg("irpf") + proj.extras*extraImp*tipoMedioIrpf;
    if (s.proj){ const used = new Set(rows.map(r=>r.mes)); for (let m=0; m<12 && projMonths.length<remaining; m++) if (!used.has(m)) projMonths.push(m); }
  }
  // Lo que se pinta en cada mes sin nómina
  const projPer = cert ? (proj.meses ? { dev:Math.max(0,proj.dev/proj.meses), ss:Math.max(0,proj.ss/proj.meses), irpf:Math.max(0,proj.irpf/proj.meses) } : {dev:0,ss:0,irpf:0})
    : { dev:avg("dev"), ss:avg("ss"), irpf:avg("irpf") };

  // Trabajo: nómina + rescate del plan de pensiones (un seguro de ahorro va al ahorro, solo por la ganancia)
  // El íntegro del certificado ya viene sin los devengos exentos
  const RIsal = Math.max(0, real.dev + proj.dev - (cert ? 0 : (s.exentos||0)));
  const rescSeguro = s.rescTipo==="seguro";
  const rescAll = Math.max(0, s.resc||0);
  const resc = rescSeguro ? 0 : rescAll;
  const rescSeg = rescSeguro ? rescAll - Math.max(0, s.rescPrimas||0) : 0;
  // Reducción del 40 %: solo el año del primer rescate anticipado (o jubilación) y los dos siguientes
  const rescFuera = !rescSeguro && s.rescAnio>0 && (curYear < s.rescAnio || curYear > s.rescAnio + 2);
  const rescRed = rescFuera ? 0 : Math.min(resc, Math.max(0, s.resc40||0)) * 0.4;
  const RI = RIsal + resc;
  const RIcomp = RI - rescRed;
  const SS = real.ss + proj.ss;
  const RET = real.irpf + proj.irpf;
  const retResc = Math.max(0, s.retResc||0);

  // Ahorro: rendimientos del capital (dividendos, intereses) y ganancias/pérdidas por ventas
  const bk = bankTotals(false);
  const ventasInv = (s.ventas||[]).reduce((t,v) => t + ((v.venta||0) - (v.coste||0)), 0);
  const staking = Math.max(0, s.staking||0);
  const rcm0 = (bk ? bk.rcm : (s.ahorro||0)) + staking + rescSeg, gp0 = (s.gp||0) + (bk ? bk.ventas : 0) + ventasInv;
  let rcm = rcm0, gp = gp0, cross = 0;
  if (rcm<0 && gp>0){ const c = Math.min(-rcm, gp*0.25); rcm += c; gp -= c; }
  if (gp<0 && rcm>0){ cross = Math.min(-gp, rcm*0.25); gp += cross; rcm -= cross; }
  let pend = Math.abs(s.perdAnt||0), compGP = 0, compRCM = 0;   // una pérdida: vale igual escrita con o sin signo «−»
  if (gp>0){ compGP = Math.min(pend, gp); gp -= compGP; pend -= compGP; }
  if (rcm>0){ compRCM = Math.min(pend, rcm, Math.max(0, Math.max(0,rcm0)*0.25 - cross)); rcm -= compRCM; pend -= compRCM; }
  const pendFut = pend + Math.max(0,-gp) + Math.max(0,-rcm);

  // Inmuebles alquilados (base general): cada uno con sus gastos, su % de propiedad y su reducción
  const inms = (s.inmuebles||[]).map(m => {
    const p = (m.pct==null ? 100 : m.pct)/100;
    const ing = Math.max(0, m.ing||0);
    const intRep = Math.min(Math.max(0, m.intRep||0), ing);
    // Los inmuebles que vienen de Mi Alquiler traen su amortización ya calculada (inmueble por días + muebles)
    const gastos = Math.max(0, m.gastos||0), amort = m.amort!=null ? Math.max(0, +m.amort||0) : Math.max(0, m.vc||0)*0.03;
    const neto = ing ? (ing - intRep - gastos - amort)*p : 0;
    const redPct = parseFloat(m.red ?? "0.5") || 0;
    const red = neto>0 ? neto*redPct : 0;
    // Imputación de rentas: días vacío o sin alquilar (1,1 % o 2 % del valor catastral), sin gastos ni reducción
    const imp = Math.max(0, m.imputacion||0)*p;
    return { id:m.id, nombre:m.nombre||"Inmueble", ing:ing*p, intRep:intRep*p, gastos:gastos*p, amort:amort*p, neto, redPct, red, netoRed:neto-red, imp };
  });
  const tot = k => inms.reduce((t,m)=>t+m[k],0);
  const alqIng = tot("ing"), alqNeto = tot("neto"), alqRed = tot("red"), alqNetoRed = tot("netoRed"), alqImp = tot("imp");

  const otrasRentas = Math.max(0,rcm0) + Math.max(0,gp0) + Math.max(0,alqNeto) + alqImp;

  const gastos = Math.min(RIcomp, SS + (s.otrosG||0));
  const otros2000 = Math.min(P.otrosGastos, Math.max(0, RIcomp - gastos));
  const RN = Math.max(0, RIcomp - gastos - otros2000);
  const red = otrasRentas>6500 ? 0 : Math.min(RN, reduccionTrabajo(RN));
  const trabNeto = Math.max(0, RN - red);
  const BIG = Math.max(0, trabNeto + alqNetoRed + alqImp);      // base imponible general
  const BIA = Math.max(0,rcm) + Math.max(0,gp);                   // base imponible del ahorro
  // AÑADIDO (Mi Gestoría): reducción por tributación conjunta, primero a la general y el resto a la del ahorro
  const redConj = s.conjunta ? Math.min(s.redConjunta ?? 3400, BIG + BIA) : 0;
  const redConjG = Math.min(redConj, BIG), redConjA = redConj - redConjG;
  const BLG = BIG - redConjG, BA = BIA - redConjA;
  const cuota = (escalaGen, minimo) => {
    const mg = Math.min(minimo, BLG), ma = Math.min(minimo-mg, BA);
    const half = x => escala(x, P.ahorro)/2;
    return Math.max(0, escala(BLG,escalaGen) - escala(mg,escalaGen)) + Math.max(0, half(BA) - half(ma));
  };
  // Reformas propuestas (solo para comparar): over.reforma = {tipo:"pp", d} o {tipo:"vox", hijos}
  const rf = over.reforma;
  let cE, cA;
  if (rf && rf.tipo==="vox"){
    // Un solo impuesto, sin parte autonómica: 0 % hasta 22.000 €, 15 % hasta 70.000 €, 25 % por encima (−4 puntos por hijo); ahorro: los primeros 6.000 € al 0 %
    const h4 = 0.04*Math.max(0, rf.hijos||0);
    cE = escala(BLG, [[22000,0],[70000,Math.max(0,.15-h4)],[Infinity,Math.max(0,.25-h4)]]) + escala(BA, [[6000,0], ...P.ahorro.slice(1)]);
    cA = 0;
  } else if (rf && rf.tipo==="pp"){
    // Deflactar: tramos estatales y mínimo personal estatal suben con la inflación; la parte de Madrid no cambia
    const f = 1 + Math.max(0, rf.d||0);
    cE = cuota(P.estatal.map(([l,r]) => [l*f, r]), (s.minE ?? P.minE)*f);
    cA = cuota(P.madrid, s.minA ?? P.minA);
  } else {
    cE = cuota(P.estatal, s.minE ?? P.minE);
    cA = cuota(P.madrid, s.minA ?? P.minA);
  }
  const cuotaInt = cE + cA;
  // Doble imposición internacional (va primero): lo retenido en origen, con el tope del convenio (en general 15 %)
  // y hasta lo que pagarías en España por esos dividendos
  const tmA = BA ? escala(BA, P.ahorro)/BA : P.ahorro[0][1];
  const dedDI = bk ? Math.max(0, Math.min(bk.foreignRetDed, bk.foreignGross*tmA, cuotaInt)) : 0;
  // Deducción por rendimientos del trabajo (salarios bajos): sobre la cuota ya minorada en la doble imposición
  let dedSmi = 0;
  if (RIsal>0 && RIsal<=P.dedSmiTope && otrasRentas<=6500){
    dedSmi = RIsal<=P.smi ? P.dedSmi : P.dedSmi - 0.2*(RIsal-P.smi);
    const totalBases = trabNeto + Math.max(0,alqNetoRed) + alqImp + BA;
    const parteTrabajo = totalBases ? cuotaInt*trabNeto/totalBases*(RIcomp ? RIsal/RIcomp : 1) : 0;
    dedSmi = Math.max(0, Math.min(dedSmi, parteTrabajo, cuotaInt - dedDI));
  }
  // Obras de eficiencia energética: solo contra la cuota íntegra estatal (lo que quede tras las otras deducciones, en su parte estatal)
  const estRest = cuotaInt ? Math.max(0, cE - (dedSmi + dedDI)*cE/cuotaInt) : 0;
  const efi = calcEfi(s.obras, estRest);
  const dedEf = efi.aplicada;
  const CL = Math.max(0, cuotaInt - dedSmi - dedDI - dedEf);
  const retAh = bk ? bk.ret : (s.retAh||0);
  const resultado = CL - RET - retAh - retResc;
  return { real, proj, projMonths, projPer, cert, certs, avg:{dev:avg("dev"),ss:avg("ss"),irpf:avg("irpf")}, tipoMedioIrpf, extraImp,
    RIsal, resc, rescRed, rescSeguro, rescSeg, rescFuera, RI, RIcomp, SS, gastos, otros2000, RN, red, trabNeto, BIG, BIA, redConj, redConjG, redConjA, BLG, BA, otrasRentas,
    inms, alqIng, alqNeto, alqRed, alqNetoRed, alqImp, rcm0, gp0, cross, compGP, compRCM, pendFut,
    cE, cA, cuotaInt, dedSmi, dedDI, dedEf, efi, estRest, bk, ventasInv, staking, CL, RET, retAh, retResc, resultado };
}

// Calcula un ejercicio a partir de sus datos (los mismos que guardaba Mi Renta para ese año)
function calcular(datos, ejercicio, over = {}){
  const d = JSON.parse(JSON.stringify(datos || {}));
  state = { rows: d.rows || [], settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
            bank: { rows: d.bank?.rows || [], files: d.bank?.files || [], all: d.bank?.all || [], alias: d.bank?.alias || {} } };
  normInm(); curYear = +ejercicio;
  return compute(over);
}
const Motor = { calcular, P, escala };
raiz.MotorIRPF = Motor;
if (typeof module !== "undefined" && module.exports) module.exports = Motor;
})(typeof globalThis !== "undefined" ? globalThis : this);
