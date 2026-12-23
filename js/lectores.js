// =====================================================================
// Lectores de documentos de Mi Gestoría
// COPIADOS SIN CAMBIOS de Mi Renta con herramientas/extraer-lectores.py.
// No editar a mano. Necesitan pdf.js (pdfjsLib) y SheetJS (XLSX) cargados antes.
// =====================================================================
(function (raiz) {
"use strict";
const window = raiz;   // en el navegador es el mismo objeto; en las pruebas con Node, el global
const P = raiz.MotorIRPF.P;
let state, curYear, store;
// En Mi Renta estas funciones guardaban y repintaban la página; aquí lo hace Mi Gestoría al terminar.
const save = () => {}, render = () => {}, renderYear = () => {}, writeStore = () => {};
const GD = { addDoc: () => false };
let pedirClave = async () => null;

// --- Lector de nóminas ---

window.NominaParser = (() => {
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/\s+/g," ");
  const AMT_ES = /-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?!\d)(?!\s*%)/g;
  const AMT_EN = /-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?!\d)(?!\s*%)/g;
  const MN = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const MONTH_RE = /(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s*(?:de\s*|del\s*)?(2\.?0\d{2})?/;
  const mIdx = w => w==="setiembre" ? 8 : MN.indexOf(w);
  const yr = s => s ? +String(s).replace(".","") : null;

  const text = lines => lines.map(items => items.map(i=>i[2]).join("  ")).join("\n");
  const build = lines => lines.map(items => {
    let t = ""; const segs = [];
    for (const [x,w,s] of items){ const n = norm(String(s)).trim(); if (!n) continue; if (t) t += "  "; segs.push({a:t.length, b:t.length+n.length, x:+x||0, w:+w||0, s:n}); t += n; }
    return {t, segs};
  });

  function detectMonth(L, fname){
    const all = L.map(l=>l.t).join(" ");
    let m = all.match(/\b\d{1,2}\s*(?:de\s*)?(\d{1,2})\s*al\s*\d{1,2}\s*(?:de\s*)?(\d{1,2})\s*(?:de\s*)?(2\.?0\d{2})/);
    if (m && +m[2]>=1 && +m[2]<=12) return {mes:+m[2]-1, year:yr(m[3])};
    const per = L.findIndex(l => /periodo|liquidacion|mes de/.test(l.t));
    if (per>=0){
      const seg = L.slice(per, per+2).map(l=>l.t).join(" ");
      m = seg.match(MONTH_RE); if (m) return {mes:mIdx(m[1]), year:yr(m[2])};
      const d = seg.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})\b/); if (d && +d[2]>=1 && +d[2]<=12) return {mes:+d[2]-1, year:d[3].length===2?2000+ +d[3]:+d[3]};
      const ab = seg.match(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)\b[\s\-\/.]*(?:20)?(2[4-9])\b/);
      if (ab){ const i=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"].indexOf(ab[1]==="set"?"sep":ab[1]); return {mes:i, year:2000+ +ab[2]}; }
    }
    m = all.match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s*(?:de\s*|del\s*)?(2\.?0\d{2})/);
    if (m) return {mes:mIdx(m[1]), year:yr(m[2])};
    const counts = {};
    for (const d of all.matchAll(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2})\b/g)) if (+d[2]>=1 && +d[2]<=12 && +d[3]>=2025) counts[+d[2]-1] = (counts[+d[2]-1]||0)+1;
    const best = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]; if (best) return {mes:+best[0], year:null};
    const f = norm(fname||"");
    const fm = f.match(MONTH_RE); if (fm) return {mes:mIdx(fm[1]), year:null};
    const fn = f.match(/(20\d{2})[\-_ .]?(0[1-9]|1[0-2])(?!\d)/) || f.match(/(?<!\d)(0[1-9]|1[0-2])[\-_ .](20\d{2})/);
    if (fn) return {mes:(fn[1].startsWith("20")? +fn[2] : +fn[1])-1, year:null};
    return {mes:null, year:null};
  }

  function parse(rawLines, fname, labels){
    const L = build(rawLines);
    const all = L.map(l=>l.t).join("\n");
    const RE = (all.match(AMT_ES)||[]).length >= (all.match(AMT_EN)||[]).length ? AMT_ES : AMT_EN;
    const toNum = s => RE===AMT_ES ? parseFloat(s.replace(/\./g,"").replace(",",".")) : parseFloat(s.replace(/,/g,""));
    const amounts = s => [...s.matchAll(RE)].map(m=>toNum(m[0]));

    // Columna que ocupa una etiqueta dentro de su línea
    const colOf = (line, k, len) => {
      const segs = line.segs.filter(s => s.b>k && s.a<k+len);
      if (!segs.length) return null;
      const x0 = Math.min(...segs.map(s=>s.x)), x1 = Math.max(...segs.map(s=>s.x+s.w));
      return {x0, x1, c:(x0+x1)/2, pos: x1>0};
    };
    // Cifra en las filas de debajo, en la misma columna que la etiqueta
    const below = (i, col) => {
      for (let j=i+1; j<Math.min(L.length, i+4); j++){
        const ln = L[j]; if (!ln.t) continue;
        if (/[a-z]{4,}/.test(ln.t)) return null;
        const cands = ln.segs.map(s => ({s, a:amounts(s.s)})).filter(o => o.a.length);
        if (!cands.length) continue;
        if (!col || !col.pos) return cands[0].a[0];
        let best = null, bd = Infinity;
        for (const o of cands){
          const r = o.s.x + o.s.w, c = o.s.x + o.s.w/2;
          const d = Math.min(Math.abs(c-col.c), Math.abs(r-col.x1));
          if (d < bd){ bd = d; best = o; }
        }
        return best && bd < 80 ? best.a[0] : null;
      }
      return null;
    };
    const find = (labs, mode, maxIdx, skip) => {
      for (const lab of labs){
        const Ln = norm(lab).trim(); if (!Ln) continue;
        for (let i=0; i<Math.min(L.length, maxIdx); i++){
          const t = L[i].t; const k = t.indexOf(Ln); if (k<0) continue;
          if (skip && skip.test(t)) continue;
          const a = amounts(t.slice(k+Ln.length));
          if (a.length) return mode==="last" ? a[a.length-1] : a[0];
          const v = below(i, colOf(L[i], k, Ln.length)); if (v!=null) return v;
        }
      }
      return null;
    };

    let anchor = L.findIndex(l => /total a deducir|total deducciones|total desc/.test(l.t));
    if (anchor<0) anchor = L.findIndex(l => /liquido/.test(l.t));
    const maxDed = anchor>=0 ? anchor+2 : L.length;

    const dev  = find(labels.dev, "first", L.length);
    const ded  = find(["total a deducir","total deducciones","total descuentos","total desc"], "first", L.length);
    const liq  = find(labels.liq, "first", L.length);
    const irpf = find(labels.irpf, "last", maxDed, /base sujeta|base de retencion|base irpf/);
    let ss = find(labels.ss, "first", maxDed, /empresa|\bemp\b/);
    let ssFrom = ss!=null ? "total" : null;
    if (ss==null){
      // Suma de las líneas de cotización del trabajador: contingencias comunes, desempleo, formación profesional, MEI
      const COMP = /cont(?:ingencias|\.)?\s*comunes|c\.\s*comunes|desemp|formacion profesional|\bf\.\s?p\.?(?!\w)|_fp\b|\bmei\b|equidad intergeneracional/;
      const EXC = /empresa|\bemp\b|ap\.?\s*emp|base|coste|bonif/;
      let sum = 0, hit = 0;
      for (let i=0; i<Math.min(L.length, maxDed); i++){
        const t = L[i].t; if (!COMP.test(t) || EXC.test(t)) continue;
        const a = amounts(t); if (a.length){ sum += a[a.length-1]; hit++; }
      }
      if (hit){ ss = Math.round(sum*100)/100; ssFrom = hit+" líneas"; }
    }
    const {mes, year} = detectMonth(L, fname);
    const extra = L.some(l => /paga (extra|extraordinaria|de verano|de navidad|de beneficios)|p\.? ?extra\b|gratificacion extraordinaria/.test(l.t) && !/prorrat/.test(l.t));

    let status = "ok"; const notes = [];
    if (!rawLines.length){ status="rev"; notes.push("PDF sin texto (¿escaneado?)"); }
    if ([dev,ss,irpf].some(v=>v==null)){ status="rev"; notes.push("faltan datos"); }
    if (dev && ss!=null && ss > dev*0.15){ status="rev"; notes.push("S. Social parece alta"); }
    if (dev && liq!=null && ded!=null && Math.abs(dev-ded-liq) > 0.05){ status="rev"; notes.push("no cuadra"); }
    if (dev && liq!=null && ss!=null && irpf!=null && ss+irpf > dev-liq+0.05){ status="rev"; notes.push("descuentos > devengado − líquido"); }
    if (mes==null) notes.push("mes no detectado");
    const want = labels.year || 2026;
    if (year && year!==want){ status="rev"; notes.push("año "+year); }
    return {dev, ss, irpf, liq, ded, ssFrom, mes, extra, status, note:notes.join(" · ")};
  }
  return { parse, text, norm };
})();

// --- Formato y utilidades ---

const fmt = (n, dec=2) => {
  if (n==null || !isFinite(n)) return "—";
  const neg = n<0; const [i,d] = Math.abs(n).toFixed(dec).split(".");
  return (neg?"-":"") + i.replace(/\B(?=(\d{3})+(?!\d))/g,".") + (dec?","+d:"");
};

const eur = n => fmt(n)+" €";

const parseEs = s => {
  if (s==null) return null; s = String(s).trim().replace(/[€\s]/g,""); if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g,"").replace(",",".");
  else if ((s.match(/\./g)||[]).length>1 || /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g,"");
  const n = parseFloat(s); return isFinite(n) ? n : null;
};

const esc = s => String(s??"").replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

const DEFAULT_LABELS = {
  dev: ["total devengado","total devengos","total bruto","total percepciones","importe bruto"],
  ss:  ["total aportaciones","descuentos a cargo del trabajador","cotizaciones a la seguridad social","total cotizaciones","total seguridad social","total s.s.","cuota obrera"],
  irpf:["retencion irpf","retencion i.r.p.f","tributacion irpf","tributacion i.r.p.f","impuesto sobre la renta","i.r.p.f","irpf"],
  liq: ["liquido total a percibir","liquido a percibir","total liquido","liquido total","neto a percibir","total a percibir","liquido"]
};

const DEFAULT_SETTINGS = { proj:true, extraN:0, extraImp:null, exentos:0, otrosG:0, ahorro:0, retAh:0, gp:0, perdAnt:0, resc:0, resc40:0, retResc:0, minE:P.minE, minA:P.minA };

const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);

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

// --- PDF y nóminas ---

async function pdfLines(buf, password){
  const pdf = await pdfjsLib.getDocument({ data: buf.slice(0), password }).promise;
  const out = [];
  for (let p=1; p<=pdf.numPages; p++){
    const page = await pdf.getPage(p); const tc = await page.getTextContent();
    const rows = [];
    for (const it of tc.items){
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find(r => Math.abs(r.y-y) < 3);
      if (!r){ r = {y, items:[]}; rows.push(r); }
      r.items.push([Math.round(x*10)/10, Math.round((it.width||0)*10)/10, it.str]);
    }
    rows.sort((a,b)=>b.y-a.y);
    for (const r of rows){ r.items.sort((a,b)=>a[0]-b[0]); out.push(r.items); }
  }
  return out;
}

const rowLines = r => r.lines || (r.text ? r.text.split("\n").map(t=>[[0,0,t]]) : null);

const parseRow = (lines, name) => NominaParser.parse(lines, name, {...state.labels, year:curYear});

function addParsed(name, raw, hash){
  state.rows = state.rows.filter(r => !r.example);
  const parsed = parseRow(raw, name);
  // La misma nómina con otro nombre de archivo (mismo mes, mismo tipo y mismo devengado) sustituye a la anterior
  const existing = state.rows.find(r => r.file===name)
    || (parsed.mes!=null && parsed.dev ? state.rows.find(r => r.mes===parsed.mes && !!r.extra===!!parsed.extra && Math.abs((r.dev||0)-(parsed.dev||0))<0.01) : null);
  const row = { id: existing?existing.id:uid(), file:name, lines:raw, ...parsed, hash: hash || existing?.hash };
  if (existing) Object.assign(existing, row); else state.rows.push(row);
  sortRows(); save(); render();
  return existing ? (existing.file!==name ? "replaced" : "updated") : "new";
}

const sortRows = () => state.rows.sort((a,b)=>(a.mes??99)-(b.mes??99) || (a.extra?1:0)-(b.extra?1:0));

// --- Bancos ---

const BANKS = ["Ibercaja","Openbank","Trade Republic","Otro"];
const TIPOS = {div:"Dividendo", int:"Interés", ret:"Retención IRPF", cus:"Comisión custodia", venta:"Venta (resultado)", otro:"No deducible"};
const $ = () => ({ textContent:"" });
const bankExample = () => [
  ["15/02","Ibercaja","ABONO DIVIDENDO IBERDROLA","div",97.20,"neto",0],
  ["30/04","Openbank","LIQUIDACION INTERESES CUENTA","int",40.50,"neto",0],
  ["02/06","Trade Republic","Dividend Realty Income","div",8.42,"bruto",1.26],
  ["02/06","Trade Republic","Retención Realty Income","ret",1.36,"bruto",0],
  ["01/07","Trade Republic","Interest payment","int",31.10,"neto",0],
  ["10/07","Ibercaja","COMISION CUSTODIA VALORES","cus",12.10,"bruto",0]
].map(([f,b,c,t,i,m,ro]) => ({id:uid(), example:true, inc:true, fecha:f+"/"+curYear, banco:b, concepto:c, tipo:t, importe:i, modo:m, retOrigen:ro}));

const parseAny = v => {
  if (typeof v==="number") return v;
  let s = String(v??"").replace(/[€\s ]|EUR/gi,""); if (!s) return NaN;
  const neg = /^-|-$|^\(.*\)$/.test(s); s = s.replace(/[()+\-]/g,"");
  const c = s.lastIndexOf(","), d = s.lastIndexOf(".");
  if (c>-1 && d>-1) s = c>d ? s.replace(/\./g,"").replace(",",".") : s.replace(/,/g,"");
  else if (c>-1) s = s.replace(",",".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,"");
  const n = parseFloat(s); return isNaN(n) ? NaN : (neg?-n:n);
};
const RE_DATE = /(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)|(\d{4})-(\d{2})-(\d{2})/;
const MES3 = {ene:1,jan:1,feb:2,mar:3,abr:4,apr:4,may:5,jun:6,jul:7,ago:8,aug:8,sep:9,set:9,oct:10,nov:11,dic:12,dec:12};
const RE_DATE_TXT = /(?<![\d.,])(\d{1,2})\.?\s*(?:de\s+)?(ene(?:ro)?|jan(?:uary)?|feb(?:rero|ruary)?|mar(?:zo|ch)?|abr(?:il)?|apr(?:il)?|may(?:o)?|jun(?:io|e)?|jul(?:io|y)?|ago(?:sto)?|aug(?:ust)?|sep(?:t(?:iembre|ember)?|tiembre)?|set(?:iembre)?|oct(?:ubre|ober)?|nov(?:iembre|ember)?|dic(?:iembre)?|dec(?:ember)?)\.?(?![a-z])(?:,?\s*(?:de\s+)?(20\d{2}))?/i;
const getDate = (t, defY) => {
  const s = String(t), m = s.match(RE_DATE);
  if (m){ if (m[4]) return `${m[6]}/${m[5]}/${m[4]}`; let y = m[3]; if (y.length===2) y = "20"+y; return `${m[1].padStart(2,"0")}/${m[2].padStart(2,"0")}/${y}`; }
  const n = s.match(RE_DATE_TXT);
  if (n && +n[1]>=1 && +n[1]<=31){ const mo = MES3[n[2].slice(0,3).toLowerCase()]; return `${n[1].padStart(2,"0")}/${String(mo).padStart(2,"0")}/${n[3] || defY || curYear}`; }
  return "";
};
const yearOf = f => { const m = String(f).match(/(\d{4})$/); return m ? +m[1] : null; };
// Cifras con 1 o 2 decimales («18.1», «18,56», «15.230,55»), sin confundir fechas como 31.03.2026
const RE_AMT = /(?<![\d.,])-?\d{1,3}(?:[.\s]\d{3})*,\d{1,2}(?![\d.,])|(?<![\d.,])-?\d+[.,]\d{1,2}(?![\d.,])/g;
function classify(t){
  const s = String(t).toLowerCase();
  if (/retenci[oó]n|withholding|irpf|quellensteuer|kapitalertragsteuer|hacienda p[uú]blica|\btax\b/.test(s)) return "ret";
  if (/dividend|\bdiv\b|cup[oó]n|distribution|reparto/.test(s)) return "div";
  if (/inter[eé]s|interest|zinsen|remuneraci[oó]n|liquidaci[oó]n.*(cuenta|dep[oó]sito)|rendimiento/.test(s)) return "int";
  if (/custodia|administraci[oó]n.*valores|mantenimiento.*valores|dep[oó]sito de valores/.test(s)) return "cus";
  if (/\bventa\b|\bsell\b|enajenaci|reembolso.*fondo/.test(s)) return "venta";
  if (/mantenimiento|comisi[oó]n.*(cuenta|tarjeta)/.test(s)) return "otro"; // no desgrava, pero se muestra
  return null;
}
const bankOf = (name, text) => { const s = (name+" "+text.slice(0,5000)).toLowerCase();
  if (s.includes("ibercaja")) return "Ibercaja"; if (s.includes("openbank")) return "Openbank";
  if (s.includes("trade republic") || s.includes("traderepublic")) return "Trade Republic";
  // Sin el nombre del banco: por el código de entidad del número de cuenta (0073 Openbank, 2085 Ibercaja)
  const cc = s.match(/(?:es\d{2}\s?)?\b(0073|2085)[\s-]?\d{4}\b/); if (cc) return cc[1]==="0073" ? "Openbank" : "Ibercaja";
  return "Otro"; };
const cleanConcept = t => String(t).replace(RE_AMT,"").replace(new RegExp(RE_DATE.source,"g"),"").replace(new RegExp(RE_DATE_TXT.source,"gi"),"").replace(/\s{2,}/g," ").trim().slice(0,120);
// Cifras de una línea, sin porcentajes (tipos de interés, TAE)
const textAmounts = t => [...String(t).matchAll(RE_AMT)].filter(m => !/^\s*%/.test(t.slice(m.index+m[0].length))).map(m => parseAny(m[0])).filter(n => !isNaN(n));
const uniqAbs = arr => [...new Set(arr.map(n => Math.round(Math.abs(n)*100)/100))];
function fromLine(line, bank, defY){
  const tipo = classify(line); if (!tipo) return null;
  const amts = textAmounts(line);
  if (!amts.length) return null;
  const raw = amts.length>=2 ? amts[amts.length-2] : amts[0]; // sin columnas: el importe suele ir antes del saldo
  return {fecha:getDate(line, defY), banco:bank, concepto:cleanConcept(line), tipo, raw, alts:uniqAbs(amts)};
}
// PDF: localiza las columnas «Importe» (o Abono/Cargo) y «Saldo» en la cabecera y toma la cifra que cae bajo Importe
function lineAmounts(items){
  const out = [];
  items.forEach((it, i) => {
    const s = String(it[2]), next = String(items[i+1]?.[2] || "");
    for (const m of s.matchAll(RE_AMT)){
      const after = s.slice(m.index + m[0].length);
      if (/^\s*%/.test(after) || (!after.trim() && /^\s*%/.test(next))) continue;
      const n = parseAny(m[0]); if (!isNaN(n)) out.push({n, c:it[0]+it[1]/2, r:it[0]+it[1]});
    }
  });
  return out;
}
const dist = (a, col) => col ? Math.min(Math.abs(a.c-col.c), Math.abs(a.r-col.r)) : Infinity;
// Cabecera de columnas en un PDF: Importe / Abono-Entrada / Cargo-Salida / Saldo
function headerCols(items, text){
  const low = text.toLowerCase();
  if (!/saldo|balance/.test(low) || !/importe|cantidad|abono|haber|cargo|debe|entrada|salida/.test(low) || text.match(RE_AMT)) return null;
  const pos = re => { const it = items.find(i => re.test(String(i[2]).toLowerCase())); return it ? {c:it[0]+it[1]/2, r:it[0]+it[1]} : null; };
  return { imp:pos(/importe|cantidad/), abono:pos(/abono|haber|entrada/), cargo:pos(/cargo|debe|salida/), saldo:pos(/saldo|balance/) };
}
// Elige el importe (y el saldo) de una línea según las columnas
function pickAmount(am, cols){
  const money = cols ? [["imp",cols.imp],["abono",cols.abono],["cargo",cols.cargo]].filter(x => x[1]) : [];
  if (!money.length) return am.length>=2 ? {n:am[am.length-2].n, saldo:am[am.length-1].n, dudoso:false} : {n:am[0].n, saldo:null, dudoso:false};
  const dm = a => Math.min(...money.map(([,c]) => dist(a,c)));
  const ds = a => cols.saldo ? dist(a, cols.saldo) : Infinity;
  const cand = am.filter(a => dm(a) <= ds(a)), sal = am.filter(a => ds(a) < dm(a));
  const best = (cand.length ? cand : am).reduce((b, a) => dm(a) < dm(b) ? a : b);
  let n = best.n;
  const which = money.reduce((b, x) => dist(best, x[1]) < dist(best, b[1]) ? x : b)[0];
  if (which==="cargo" && cols.abono && n>0) n = -n;
  return { n, dudoso: !cand.length, saldo: sal.length ? sal.reduce((b, a) => ds(a) < ds(b) ? a : b).n : null };
}
function fromItems(rawLines, bank, defY){
  let cols = null; const out = [];
  for (const items of rawLines){
    const text = items.map(i => i[2]).join("  ");
    const h = headerCols(items, text); if (h){ cols = h; continue; }
    const tipo = classify(text); if (!tipo) continue;
    const am = lineAmounts(items); if (!am.length) continue;
    const p = pickAmount(am, cols);
    out.push({fecha:getDate(text, defY), banco:bank, concepto:cleanConcept(text), tipo, raw:p.n, dudoso:p.dudoso, alts:uniqAbs(am.map(a => a.n))});
  }
  return out;
}
// Columnas de una hoja de cálculo o CSV
function tableCols(tab){
  const low = r => r.map(c => String(c).toLowerCase().trim());
  let hi = tab.findIndex(r => { const t = low(r); return t.some(c => /fecha|date|datum/.test(c)) && t.some(c => /importe|amount|cantidad|betrag|abono|cargo|haber|debe|entrada|salida/.test(c)) && r.filter(c => String(c).trim()).length>=3; });
  if (hi<0) hi = tab.findIndex(r => r.some(c => /fecha|date|concepto|importe|amount|descrip/i.test(c)));
  if (hi<0) return null;
  const h = low(tab[hi]);
  const ci = (re, ex=[]) => h.findIndex((c,i) => re.test(c) && !ex.includes(i));
  const cF = ci(/fecha|date|datum/), cSaldo = ci(/saldo|balance/);
  const cAmt = ci(/importe|amount|cantidad|betrag|^valor$/, [cSaldo]);
  const cAbono = ci(/abono|haber|entrada|ingreso|credit/, [cSaldo]), cCargo = ci(/cargo|debe|salida|gasto|debit/, [cSaldo]);
  let cTxt = ci(/concepto|descrip|detalle/, [cF]); if (cTxt<0) cTxt = ci(/movimiento|operaci|type|tipo/, [cF, cAmt]);
  if (cAmt<0 && cAbono<0 && cCargo<0) return null;
  return {hi, cF, cSaldo, cAmt, cAbono, cCargo, cTxt};
}
const rowAmount = (r, c) => {
  if (c.cAmt>=0) return parseAny(r[c.cAmt]);
  const a = c.cAbono>=0 ? parseAny(r[c.cAbono]) : NaN, b = c.cCargo>=0 ? parseAny(r[c.cCargo]) : NaN;
  if (isNaN(a) && isNaN(b)) return NaN;
  return (isNaN(a) ? 0 : Math.abs(a)) - (isNaN(b) ? 0 : Math.abs(b));
};
function fromTable(tab, bank, defY){
  const c = tableCols(tab); if (!c) return null;
  const out = [];
  for (const r of tab.slice(c.hi+1)){
    const txt = r.join(" "), tipo = classify(txt); if (!tipo) continue;
    const raw = rowAmount(r, c); if (isNaN(raw)) continue;
    const alts = uniqAbs(r.map(parseAny).filter((n, i) => !isNaN(n) && i!==c.cF && /[.,]\d{1,2}$/.test(String(r[i]).trim())));
    out.push({fecha:getDate(c.cF>=0 ? r[c.cF] : txt, defY), banco:bank, concepto:String(c.cTxt>=0 ? r[c.cTxt] : cleanConcept(txt)).slice(0,120), tipo, raw, alts});
  }
  return out;
}
async function readBankPDF(file){
  if (!window.pdfjsLib) throw new Error("el lector de PDF no ha cargado; exporta el extracto en CSV o Excel");
  const items = await pdfLines(await file.arrayBuffer());
  return {lines:items.map(it => it.map(i=>i[2]).join("  ")), table:null, items};
}
// Muchos bancos (Openbank, por ejemplo) descargan un «.xls» que en realidad es una página HTML con una tabla
function htmlTable(buf){
  const head = new TextDecoder("latin1").decode(buf.slice(0, 4096));
  if (!/^\s*(\ufeff|ï»¿)?\s*</.test(head) || !/<table|<html/i.test(head + new TextDecoder("latin1").decode(buf.slice(4096, 200000)))) return null;
  const cs = (head.match(/charset\s*=\s*["']?([\w-]+)/i) || [])[1] || "utf-8";
  let txt; try { txt = new TextDecoder(/utf-?8/i.test(cs) ? "utf-8" : cs, { fatal:/utf-?8/i.test(cs) }).decode(buf); } catch(e){ txt = new TextDecoder("windows-1252").decode(buf); }
  const doc = new DOMParser().parseFromString(txt, "text/html"), table = [];
  for (const tr of doc.querySelectorAll("tr")){
    const row = [];
    for (const td of tr.querySelectorAll("td,th")){ row.push(td.textContent.replace(/\s+/g, " ").trim()); for (let k = 1; k < (+td.getAttribute("colspan") || 1); k++) row.push(""); }
    if (row.some(c => c)) table.push(row);
  }
  return table.length ? table : null;
}
// Fechas mezcladas: algunos bancos exportan las fechas con el día ≤ 12 como mes/día («10/05/2026» = 5 de octubre).
// Se decide cada fecha dudosa por el orden del extracto (más reciente arriba o abajo) y sus vecinas seguras.
function fixTableDates(tab){
  const c = tableCols(tab); if (!c || c.cF < 0) return 0;
  const rows = tab.slice(c.hi + 1), re = /^\s*(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\s*$/;
  const P = rows.map(r => { const m = String(r[c.cF] ?? "").match(re); if (!m) return null; let y = +m[3]; if (y < 100) y += 2000; return { a:+m[1], b:+m[2], y }; });
  const key = (d, m, y) => y * 10000 + m * 100 + d;
  const sure = P.map(x => !x ? null : x.a > 12 && x.b <= 12 ? key(x.a, x.b, x.y) : x.b > 12 && x.a <= 12 ? key(x.b, x.a, x.y) : x.a === x.b ? key(x.a, x.b, x.y) : null);
  const ks = sure.filter(k => k != null); let desc = 0, asc = 0;
  for (let i = 1; i < ks.length; i++){ if (ks[i] < ks[i - 1]) desc++; else if (ks[i] > ks[i - 1]) asc++; }
  if (!desc && !asc) return 0;
  const down = desc > asc, ok = (prev, k, next) => (prev == null || (down ? k <= prev : k >= prev)) && (next == null || (down ? k >= next : k <= next));
  // ¿Las fechas dudosas de este archivo van como día/mes o como mes/día? Gana la que deja el extracto ordenado
  const breaks = md => { let n = 0, pv = null; P.forEach((x, i) => { if (!x) return; const k = sure[i] ?? (md ? key(x.b, x.a, x.y) : key(x.a, x.b, x.y)); if (pv != null && (down ? k > pv : k < pv)) n++; pv = k; }); return n; };
  const preferMD = breaks(true) < breaks(false);
  let prev = null, swapped = 0;
  P.forEach((x, i) => {
    if (!x) return;
    let k = sure[i];
    if (k == null){
      let next = null; for (let j = i + 1; j < P.length; j++) if (sure[j] != null){ next = sure[j]; break; }
      const dm = key(x.a, x.b, x.y), md = key(x.b, x.a, x.y);
      const first = preferMD ? md : dm, second = preferMD ? dm : md;
      k = ok(prev, first, next) || !ok(prev, second, next) ? first : second;
      if (k === md) swapped++;
    }
    const d = k % 100, m = Math.floor(k / 100) % 100, y = Math.floor(k / 10000);
    rows[i][c.cF] = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
    prev = k;
  });
  return swapped;
}
async function readBankSheet(file){
  const raw = await file.arrayBuffer(), html = htmlTable(raw);
  if (html){ fixTableDates(html); return {lines:html.map(r=>r.join("  ")), table:html}; }
  if (!window.XLSX) throw new Error("el lector de Excel no ha cargado; recarga la página");
  let wb;
  if (/\.(csv|txt)$/i.test(file.name)){
    const buf = await file.arrayBuffer(); let txt;
    try { txt = new TextDecoder("utf-8", {fatal:true}).decode(buf); } catch(e){ txt = new TextDecoder("windows-1252").decode(buf); }
    wb = XLSX.read(txt, {type:"string", raw:true});
  } else wb = XLSX.read(raw, {type:"array", cellDates:true, dateNF:"dd/mm/yyyy"});
  const table = [];
  wb.SheetNames.forEach(n => table.push(...XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, raw:false, defval:"", dateNF:"dd/mm/yyyy"})));
  fixTableDates(table);
  return {lines:table.map(r=>r.join("  ")), table};
}
// ---------- Extracto de cuenta de Trade Republic ----------
// Cada movimiento ocupa varias líneas: «14 ene» · tipo + descripción + importe + saldo · «2026».
// El signo sale del saldo (sube o baja), así los dividendos anulados y vueltos a pagar no se cuentan dos veces.
const isTRStatement = t => /trade republic/i.test(t) && /transacciones de cuenta|resumen de estado de cuenta/i.test(t);
function trStatement(rawLines, defY){
  const T = l => l.map(i => String(i[2]).trim()).filter(Boolean);
  const MES = {ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,oct:10,nov:11,dic:12};
  const RE_D = /^(\d{1,2}) (ene|feb|mar|abr|may|jun|jul|ago|sept?|set|oct|nov|dic)\.?(?:\s+(.*))?$/i, RE_E = /^-?[\d.]+,\d{2}\s?€$/;
  const FOOT = /trade republic bank gmbh|^creado en|^p[aá]gina \d|^c\/ velazquez|^nif|^28001|registro mercantil|charlottenburg|directores generales|thomas pischke|^fecha$|^tipo$|^descripci[oó]n$|^entrada de$|^salida de$|^dinero$|^balance$/i;
  let prev = null, cur = null; const tx = [];
  const close = () => { if (cur) tx.push(cur); cur = null; };
  for (const l of rawLines){
    // Celdas con dos importes juntos («6.854,68 € 21.199,78 €») se separan
    const t = T(l).flatMap(x => /€.*\d.*€/.test(x) ? x.split(/(?<=€)\s+/) : [x]); if (!t.length) continue;
    if (prev == null && /^cuenta corriente$/i.test(t[0]) && t.length >= 2 && RE_E.test(t[1])) prev = parseAny(t[1]);
    if (/^(transacciones de cuenta|resumen del fondo|resumen de estado)/i.test(t[0]) && cur){ close(); continue; }
    // Al final viene el resumen del saldo y las notas: ahí se acaban los movimientos
    if (/^(resumen del balance|notas sobre el extracto|cuentas colectivas)/i.test(t[0])){ close(); break; }
    const d = t[0].match(RE_D);
    if (d){ close(); const mm = d[2].toLowerCase(); cur = { d:+d[1], m:MES[/^se[pt]/.test(mm) ? "sep" : mm], y:null, txt:[], amts:[] }; t.shift(); if (d[3]) t.unshift(d[3]); }
    if (!cur) continue;
    if (t.some(x => FOOT.test(x))){ if (t.every(x => FOOT.test(x) || /^www\./.test(x) || /^(andreas|gernot|christian)/i.test(x) || /^brunnenstrasse|^domicilio|^nif-iva/i.test(x))) continue; }
    // La cabecera de cada página (FECHA · TIPO · DESCRIPCIÓN…) no es parte del movimiento
    if (t.length >= 4 && t.filter(x => FOOT.test(x)).length >= 4) continue;
    for (const x of t){
      if (/^20\d{2}$/.test(x) && cur.y == null){ cur.y = +x; continue; }
      if (RE_E.test(x)){ cur.amts.push(parseAny(x)); continue; }
      cur.txt.push(x.replace(/null$/, ""));
    }
  }
  close();
  const isinName = {};
  for (const x of tx){ const m = x.txt.join(" ").match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\s+(.+?),\s*quantity/); if (m && !isinName[m[1]]) isinName[m[1]] = m[2].replace(/\s+(S\.?A\.?(?=\s|$)|INH\.|EO\b|-?,\d+|\d+\b).*$/i, "").trim(); }
  const movs = [], found = [];
  for (const x of tx){
    if (x.amts.length < 2) continue;
    const amt = x.amts[x.amts.length - 2], bal = x.amts[x.amts.length - 1];
    const text = x.txt.join(" ").replace(/\s+/g, " ").trim();
    let sign = 1;
    if (prev != null){ if (Math.abs(prev - amt - bal) < 0.015) sign = -1; else if (Math.abs(prev + amt - bal) < 0.015) sign = 1; else sign = /tarjeta|buy trade|savings plan|outgoing|pago|cargo/i.test(text) ? -1 : 1; }
    else if (/tarjeta|buy trade|savings plan|outgoing/i.test(text)) sign = -1;
    prev = bal;
    const fecha = `${String(x.d).padStart(2,"0")}/${String(x.m).padStart(2,"0")}/${x.y || defY}`;
    const isin = (text.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\b/) || [])[1];
    const quien = isin ? (isinName[isin] ? ` ${isinName[isin]} (${isin})` : ` ${isin}`) : "";
    let tipo = null, concepto = text;
    if (/interest payment|^inter[eé]s/i.test(text)){ tipo = "int"; concepto = "Intereses de la cuenta"; }
    else if (/dividend|^rentabilidad/i.test(text)){ tipo = "div"; concepto = (/liquidation/i.test(text) ? (/^ES06/.test(isin || "") ? "Retribución flexible (venta de derechos)" : "Pago por liquidación") : "Dividendo") + quien; }
    else if (/sell trade/i.test(text)){ tipo = "venta"; concepto = "Venta" + quien; }
    else if (/buy trade|savings plan/i.test(text)) concepto = (/savings plan/i.test(text) ? "Plan de inversión" : "Compra") + quien;
    else if (/cash reward/i.test(text)) concepto = "Bonificación (cash reward)";
    movs.push({ fecha, concepto:concepto.slice(0,120), importe:sign * amt, saldo:bal });
    if (tipo) found.push({ fecha, banco:"Trade Republic", concepto, tipo, raw:sign * amt, alts:[amt] });
  }
  // Un cobro anulado (cargo por el mismo importe) se descuenta del cobro original
  for (const r of found.filter(r => (r.tipo==="div" || r.tipo==="int") && r.raw < 0)){
    const o = found.find(x => x !== r && !x.anulado && x.tipo===r.tipo && x.concepto===r.concepto && Math.abs(x.raw + r.raw) < 0.005 && x.raw > 0);
    if (o){ o.anulado = true; r.anulado = true; }
  }
  return { movs, found:found.filter(r => !r.anulado) };
}
async function handleBankFiles(list, hash){
  const st = $("bstatus"), msgs = [];
  for (const f of list){
    st.textContent = "Leyendo "+f.name+"…";
    try {
      const {lines, table, items} = /\.pdf$/i.test(f.name) ? await readBankPDF(f) : await readBankSheet(f);
      const joined = lines.join(" "), defY = fileYear(joined);
      const bank = bankOf(f.name, joined); let acct = acctOf(bank, joined);
      const tr = items && isTRStatement(joined) ? trStatement(items, defY) : null;
      let found = tr ? tr.found : table ? fromTable(table, bank, defY) : items ? fromItems(items, bank, defY) : null;
      if (!tr && (!found || !found.length)) found = lines.map(l => fromLine(l, bank, defY)).filter(Boolean);
      found = found.filter(r => !(["div","int"].includes(r.tipo) && r.raw<0)); // cargos que no son cobros
      const movs = tr ? tr.movs : table ? allFromTable(table, defY) : items ? allFromItems(items, defY) : [];
      orderFile(movs);
      const hasRet = found.some(r => r.tipo==="ret");
      // Si vuelves a subir el mismo archivo, sustituye su versión anterior
      state.bank.rows = state.bank.rows.filter(r => !r.example && r.file!==f.name);
      state.bank.all = (state.bank.all||[]).filter(m => m.file!==f.name);
      // Mismo banco, fecha, importe y tipo = mismo cobro, aunque el PDF y el Excel escriban el concepto distinto
      const fk = r => [r.banco, r.fecha, (+r.importe||0).toFixed(2), r.tipo, ["venta","otro"].includes(r.tipo) ? normC(r.concepto) : ""].join("|");
      const seenF = new Set(state.bank.rows.map(fk)); let dup = 0, nF = 0;
      for (const r of found){
        const y = yearOf(r.fecha);
        const row = {id:uid(), file:f.name, inc: r.tipo!=="otro" && (!y || y===curYear), fecha:r.fecha, banco:bank, concepto:r.concepto, tipo:r.tipo,
          importe: r.tipo==="venta" ? 0 : Math.abs(r.raw), modo: hasRet ? "bruto" : "neto", retOrigen:0, alts:(r.alts||[]).length>1 ? r.alts : undefined, dudoso:r.dudoso||undefined};
        if (seenF.has(fk(row))){ dup++; continue; }
        state.bank.rows.push(row); nF++;
      }
      // Si el archivo no trae el IBAN (o lo trae distinto) pero sus movimientos ya están en una cuenta, es esa cuenta
      const bk = m => [m.fecha, (+m.importe).toFixed(2), (+m.saldo).toFixed(2)].join("|");
      const withSaldo = movs.filter(m => m.saldo!=null);
      if (withSaldo.length){
        const mine = new Set(withSaldo.map(bk)), hits = {};
        for (const o of state.bank.all) if (o.saldo!=null && o.acct.startsWith(bank) && mine.has(bk(o))) hits[o.acct] = (hits[o.acct]||0)+1;
        const best = Object.entries(hits).sort((a,b) => b[1]-a[1])[0];
        if (best && best[0]!==acct && best[1] >= Math.max(2, Math.ceil(withSaldo.length*0.3))){ msgs.push(`${f.name}: es la misma cuenta que ${best[0]} (coinciden ${best[1]} movimientos), así que lo he unido a ella.`); acct = best[0]; }
      }
      // Con saldo, fecha + importe + saldo identifican el movimiento; sin saldo, también el concepto
      const mk = m => [m.acct, m.fecha, (+m.importe).toFixed(2), m.saldo==null ? normC(m.concepto) : (+m.saldo).toFixed(2)].join("|");
      const seenA = new Set(state.bank.all.map(mk)); let nA = 0;
      for (const m of movs){
        const x = {file:f.name, acct, fecha:m.fecha, concepto:m.concepto, importe:Math.round(m.importe*100)/100, saldo:m.saldo==null ? null : Math.round(m.saldo*100)/100, seq:m.seq, dudoso:m.dudoso};
        if (seenA.has(mk(x))){ dup++; continue; }
        state.bank.all.push(x); nA++;
      }
      state.bank.files = state.bank.files.filter(x => x.name!==f.name).concat({name:f.name, bank, acct, n:nF, m:nA, hash});
      if (!nF && !nA) msgs.push(`En ${f.name} no he encontrado movimientos.`);
      if (dup) msgs.push(`${f.name}: ${dup} movimientos ya estaban en otro extracto y no se han duplicado.`);
    } catch(e){ msgs.push(`No he podido leer ${f.name}: ${e.message}.`); }
  }
  st.textContent = msgs.join(" ");
  save(); render();
  return msgs;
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

const normC = s => String(s||"").toLowerCase().replace(/\s+/g," ").trim().slice(0,40);
const dkey = f => { const m = String(f).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? +(m[3]+m[2]+m[1]) : 0; };
const kDays = k => Date.UTC(Math.floor(k/1e4), Math.floor(k/100)%100-1, k%100)/864e5;
const kFmt = k => k ? `${String(k%100).padStart(2,"0")}/${String(Math.floor(k/100)%100).padStart(2,"0")}/${Math.floor(k/1e4)}` : "";
const fileYear = txt => { const c = {}; for (const m of String(txt).matchAll(/\b(20\d{2})\b/g)) c[m[1]] = (c[m[1]]||0)+1; const b = Object.entries(c).sort((a,b)=>b[1]-a[1])[0]; return b ? +b[0] : curYear; };
// Solo se guardan los 4 últimos dígitos del IBAN, para distinguir cuentas del mismo banco
// El IBAN español tiene 24 caracteres: lo que venga detrás (un código postal, por ejemplo) no es del IBAN
const ibanEnd = raw => { const s = raw.replace(/\s/g,""); return (/^ES/.test(s) ? s.slice(0,24) : s).slice(-4); };
const acctOf = (bank, text) => {
  const ib = String(text).match(/\bIBAN:?\s*([A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?)/); if (ib) return bank + " ···" + ibanEnd(ib[1]);
  const m = String(text).match(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){4,7}(?: ?[A-Z0-9]{1,3})?\b/); if (m) return bank + " ···" + ibanEnd(m[0]);
  // Cuenta enmascarada («Número de Cuenta: 0073 0100 59……»): los últimos dígitos visibles
  const n = String(text).match(/n[uú]mero de cuenta:?\s*((?:\d[\d\s]{6,}\d))/i); if (n){ const d = n[1].replace(/\s/g,""); return bank + " ···" + d.slice(-4); }
  const st = String(text).match(/\*{2,}\s?(\d{4})\b/); if (st) return bank + " ···" + st[1];
  return bank; };

function allFromItems(rawLines, defY){
  let cols = null, last = null; const out = [];
  const SKIP = /saldo (inicial|final|anterior|a fecha|al )|^\s*total|resumen|p[aá]gina \d|page \d/i;
  for (const items of rawLines){
    const text = items.map(i => i[2]).join("  ");
    const h = headerCols(items, text); if (h){ cols = h; last = null; continue; }
    const am = lineAmounts(items);
    const head = items.slice(0,2).map(i => i[2]).join(" ");
    const fecha = getDate(head, defY);
    if (!fecha){
      if (!/[a-záéíóúñ]{3,}/i.test(text)) continue; // líneas solo con números (p. ej. el año bajo la fecha)
      if (last && !am.length && text.length<70 && last.concepto.length<70 && !/p[aá]gina|page|iban|bic|saldo|fecha|trade republic|ibercaja|openbank/i.test(text)) last.concepto = (last.concepto+" "+cleanConcept(text)).trim();
      else last = null;
      continue;
    }
    if (!am.length || SKIP.test(text)){ last = null; continue; }
    const p = pickAmount(am, cols);
    last = { fecha, concepto: cleanConcept(text) || "Movimiento", importe: p.dudoso ? 0 : p.n, saldo: p.dudoso ? p.n : p.saldo, dudoso: p.dudoso || undefined };
    out.push(last);
  }
  return out;
}
function allFromTable(tab, defY){
  const c = tableCols(tab); if (!c) return [];
  const out = [];
  for (const r of tab.slice(c.hi+1)){
    const fecha = getDate(c.cF>=0 ? r[c.cF] : r.join(" "), defY); if (!fecha) continue;
    const imp = rowAmount(r, c); if (isNaN(imp)) continue;
    const s = c.cSaldo>=0 ? parseAny(r[c.cSaldo]) : NaN;
    out.push({ fecha, concepto: String(c.cTxt>=0 ? r[c.cTxt] : cleanConcept(r.join(" "))).trim().slice(0,120) || "Movimiento", importe:imp, saldo: isNaN(s) ? null : s });
  }
  return out;
}
// Detecta si el extracto va de más antiguo a más reciente o al revés, usando el saldo de cada línea
function orderFile(movs){
  let asc = 0, desc = 0;
  for (let i=1; i<movs.length; i++){
    const a = movs[i-1], b = movs[i];
    if (a.saldo!=null && b.saldo!=null){
      if (Math.abs(a.saldo + b.importe - b.saldo) < 0.015) asc++;
      if (Math.abs(b.saldo + a.importe - a.saldo) < 0.015) desc++;
    }
    const ka = dkey(a.fecha), kb = dkey(b.fecha);
    if (kb>ka) asc += 0.5; else if (kb<ka) desc += 0.5;
  }
  const rev = desc > asc;
  movs.forEach((m, i) => m.seq = rev ? movs.length-1-i : i);
}

function unified(){
  const all = state.bank.all || []; if (!all.length) return null;
  const alias = state.bank.alias || {};
  const fi = new Map(state.bank.files.map((f,i) => [f.name, i]));
  const list = all.map((m,i) => ({...m, ac:(alias[m.acct]||"").trim() || m.acct, k:dkey(m.fecha), fi:fi.get(m.file) ?? 999, i}));
  list.sort((a,b) => a.k-b.k || a.fi-b.fi || (a.seq??0)-(b.seq??0) || a.i-b.i);
  const by = {};
  for (const m of list) (by[m.ac] = by[m.ac] || []).push(m);
  const open = {};
  for (const [a, ms] of Object.entries(by)){
    const f = ms.findIndex(m => m.saldo!=null);
    if (f<0){ ms.forEach(m => m.bal = null); open[a] = null; continue; }
    let bal = ms[f].saldo;
    for (let i=f; i<ms.length; i++){ const m = ms[i]; bal = m.saldo!=null ? m.saldo : bal + m.importe; m.bal = bal; }
    bal = ms[f].saldo - ms[f].importe;
    for (let i=f-1; i>=0; i--){ ms[i].bal = bal; bal -= ms[i].importe; }
    open[a] = bal;
  }
  const cur = {...open};
  for (const m of list){ if (m.bal!=null) cur[m.ac] = m.bal; m.total = Object.values(cur).reduce((t,v) => t+(v||0), 0); }
  // Traspasos entre tus propias cuentas: mismo importe con signo contrario, en cuentas distintas, con 3 días de margen como mucho
  let nTr = 0;
  if (Object.keys(by).length>1){
    for (const m of list){
      if (m.importe>=0 || m.tr) continue;
      const tw = list.find(o => !o.tr && o.ac!==m.ac && o.importe>0 && Math.abs(o.importe + m.importe)<0.005 && Math.abs(kDays(o.k)-kDays(m.k))<=3);
      if (tw){ m.tr = tw.tr = true; nTr++; }
    }
  }
  // Traspasos a cuentas que no has subido (depósito, otra cuenta…): el banco lo dice en el concepto
  for (const m of list) if (!m.tr && /traspaso propio|transferencia interna|entre (mis|tus) cuentas/i.test(m.concepto)){ m.tr = true; nTr++; }
  const accts = Object.entries(by).map(([a, ms]) => {
    const withBal = ms.filter(m => m.bal!=null), lastM = withBal[withBal.length-1];
    return { name:a, keys:[...new Set(ms.map(m => m.acct))], n:ms.length, bal: lastM ? lastM.bal : null, fecha: lastM ? lastM.fecha : ms[ms.length-1].fecha };
  });
  return { list, accts, open, nTr };
}

let uf = { acct:"", scope:"year", order:"desc", text:"", tr:false, limit:200 };

// --- Ventas (hoja FIFO) ---

const fechaDMY = s => {
  const m = RE_DATE.exec(String(s||"")); if (!m) return null;
  let d, mo, y; if (m[1]){ d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; } else { y = +m[4]; mo = +m[5]; d = +m[6]; }
  return { txt: String(d).padStart(2,"0") + "/" + String(mo).padStart(2,"0") + "/" + y, y };
};
function parseFifoTable(table){
  const out = [];
  for (let i = 0; i < table.length; i++){
    const r = (table[i]||[]).map(c => String(c??"").trim());
    const iF = r.findIndex(c => /^fecha venta$/i.test(c)), iV = r.findIndex(c => /^valor$/i.test(c));
    const iT = r.findIndex(c => /^valor de transmisi/i.test(c)), iA = r.findIndex(c => /^valor de adquisici/i.test(c));
    if (iF < 0 || iT < 0 || iA < 0) continue;
    for (i = i + 1; i < table.length; i++){
      const x = (table[i]||[]).map(c => String(c??"").trim());
      if (!x.some(Boolean) || /^total$/i.test(x[iF]) || /^no hay ventas/i.test(x[iF])) break;
      const f = fechaDMY(x[iF]), venta = parseAny(x[iT]), coste = parseAny(x[iA]);
      if (!f || isNaN(venta) || isNaN(coste)) continue;
      out.push({ fecha:f.txt, y:f.y, valor:(iV >= 0 ? x[iV] : "") || "Venta", venta, coste });
    }
  }
  return out;
}
function applyFifoVentas(rows){
  if (!rows.length) return "no encuentro la tabla de ventas del FIFO («Fecha venta», «Valor de transmisión», «Valor de adquisición»).";
  const r2 = v => Math.round(v*100)/100;
  const mine = rows.filter(r => r.y===curYear), otros = [...new Set(rows.filter(r => r.y!==curYear).map(r => r.y))];
  if (!mine.length) return `las ventas son de ${otros.join(", ")}, no de ${curYear}. Cambia de ejercicio arriba y vuelve a subirlo.`;
  // Una línea por venta: se juntan las fracciones del mismo valor vendidas el mismo día
  const merged = new Map();
  mine.forEach(r => { const k = r.fecha + "|" + r.valor, m = merged.get(k) || { fecha:r.fecha, valor:r.valor, venta:0, coste:0 }; m.venta += r.venta; m.coste += r.coste; merged.set(k, m); });
  const s = state.settings; s.ventas = (s.ventas||[]).filter(v => v.src!=="FIFO");
  const antes = mine.length, hoy = new Date().toLocaleDateString("es-ES");
  const nuevas = [...merged.values()].map(m => ({ id:uid(), src:"FIFO", srcAt:hoy, key:m.fecha + "|" + m.valor,
    nombre: m.valor.replace(/^[A-Z]{2,8}:/, ""), tipo: /^CURRENCY:|^(BTC|ETH|ADA|SOL|XRP)/i.test(m.valor) ? "cripto" : "acc",
    fecha:m.fecha, venta:r2(m.venta), coste:r2(m.coste) }));
  s.ventas.push(...nuevas);
  save(); render();
  const res = nuevas.reduce((t, v) => t + v.venta - v.coste, 0);
  const dup = s.ventas.filter(v => v.src!=="FIFO" && nuevas.some(n => n.fecha===(fechaDMY(v.fecha)||{}).txt));
  return `${nuevas.length} venta${nuevas.length===1?"":"s"} de ${curYear}${antes > nuevas.length ? ` (he juntado las fracciones del mismo día)` : ""}, resultado ${res>=0?"+":""}${eur(res)}.`
    + (otros.length ? ` Había también ventas de ${otros.join(", ")}: no las he tocado.` : "")
    + (dup.length ? ` ⚠️ Tienes ${dup.length} venta${dup.length===1?"":"s"} apuntada${dup.length===1?"":"s"} a mano con la misma fecha (${dup.map(v => v.nombre||"sin nombre").join(", ")}): si es la misma, bórrala para no contarla dos veces.` : "");
}

// --- Patrimonio ---

const valOf = i => i.valor!=null ? i.valor : (i.qty||0)*(i.precio||0);
const IS_AMT = t => /^-?[\d.]+,\d{1,6}(\s*EUR)?$|^-?\d+\.\d{1,2}(\s*EUR)?$/i.test(String(t).trim());
function parsePatDoc(lines, fname){
  const T = l => l.map(i => String(i[2]).trim()).filter(Boolean);
  const all = lines.map(l => T(l).join("  ")).join("\n");
  const entidad = bankOf(fname, all);
  let fecha = "";
  for (const l of lines){ const t = T(l).join(" "); if (/^a \d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/i.test(t) || /^a \d{1,2} de /i.test(t)){ fecha = getDate(t); break; } }
  if (!fecha){ const f = lines.find(l => /^fecha$/i.test(T(l)[0]||"")); if (f) fecha = getDate(T(f).join(" ")); }
  let sec = null, cur = null, efectivo = null, total = null, resumenEf = null;
  const pos = [];
  for (const l of lines){
    const t = T(l); if (!t.length) continue;
    const one = t.length===1 ? t[0].toLowerCase() : "";
    if (one && /^(wallet crypto|cripto|criptoactivos|crypto)/.test(one)){ sec = "cripto"; cur = null; continue; }
    if (one && /^(cuenta de valores|valores|acciones|fondos|etf)/.test(one)){ sec = /fondos/.test(one) ? "fondo" : "acc"; cur = null; continue; }
    if (one && /^(efectivo|liquidez|cuentas?)$/.test(one)){ sec = "cash"; cur = null; continue; }
    if (/^total$/i.test(t[0]) && t.length>=2 && IS_AMT(t[t.length-1])){ total = parseAny(t[t.length-1]); continue; }
    if (!sec && /^efectivo$/i.test(t[0]) && t.length>=2 && IS_AMT(t[t.length-1])){ resumenEf = parseAny(t[t.length-1]); continue; }
    if (sec==="cash"){
      if (/cuenta|efectivo|saldo|balance/i.test(t[0]) && IS_AMT(t[t.length-1]) && t.length>=2){ efectivo = (efectivo||0) + parseAny(t[t.length-1]); }
      continue;
    }
    if (sec==="acc" || sec==="fondo" || sec==="cripto"){
      // Línea de posición: cantidad · nombre · precio · valor
      if (t.length>=4 && /^[\d.]+(,\d+)?(\s*(unidades|uds\.?|participaciones|títulos))?$/i.test(t[0]) && IS_AMT(t[t.length-1]) && IS_AMT(t[t.length-2])){
        const nombre = t.slice(1, -2).filter(x => !/^unidades$/i.test(x)).join(" ").trim();
        const tipo = sec==="acc" && /\bfund\b|fondo|\bfi\b/i.test(nombre) ? "fondo" : sec;
        cur = { nombre, tipo, qty: parseAny(t[0].replace(/[a-zñ.\s]+$/i, "")), precio: parseAny(t[t.length-2]), valor: parseAny(t[t.length-1]) };
        pos.push(cur); continue;
      }
      if (!cur) continue;
      const line = t.join(" ");
      const isin = line.match(/ISIN:?\s*([A-Z]{2}[A-Z0-9]{9}\d)/); if (isin){ cur.isin = isin[1]; continue; }
      const cust = line.match(/pa[ií]s de custodia:?\s*(.+)$/i); if (cust){ cur.custodia = cust[1].trim(); continue; }
      if (cur.tipo==="cripto" && !cur.ticker){ const tk = t.find(x => /^[A-Z0-9]{2,10}$/.test(x)); if (tk) cur.ticker = tk; }
    }
  }
  if (efectivo==null && resumenEf!=null) efectivo = resumenEf;
  if (!pos.length){ const tr = parseInstrTable(lines); if (tr.pos.length){ pos.push(...tr.pos); if (total==null) total = tr.total; } }
  if (!fecha){ const m = all.match(/a fecha (?:de )?(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i); if (m) fecha = getDate(m[1]); }
  return { entidad, fecha, pos, efectivo, total };
}
// Tabla de Trade Republic: VALOR NOMINAL | NOMBRE DEL INSTRUMENTO | PRECIO | (PRECIO DE COMPRA | GANANCIA) | COTIZACIÓN EN EUR
function parseInstrTable(lines){
  const T = l => l.map(i => String(i[2]).trim()).filter(Boolean);
  const all = lines.map(l => T(l).join(" ")).join("\n");
  const cripto = /criptomoneda|cripto/i.test(all.slice(0, 3000));
  const pos = []; let inT = false, cur = null, total = null;
  const QTY = /^-?[\d.]+(,\d+)?(\s*t[ií]t\.?)?$/i;
  for (const l of lines){
    const t = T(l); if (!t.length) continue; const line = t.join(" ");
    if (/valor nominal/i.test(line) && /nombre del (instrumento|valor)/i.test(line)){ inT = true; continue; }
    // Total de cada cuenta («VALORES DE MERCADO TOTALES: 718,85 €» o «NÚMERO DE POSICIONES: 10 · 48.828,61 EUR»): se suman
    const tot = line.match(/valores? de mercado totales?:?\s*(-?[\d.]+,\d{2})|n[uú]mero de posiciones:?\s*\d+\s+(-?[\d.]+(?:,\d{1,2})?)\s*(?:€|eur)/i);
    if (tot){ total = (total || 0) + parseAny(tot[1] || tot[2]); inT = false; continue; }
    if (!inT) continue;
    if (t.length >= 3 && QTY.test(t[0]) && IS_AMT(t[t.length-1]) && !IS_AMT(t[1])){
      const nombre = t[1].replace(/\s+/g, " ").trim(), nums = t.slice(2).map(parseAny);
      const tipo = cripto ? "cripto" : /\b(fund|fondo|fi|fim)\b/i.test(nombre) ? "fondo" : "acc";
      cur = { nombre, tipo, qty:parseAny(t[0].replace(/\s*t[ií]t\.?$/i, "")), precio:nums[0], valor:nums[nums.length-1], coste:nums.length >= 4 ? nums[1] : undefined };
      pos.push(cur); continue;
    }
    if (cur){
      const isin = line.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\b/); if (isin && !cur.isin) cur.isin = isin[1];
      const cust = line.match(/pa[ií]s de custodia:?\s*(.+)$/i); if (cust) cur.custodia = cust[1].trim();
    }
  }
  // El precio del extracto viene redondeado: mejor el que sale del valor de mercado
  for (const p of pos) if (p.qty) p.precio = Math.round(p.valor / p.qty * 1e6) / 1e6;
  return { pos, total };
}
async function handlePatFiles(list, hash){
  const st = $("pstatus"), msgs = [];
  for (const f of list){
    st.textContent = "Leyendo "+f.name+"…";
    try {
      if (!window.pdfjsLib) throw new Error("el lector de PDF no ha cargado; recarga la página");
      const d = parsePatDoc(await pdfLines(await f.arrayBuffer()), f.name);
      if (!d.pos.length && d.efectivo==null){ msgs.push(`En ${f.name} no he encontrado posiciones ni efectivo. ¿Es un extracto de patrimonio o de cartera?`); continue; }
      normInm();
      const s = state.settings, ent = d.entidad;
      // Trade Republic da un extracto para las acciones y otro para la cripto: cada uno sustituye solo lo suyo
      const kind = d.efectivo!=null ? "todo" : d.pos.every(p => p.tipo==="cripto") ? "cripto" : d.pos.every(p => p.tipo!=="cripto") ? "valores" : "todo";
      const mine = i => (i.src===ent || String(i.src||"").startsWith(ent+"|")) && (kind==="todo" || (kind==="cripto") === (i.tipo==="cripto"));
      s.cartera = s.cartera.filter(i => !mine(i));
      for (const p of d.pos) s.cartera.push({ id:uid(), nombre: p.nombre + (p.ticker ? ` (${p.ticker})` : ""), tipo:p.tipo, entidad:ent, qty:p.qty, precio:p.precio, valor:p.valor,
        ext: !!(p.custodia && !/espa[ñn]a/i.test(p.custodia)), isin:p.isin, src:ent+"|"+kind, fecha:d.fecha });
      s.patDocs = (s.patDocs||[]).filter(x => !(x.entidad===ent && (kind==="todo" || (x.kind||"todo")===kind))).concat({ entidad:ent, kind, fecha:d.fecha, file:f.name, n:d.pos.length, efectivo:d.efectivo, total:d.total, hash });
      const sum = d.pos.reduce((t,p) => t+(p.valor||0), 0) + (d.efectivo||0);
      if (d.total!=null && Math.abs(sum - d.total) > 0.05) msgs.push(`${f.name}: la suma leída (${eur(sum)}) no coincide con el total del extracto (${eur(d.total)}). Revisa las posiciones en Inversiones.`);
      const y = yearOf(d.fecha); if (y && y!==curYear) msgs.push(`${f.name} es de ${y} y tienes abierto ${curYear}: lo he guardado en ${curYear}.`);
    } catch(e){ msgs.push(`No he podido leer ${f.name}: ${e.message}.`); }
  }
  st.textContent = msgs.join(" ");
  save(); render();
  return msgs;
}

// --- Certificado de retenciones ---

const RE_CERT = /certificado de retenciones|retenciones e ingresos a cuenta|importe [ií]ntegro satisfecho/i;
const certsOf = s => Array.isArray(s?.certs) ? s.certs : [];
function parseCert(lines){
  const norm = NominaParser.norm;
  const T = lines.map(l => l.map(i => i[2]).join(" ")), N = T.map(t => norm(t)), all = N.join("\n");
  if (!/dinerari/.test(all) || !/trabajo|laboral/.test(all)) return null;
  const AMT = /\d{1,3}(?:\.\d{3})*,\d{2}(?!\d)/g;
  const nums = t => (t.match(AMT)||[]).map(v => parseFloat(v.replace(/\./g,"").replace(",",".")));
  const words = j => /[a-z]{5,}/.test(N[j]);
  // Solo la parte de rendimientos del año (antes de atrasos y reintegros)
  let end = N.findIndex(t => /atrasos|ejercicios anteriores/.test(t)); if (end<0) end = N.length;
  const usedL = new Set();
  let dev = 0, irpf = 0, hit = 0;
  for (let i=0; i<end; i++){
    if (!/dinerari/.test(N[i])) continue;
    let a = nums(T[i]); usedL.add(i);
    // Si las cifras van en otra fila (cajas un poco desplazadas), la de al lado sin texto
    for (const j of [i+1, i-1]){
      if (a.length>=2 || j<0 || j>=end || usedL.has(j) || words(j)) continue;
      const b = nums(T[j]); if (b.length){ a = a.concat(b); usedL.add(j); }
    }
    if (a.length){ dev += a[0]; irpf += a[1]||0; hit++; }
  }
  if (!hit) return null;
  let ss = null;
  for (let i=0; i<end && ss==null; i++){
    if (!/19\.2|importe de los gastos/.test(N[i])) continue;
    for (const j of [i, i+1, i-1]){
      if (j<0 || j>=end) continue;
      const a = nums(T[j]);
      if (a.length && (j===i || !words(j) || /19\.2|gastos/.test(N[j]))){ ss = a[a.length-1]; break; }
    }
  }
  const ej = all.match(/ejercicio\s*(?:de\s*)?(20\d{2})/);
  let pagador = "";
  const k = N.findIndex(t => /razon social/.test(t));
  if (k>=0){
    const same = T[k].replace(/.*raz[oó]n social:?/i, "").trim();
    const cands = (same ? [same] : []).concat(T.slice(k+1, k+3));
    for (const t0 of cands){ const t = t0.replace(/\b[A-Z]\d{7}[A-Z0-9]\b|\b\d{8}[A-Z]\b|N\.?I\.?F\.?:?/gi, "").trim(); if (t && !/domicilio|nif|apellidos/i.test(t)){ pagador = t; break; } }
  }
  const r2 = v => Math.round(v*100)/100;
  return { dev:r2(dev), irpf:r2(irpf), ss: ss==null ? null : r2(ss), ejercicio: ej ? +ej[1] : null, pagador };
}
// Guarda el certificado en su ejercicio (aunque no sea el que tienes abierto). El mismo archivo o la misma empresa lo sustituyen.
function addCert(c, name, hash){
  const y = c.ejercicio || curYear;
  const put = list => {
    const i = list.findIndex(x => (hash && x.hash===hash) || (x.pagador && c.pagador && normC(x.pagador)===normC(c.pagador)) || (!x.pagador && !c.pagador && x.file && x.file===name));
    const item = { id: i>=0 ? list[i].id : uid(), file:name, hash, pagador:c.pagador||"", ejercicio:y, dev:c.dev, irpf:c.irpf, ss:c.ss };
    if (i>=0) list[i] = item; else list.push(item);
    return i>=0;
  };
  if (y===curYear){
    state.settings.certs = certsOf(state.settings).slice(); const rep = put(state.settings.certs);
    state.settings.certUse = true; save(); render(); return { year:y, rep };
  }
  const e = store.drafts[y] || store.saved[y];
  const data = e ? JSON.parse(JSON.stringify(e.data)) : { rows:[], settings:{}, labels:JSON.parse(JSON.stringify(DEFAULT_LABELS)), bank:{rows:[], files:[], all:[], alias:{}} };
  data.settings = { ...DEFAULT_SETTINGS, ...(data.settings||{}) };
  data.settings.certs = certsOf(data.settings).slice(); const rep = put(data.settings.certs); data.settings.certUse = true;
  store.drafts[y] = { data, at:Date.now() }; writeStore(); renderYear(); window.__gdChanged?.();
  return { year:y, rep };
}

// --- Reconocer y repartir documentos ---

async function fileHash(buf){
  try { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].slice(0,16).map(b => b.toString(16).padStart(2,"0")).join(""); }
  catch(e){ return null; }
}
function knownHash(h){
  if (!h) return null;
  const b = state.bank.files.find(f => f.hash===h); if (b) return {name:b.name, tab:"Bancos"};
  const p = (state.settings.patDocs||[]).find(d => d.hash===h); if (p) return {name:p.file, tab:"Patrimonio"};
  const n = state.rows.find(r => r.hash===h); if (n) return {name:n.file, tab:"Nóminas"};
  const ct = certsOf(state.settings).find(x => x.hash===h); if (ct) return {name:ct.file, tab:"Nóminas (certificado)"};
  return null;
}
const RE_PAT = /extracto de (la )?(cuenta de )?(criptomonedas|valores|cartera)|listado de (criptomonedas|valores)|valor nominal.{0,40}nombre del instrumento|patrimonio neto|extracto (de|del) (patrimonio|cartera|posiciones)|posiciones a fecha|resumen de (la )?(cartera|posiciones)|composici[oó]n de (la )?cartera|cartera de valores a/i;
const RE_NOM = /total devengad|l[ií]quido (a percibir|total)|total a percibir|devengos|contingencias comunes|base (de )?cotizaci[oó]n/i;
async function classifyDoc(f, buf){
  if (/^image\//.test(f.type) || /\.(png|jpe?g|heic|webp|gif)$/i.test(f.name)) return {kind:"image"};
  if (!/\.pdf$/i.test(f.name) && f.type!=="application/pdf"){
    // La pestaña «FIFO <año>» de la hoja Broker va a Inversiones → Ventas, no a Bancos
    if (/\.(xlsx?|csv|txt)$/i.test(f.name)){ try { const { table } = await readBankSheet(f); const v = parseFifoTable(table); if (v.length) return {kind:"fifo", rows:v}; } catch(e){} }
    return {kind:"bank"};
  }
  if (!window.pdfjsLib) return {kind:"error", msg:"el lector de PDF no ha cargado; recarga la página"};
  let lines;
  try { lines = await pdfLines(buf.slice(0)); }
  catch(e){ return e && e.name==="PasswordException" ? {kind:"nomina-pw"} : {kind:"error", msg:"no se puede abrir el PDF"}; }
  const text = lines.map(l => l.map(i => i[2]).join(" ")).join("\n");
  if (RE_CERT.test(text)){ const ct = parseCert(lines); if (ct) return {kind:"cert", cert:ct}; }
  const nMov = allFromItems(lines, fileYear(text)).length;
  if (RE_PAT.test(text)){ const d = parsePatDoc(lines, f.name); if (d.pos.length || d.efectivo!=null) return {kind:"pat"}; }
  if (RE_NOM.test(text) && nMov < 15){ const p = parseRow(lines, f.name); if (p && p.dev) return {kind:"nom", lines}; }
  if (nMov) return {kind:"bank"};
  const d = parsePatDoc(lines, f.name); if (d.pos.length) return {kind:"pat"};
  return {kind:"unknown"};
}
async function routeFiles(files){
  const out = [];
  for (const f of files){
    const buf = await f.arrayBuffer(), h = await fileHash(buf.slice(0));
    const k = knownHash(h);
    if (k && k.name!==f.name){ out.push({f:f.name, cls:"skip", txt:`ya lo tenías subido como «${k.name}» en ${k.tab}. No lo he duplicado.`}); continue; }
    const c = await classifyDoc(f, buf);
    const cloud = (tab, y) => GD.addDoc(f, tab, h, y) ? " ☁️ También va a tu Drive." : "";
    if (c.kind==="fifo"){ out.push({f:f.name, to:"Inversiones · Ventas", tab:"inversiones", txt:applyFifoVentas(c.rows)}); continue; }
    if (c.kind==="bank"){ const m = await handleBankFiles([f], h); out.push({f:f.name, to:"Bancos", tab:"bancos", txt:(m.join(" ") + cloud("Bancos")).trim()}); }
    else if (c.kind==="pat"){ const m = await handlePatFiles([f], h); out.push({f:f.name, to:"Patrimonio", tab:"patrimonio", txt:(m.join(" ") + " Las acciones y la cripto también aparecen en Inversiones." + cloud("Patrimonio")).trim()}); }
    else if (c.kind==="nom"){ const r = addParsed(f.name, c.lines, h); out.push({f:f.name, to:"Nóminas", tab:"nominas", txt:((r==="replaced" ? "ya tenías esta nómina con otro nombre de archivo: la he sustituido, no duplicado." : "") + cloud("Nóminas")).trim()}); }
    else if (c.kind==="nomina-pw"){ await tryOpen(f.name, buf.slice(0)); out.push({f:f.name, to:"Nóminas", tab:"nominas", txt:"está protegido con contraseña (suele ser tu DNI). Te la pido en la pestaña Nóminas." + cloud("Nóminas")}); }
    else if (c.kind==="cert"){
      const ct = c.cert, r = addCert(ct, f.name, h), other = r.year!==curYear;
      out.push({f:f.name, to:"Certificado de retenciones " + r.year, tab:other ? null : "nominas", year:other ? r.year : null,
        txt:`${ct.pagador ? ct.pagador + ": " : ""}íntegro ${eur(ct.dev)}, retenciones ${eur(ct.irpf)}, Seguridad Social ${ct.ss!=null ? eur(ct.ss) : "no la encuentro (apúntala a mano)"}.${r.rep ? " Sustituye al que tenías." : ""}${other ? ` Es del ejercicio ${r.year} y lo he guardado en ese año.` : ""}${cloud("Nóminas", r.year)}`});
    }
    else if (c.kind==="image") out.push({f:f.name, cls:"bad", txt:"es una imagen: no leo fotos ni capturas. Si es el certificado de retenciones, apunta sus tres cifras con «+ Apuntar a mano» en Nóminas → Certificado de retenciones."});
    else if (c.kind==="error") out.push({f:f.name, cls:"bad", txt:`no he podido leerlo: ${c.msg}.`});
    else out.push({f:f.name, cls:"bad", txt:"no sé qué documento es: no parece una nómina, ni un extracto de movimientos, ni uno de patrimonio. Si es de un banco, prueba a descargarlo en CSV o Excel."});
  }
  return out;
}

// Documento con contraseña (la nómina suele tenerla con el DNI): se pide hasta 3 veces
async function tryOpen(name, buf){
  for (let intento = 0; intento < 3; intento++){
    const pw = await pedirClave(name, intento > 0);
    if (!pw) return false;
    try { addParsed(name, await pdfLines(buf.slice(0), pw)); return true; }
    catch (e) { if (!(e && e.name === "PasswordException")) return false; }
  }
  return false;
}

const vacio = () => ({ rows:[], settings:{ ...DEFAULT_SETTINGS }, labels:JSON.parse(JSON.stringify(DEFAULT_LABELS)), bank:{ rows:[], files:[], all:[], alias:{} } });
const copia = x => JSON.parse(JSON.stringify(x));
function cargar(d){
  d = d || {};
  state = { rows:d.rows || [], settings:{ ...DEFAULT_SETTINGS, ...(d.settings || {}) }, labels:{ ...copia(DEFAULT_LABELS), ...(d.labels || {}) },
            bank:{ rows:d.bank?.rows || [], files:d.bank?.files || [], all:d.bank?.all || [], alias:d.bank?.alias || {} } };
  normInm();
}
const foto = () => copia({ rows:state.rows.filter(r => !r.example), settings:state.settings, labels:state.labels,
  bank:{ rows:state.bank.rows.filter(r => !r.example), files:state.bank.files, all:state.bank.all || [], alias:state.bank.alias || {} } });

// Sube documentos a un ejercicio. `anios` son los datos por año de la declaración ({ "2026": datos, … });
// se devuelve una copia nueva (con lo que haya ido a otros años, como un certificado de otro ejercicio).
async function subir(archivos, anios, ejercicio, opciones = {}){
  pedirClave = opciones.pedirClave || (async () => null);
  const nuevos = copia(anios || {});
  curYear = +ejercicio;
  store = { saved:{}, drafts:Object.fromEntries(Object.entries(nuevos).map(([y, d]) => [y, { data:d }])) };
  cargar(nuevos[curYear]);
  const out = await routeFiles(archivos);
  nuevos[curYear] = foto();
  for (const [y, e] of Object.entries(store.drafts)) if (+y !== curYear) nuevos[y] = e.data;
  return { anios:nuevos, out };
}

// Cambia un ejercicio con una función que recibe el estado de Mi Renta (para editar a mano)
function editar(datos, ejercicio, cambio){
  curYear = +ejercicio; cargar(copia(datos || vacio())); cambio(state, { uid, sortRows, parseEs, P, DEFAULT_SETTINGS }); sortRows();
  return foto();
}

const Lectores = { subir, editar, vacio, parseEs, NominaParser: raiz.NominaParser };
raiz.MGLectores = Lectores;
if (typeof module !== "undefined" && module.exports) module.exports = Lectores;
})(typeof globalThis !== "undefined" ? globalThis : this);
