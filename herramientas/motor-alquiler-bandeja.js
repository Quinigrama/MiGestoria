// Trozo que extraer-alquiler.py añade a js/motor-alquiler.js (bandeja de la fase 5b)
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

