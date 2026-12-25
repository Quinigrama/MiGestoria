// =====================================================================
// Mi Gestoría — módulo de Alquileres (fase 5a)
// Inicio (avisos y lo que deja cada piso) · Pisos (ficha con Cuentas, Datos, Contrato,
// Movimientos y Amortización) · Movimientos. Los cálculos son los de Mi Alquiler (motor-alquiler.js).
// =====================================================================
(function () {
"use strict";
const MA = window.MotorAlquiler;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
let ctx = null;                                 // { decl, anio, D, guardar, pintar, alqDe, c, irDeclaracion }
const nav = { sub:"inicio", piso:null, sec:"cuentas", filtro:"todos" };
const F = MA.F;                                 // listas y utilidades (las que no leen datos)
const eur = v => F.eur(v), fmt = (v, d) => F.fmt(v, d);
const u = () => ctx.alqDe(ctx.decl);
const datos = () => u()?.data;
const leer = fn => MA.conF(datos(), fn);        // cálculos sobre una copia de los datos
function guardarAlq(){ const x = u(); x.data.seed = false; x.data.updated = Date.now(); x.editado = Date.now(); ctx.guardar(); }
const SIT_ETQ = { arrendado:"", habitual:"hab", disposicion:"disp", otro:"disp" };
const opciones = (lista, v) => lista.map(([k, t]) => `<option value="${esc(k)}"${String(v ?? "") === String(k) ? " selected" : ""}>${esc(t)}</option>`).join("");

// ---------------------------------------------------------------- formulario en ventana
// campos: [{ k, l, t:"text|money|int|date|select|check|textarea|opts", v, op, ayuda, wide, attrs }]
function formulario(titulo, campos, alGuardar, extra = {}){
  const dl = $("#dlg-form"), f = $("#form-alq");
  f.querySelector("h2").textContent = titulo;
  f.querySelector(".campos").innerHTML = campos.map(c => {
    const id = "fa-" + c.k, ay = c.ayuda ? `<small class="muted">${esc(c.ayuda)}</small>` : "", w = c.wide ? " wide" : "";
    if (c.t === "check") return `<label class="check${w}"><input type="checkbox" id="${id}"${c.v ? " checked" : ""}> ${esc(c.l)}</label>`;
    if (c.t === "select") return `<label class="${w}">${esc(c.l)}<select id="${id}">${opciones(c.op, c.v)}</select>${ay}</label>`;
    if (c.t === "opts") return `<label class="${w}">${esc(c.l)}<select id="${id}">${c.op}</select>${ay}</label>`;
    if (c.t === "textarea") return `<label class="wide">${esc(c.l)}<textarea id="${id}" rows="3">${esc(c.v || "")}</textarea></label>`;
    const val = c.t === "money" ? (c.v == null || c.v === "" ? "" : fmt(c.v, 2)) : (c.v ?? "");
    const tipo = c.t === "date" ? "date" : "text", im = c.t === "money" ? ' inputmode="decimal"' : c.t === "int" ? ' inputmode="numeric"' : "";
    return `<label class="${w}">${esc(c.l)}<input type="${tipo}" id="${id}" value="${esc(val)}"${im} ${c.attrs || ""}>${ay}</label>`;
  }).join("");
  f.querySelector(".extra").innerHTML = extra.html || "";
  f.querySelector(".error").textContent = "";
  const bBorrar = f.querySelector(".borrar");
  bBorrar.hidden = !extra.borrar; bBorrar.textContent = "Eliminar"; delete bBorrar.dataset.armado;
  const valores = () => Object.fromEntries(campos.map(c => {
    const el = document.getElementById("fa-" + c.k);
    if (c.t === "check") return [c.k, el.checked];
    if (c.t === "money") return [c.k, F.parseEs(el.value)];
    if (c.t === "int") return [c.k, el.value.trim() === "" ? null : Math.max(0, parseInt(el.value) || 0)];
    return [c.k, el.value.trim()];
  }));
  f.onsubmit = e => {
    e.preventDefault();
    const r = alGuardar(valores(), f);
    if (typeof r === "string"){ f.querySelector(".error").textContent = r; return; }
    dl.close(); guardarAlq();
  };
  bBorrar.onclick = () => {
    if (!bBorrar.dataset.armado){ bBorrar.dataset.armado = "1"; bBorrar.textContent = "¿Seguro? Toca otra vez"; return; }
    const r = extra.borrar(); if (typeof r === "string"){ f.querySelector(".error").textContent = r; return; }
    dl.close(); guardarAlq();
  };
  f.querySelector(".cancelar").onclick = () => dl.close();
  f.oninput = () => { f.querySelector(".error").textContent = ""; extra.alCambiar?.(valores(), f); };
  extra.alAbrir?.(f);
  dl.showModal();
  f.querySelector("input,select,textarea")?.focus();
}

// ---------------------------------------------------------------- editores
function editarPiso(id){
  const d = datos(), nuevo = !id;
  const m = nuevo ? { id:"i-" + F.uid(), alias:"", tipo:"vivienda", direccion:"", cp:"", municipio:"", provincia:"", rc:"", situacion:"arrendado",
      tit:d.titulares.map(t => ({ t:t.id, pct:Math.round(10000 / Math.max(1, d.titulares.length)) / 100, reg:d.titulares.length > 1 ? "ganancial" : "privativo" })),
      adq:{ forma:"compra", fecha:"", precio:null, gastos:null }, cat:{ total:null, constr:null, anio:"", revisado:true }, notas:"", accesorios:[], docs:[] }
    : JSON.parse(JSON.stringify(d.inmuebles.find(x => x.id === id)));
  m.indice ||= {}; m.amort ||= {};
  const filasTit = () => m.tit.map((x, i) => `<div class="fila-tit" data-ti="${i}">
      <select data-tk="t" aria-label="Titular">${d.titulares.map(t => `<option value="${t.id}"${t.id === x.t ? " selected" : ""}>${esc(t.nombre)}</option>`).join("")}</select>
      <input data-tk="pct" inputmode="decimal" value="${fmt(x.pct, x.pct % 1 ? 2 : 0)}" aria-label="Porcentaje"><span>%</span>
      <select data-tk="reg" aria-label="Régimen">${opciones(F.REGIMEN, x.reg)}</select>
      <button type="button" class="x" data-tdel="${i}" aria-label="Quitar titular">✕</button></div>`).join("");
  const leerTit = f => f.querySelectorAll("[data-ti]").forEach(r => { const x = m.tit[+r.dataset.ti]; x.t = r.querySelector('[data-tk="t"]').value; x.pct = F.parseEs(r.querySelector('[data-tk="pct"]').value) || 0; x.reg = r.querySelector('[data-tk="reg"]').value; });
  const pintarTit = f => { f.querySelector("#tit-filas").innerHTML = filasTit(); sumaTit(f); };
  const sumaTit = f => { leerTit(f); const s = m.tit.reduce((a, x) => a + (+x.pct || 0), 0); f.querySelector("#tit-suma").innerHTML = `Suma: <b class="${Math.abs(s - 100) < .01 ? "ok-t" : "mal-t"}">${fmt(s, 2)} %</b>`; };
  formulario(nuevo ? "Nuevo piso o local" : m.alias, [
    { k:"alias", l:"Nombre para reconocerlo", v:m.alias, wide:true, attrs:'placeholder="Ej.: Piso de la calle Mayor"' },
    { k:"tipo", l:"Tipo", t:"select", op:F.TIPOS_INM, v:m.tipo },
    { k:"situacion", l:"Situación", t:"select", op:F.SITUACIONES, v:m.situacion },
    { k:"direccion", l:"Dirección (calle, número, piso, puerta)", v:m.direccion, wide:true },
    { k:"cp", l:"Código postal", v:m.cp, attrs:'inputmode="numeric" maxlength="5"' },
    { k:"municipio", l:"Municipio", v:m.municipio },
    { k:"provincia", l:"Provincia", v:m.provincia },
    { k:"rc", l:"Referencia catastral (20 caracteres)", v:m.rc, ayuda:"Está en el recibo del IBI.", attrs:'autocapitalize="characters" spellcheck="false" maxlength="24"' },
    { k:"adqForma", l:"Cómo se adquirió", t:"select", op:F.ADQ, v:m.adq.forma },
    { k:"adqFecha", l:"Fecha de adquisición", t:"date", v:m.adq.fecha },
    { k:"adqPrecio", l:"Precio o valor declarado (€)", t:"money", v:m.adq.precio, ayuda:"En herencia o donación, el del impuesto." },
    { k:"adqGastos", l:"Gastos e impuestos de la compra (€)", t:"money", v:m.adq.gastos },
    { k:"catTotal", l:"Valor catastral total (€)", t:"money", v:m.cat.total, ayuda:"Recibo del IBI." },
    { k:"catConstr", l:"Valor catastral de la construcción (€)", t:"money", v:m.cat.constr },
    { k:"catRef", l:"Valor de referencia del Catastro (€)", t:"money", v:m.cat.ref },
    { k:"catAnio", l:"Año del recibo del IBI", v:m.cat.anio, attrs:'inputmode="numeric" maxlength="4"' },
    { k:"revisado", l:"Valor catastral revisado (imputación al 1,1 %; si no, al 2 %)", t:"check", v:m.cat.revisado !== false, wide:true },
    { k:"idxMin", l:"Renta de referencia mínima (€/mes)", t:"money", v:m.indice.min },
    { k:"idxMax", l:"Renta de referencia máxima (€/mes)", t:"money", v:m.indice.max, ayuda:"Certificado del Ministerio de Vivienda." },
    { k:"idxFecha", l:"Fecha del certificado", t:"date", v:m.indice.fecha },
    { k:"tensionada", l:"Zona de mercado residencial tensionado", t:"check", v:!!m.indice.tensionada },
    { k:"notas", l:"Notas", t:"textarea", v:m.notas },
  ], (v, f) => {
    if (!v.alias) return "Ponle un nombre para reconocerlo.";
    leerTit(f);
    const s = m.tit.reduce((a, x) => a + (+x.pct || 0), 0);
    if (Math.abs(s - 100) > .01) return `La titularidad suma ${fmt(s, 2)} %: tiene que sumar 100 %.`;
    const rc = v.rc.toUpperCase().replace(/\s/g, "");
    if (rc && F.rcOk(rc) === false) return "La referencia catastral no cuadra: revisa que esté bien copiada.";
    Object.assign(m, { alias:v.alias, tipo:v.tipo, situacion:v.situacion, direccion:v.direccion, cp:v.cp, municipio:v.municipio, provincia:v.provincia, rc, notas:v.notas,
      adq:{ ...m.adq, forma:v.adqForma, fecha:v.adqFecha, precio:v.adqPrecio, gastos:v.adqGastos },
      cat:{ ...m.cat, total:v.catTotal, constr:v.catConstr, ref:v.catRef, anio:v.catAnio, revisado:v.revisado },
      indice:{ ...m.indice, min:v.idxMin, max:v.idxMax, fecha:v.idxFecha, tensionada:v.tensionada } });
    const i = d.inmuebles.findIndex(x => x.id === m.id);
    if (i < 0){ d.inmuebles.push(m); nav.sub = "pisos"; nav.piso = m.id; nav.sec = m.situacion === "arrendado" ? "contrato" : "datos"; recuperarAprendido(d, m); }
    else d.inmuebles[i] = m;
  }, {
    html:`<fieldset class="wide"><legend>Titularidad</legend><div id="tit-filas">${filasTit()}</div>
      <div class="tit-pie"><button type="button" class="btn" id="tit-mas">+ Añadir titular</button><span id="tit-suma"></span></div></fieldset>`,
    alAbrir:f => {
      sumaTit(f);
      f.querySelector("#tit-mas").onclick = () => { leerTit(f); m.tit.push({ t:d.titulares[0]?.id, pct:0, reg:"privativo" }); pintarTit(f); };
      f.querySelector("#tit-filas").onclick = e => { const b = e.target.closest("[data-tdel]"); if (b){ leerTit(f); m.tit.splice(+b.dataset.tdel, 1); pintarTit(f); } };
      f.querySelector("#tit-filas").oninput = () => sumaTit(f);
    },
    borrar:nuevo ? null : () => {
      d.inmuebles = d.inmuebles.filter(x => x.id !== m.id);
      d.contratos = d.contratos.filter(x => x.inmueble !== m.id); d.movs = d.movs.filter(x => x.inm !== m.id); d.bienes = (d.bienes || []).filter(x => x.inm !== m.id);
      nav.piso = null;
    },
  });
}

// Al empezar de cero se guardó lo aprendido con el nombre de cada piso: si el piso nuevo se llama igual, lo recupera
function recuperarAprendido(d, m){
  const ap = ctx.D.aprendido; if (!ap) return;
  const n = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  for (const r of ap.reglas) if (n(r.inmAlias) === n(m.alias)) d.reglas.push({ ...r, id:"r-" + F.uid(), inm:m.id });
  for (const r of ap.reglasBanco) if (r.inmAlias && n(r.inmAlias) === n(m.alias)) d.reglasBanco.push({ ...r, id:"rb-" + F.uid(), inm:m.id });
  if (!d.reglasBanco.some(r => r.deAprendido)) for (const r of ap.reglasBanco) if (!r.inmAlias) d.reglasBanco.push({ ...r, id:"rb-" + F.uid(), deAprendido:true });
}
// Documentos adjuntos de un apunte o un contrato (en este aparato y, con Drive, también allí)
const docsHtml = docs => `<div id="docs-lista">${(docs || []).length ? `<ul class="lista">${docs.map(dc => `<li><span>📎 ${esc(dc.name)}</span><button type="button" class="btn" data-abrir-doc="${dc.id}">Abrir</button></li>`).join("")}</ul>` : `<p class="muted" style="margin:0">Sin documentos.</p>`}</div>
  <button type="button" class="btn" id="doc-mas">📎 Adjuntar</button><p class="muted" id="doc-msg" style="margin:4px 0 0"></p>`;
function conectarDocs(f, obj, ruta){
  obj.docs ||= [];
  f.querySelector("#doc-mas").onclick = () => {
    const inp = document.getElementById("f-adjunto");
    inp.onchange = async () => {
      for (const file of inp.files){
        const hash = await huella(file), meta = { id:"d-" + F.uid(), name:file.name, type:file.type, size:file.size, hash, added:F.todayIso() };
        obj.docs.push(meta); blobs.set(meta.id, { meta, file, ruta:ruta() });
      }
      inp.value = ""; f.querySelector("#docs-lista").outerHTML = docsHtml(obj.docs).split('<button type="button" class="btn" id="doc-mas">')[0];
      f.querySelector("#doc-msg").textContent = "Se guardará al pulsar Guardar.";
    };
    inp.click();
  };
  f.addEventListener("click", async e => {
    const b = e.target.closest("[data-abrir-doc]"); if (!b) return;
    const dc = obj.docs.find(x => x.id === b.dataset.abrirDoc), nuevo = blobs.get(dc?.id);
    if (nuevo){ const url = URL.createObjectURL(nuevo.file); window.open(url, "_blank", "noopener"); return; }
    if (await window.MGNube.abrirDoc(dc)) return;
    if (dc?.driveId){ window.open("https://drive.google.com/file/d/" + encodeURIComponent(dc.driveId) + "/view", "_blank", "noopener"); return; }   // los que subió Mi Alquiler a tu Drive
    f.querySelector("#doc-msg").textContent = "No está en este aparato" + (window.MGNube.Drive.conectado() ? ": búscalo en tu Drive, carpeta MiGestoria." : ".");
  });
}
const blobs = new Map(), pendientesArch = new Map();   // hash → archivo de la bandeja (hasta guardarlo)                       // documentos elegidos que aún no se han guardado (id → archivo)
async function huella(file){ try { const b = await crypto.subtle.digest("SHA-256", await file.arrayBuffer()); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, "0")).join(""); } catch (e) { return ""; } }
function guardarAdjuntos(docs){ for (const dc of docs || []){ const b = blobs.get(dc.id); if (b){ window.MGNube.guardarDoc(dc, b.file, b.ruta); blobs.delete(dc.id); } } }

function editarContrato(id, pisoId){
  const d = datos(), nuevo = !id;
  const c = nuevo ? { id:"c-" + F.uid(), inmueble:pisoId, estado:"vigente", inquilinos:[{ nombre:"", nif:"", tel:"", email:"" }], firma:"", inicio:"", duracion:5, fin:"", renta:null, diaPago:"",
      indice:"IPC", actRef:"", ultAct:"", fijo:null, historial:[], fianza:{ importe:null, org:"", fecha:"", ref:"" }, regimen:"lau19", habitual:true, red:"0.5", docs:[], notas:"", cartas:[], prorrogas:[] }
    : JSON.parse(JSON.stringify(d.contratos.find(x => x.id === id)));
  c.fianza ||= {}; c.historial ||= []; c.inquilinos ||= [];
  const filasInq = () => c.inquilinos.map((p, i) => `<div class="fila-inq" data-pi="${i}">
      <input data-pk="nombre" value="${esc(p.nombre)}" placeholder="Nombre y apellidos" aria-label="Nombre">
      <input data-pk="nif" value="${esc(p.nif)}" placeholder="NIF" aria-label="NIF" autocapitalize="characters">
      <input data-pk="tel" value="${esc(p.tel)}" placeholder="Teléfono" aria-label="Teléfono" inputmode="tel">
      <input data-pk="email" value="${esc(p.email)}" placeholder="Correo" aria-label="Correo" inputmode="email">
      <button type="button" class="x" data-pdel="${i}" aria-label="Quitar inquilino">✕</button></div>`).join("");
  const leerInq = f => f.querySelectorAll("[data-pi]").forEach(r => { const p = c.inquilinos[+r.dataset.pi]; r.querySelectorAll("[data-pk]").forEach(el => p[el.dataset.pk] = el.value.trim()); });
  const hist = () => c.historial.length ? `<ul class="lista">${[...c.historial].reverse().map(h => `<li><span>${F.fdate(h.desde)}${h.nota ? " · " + esc(h.nota) : ""}</span><span class="num">${h.antes ? eur(h.antes) + " → " : ""}${eur(h.renta)}</span></li>`).join("")}</ul>` : `<p class="muted">Sin subidas registradas.</p>`;
  const piso = d.inmuebles.find(x => x.id === c.inmueble);
  formulario(nuevo ? `Nuevo contrato · ${piso?.alias || ""}` : `Contrato · ${piso?.alias || ""}`, [
    { k:"estado", l:"Estado", t:"select", op:[["vigente", "Vigente"], ["finalizado", "Finalizado"]], v:c.estado },
    { k:"regimen", l:"Régimen legal", t:"select", op:F.REGIMEN_CT, v:c.regimen },
    { k:"firma", l:"Fecha de firma", t:"date", v:c.firma },
    { k:"inicio", l:"Fecha de inicio", t:"date", v:c.inicio },
    { k:"duracion", l:"Duración (años; 0 = indefinido)", t:"int", v:c.duracion },
    { k:"fin", l:"Fecha de fin (si es distinta)", t:"date", v:c.fin, ayuda:"Vacía: se calcula con el inicio y la duración." },
    { k:"renta", l:"Renta mensual actual (€)", t:"money", v:c.renta },
    { k:"diaPago", l:"Día de pago", v:c.diaPago, attrs:'placeholder="Ej.: 1-5"' },
    { k:"indice", l:"Se actualiza con", t:"select", op:F.INDICES, v:c.indice },
    { k:"fijo", l:"% fijo pactado", t:"money", v:c.fijo },
    { k:"actRef", l:"Fecha de referencia de la subida", t:"date", v:c.actRef, ayuda:"Del día y mes sale el aniversario. Vacía: el inicio." },
    { k:"ultAct", l:"Última actualización aplicada", t:"date", v:c.ultAct },
    { k:"fImp", l:"Fianza (€)", t:"money", v:c.fianza.importe },
    { k:"fOrg", l:"Fianza depositada en", v:c.fianza.org, attrs:'list="org-fianza"' },
    { k:"fFecha", l:"Fecha del depósito", t:"date", v:c.fianza.fecha },
    { k:"fRef", l:"Nº de resguardo", v:c.fianza.ref },
    { k:"habitual", l:"Es la vivienda habitual del inquilino (da derecho a la reducción)", t:"check", v:c.habitual, wide:true },
    { k:"red", l:"Reducción del rendimiento neto", t:"opts", op:F.redOptsHtml(c.red), wide:true },
    { k:"bajo", l:"La renta está por debajo del índice de referencia", t:"check", v:c.bajoIndice !== false, wide:true },
    { k:"pr80", l:"Aplicar el 80 % en la prórroga tácita tras los 5 años (desmárcalo si sois grandes tenedores)", t:"check", v:c.pr80 !== false, wide:true },
    { k:"notas", l:"Notas", t:"textarea", v:c.notas },
  ], (v, f) => {
    leerInq(f);
    c.inquilinos.forEach(p => p.nif = p.nif.toUpperCase().replace(/[\s.-]/g, ""));
    if (c.inquilinos.some(p => p.nif && F.nifOk(p.nif) === false)) return "Hay un NIF de inquilino con la letra mal.";
    Object.assign(c, { estado:v.estado, regimen:v.regimen, firma:v.firma, inicio:v.inicio, duracion:v.duracion, fin:v.fin, renta:v.renta, diaPago:v.diaPago, indice:v.indice, fijo:v.fijo,
      actRef:v.actRef, ultAct:v.ultAct, habitual:v.habitual, red:v.red, bajoIndice:v.bajo, pr80:v.pr80, notas:v.notas,
      fianza:{ importe:v.fImp, org:v.fOrg, fecha:v.fFecha, ref:v.fRef } });
    if (c.estado === "vigente") d.contratos.forEach(o => { if (o.id !== c.id && o.inmueble === c.inmueble && o.estado === "vigente") o.estado = "finalizado"; });
    const i = d.contratos.findIndex(x => x.id === c.id); if (i < 0) d.contratos.push(c); else d.contratos[i] = c;
    guardarAdjuntos(c.docs);
  }, {
    html:`<fieldset class="wide"><legend>Inquilinos</legend><div id="inq-filas">${filasInq()}</div><button type="button" class="btn" id="inq-mas">+ Añadir inquilino</button></fieldset>
      <fieldset class="wide"><legend>📈 Registrar una subida</legend>
        <p class="muted" style="margin:0 0 8px">Calcula la nueva renta en la <a href="https://www.ine.es/calcula/" target="_blank" rel="noopener">calculadora del INE</a>, o pon el porcentaje.</p>
        <div class="campos"><label>Subida (%)<input id="s-pct" inputmode="decimal"></label><label>Nueva renta (€/mes)<input id="s-renta" inputmode="decimal"></label>
          <label>Desde<input type="date" id="s-desde"></label><label>Nota<input id="s-nota" placeholder="Ej.: IPC 12 meses 2,9 %"></label></div>
        <button type="button" class="btn" id="s-add">Registrar subida</button><div id="hist">${hist()}</div></fieldset>
      <fieldset class="wide"><legend>📎 Documentos (el contrato firmado, el depósito de la fianza…)</legend>${docsHtml(c.docs)}</fieldset>
      <datalist id="org-fianza">${F.FIANZA_ORG.map(o => `<option value="${esc(o)}">`).join("")}</datalist>`,
    alAbrir:f => {
      conectarDocs(f, c, () => [ctx.decl.nombre, "Alquileres", piso?.alias || "Piso", "Contratos"]);
      const pinta = () => { f.querySelector("#inq-filas").innerHTML = filasInq(); };
      f.querySelector("#inq-mas").onclick = () => { leerInq(f); c.inquilinos.push({ nombre:"", nif:"", tel:"", email:"" }); pinta(); };
      f.querySelector("#inq-filas").onclick = e => { const b = e.target.closest("[data-pdel]"); if (b){ leerInq(f); c.inquilinos.splice(+b.dataset.pdel, 1); pinta(); } };
      const renta = () => F.parseEs(f.querySelector("#fa-renta").value);
      f.querySelector("#s-pct").oninput = e => { const p = F.parseEs(e.target.value), r = renta(); if (p != null && r) f.querySelector("#s-renta").value = fmt(Math.round(r * (1 + p / 100) * 100) / 100, 2); };
      f.querySelector("#s-renta").oninput = e => { const n = F.parseEs(e.target.value), r = renta(); if (n && r) f.querySelector("#s-pct").value = fmt((n / r - 1) * 100, 2); };
      f.querySelector("#s-desde").value = F.todayIso();
      f.querySelector("#s-add").onclick = () => {
        const n = F.parseEs(f.querySelector("#s-renta").value), desde = f.querySelector("#s-desde").value;
        if (!n || !desde){ f.querySelector(".error").textContent = "Para registrar la subida pon la nueva renta y la fecha."; return; }
        c.historial.push({ desde, renta:n, antes:renta() || null, pct:F.parseEs(f.querySelector("#s-pct").value), nota:f.querySelector("#s-nota").value.trim() });
        c.historial.sort((a, b) => a.desde.localeCompare(b.desde));
        f.querySelector("#fa-renta").value = fmt(n, 2); f.querySelector("#fa-ultAct").value = desde;
        ["#s-pct", "#s-renta", "#s-nota"].forEach(k => f.querySelector(k).value = "");
        f.querySelector("#hist").innerHTML = hist();
      };
    },
    borrar:nuevo ? null : () => { d.contratos = d.contratos.filter(x => x.id !== c.id); },
  });
}

function editarApunte(id, tipoNuevo, pisoId){
  const d = datos(), nuevo = !id, y = ctx.anio;
  const x = nuevo ? { id:"g-" + F.uid(), tipo:tipoNuevo || "gasto", inm:pisoId || d.inmuebles[0]?.id, cat:tipoNuevo === "ingreso" ? "renta" : "comunidad",
      fecha:y === new Date().getFullYear() ? F.todayIso() : `${y}-01-01`, importe:null, concepto:"", proveedor:"", nif:"", factura:"", notas:"", docs:[] }
    : JSON.parse(JSON.stringify(d.movs.find(o => o.id === id)));
  const cats = t => t === "ingreso" ? opciones(F.CATS_I, x.cat) : F.CATS_G.map(([k, l]) => `<option value="${k}"${k === x.cat ? " selected" : ""}>${esc(l)}</option>`).join("");
  let avisadoDup = false;
  formulario(nuevo ? (x.tipo === "ingreso" ? "Nuevo ingreso" : "Nuevo gasto") : (x.concepto || "Apunte"), [
    { k:"tipo", l:"Tipo", t:"select", op:[["gasto", "Gasto"], ["ingreso", "Ingreso"]], v:x.tipo },
    { k:"inm", l:"Piso", t:"select", op:d.inmuebles.map(m => [m.id, m.alias]), v:x.inm },
    { k:"fecha", l:"Fecha", t:"date", v:x.fecha },
    { k:"importe", l:"Importe (€)", t:"money", v:x.importe },
    { k:"cat", l:"Categoría", t:"opts", op:cats(x.tipo), wide:true },
    { k:"concepto", l:"Concepto", v:x.concepto, wide:true, attrs:'placeholder="Ej.: Comunidad 2º trimestre"' },
    { k:"proveedor", l:"Proveedor, emisor o pagador", v:x.proveedor },
    { k:"nif", l:"NIF del proveedor", v:x.nif, ayuda:"En reparaciones y servicios lo pide la declaración.", attrs:'autocapitalize="characters"' },
    { k:"factura", l:"Nº de factura o recibo", v:x.factura },
    { k:"prorratear", l:"Gasto de todo el año: deducir solo por los días alquilado", t:"check", v:x.prorratear !== false, wide:true },
    { k:"notas", l:"Notas", t:"textarea", v:x.notas },
  ], v => {
    if (!v.fecha || !v.importe || !v.inm) return "Pon la fecha, el piso y el importe.";
    Object.assign(x, { tipo:v.tipo, inm:v.inm, fecha:v.fecha, importe:v.importe, cat:v.cat, concepto:v.concepto, proveedor:v.proveedor, nif:v.nif.toUpperCase().replace(/[\s.-]/g, ""), factura:v.factura, prorratear:v.prorratear, notas:v.notas });
    const dup = leer(G => G.duplicado(x));
    if (dup && !avisadoDup){ avisadoDup = true; return `Parece repetido: ya hay «${dup.concepto || G0(dup)}» del ${F.fdate(dup.fecha)} por ${eur(dup.importe)}. Si es otro distinto, pulsa Guardar otra vez.`; }
    const i = d.movs.findIndex(o => o.id === x.id); if (i < 0) d.movs.push(x); else d.movs[i] = x;
    guardarAdjuntos(x.docs);
  }, {
    html:`<p class="muted wide" id="cas-nota"></p><fieldset class="wide"><legend>📎 Justificante (factura, recibo)</legend>${docsHtml(x.docs)}</fieldset>`,
    alAbrir:f => { notaCat(f); conectarDocs(f, x, () => [ctx.decl.nombre, String((f.querySelector("#fa-fecha").value || "").slice(0, 4) || ctx.anio), "Alquileres", d.inmuebles.find(m => m.id === f.querySelector("#fa-inm").value)?.alias || "Piso"]); },
    alCambiar:(v, f) => {
      if (v.tipo !== x.tipo){ x.tipo = v.tipo; x.cat = v.tipo === "ingreso" ? "renta" : "comunidad"; f.querySelector("#fa-cat").innerHTML = cats(v.tipo); }
      avisadoDup = false; notaCat(f);
    },
    borrar:nuevo ? null : () => { d.movs = d.movs.filter(o => o.id !== x.id); },
  });
  function notaCat(f){
    const t = f.querySelector("#fa-tipo").value, k = f.querySelector("#fa-cat").value;
    f.querySelector("#cas-nota").innerHTML = t === "ingreso" ? "Va a <b>ingresos íntegros</b> del piso. La fianza no es un ingreso." : (() => { const g = F.catG(k); return `En la declaración: <b>${esc(g[2])}</b>.${["intereses", "reparacion"].includes(k) ? " Junto con intereses y reparaciones no puede superar los ingresos; lo que sobre pasa a los 4 años siguientes." : ""}`; })();
  }
}
const G0 = x => F.catLabel(x.tipo, x.cat);

function editarBien(id, pisoId){
  const d = datos(), nuevo = !id;
  const b = nuevo ? { id:"b-" + F.uid(), inm:pisoId, tipo:"mueble", concepto:"", alta:F.todayIso(), importe:null, coef:10, proveedor:"", nif:"", factura:"", baja:null }
    : JSON.parse(JSON.stringify(d.bienes.find(o => o.id === id)));
  formulario(nuevo ? "Nuevo mueble o mejora" : b.concepto, [
    { k:"tipo", l:"Tipo", t:"select", op:F.TIPOS_BIEN, v:b.tipo },
    { k:"concepto", l:"Qué es", v:b.concepto, attrs:'placeholder="Ej.: Lavadora"' },
    { k:"alta", l:"Fecha de compra", t:"date", v:b.alta },
    { k:"importe", l:"Importe con IVA (€)", t:"money", v:b.importe },
    { k:"coef", l:"Porcentaje anual (%)", t:"money", v:b.coef, ayuda:"Muebles e instalaciones: 10 %. Mejoras: 3 %." },
    { k:"proveedor", l:"Proveedor", v:b.proveedor },
    { k:"nif", l:"NIF del proveedor", v:b.nif },
    { k:"factura", l:"Nº de factura", v:b.factura },
    { k:"baja", l:"Fecha de baja (si se rompe o se retira)", t:"date", v:b.baja?.fecha || "" },
    { k:"motivo", l:"Motivo de la baja", v:b.baja?.motivo || "" },
  ], v => {
    if (!v.concepto || !v.importe || !v.alta) return "Pon qué es, la fecha de compra y el importe.";
    Object.assign(b, { tipo:v.tipo, concepto:v.concepto, alta:v.alta, importe:v.importe, coef:v.coef || F.COEF_DEF[v.tipo], proveedor:v.proveedor, nif:v.nif, factura:v.factura, baja:v.baja ? { fecha:v.baja, motivo:v.motivo } : null });
    d.bienes ||= []; const i = d.bienes.findIndex(o => o.id === b.id); if (i < 0) d.bienes.push(b); else d.bienes[i] = b;
  }, {
    alCambiar:(v, f) => { if (v.tipo !== b.tipo){ b.tipo = v.tipo; f.querySelector("#fa-coef").value = fmt(F.COEF_DEF[v.tipo], 2); } },
    borrar:nuevo ? null : () => { d.bienes = d.bienes.filter(o => o.id !== b.id); },
  });
}

function editarAmortInm(pisoId){
  const d = datos(), m = d.inmuebles.find(x => x.id === pisoId), a = m.amort || {};
  formulario(`${m.alias} · amortización del inmueble`, [
    { k:"modo", l:"Cómo se calcula", t:"select", op:[["calc", "3 % calculado con los datos del piso"], ["manual", "Cifra fija (la que vengo declarando)"]], v:a.modo || (a.anual ? "manual" : "calc"), wide:true },
    { k:"anual", l:"Cifra fija por año completo (€, al 100 % del piso)", t:"money", v:a.anual },
    { k:"completo", l:"Ya está totalmente amortizado", t:"check", v:!!a.completo, wide:true },
  ], v => { m.amort = { ...a, modo:v.modo, anual:v.modo === "manual" ? v.anual : null, completo:v.completo }; });
}

function editarTitular(id){
  const d = datos(), nuevo = !id, t = nuevo ? { id:"t-" + F.uid(), nombre:"", nif:"", rel:"" } : { ...d.titulares.find(x => x.id === id) };
  formulario(nuevo ? "Nuevo titular" : t.nombre, [
    { k:"nombre", l:"Nombre y apellidos", v:t.nombre, wide:true },
    { k:"nif", l:"NIF", v:t.nif, attrs:'autocapitalize="characters"' },
    { k:"rel", l:"Relación", v:t.rel, attrs:'placeholder="Padre, madre…"' },
  ], v => {
    if (!v.nombre) return "Pon el nombre.";
    const nif = v.nif.toUpperCase().replace(/[\s.-]/g, "");
    if (nif && F.nifOk(nif) === false) return "La letra del NIF no cuadra con el número.";
    Object.assign(t, { nombre:v.nombre, nif, rel:v.rel });
    const i = d.titulares.findIndex(x => x.id === t.id);
    if (i < 0){ d.titulares.push(t); d.declaracion.miembros.push(t.id); } else d.titulares[i] = t;
  }, { borrar:nuevo ? null : () => {
    if (d.inmuebles.some(m => m.tit.some(x => x.t === t.id))) return "Antes quítalo de la titularidad de sus pisos.";
    d.titulares = d.titulares.filter(x => x.id !== t.id); d.declaracion.miembros = d.declaracion.miembros.filter(x => x !== t.id);
  } });
}

// ---------------------------------------------------------------- vistas
const etq = m => { const s = F.label(F.SITUACIONES, m.situacion); return `<span class="etq ${SIT_ETQ[m.situacion] || ""}">${esc(s)}</span>`; };
const NIVEL = { alta:"bad", media:"skip", info:"ok" };

function vistaAlta(){
  const conj = ctx.decl.tipo === "conjunta";
  return `<div class="tarjeta alta">
    <h2>🏠 Alquileres de ${esc(ctx.decl.nombre)}</h2>
    <p>Aquí se llevan los pisos y locales: alquilados, vacíos o la vivienda habitual. Las cuentas se hacen solas y pasan a la declaración.</p>
    <ol class="pasos"><li>${conj ? "Los dos titulares de la declaración conjunta." : "El titular."}</li><li>Los pisos, con su titularidad y su valor catastral.</li><li>El contrato de cada piso alquilado.</li><li>Subir los extractos y facturas del año en 📥 Documentos.</li></ol>
    <div class="campos" style="margin-top:12px">
      <label>${conj ? "Primer titular" : "Titular"}<input id="alta-t1" value="${esc(conj ? "" : ctx.decl.nombre)}" placeholder="Nombre y apellidos"></label>
      ${conj ? `<label>Segundo titular<input id="alta-t2" placeholder="Nombre y apellidos"></label>` : ""}
    </div>
    <p class="error" id="alta-err" aria-live="polite"></p>
    <button class="btn pri" id="alta-ok">Empezar: añadir el primer piso</button></div>`;
}

function vistaInicio(){
  const y = ctx.anio, d = datos(), c = ctx.c;
  const av = leer(G => G.avisos());
  const filas = d.inmuebles.map(m => { const r = MA.cuentasPiso(d, m.id, y); const v = (r?.netoRed || 0) + (r?.imputacion || 0);
    return `<li class="clic" data-abrir="${m.id}" tabindex="0" role="button"><span>${esc(m.alias)} ${etq(m)}</span><span class="num">${m.situacion === "habitual" ? "—" : eur(v)}</span></li>`; }).join("");
  return `
    ${av.length ? `<div class="tarjeta"><h2>🔔 Avisos <span class="cuenta">${av.length}</span></h2>${(() => {
        const li = (a, i) => `<li class="${NIVEL[a.nivel]} clic" data-aviso="${i}" tabindex="0" role="button"><b>${a.ic} ${esc(a.titulo)}</b><br><small>${esc(a.texto)}</small></li>`;
        const prim = av.slice(0, 3).map(li).join(""), resto = av.slice(3).map((a, i) => li(a, i + 3)).join("");
        return `<ul class="log">${prim}</ul>${resto ? `<details class="mas-avisos"><summary>Ver ${av.length - 3} aviso${av.length - 3 > 1 ? "s" : ""} más</summary><ul class="log">${resto}</ul></details>` : ""}`; })()}</div>`
      : `<div class="tarjeta"><h2>🔔 Avisos</h2><p class="muted" style="margin:0">Todo en orden: no hay nada pendiente.</p></div>`}
    <div class="tarjeta"><h2>💶 Lo que deja cada piso en ${y}</h2>
      <ul class="lista">${filas || `<li class="muted">Aún no hay pisos.</li>`}</ul>
      <div class="kpis" style="margin-top:12px">
        <div><small>Rendimiento neto reducido</small><b class="num">${eur(c.alqNetoRed || 0)}</b></div>
        <div><small>Rentas imputadas</small><b class="num">${eur(c.alqImp || 0)}</b></div>
        <div><small>Total a la declaración</small><b class="num">${eur((c.alqNetoRed || 0) + (c.alqImp || 0))}</b></div>
      </div>
      <button class="btn" data-ir-decl>Ver en la declaración (apartado C) ›</button></div>`;
}

function vistaPisos(){
  const y = ctx.anio, d = datos();
  const tit = Object.fromEntries(d.titulares.map(t => [t.id, t.nombre]));
  const tarjetas = d.inmuebles.map(m => {
    const r = MA.cuentasPiso(d, m.id, y), v = leer(G => G.vigente(G.iById(m.id)));
    return `<button class="tarjeta piso-boton" data-abrir="${m.id}">
      <span class="tit-fila"><b>${esc(m.alias)}</b>${etq(m)}</span>
      <span class="muted">${m.tit.map(x => `${esc((tit[x.t] || "?").split(" ")[0])} ${fmt(x.pct, x.pct % 1 ? 2 : 0)} %`).join(" · ")}${v?.renta ? ` · ${eur(v.renta)}/mes` : ""}</span>
      <span class="rw"><span class="muted">${m.situacion === "habitual" ? "Vivienda habitual" : r?.imputacion ? "Renta imputada " + y : "Neto reducido " + y}</span><b class="num">${m.situacion === "habitual" ? "—" : eur((r?.netoRed || 0) + (r?.imputacion || 0))}</b></span>
    </button>`; }).join("");
  return `<div class="tit-fila" style="margin-bottom:10px"><h2 style="font-size:20px">🏢 Pisos y locales</h2><button class="btn pri" data-nuevo-piso>+ Nuevo piso</button></div>
    <div class="pisos">${tarjetas || `<p class="muted">Aún no hay pisos.</p>`}</div>
    <div class="tarjeta" style="margin-top:12px"><div class="tit-fila"><h2>👫 Titulares</h2><button class="btn" data-nuevo-tit>+ Añadir</button></div>
      <ul class="lista">${d.titulares.map(t => `<li class="clic" data-tit="${t.id}" tabindex="0" role="button"><span>${esc(t.nombre)}${t.rel ? ` <small class="muted">· ${esc(t.rel)}</small>` : ""}</span><span class="muted">${t.nif ? esc(t.nif) : "sin NIF"} ✏️</span></li>`).join("")}</ul></div>`;
}

const SECS = [["cuentas", "💶 Cuentas"], ["datos", "🏢 Datos"], ["contrato", "📄 Contrato"], ["movs", "📒 Movimientos"], ["amort", "📉 Amortización"]];
function vistaFicha(){
  const d = datos(), m = d.inmuebles.find(x => x.id === nav.piso);
  if (!m){ nav.piso = null; return vistaPisos(); }
  const cuerpo = { cuentas:secCuentas, datos:secDatos, contrato:secContrato, movs:secMovs, amort:secAmort }[nav.sec](m, d);
  return `<div class="ficha-cab"><button class="btn" data-volver aria-label="Volver a los pisos">‹ Pisos</button><h2>${esc(m.alias)}</h2>${etq(m)}</div>
    <div class="ficha"><nav class="secs" aria-label="Apartados del piso">${SECS.map(([k, t]) => `<button class="sec${nav.sec === k ? " on" : ""}" data-sec="${k}" aria-pressed="${nav.sec === k}">${t}</button>`).join("")}</nav>
    <div class="ficha-cuerpo">${cuerpo}</div></div>`;
}
function filaE(l, v, cls = ""){ return `<li class="${cls}"><span>${l}</span><span class="num${v < 0 ? " neg" : ""}">${eur(v)}</span></li>`; }
function secCuentas(m, d){
  const y = ctx.anio, r = MA.cuentasPiso(d, m.id, y), a = MA.cuentasPiso(d, m.id, y - 1);
  if (m.situacion === "habitual") return `<div class="tarjeta"><p class="muted" style="margin:0">Es vivienda habitual: no tributa por ella ni se restan sus gastos (IBI, comunidad…).</p></div>`;
  const comp = (l, k, signo = 1, cls = "") => `<tr class="${cls}"><td>${l}</td><td class="num">${eur(signo * (a?.[k] || 0))}</td><td class="num${signo * (r?.[k] || 0) < 0 ? " neg" : ""}">${eur(signo * (r?.[k] || 0))}</td></tr>`;
  return `<div class="tarjeta"><h3>Cuentas de ${y}</h3>
    <table class="comparar"><thead><tr><th></th><th>${y - 1}</th><th>${y}</th></tr></thead><tbody>
      <tr><td>Días alquilado</td><td class="num">${a?.dias ?? 0}</td><td class="num">${r?.dias ?? 0} de ${r?.tot ?? 365}</td></tr>
      ${comp("Ingresos", "ingresos")}
      ${comp("Intereses y reparación (con límite)", "limDed", -1)}
      ${comp("Resto de gastos", "otros", -1)}
      ${comp("Amortización del inmueble", "amI", -1)}
      ${comp("Amortización de muebles y mejoras", "amM", -1)}
      ${comp("Rendimiento neto", "netoAm", 1, "total")}
      ${comp("Reducción por alquiler de vivienda", "reduccion", -1)}
      ${comp("Rendimiento neto reducido", "netoRed", 1, "total")}
      ${(r?.vacio || a?.vacio) ? comp("Renta imputada (días vacío)", "imputacion", 1, "total") : ""}
    </tbody></table>
    ${r?.exceso > .005 ? `<p class="muted" style="font-size:14px">Intereses y reparación que pasan a los 4 años siguientes: <b class="num">${eur(r.exceso)}</b></p>` : ""}
    ${(r?.vacio || m.situacion === "disposicion") && !+m.cat?.total ? `<div class="aviso">Falta el valor catastral para calcular la renta imputada. Apúntalo en 🏢 Datos.</div>` : ""}</div>`;
}
function secDatos(m, d){
  const tit = Object.fromEntries(d.titulares.map(t => [t.id, t.nombre]));
  const li = (l, v) => `<li><span class="muted">${l}</span><span>${v || "<span class='muted'>—</span>"}</span></li>`;
  const rc = m.rc ? `${esc(m.rc)}${F.rcOk(m.rc) === false ? " ⚠️" : ""}` : "";
  return `<div class="tarjeta"><div class="tit-fila"><h3>Datos del piso</h3><button class="btn pri" data-editar-piso>✏️ Editar</button></div><ul class="lista">
    ${li("Tipo", esc(F.label(F.TIPOS_INM, m.tipo)))}${li("Dirección", esc([m.direccion, m.cp, m.municipio, m.provincia].filter(Boolean).join(", ")))}
    ${li("Referencia catastral", rc)}
    ${li("Titularidad", m.tit.map(x => `${esc(tit[x.t] || "?")} ${fmt(x.pct, x.pct % 1 ? 2 : 0)} % (${esc(F.label(F.REGIMEN, x.reg))})`).join("<br>"))}
    ${li("Adquisición", m.adq?.precio ? `${esc(F.label(F.ADQ, m.adq.forma))} · ${F.fdate(m.adq.fecha)} · ${eur(m.adq.precio)}` : "")}
    ${li("Valor catastral", m.cat?.total ? `${eur(m.cat.total)} (construcción ${eur(m.cat.constr)})${m.cat.revisado === false ? " · sin revisar (2 %)" : ""}` : "")}
    ${li("Índice de referencia", m.indice?.max ? `${eur(m.indice.min)} – ${eur(m.indice.max)} al mes` : "")}
    ${m.notas ? li("Notas", esc(m.notas)) : ""}</ul></div>`;
}
function secContrato(m, d){
  const cts = d.contratos.filter(c => c.inmueble === m.id), v = cts.find(c => c.estado === "vigente");
  const info = v ? leer(G => { const c = G.cById(v.id); return { fin:G.finContrato(c), act:G.actualizaciones(c), pre:G.preaviso(c) }; }) : null;
  const li = (l, x) => `<li><span class="muted">${l}</span><span>${x || "—"}</span></li>`;
  const vig = v ? `<div class="tarjeta"><div class="tit-fila"><h3>Contrato vigente</h3><button class="btn pri" data-editar-ct="${v.id}">✏️ Editar</button></div><ul class="lista">
      ${li("Inquilinos", v.inquilinos.map(p => esc(p.nombre || "Sin nombre") + (p.nif ? ` <small class="muted">${esc(p.nif)}</small>` : "")).join("<br>"))}
      ${li("Renta", v.renta ? `<b class="num">${eur(v.renta)}</b> al mes` : "")}
      ${li("Inicio", F.fdate(v.inicio))}${li("Fin", info.fin ? F.fdateLong(info.fin) : (v.regimen === "antiguo" ? "Renta antigua (indefinido)" : ""))}
      ${li("Actualización", v.indice === "ninguno" ? "No se actualiza" : info.act ? (info.act.pendiente ? `⚠️ pendiente desde el ${F.fdate(info.act.last)}` : `próxima el ${F.fdate(info.act.next)}`) + ` (${esc(F.label(F.INDICES, v.indice))})` : esc(F.label(F.INDICES, v.indice)))}
      ${li("Reducción", esc((F.RED_OPTS.find(o => o[0] === String(v.red)) || [, "—"])[1]))}
      ${li("Fianza", v.fianza?.importe ? `${eur(v.fianza.importe)}${v.fianza.org ? " · " + esc(v.fianza.org) : ""}` : "")}
      ${info.pre ? li("Para no prorrogar", `avisar antes del ${F.fdate(info.pre.limite)}`) : ""}
    </ul></div>` : `<div class="tarjeta"><p style="margin-top:0">${m.situacion === "arrendado" ? "⚠️ Está marcado como alquilado pero no tiene contrato vigente." : "No tiene contrato vigente."}</p><button class="btn pri" data-nuevo-ct>+ Añadir contrato</button></div>`;
  const ant = cts.filter(c => c.estado !== "vigente");
  return vig + (ant.length ? `<div class="tarjeta"><h3>Contratos anteriores</h3><ul class="lista">${ant.map(c => `<li class="clic" data-editar-ct="${c.id}" tabindex="0" role="button"><span>${F.fdate(c.inicio) || "—"} → ${F.fdate(c.fin) || "—"}</span><span class="num">${eur(c.renta)}</span></li>`).join("")}</ul></div>` : "")
    + (v ? `<button class="btn" data-nuevo-ct>+ Nuevo contrato (el actual pasará a finalizado)</button>` : "");
}
function listaMovs(movs, d, conPiso){
  if (!movs.length) return `<p class="muted">Sin apuntes en ${ctx.anio}.</p>`;
  const alias = Object.fromEntries(d.inmuebles.map(m => [m.id, m.alias]));
  return `<ul class="movs">${movs.sort((a, b) => b.fecha.localeCompare(a.fecha)).map(x => `<li class="clic" data-mov="${x.id}" tabindex="0" role="button">
      <span class="f num">${F.fdate(x.fecha).slice(0, 5)}</span>
      <span class="c">${esc(x.concepto || G0(x))}<small class="muted">${esc(G0(x))}${conPiso ? " · " + esc(alias[x.inm] || "sin piso") : ""}</small></span>
      <span class="num ${x.tipo === "gasto" ? "neg" : "pos"}">${x.tipo === "gasto" ? "−" : "+"}${eur(x.importe)}</span></li>`).join("")}</ul>`;
}
function secMovs(m, d){
  const movs = d.movs.filter(x => x.inm === m.id && x.fecha?.startsWith(String(ctx.anio)));
  const ing = movs.filter(x => x.tipo === "ingreso").reduce((t, x) => t + +x.importe, 0), gas = movs.filter(x => x.tipo === "gasto").reduce((t, x) => t + +x.importe, 0);
  return `<div class="tarjeta"><div class="tit-fila"><h3>Movimientos de ${ctx.anio}</h3><span><button class="btn" data-nuevo-mov="ingreso">+ Ingreso</button> <button class="btn" data-nuevo-mov="gasto">+ Gasto</button></span></div>
    <p class="muted" style="margin:4px 0 8px">Ingresos <b class="num">${eur(ing)}</b> · Gastos <b class="num">${eur(gas)}</b></p>${listaMovs(movs, d, false)}</div>`;
}
function secAmort(m, d){
  const y = ctx.anio, ai = leer(G => G.amortInm(G.iById(m.id))), r = MA.cuentasPiso(d, m.id, y);
  const bienes = (d.bienes || []).filter(b => b.inm === m.id);
  const est = leer(G => Object.fromEntries((G.bienesOf ? G.bienesOf(G.iById(m.id)) : []).map(b => [b.id, G.estadoBien(b, y)])));
  return `<div class="tarjeta"><div class="tit-fila"><h3>Inmueble (3 %)</h3><button class="btn" data-amort-inm>✏️ Cambiar</button></div>
      <ul class="lista">${m.amort?.completo ? `<li><span>Ya está totalmente amortizado</span><span class="num">${eur(0)}</span></li>`
        : ai ? `<li><span>Al año (piso completo)</span><span class="num">${eur(ai.anual)}</span></li><li><span class="muted">Base: ${ai.porCoste ? "parte de construcción del coste de adquisición" : "valor catastral de la construcción"}</span><span class="num">${eur(ai.base)}</span></li>`
        : `<li class="falta"><span>Faltan el precio de compra o el valor catastral de la construcción</span><span>en 🏢 Datos</span></li>`}
        <li class="total"><span>En ${y}, por los días alquilado</span><span class="num">${eur(r?.amI || 0)}</span></li></ul></div>
    <div class="tarjeta"><div class="tit-fila"><h3>Muebles y mejoras</h3><button class="btn" data-nuevo-bien>+ Añadir</button></div>
      ${bienes.length ? `<ul class="lista">${bienes.map(b => { const e = est[b.id]; return `<li class="clic" data-bien="${b.id}" tabindex="0" role="button"><span>${esc(b.concepto)}<small class="muted"> · ${F.fdate(b.alta)} · ${eur(b.importe)}${b.baja?.fecha ? " · de baja" : ""}</small></span><span class="num">${e ? eur(e.este) : "—"}</span></li>`; }).join("")}
        <li class="total"><span>En ${y}</span><span class="num">${eur(r?.amM || 0)}</span></li></ul>` : `<p class="muted" style="margin:0">Lavadora, nevera, muebles, obras de mejora… se amortizan aparte (10 % o 3 % al año).</p>`}</div>`;
}
function vistaMovs(){
  const d = datos(), y = String(ctx.anio);
  const movs = d.movs.filter(x => x.fecha?.startsWith(y) && (nav.filtro === "todos" || x.inm === nav.filtro));
  return `<div class="tarjeta"><div class="tit-fila"><h2>📒 Movimientos de ${y}</h2><span><button class="btn" data-nuevo-mov="ingreso">+ Ingreso</button> <button class="btn" data-nuevo-mov="gasto">+ Gasto</button></span></div>
    <label class="filtro">Piso <select id="filtro-piso"><option value="todos">Todos</option>${opciones(d.inmuebles.map(m => [m.id, m.alias]), nav.filtro)}</select></label>
    ${listaMovs(movs, d, nav.filtro === "todos")}
    <p class="muted" style="font-size:14px;margin-bottom:0">Los extractos del banco y las facturas se suben en 📥 Documentos y llegan aquí solos, después de revisarlos.</p></div>`;
}

// ---------------------------------------------------------------- 📥 bandeja: documentos de los alquileres
// La llama la pestaña Documentos con los archivos que no son de la renta (extractos y facturas).
// Devuelve una línea por archivo para el registro; lo leído queda «por revisar» hasta que se guarda.
async function recibir(archivos, c){
  ctx = c; const x = u(); if (!x || !archivos.length) return [];
  // La vivienda habitual no cuenta para la renta: sus recibos no se buscan en los extractos
  const lectura = { ...x.data, inmuebles:x.data.inmuebles.filter(m => m.situacion !== "habitual") };
  if (!lectura.inmuebles.length) return [];
  const r = await MA.leerDocumentos(archivos, lectura);
  for (const f of archivos) pendientesArch.set(await huella(f), f);
  const yaPend = new Set((x.pendientes || []).map(p => p.file?.hash).filter(Boolean));
  const nuevas = r.propuestas.filter(p => !yaPend.has(p.file?.hash));
  const alias = id => x.data.inmuebles.find(m => m.id === id)?.alias || "";
  const lineas = [];
  for (const o of r.res){
    if (o.ya) lineas.push({ f:o.f, cls:"skip", txt:"ya estaba guardado en Alquileres: no lo vuelvo a leer." });
    else if (o.error) lineas.push({ f:o.f, cls:"bad", txt:"no he podido leerlo: " + o.error });
    else if (o.certIndice) lineas.push({ f:o.f, to:"Alquileres", txt:"es el certificado del índice de referencia: apunta el mínimo y el máximo en los datos del piso." });
    else if (o.extracto){
      if (!o.rel){ lineas.push({ f:o.f, alq:"sin", txt:"" }); continue; }
      lineas.push({ f:o.f, to:"Alquileres · por revisar", txt:`${o.n} movimientos; ${o.rel} ${o.rel === 1 ? "parece" : "parecen"} de los pisos.` });
    } else if (o.documento) lineas.push({ f:o.f, to:"Alquileres · por revisar", txt:o.imagen ? "es una foto: escribe tú el importe y la fecha." : `${o.importe ? eur(o.importe) : "sin importe claro"}${o.inm ? " · " + alias(o.inm) : ""}${o.dup ? " · coincide con un apunte que ya existe" : ""}.` });
  }
  // Un extracto sin nada de los pisos no se queda en la bandeja
  const sinPisos = new Set(lineas.filter(l => l.alq === "sin").map(l => l.f));
  x.pendientes = (x.pendientes || []).concat(nuevas.filter(p => !(p.origen === "extracto" && sinPisos.has(p.file?.name))));
  if (r.conciliados) lineas.push({ f:"Recibos y cargos", to:"Alquileres", txt:`${r.conciliados} ${r.conciliados === 1 ? "recibo coincide" : "recibos coinciden"} con un cargo del banco: se adjunta${r.conciliados === 1 ? "" : "n"} a ese cargo, sin apuntarlo dos veces.` });
  if (nuevas.length){ x.editado = Date.now(); nav.sub = "revisar"; }
  return lineas;
}

function vistaRevisar(){
  const x = u(), d = x.data, props = x.pendientes || [];
  if (!props.length){ nav.sub = "inicio"; return vistaInicio(); }
  const pisos = d.inmuebles.map(m => [m.id, m.alias]);
  const fila = p => {
    const cats = p.tipo === "ingreso" ? F.CATS_I : F.CATS_G.map(([k, l]) => [k, l]);
    const nota = p.dup ? (p.accion === "adjuntar" ? "📎 se adjunta al apunte que ya existe" : "ya está apuntado: no se repite") : p.ignorada ? p.por : p.por ? "por " + p.por : "";
    return `<li class="rev${p.incluir && p.accion !== "ignorar" ? " on" : ""}" data-pid="${p.pid}">
      <label class="rev-chk"><input type="checkbox" data-rk="incluir"${p.incluir && p.accion !== "ignorar" ? " checked" : ""} aria-label="Guardar este apunte"></label>
      <div class="rev-txt"><b>${esc(p.concepto)}</b><small class="muted">${F.fdate(p.fecha)}${p.file ? " · " + esc(p.file.name) : ""}${nota ? " · " + esc(nota) : ""}</small>
        <div class="rev-sel"><select data-rk="inm" aria-label="Piso"><option value="">¿De qué piso?</option>${opciones(pisos, p.inm)}</select>
          <select data-rk="cat" aria-label="Categoría">${opciones(cats, p.cat)}</select>
          ${p.importe ? "" : `<input data-rk="importe" inputmode="decimal" placeholder="Importe" aria-label="Importe">`}</div></div>
      <span class="num ${p.tipo === "gasto" ? "neg" : "pos"}">${p.importe ? (p.tipo === "gasto" ? "−" : "+") + eur(p.importe) : "—"}</span></li>`;
  };
  const marcados = props.filter(p => p.relevante || p.origen === "documento" || p.inm), otros = props.filter(p => !marcados.includes(p));
  const n = props.filter(p => p.incluir && p.accion !== "ignorar").length;
  return `<div class="tarjeta"><div class="tit-fila"><h2>📥 Por revisar <span class="cuenta">${props.length}</span></h2></div>
    <p class="muted" style="margin:4px 0 10px">He propuesto el piso y la categoría de cada uno. Corrige lo que no esté bien (lo aprendo para la próxima) y pulsa Guardar.</p>
    <ul class="revisar">${marcados.map(fila).join("")}</ul>
    ${otros.length ? `<details class="mas-avisos"><summary>${otros.length} movimientos que no parecen de los pisos</summary><ul class="revisar">${otros.map(fila).join("")}</ul></details>` : ""}
    <p class="error" id="rev-err" aria-live="polite"></p>
    <div class="acciones-rev"><button class="btn" data-rev-descartar>Descartar todo</button><button class="btn pri" data-rev-guardar>Guardar ${n} ${n === 1 ? "apunte" : "apuntes"}</button></div></div>`;
}

// ---------------------------------------------------------------- entrada
function vista(c){
  ctx = c;
  if (!u()) return vistaAlta();
  const seg = `<div class="seg" role="tablist">${[["inicio", "Inicio"], ["pisos", "Pisos"], ["movs", "Movimientos"]].map(([k, t]) => `<button role="tab" data-sub="${k}" aria-selected="${nav.sub === k}">${t}</button>`).join("")}</div>`;
  const np = (u().pendientes || []).length;
  const pend = np && nav.sub !== "revisar" ? `<button class="aviso pend clic" data-sub="revisar">📥 Tienes <b>${np}</b> ${np === 1 ? "apunte" : "apuntes"} de los documentos por revisar ›</button>` : "";
  const cuerpo = nav.sub === "revisar" ? vistaRevisar() : nav.sub === "inicio" ? vistaInicio() : nav.sub === "movs" ? vistaMovs() : nav.piso ? vistaFicha() : vistaPisos();
  return seg + pend + cuerpo;
}
function conectar(v, c){
  ctx = c;
  const on = (sel, fn) => v.querySelectorAll(sel).forEach(el => { el.addEventListener("click", () => fn(el)); if (el.getAttribute("role") === "button") el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); fn(el); } }); });
  const ir = cambios => { Object.assign(nav, cambios); ctx.pintar(); window.scrollTo?.(0, 0); };
  // Alta
  v.querySelector("#alta-ok")?.addEventListener("click", () => {
    const n1 = v.querySelector("#alta-t1").value.trim(), n2 = v.querySelector("#alta-t2")?.value.trim();
    if (!n1 || (v.querySelector("#alta-t2") && !n2)){ v.querySelector("#alta-err").textContent = "Escribe el nombre de cada titular."; return; }
    const nuevo = { id:"a-" + F.uid(), nombre:ctx.decl.nombre, data:MA.vacio(n2 ? [n1, n2] : [n1]), editado:Date.now() };
    ctx.D.alquiler.usuarios.push(nuevo); ctx.decl.enlaces = { ...(ctx.decl.enlaces || {}), miAlquiler:nuevo.id };
    nav.sub = "pisos"; nav.piso = null; ctx.guardar(); setTimeout(() => editarPiso(null), 50);
  });
  on("[data-sub]", el => ir({ sub:el.dataset.sub, piso:null }));
  on("[data-abrir]", el => ir({ sub:"pisos", piso:el.dataset.abrir, sec:"cuentas" }));
  on("[data-volver]", () => ir({ piso:null }));
  on("[data-sec]", el => ir({ sec:el.dataset.sec }));
  on("[data-nuevo-piso]", () => editarPiso(null));
  on("[data-editar-piso]", () => editarPiso(nav.piso));
  on("[data-nuevo-ct]", () => editarContrato(null, nav.piso));
  on("[data-editar-ct]", el => editarContrato(el.dataset.editarCt, nav.piso));
  on("[data-nuevo-mov]", el => editarApunte(null, el.dataset.nuevoMov, nav.piso || (nav.filtro !== "todos" ? nav.filtro : null)));
  on("[data-mov]", el => editarApunte(el.dataset.mov));
  on("[data-nuevo-bien]", () => editarBien(null, nav.piso));
  on("[data-bien]", el => editarBien(el.dataset.bien, nav.piso));
  on("[data-amort-inm]", () => editarAmortInm(nav.piso));
  on("[data-nuevo-tit]", () => editarTitular(null));
  on("[data-tit]", el => editarTitular(el.dataset.tit));
  on("[data-ir-decl]", () => ctx.irDeclaracion());
  // Por revisar
  v.querySelectorAll(".rev").forEach(li => li.addEventListener("change", e => {
    const x = u(), p = x.pendientes.find(q => q.pid === li.dataset.pid), k = e.target.dataset.rk; if (!p) return;
    if (k === "incluir"){ p.incluir = e.target.checked; if (p.incluir && p.accion === "ignorar"){ p.accion = "nuevo"; } }
    else if (k === "inm"){ p.inm = e.target.value || null; p.incluir = !!p.inm; p.accion = "nuevo"; MA.revisarRepetido(x.data, x.pendientes, p); }
    else if (k === "cat"){ p.cat = e.target.value; p.incluir = true; }
    else if (k === "importe"){ p.importe = F.parseEs(e.target.value); }
    x.editado = Date.now(); ctx.guardar();
  }));
  v.querySelector("[data-rev-guardar]")?.addEventListener("click", () => {
    const x = u(), props = x.pendientes, r = MA.guardarPropuestas(x.data, props);
    if (r.error){ v.querySelector("#rev-err").textContent = r.error; return; }
    // Los PDF de las facturas y los extractos se guardan en este aparato y en Drive
    const alias = id => x.data.inmuebles.find(m => m.id === id)?.alias || "Piso", hechos = new Set();
    for (const p of props.filter(p => p.incluir && p.accion !== "ignorar")){
      const f = pendientesArch.get(p.file?.hash); if (!f || hechos.has(p.file.id)) continue; hechos.add(p.file.id);
      window.MGNube.guardarDoc(p.file, f, [ctx.decl.nombre, String(p.fecha).slice(0, 4), "Alquileres", p.origen === "extracto" ? "Extractos" : alias(p.inm)]);
    }
    x.pendientes = []; nav.sub = "movs"; guardarAlq();
  });
  v.querySelector("[data-rev-descartar]")?.addEventListener("click", e => {
    const b = e.currentTarget; if (!b.dataset.armado){ b.dataset.armado = "1"; b.textContent = "¿Seguro? Toca otra vez"; return; }
    u().pendientes = []; nav.sub = "inicio"; guardarAlq();
  });
  v.querySelector("#filtro-piso")?.addEventListener("change", e => ir({ filtro:e.target.value }));
  on("[data-aviso]", el => {
    const a = leer(G => G.avisos())[+el.dataset.aviso]; if (!a) return; const g = a.go || {}, d = datos();
    if (g.ct){ const ct = d.contratos.find(x => x.id === g.ct); ir({ sub:"pisos", piso:ct?.inmueble, sec:"contrato" }); }
    else if (g.inm) ir({ sub:"pisos", piso:g.inm, sec:"datos" });
    else if (g.tab === "amort"){ const m = d.inmuebles.find(x => a.titulo.startsWith(x.alias)); ir({ sub:"pisos", piso:m?.id, sec:"amort" }); }
    else if (g.tab === "comparar"){ const m = d.inmuebles.find(x => a.titulo.startsWith(x.alias)); ir({ sub:"pisos", piso:m?.id, sec:"movs" }); }
    else if (g.tab === "contratos") { const m = d.inmuebles.find(x => a.titulo.startsWith(x.alias)); ir({ sub:"pisos", piso:m?.id, sec:"contrato" }); }
  });
}
window.MGAlquileres = { vista, conectar, nav, recibir };
})();
