// =====================================================================
// Mi Gestoría — interfaz. Fase 2: esqueleto de solo lectura.
// Arranque: ¿De quién es la renta? → Documentos / Declaración / Alquileres,
// con el resultado siempre visible abajo.
// =====================================================================
(function () {
"use strict";
const { MotorIRPF:Motor, MotorAlquiler:MA, MGDatos:Datos, MGApartados:Ap, MGLectores:Lec, MGNube:Nube } = window;
// Cada vez que se guarda algo, Drive (si está conectado) lo sube a los pocos segundos
{ const g = Datos.guardar; Datos.guardar = d => { const r = g(d); Nube.Drive.marcarCambio(); return r; }; }
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
// Formato español siempre con punto de miles (Intl no lo pone en números de 4 cifras)
const nf = { format:v => { const n = Math.abs(v) < .005 ? 0 : v; const [e, dd] = Math.abs(n).toFixed(2).split(".");
  return (n < 0 ? "−" : "") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + dd; } };
const eur = v => nf.format(Math.abs(v) < .005 ? 0 : v) + " €";
const ini = n => (String(n).trim()[0] || "?").toUpperCase();
const ANIO_HOY = new Date().getFullYear();

let D = Datos.leer();
let sel = { decl:null, anio:null, tab:"declaracion" };

// ---------------------------------------------------------------- arranque
function arrancar(){
  if (!D.declaraciones.length && !D.desdeCero){
    // Primera vez: si Mi Renta / Mi Alquiler están en este mismo navegador, se traen solos.
    const r = Datos.rentaDelNavegador(), a = Datos.alquilerDelNavegador();
    if (r || a){ D = Datos.construir(r, a, D); Datos.guardar(D); }
  }
  pintarInicio();
}

const alqDe = decl => D.alquiler.usuarios.find(x => x.id === decl.enlaces?.miAlquiler);
function aniosDe(decl){
  const u = alqDe(decl);
  const ys = [...new Set([...Object.keys(decl.anios).map(Number), ...(u ? MA.anios(u.data) : [])])].sort((a, b) => b - a);
  if (!ys.includes(ANIO_HOY)) ys.unshift(ANIO_HOY);
  return ys;
}

function pintarInicio(){
  $("#app").hidden = true; $("#inicio").hidden = false;
  const caja = $("#inicio-caja");
  if (!D.declaraciones.length){
    caja.innerHTML = `
      <div class="eyebrow">Mi Gestoría</div>
      <h1>Hola 👋</h1>
      <p class="muted">Empieza creando la primera declaración, o trae lo que ya tengas en Mi Renta y Mi Alquiler.</p>
      <div class="traer">
        <button class="btn pri" id="b-desde-cero">✨ Empezar desde cero</button>
        <button class="btn" id="b-subir">📂 Traer las copias de Mi Renta y Mi Alquiler</button>
      </div>
      ${htmlNueva()}
      <details class="tarjeta" style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">☁️ Ya tengo mis datos en Google Drive</summary><div id="caja-drive" style="margin-top:10px"></div></details>
      <button class="btn b-instalar inst-ini" hidden>📲 Instalar la app en este aparato</button>
      <p class="muted pie-inicio">Sirven las copias <b>mi-renta-copia-….txt</b> y <b>mi-alquiler-copia-….json</b>. Puedes elegir las dos a la vez.</p>
      <div id="msg-traer"></div>`;
    $("#b-subir").onclick = () => $("#f-copias").click();
    $("#b-desde-cero").onclick = () => { const f = $("#form-nueva"); f.hidden = false; $("#nd-nombre").focus(); };
    conectarNueva(ANIO_HOY);
    Nube.Drive.pintar();
    return;
  }
  const ult = D.ultima || {};
  const declU = D.declaraciones.find(x => x.id === ult.decl) || D.declaraciones[0];
  let anioSel = ult.decl === declU.id && ult.anio ? +ult.anio : aniosDe(declU)[0];
  const pintar = () => {
    caja.innerHTML = `
      <div class="eyebrow">Mi Gestoría</div>
      <h1>¿De quién es la renta?</h1>
      <p class="muted">Elige quién declara. Siempre verás arriba de quién es lo que estás mirando.</p>
      <div class="decls" role="list">
        ${D.declaraciones.map(x => `
          <button class="decl${x.id === declU.id ? " ultima" : ""}" data-id="${esc(x.id)}" role="listitem">
            <span class="ava" style="background:${x.color}">${esc(ini(x.nombre))}</span>
            <span><b>${esc(x.nombre)}</b><small>${x.tipo === "conjunta" ? "Declaración conjunta" : "Declaración individual"} · ${Object.keys(x.anios).length ? Object.keys(x.anios).sort().join(", ") : "sin ejercicios todavía"}</small></span>
            <span class="flecha" aria-hidden="true">›</span>
          </button>`).join("")}
      </div>
      <button class="btn" id="b-nueva-decl" style="width:100%">＋ Nueva declaración</button>
      ${htmlNueva()}
      <div class="eyebrow" style="margin-top:16px">Ejercicio</div>
      <div class="chips" style="margin-top:8px" id="chips-anio">
        ${[...new Set(D.declaraciones.flatMap(aniosDe))].sort((a, b) => b - a).map(y =>
          `<button class="chip" data-y="${y}" aria-pressed="${y === anioSel}">${y}</button>`).join("")}
      </div>
      <button class="btn b-instalar inst-ini" hidden>📲 Instalar la app en este aparato</button>
      <p class="muted pie-inicio">Datos traídos de Mi Renta y Mi Alquiler el ${new Date(D.origen?.fecha || Date.now()).toLocaleDateString("es-ES")}.
        <button class="btn" id="b-actualizar" style="margin-top:8px;width:100%">🔄 Actualizar desde Mi Renta y Mi Alquiler</button></p>
      <div id="msg-traer"></div>`;
    caja.querySelectorAll(".decl").forEach(b => b.onclick = () => entrar(b.dataset.id, anioSel));
    caja.querySelectorAll(".chip").forEach(b => b.onclick = () => { anioSel = +b.dataset.y; pintar(); });
    $("#b-actualizar").onclick = actualizar;
    $("#b-nueva-decl").onclick = () => { const f = $("#form-nueva"); f.hidden = !f.hidden; if (!f.hidden) $("#nd-nombre").focus(); };
    conectarNueva(anioSel);
  };
  pintar();
}

// Crear una declaración nueva (desde cero, sin Mi Renta ni Mi Alquiler)
const htmlNueva = () => `<form id="form-nueva" class="tarjeta" hidden style="margin-top:10px">
        <label class="campo-solo">¿De quién es?<input id="nd-nombre" placeholder="Ej.: Roberto, Mis padres…" autocomplete="off"></label>
        <div class="chips" style="margin:10px 0"><label class="chip"><input type="radio" name="nd-tipo" value="individual" checked> Individual</label><label class="chip"><input type="radio" name="nd-tipo" value="conjunta"> Conjunta (matrimonio)</label></div>
        <p class="error" id="nd-err" aria-live="polite"></p>
        <button class="btn pri">Crear y entrar</button></form>`;
function conectarNueva(anioSel){
  $("#form-nueva").onsubmit = e => {
      e.preventDefault();
      const nombre = $("#nd-nombre").value.trim(), tipo = document.querySelector('input[name="nd-tipo"]:checked').value;
      if (!nombre){ $("#nd-err").textContent = "Escribe de quién es la declaración."; return; }
      if (D.declaraciones.some(x => Datos.norm(x.nombre) === Datos.norm(nombre))){ $("#nd-err").textContent = "Ya hay una declaración con ese nombre."; return; }
      const id = "m-" + Math.random().toString(36).slice(2, 9);
      D.declaraciones.push({ id, nombre, tipo, color:["#1D5D7C", "#8E3B46", "#2B7A4F", "#6B5CA5", "#B9852B", "#C26A3D"][D.declaraciones.length % 6], enlaces:{ miRenta:null, miAlquiler:null }, anios:{}, editado:{ [anioSel]:Date.now() } });
      Datos.guardar(D); entrar(id, anioSel);
    };
}

function actualizar(){
  const r = Datos.rentaDelNavegador(), a = Datos.alquilerDelNavegador();
  if (!r && !a){ $("#f-copias").click(); return; }
  D = Datos.construir(r, a, D); Datos.guardar(D);
  pintarInicio();
  $("#msg-traer").innerHTML = `<div class="aviso ok">✓ Datos actualizados desde este navegador.${D.conservados?.length ? ` Se han mantenido como estaban aquí (porque los cambiaste en Mi Gestoría): ${esc(D.conservados.join(", "))}.` : ""}</div>`;
}

// Copias de seguridad elegidas a mano (una o las dos)
$("#f-copias").addEventListener("change", async ev => {
  let renta = null, alquiler = null; const errores = [];
  for (const f of ev.target.files){
    const r = Datos.reconocerCopia(await f.text());
    if (r.tipo === "renta") renta = r.datos; else if (r.tipo === "alquiler") alquiler = r.datos; else errores.push(`${f.name}: ${r.msg}`);
  }
  ev.target.value = "";
  if (renta || alquiler){
    // Lo que no se ha subido ahora se conserva de lo que ya había en este navegador
    renta = renta || Datos.rentaDelNavegador(); alquiler = alquiler || Datos.alquilerDelNavegador();
    if (!renta && D.declaraciones.length) renta = { users:D.declaraciones.filter(x => x.enlaces.miRenta).map(x => ({ id:x.enlaces.miRenta, name:x.nombre, data:{ saved:Object.fromEntries(Object.entries(x.anios).map(([y, d]) => [y, { data:d }])) } })) };
    if (!alquiler && D.alquiler.usuarios.length) alquiler = { datos:D.alquiler.usuarios.map(u => ({ id:u.id, name:u.nombre, data:u.data })) };
    D = Datos.construir(renta, alquiler, D); Datos.guardar(D);
  }
  pintarInicio();
  const m = $("#msg-traer");
  if (m) m.innerHTML = (renta || alquiler ? `<div class="aviso ok">✓ Copia leída${renta && alquiler ? "s las dos" : ""}.</div>` : "") +
    errores.map(e => `<div class="aviso">${esc(e)}</div>`).join("");
});

// ---------------------------------------------------------------- dentro de una declaración
function entrar(id, anio){
  sel.decl = D.declaraciones.find(x => x.id === id); sel.anio = +anio;
  D.ultima = { decl:id, anio:sel.anio }; Datos.guardar(D); ultimoLog = "";
  if (!sel.decl.anios[sel.anio] && sel.tab === "declaracion") sel.tab = "documentos";
  $("#inicio").hidden = true; $("#app").hidden = false;
  pintarApp(); window.scrollTo(0, 0);
}

// Vasos comunicantes: los pisos del módulo de Alquileres pasan solos a la declaración de su titular
function alquileresDe(decl, anio){
  const u = alqDe(decl); if (!u) return null;
  const decls = MA.paraDeclaracion(u.data, anio)?.declaraciones || [];
  return (decls.length === 1 ? decls[0] : decls.find(x => Datos.norm(x.nombre).includes(Datos.norm(decl.nombre))) || decls[0]) || null;
}
function conAlquileres(datos, decl, anio){
  const dc = alquileresDe(decl, anio); if (!dc) return datos;
  const d = JSON.parse(JSON.stringify(datos || {})); d.settings = { ...(d.settings || {}) };
  // Mismo reparto que hacía Mi Renta al «Traer de Mi Alquiler»
  d.settings.inmuebles = (d.settings.inmuebles || []).filter(m => m.src !== "miAlquiler").concat(dc.inmuebles.map(x => ({
    id:"ma-" + x.id, src:"miAlquiler", nombre:x.nombre, ing:x.ing || 0, intRep:x.intRep || 0, gastos:x.gastos || 0, vc:0, amort:x.amort || 0, amortInm:x.amortInm || 0, amortMue:x.amortMue || 0,
    pct:x.pct ?? 100, red:String(x.red ?? "0.5"), valor:x.valor || 0, imputacion:x.imputacion || 0 })));
  return d;
}
// Datos personales (apartado A): conjunta y mínimos por edad y discapacidad de cada uno
function personasDe(decl){
  if (Array.isArray(decl.personas) && decl.personas.length) return decl.personas;
  const tit = alqDe(decl)?.data?.titulares || [];
  const n = decl.tipo === "conjunta" ? 2 : 1;
  return Array.from({ length:n }, (_, i) => ({ nombre:tit[i]?.nombre || (n === 1 ? decl.nombre : i ? "Cónyuge" : "Declarante"), nacimiento:"", disc:0, ayuda:false }));
}
function conPersonales(datos, decl, anio){
  const pers = personasDe(decl), completos = window.MGMinimos.completos(decl.personas);
  const mg = { conjunta:decl.tipo === "conjunta", completos, ...(completos ? window.MGMinimos.minimos(pers, anio) : {}) };
  if (!mg.conjunta && !completos) return { datos, mg };
  const d = JSON.parse(JSON.stringify(datos || {})); d.settings = { ...(d.settings || {}) };
  if (mg.conjunta) d.settings.conjunta = true;
  if (completos){ d.settings.minE = mg.estatal; d.settings.minA = mg.madrid; }
  return { datos:d, mg };
}
function calculo(){
  const propios = sel.decl.anios[sel.anio], dc = alquileresDe(sel.decl, sel.anio);
  const datos = propios || (dc?.inmuebles?.length ? {} : undefined);
  const { datos:d2, mg } = conPersonales(conAlquileres(datos, sel.decl, sel.anio), sel.decl, sel.anio);
  const c = Motor.calcular(d2 || {}, sel.anio); c.mg = mg;
  return { datos, c, soloAlquiler:!propios && !!datos };
}

function pintarApp(){
  const x = sel.decl;
  $("#quien").innerHTML = `<span class="ava" style="background:${x.color}">${esc(ini(x.nombre))}</span><span>${esc(x.nombre)}</span>`;
  $("#anio").innerHTML = `<span class="r">Renta </span>${sel.anio}`;
  document.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", t.dataset.tab === sel.tab));
  const { datos, c, soloAlquiler } = calculo();
  const vista = $("#vista"), foco = document.activeElement?.id, abiertos = [...vista.querySelectorAll(".ap[open]")].map(d => d.id), y0 = window.scrollY;
  const avisoConjunta = sel.decl.tipo !== "conjunta" ? "" : c.mg?.completos
    ? `<div class="aviso ok">👫 <b>Declaración conjunta:</b> se aplican la reducción de 3.400 € y el mínimo por edad y discapacidad de los dos (apartado A).</div>`
    : `<div class="aviso">👫 <b>Declaración conjunta:</b> ya se aplica la reducción de 3.400 €. Pon en el apartado A la fecha de nacimiento de los dos para sumar su mínimo por edad y discapacidad.</div>`;
  if (sel.tab === "ajustes"){ vista.innerHTML = vistaAjustes(); conectarAjustes(vista); pintarBarra(datos, c); return; }
  if (sel.tab === "declaracion") vista.innerHTML = avisoConjunta + (soloAlquiler ? `<div class="aviso">De ${esc(sel.decl.nombre)} solo hay alquileres en ${sel.anio}. Sube en 📥 Documentos sus pensiones o nóminas y lo demás para completar la declaración.</div>` : "") + vistaDeclaracion(datos, c);
  else if (sel.tab === "documentos") vista.innerHTML = vistaDocumentos(datos, c);
  else vista.innerHTML = window.MGAlquileres.vista(ctxAlq(c));
  if (sel.tab === "alquileres") window.MGAlquileres.conectar(vista, ctxAlq(c));
  // En PC se ven todos los apartados abiertos; en el móvil, plegados para no hacer scroll infinito
  if (window.matchMedia?.("(min-width:900px)").matches) vista.querySelectorAll(".ap").forEach(d => d.open = true);
  abiertos.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
  if (foco && document.getElementById(foco)){ document.getElementById(foco).focus({ preventScroll:true }); window.scrollTo(0, y0); }
  conectarEdicion(vista); conectarDocumentos(vista);
  vista.querySelectorAll(".ap-link").forEach(b => b.onclick = () => { const d = document.getElementById("ap-" + b.dataset.ap); d.open = true; d.scrollIntoView({ behavior:"smooth" }); });
  pintarBarra(datos, c);
}

function totalAp(id, c){
  return { personales:c.mg?.completos ? c.mg.estatal : 0, trabajo:c.trabNeto, mobiliario:c.rcm0, inmobiliario:c.alqNetoRed + c.alqImp, ganancias:c.gp0, bases:c.BLG + c.BA, cuotas:c.cuotaInt, liquidacion:c.resultado }[id];
}

function vistaDeclaracion(datos, c){
  let aviso = "";
  if (!datos) aviso = `<div class="aviso">Todavía no hay datos de <b>${esc(sel.decl.nombre)}</b> para ${sel.anio}. ${sel.decl.enlaces.miAlquiler && !sel.decl.enlaces.miRenta ? "Sus alquileres ya están en la pestaña 🏠 Alquileres; en la fase 4 pasarán aquí solos." : "Sube sus documentos en la pestaña 📥 Documentos."}</div>`;
  else if (c.proj?.meses && !c.cert) aviso = `<div class="aviso">${c.proj.meses === 1 ? "Falta 1 nómina" : `Faltan ${c.proj.meses} nóminas`} de ${sel.anio}: se han estimado con la media de las que hay. Con el certificado de la empresa la cifra será exacta.</div>`;
  const indice = Ap.APARTADOS.map(a => `<button class="ap-link" data-ap="${a.id}"><span class="l">${a.letra}</span><span class="t">${esc(a.titulo)}</span><span class="v">${nf.format(totalAp(a.id, c) || 0)}</span></button>`).join("");
  const aps = Ap.APARTADOS.map(a => {
    const filas = Ap.filas(a, c).map(f => {
      if (f.grupo) return `<div class="fila grupo">${esc(f.grupo)}</div>`;
      if (f.nota) return `<div class="fila nota">${esc(f.nota)}</div>`;
      const cls = f.resultado ? "resultado" : f.total ? "total" : f.aparte ? "aparte" : "";
      return `<div class="fila ${cls}">
        <span class="cas${f.casilla ? "" : " pend"}" title="${f.casilla ? "Casilla del modelo 100" : "Número de casilla por confirmar"}">${f.casilla || "—"}</span>
        <span class="c">${esc(f.concepto)}${f.fuente ? `<small>${esc(f.fuente)}</small>` : ""}</span>
        <span class="v num${f.v < 0 ? " neg" : ""}">${eur(f.v || 0)}</span></div>`;
    }).join("");
    return `<details class="ap" id="ap-${a.id}"${a.id === "liquidacion" ? " open" : ""}>
      <summary id="s-${a.id}"><span class="letra">${a.letra}</span><span><h2>${esc(a.titulo)}</h2><span class="orig">${esc(a.origen)}</span></span>
        <span class="tot">${eur(totalAp(a.id, c) || 0)}</span><span class="mas" aria-hidden="true">›</span></summary>
      <div class="filas">${filas}</div>${editorDe(a.id, datos, c)}</details>`;
  }).join("");
  return `${aviso}<div class="decl-layout"><nav class="indice" aria-label="Apartados">${indice}</nav><div>${aps}
    <p class="muted" style="font-size:14px">Las casillas con «—» aún no tienen el número comprobado en el Manual de Renta; se irán completando. Las cifras se calculan igual que en Mi Renta.</p></div></div>`;
}

// ---------------------------------------------------------------- guardar cambios de un ejercicio
// Todo lo que se sube o se cambia aquí queda marcado: «Actualizar desde Mi Renta» ya no lo pisa.
function guardarAnios(nuevos){
  for (const [y, d] of Object.entries(nuevos)){ sel.decl.anios[y] = d; (sel.decl.editado ||= {})[y] = Date.now(); }
  Datos.guardar(D);
  // Se repinta un instante después, cuando el foco ya ha pasado al siguiente campo (así se puede seguir con el tabulador)
  setTimeout(pintarApp, 0);
}
function cambiar(fn){ guardarAnios({ [sel.anio]:Lec.editar(sel.decl.anios[sel.anio], sel.anio, fn) }); }
const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const dinero = v => v == null || v === "" ? "" : nf.format(v);

// ---------------------------------------------------------------- 📥 Documentos
function vistaDocumentos(datos, c){
  const d = datos || Lec.vacio(), rows = d.rows || [], certs = c.certs || [], files = d.bank?.files || [];
  const ventas = (d.settings?.ventas || []).filter(v => v.src === "FIFO"), pat = d.settings?.patDocs || [];
  const nomin = rows.map(r => `<tr>
      <td><select id="n-mes-${r.id}" data-nom="${r.id}" data-k="mes" aria-label="Mes"><option value="">—</option>${MESES.map((m, i) => `<option value="${i}"${r.mes === i ? " selected" : ""}>${m}</option>`).join("")}</select>
        <label class="extra"><input type="checkbox" id="n-extra-${r.id}" data-nom="${r.id}" data-k="extra"${r.extra ? " checked" : ""}> paga extra</label></td>
      ${["dev", "ss", "irpf"].map(k => `<td data-l="${{ dev:"Devengado", ss:"Seg. Social", irpf:"IRPF" }[k]}"><input id="n-${k}-${r.id}" data-nom="${r.id}" data-k="${k}" inputmode="decimal" value="${dinero(r[k])}" aria-label="${{ dev:"Devengado", ss:"Seguridad Social", irpf:"IRPF" }[k]}"></td>`).join("")}
      <td class="arch" title="${esc(r.file)}">${r.status === "man" ? "✏️ " : ""}${esc(r.file || "a mano")}</td>
      <td><button class="x" data-borrar-nom="${r.id}" aria-label="Borrar la nómina">🗑</button></td></tr>`).join("");
  return `
    <div class="tarjeta">
      <h2>📥 Sube los documentos de ${esc(sel.decl.nombre)} · ${sel.anio}</h2>
      <label class="soltar" id="soltar" tabindex="0">
        <input type="file" id="f-docs" multiple accept=".pdf,.xlsx,.xls,.csv,.txt,.htm,.html,application/pdf" hidden>
        <span class="icono" aria-hidden="true">📄</span>
        <b>Arrastra aquí los documentos o toca para elegirlos</b>
        <span class="muted">Nóminas, certificado de retenciones de la empresa, extractos de bancos y brókers (PDF, Excel o CSV), extractos de patrimonio y la hoja FIFO de ventas${alqDe(sel.decl) ? "; y de los alquileres, los extractos de la cuenta de los pisos, recibos y facturas" : ""}. Se reconocen solos y cada uno va a su sitio.</span>
      </label>
      <ul class="log" id="log-docs" aria-live="polite"></ul>
    </div>

    <div class="tarjeta">
      <div class="tit-fila"><h2>🧾 Nóminas <span class="cuenta">${rows.length}</span></h2><button class="btn" data-anadir-nom>+ Apuntar a mano</button></div>
      ${rows.length ? `<div class="tabla-scroll"><table class="nominas"><thead><tr><th>Mes</th><th>Devengado</th><th>Seg. Social</th><th>IRPF</th><th>Archivo</th><th></th></tr></thead><tbody>${nomin}</tbody>
        <tfoot><tr><th>Total</th>${["dev", "ss", "irpf"].map(k => `<th class="num">${nf.format(rows.reduce((t, r) => t + (+r[k] || 0), 0))}</th>`).join("")}<th colspan="2"></th></tr></tfoot></table></div>`
        : `<p class="muted">Aún no hay nóminas de ${sel.anio}.</p>`}
      ${rows.length && rows.length < 12 && !c.cert ? `<label class="check"><input type="checkbox" id="e-proj" data-set="proj" data-tipo="check"${d.settings?.proj !== false ? " checked" : ""}> Estimar las nóminas que faltan con la media de las que hay</label>` : ""}
    </div>

    <div class="tarjeta">
      <div class="tit-fila"><h2>📄 Certificado de retenciones de la empresa</h2><button class="btn" data-anadir-cert>+ Apuntar a mano</button></div>
      ${certs.length ? `<ul class="lista">${certs.map(x => `<li><span><b>${esc(x.pagador || "Empresa")}</b><small class="muted"> · ${esc(x.file || "a mano")}</small></span>
          <span class="num">${eur(x.dev)} · IRPF ${eur(x.irpf)} · SS ${x.ss != null ? eur(x.ss) : "—"} <button class="x" data-borrar-cert="${x.id}" aria-label="Borrar el certificado">🗑</button></span></li>`).join("")}</ul>
        <p class="muted" style="margin:8px 0 0;font-size:14px">Con el certificado, la renta usa sus cifras para todo el año: es lo que tiene Hacienda.</p>`
        : `<p class="muted" style="margin:0">La empresa lo envía a principios de año. Si lo subes, completa las nóminas que falten.</p>`}
      <form class="form-cert" id="form-cert" hidden>
        <label>Empresa<input id="c-pagador" autocomplete="off"></label>
        <label>Íntegro (€)<input id="c-dev" inputmode="decimal"></label>
        <label>Retenciones (€)<input id="c-irpf" inputmode="decimal"></label>
        <label>Seguridad Social (€)<input id="c-ss" inputmode="decimal"></label>
        <button class="btn pri" type="submit">Guardar</button>
      </form>
    </div>

    <div class="tarjeta">
      <h2>🏦 Extractos de bancos y brókers <span class="cuenta">${files.length}</span></h2>
      ${files.length ? `<ul class="lista">${files.map(f => `<li><span><b>${esc(f.bank || "")}</b> · ${esc(f.name)}</span>
          <span class="num">${f.n || 0} cobros · ${f.m || 0} movimientos <button class="x" data-borrar-ext="${esc(f.name)}" aria-label="Quitar el extracto">🗑</button></span></li>`).join("")}</ul>
        <p class="muted" style="margin:8px 0 0;font-size:14px">De aquí salen los dividendos, intereses, retenciones y comisiones del apartado C.</p>`
        : `<p class="muted" style="margin:0">Sin extractos de ${sel.anio}.</p>`}
    </div>

    ${ventas.length || pat.length ? `<div class="tarjeta"><h2>📈 Inversiones</h2><ul class="lista">
      ${ventas.length ? `<li><span>Ventas de la hoja FIFO</span><span class="num">${ventas.length} ventas · ${eur(ventas.reduce((t, v) => t + v.venta - v.coste, 0))} <button class="x" data-borrar-fifo aria-label="Quitar las ventas del FIFO">🗑</button></span></li>` : ""}
      ${pat.map(x => `<li><span>Patrimonio · ${esc(x.entidad)}</span><span class="num">${x.n} posiciones${x.efectivo != null ? " · efectivo " + eur(x.efectivo) : ""}</span></li>`).join("")}
    </ul></div>` : ""}`;
}

// Pide la contraseña de un PDF protegido (las nóminas suelen tener el DNI)
function pedirClave(nombre, otraVez){
  return new Promise(ok => {
    const dl = $("#dlg-clave");
    $("#clave-txt").innerHTML = `${otraVez ? "<b>Esa contraseña no es.</b> " : ""}«${esc(nombre)}» está protegido. Escribe su contraseña (en las nóminas suele ser el DNI).`;
    $("#clave").value = ""; dl.showModal(); $("#clave").focus();
    $("#form-clave").onsubmit = e => { e.preventDefault(); dl.close(); ok($("#clave").value.trim() || null); };
    $("#clave-no").onclick = () => { dl.close(); ok(null); };
  });
}

let ultimoLog = "";
async function subirDocs(archivos){
  if (!archivos.length) return;
  const log = $("#log-docs");
  log.innerHTML = `<li>Leyendo ${archivos.length} documento${archivos.length > 1 ? "s" : ""}…</li>`;
  try {
    const r = await Lec.subir(archivos, sel.decl.anios, sel.anio, { pedirClave });
    // Bandeja única: lo que no es de la renta (y los extractos, que pueden traer movimientos de los pisos) va a Alquileres
    if (alqDe(sel.decl)){
      const paraAlq = archivos.filter(f => { const o = r.out.find(o => o.f === f.name); return !o || o.to === "Bancos" || /no sé qué documento|es una imagen/.test(o.txt || ""); });
      const la = await window.MGAlquileres.recibir(paraAlq, ctxAlq(calculo().c));
      const y = sel.anio, bank = r.anios[y]?.bank;
      for (const l of la){
        const i = r.out.findIndex(o => o.f === l.f);
        if (l.alq === "sin") continue;                                   // extracto sin nada de los pisos: se queda solo en la renta
        const deRenta = bank && bank.rows.some(row => row.file === l.f);
        if (i >= 0 && r.out[i].to === "Bancos" && !deRenta && bank){     // extracto solo de los pisos: fuera de la renta
          bank.files = bank.files.filter(x => x.name !== l.f); bank.all = (bank.all || []).filter(m => m.file !== l.f); r.out.splice(i, 1, l);
        } else if (i >= 0 && r.out[i].cls === "bad") r.out.splice(i, 1, l);
        else r.out.push(l);
      }
      Datos.guardar(D);
    }
    // Con Drive conectado, los documentos reconocidos de la renta se guardan también allí
    for (const f of archivos){ const o = r.out.find(o => o.f === f.name); if (o?.to && !/Alquileres/.test(o.to)) Nube.Drive.subirDoc(f, [sel.decl.nombre, String(sel.anio), "Renta", o.to.split(" · ")[0]]); }
    // Los que van al mismo sitio sin nada que contar se juntan en una línea (12 nóminas = 1 línea)
    const juntos = {}, lineas = [];
    for (const o of r.out){ if (o.to && !o.txt && !o.cls){ (juntos[o.to] ||= []).push(o.f); } else lineas.push(o); }
    ultimoLog = Object.entries(juntos).map(([to, fs]) => `<li class="ok"><b>${fs.length > 1 ? `${fs.length} documentos` : esc(fs[0])}</b> <span class="a">→ ${esc(to)}</span>${fs.length > 1 ? `<small class="muted"> · ${esc(fs.join(", "))}</small>` : ""}</li>`).join("")
      + lineas.map(o => `<li class="${o.cls || "ok"}"><b>${esc(o.f)}</b>${o.to ? ` <span class="a">→ ${esc(o.to)}</span>` : ""}${o.txt ? ` · ${esc(o.txt)}` : ""}</li>`).join("");
    const cambiados = Object.fromEntries(Object.entries(r.anios).filter(([y, d]) => JSON.stringify(d) !== JSON.stringify(sel.decl.anios[y])));
    if (Object.keys(cambiados).length) guardarAnios(cambiados); else pintarApp();
  } catch (e){ ultimoLog = `<li class="bad">No he podido leerlos: ${esc(e.message || e)}</li>`; pintarApp(); }
}

function conectarDocumentos(v){
  const sol = v.querySelector("#soltar"); if (!sol) return;
  const f = v.querySelector("#f-docs");
  if (ultimoLog){
    v.querySelector("#log-docs").innerHTML = ultimoLog + ((alqDe(sel.decl)?.pendientes || []).length ? `<li class="ok"><button class="btn pri" id="ir-revisar">Revisar en Alquileres ›</button></li>` : "");
    v.querySelector("#ir-revisar")?.addEventListener("click", () => { window.MGAlquileres.nav.sub = "revisar"; sel.tab = "alquileres"; pintarApp(); window.scrollTo(0, 0); });
  }
  f.onchange = () => { const fs = [...f.files]; f.value = ""; subirDocs(fs); };
  sol.onkeydown = e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); f.click(); } };
  ["dragenter", "dragover"].forEach(ev => sol.addEventListener(ev, e => { e.preventDefault(); sol.classList.add("encima"); }));
  ["dragleave", "drop"].forEach(ev => sol.addEventListener(ev, e => { e.preventDefault(); sol.classList.remove("encima"); }));
  sol.addEventListener("drop", e => subirDocs([...e.dataTransfer.files]));
  // Nóminas: cambiar, borrar, añadir
  v.querySelectorAll("[data-nom]").forEach(el => el.onchange = () => cambiar(s => {
    const r = s.rows.find(x => x.id === el.dataset.nom); if (!r) return; const k = el.dataset.k;
    if (k === "mes") r.mes = el.value === "" ? null : +el.value;
    else if (k === "extra") r.extra = el.checked;
    else { r[k] = Lec.parseEs(el.value); r.status = "man"; }
  }));
  v.querySelectorAll("[data-borrar-nom]").forEach(b => b.onclick = () => cambiar(s => { s.rows = s.rows.filter(x => x.id !== b.dataset.borrarNom); }));
  v.querySelector("[data-anadir-nom]").onclick = () => cambiar((s, h) => {
    const usados = new Set(s.rows.map(r => r.mes)); let mes = null; for (let m = 0; m < 12; m++) if (!usados.has(m)){ mes = m; break; }
    s.rows.push({ id:h.uid(), file:"a mano", mes, extra:false, dev:null, ss:null, irpf:null, liq:null, status:"man", text:"" });
  });
  // Certificado
  const fc = v.querySelector("#form-cert");
  v.querySelector("[data-anadir-cert]").onclick = () => { fc.hidden = !fc.hidden; if (!fc.hidden) v.querySelector("#c-pagador").focus(); };
  fc.onsubmit = e => {
    e.preventDefault();
    const n = k => Lec.parseEs(v.querySelector("#c-" + k).value);
    if (n("dev") == null){ v.querySelector("#c-dev").focus(); return; }
    cambiar((s, h) => { s.settings.certs = [...(s.settings.certs || []), { id:h.uid(), file:"a mano", hash:null, pagador:v.querySelector("#c-pagador").value.trim(), ejercicio:sel.anio, dev:n("dev"), irpf:n("irpf") || 0, ss:n("ss") }]; s.settings.certUse = true; });
  };
  v.querySelectorAll("[data-borrar-cert]").forEach(b => b.onclick = () => cambiar(s => { s.settings.certs = (s.settings.certs || []).filter(x => x.id !== b.dataset.borrarCert); }));
  // Extractos y FIFO
  v.querySelectorAll("[data-borrar-ext]").forEach(b => b.onclick = () => cambiar(s => {
    const n = b.dataset.borrarExt; s.bank.rows = s.bank.rows.filter(r => r.file !== n); s.bank.all = (s.bank.all || []).filter(m => m.file !== n); s.bank.files = s.bank.files.filter(x => x.name !== n);
  }));
  v.querySelector("[data-borrar-fifo]")?.addEventListener("click", () => cambiar(s => { s.settings.ventas = (s.settings.ventas || []).filter(x => x.src !== "FIFO"); }));
}

// ---------------------------------------------------------------- ✏️ datos a mano en cada apartado
// Los mismos datos que se apuntaban a mano en Mi Renta, cada uno en su apartado.
const EDITABLES = {
  trabajo:[
    { k:"extraN", t:"int", l:"Pagas extra que faltan por cobrar" },
    { k:"extraImp", t:"money", l:"Importe de cada paga extra (€)", ph:"la media mensual" },
    { k:"exentos", t:"money", l:"Devengos exentos incluidos en el total: dietas, cheque comida… (€)" },
    { k:"otrosG", t:"money", l:"Cuota sindical o colegio profesional obligatorio (€)" },
    { k:"rescTipo", t:"select", l:"Rescate: ¿qué producto es?", op:[["plan", "Plan de pensiones o PPA"], ["seguro", "Seguro de ahorro o de vida"]] },
    { k:"resc", t:"money", l:"Importe que rescatas este año (€)" },
    { k:"resc40", t:"money", l:"De ese importe, aportaciones hasta 2006 cobradas como capital (€)", si:s => s.rescTipo !== "seguro" },
    { k:"rescAnio", t:"year", l:"Año del primer rescate o de la jubilación", si:s => s.rescTipo !== "seguro" },
    { k:"rescPrimas", t:"money", l:"Primas que pagaste por lo que rescatas (€)", si:s => s.rescTipo === "seguro" },
    { k:"retResc", t:"money", l:"Retención que te practica la entidad en el rescate (€)" },
  ],
  mobiliario:[
    { k:"ahorro", t:"money", l:"Dividendos + intereses en BRUTO, menos custodia (€)", soloSinExtractos:true },
    { k:"retAh", t:"money", l:"Retenciones del 19 % ya practicadas (€)", soloSinExtractos:true },
    { k:"staking", t:"money", l:"Recompensas de staking o lending, en euros al recibirlas (€)" },
  ],
  ganancias:[
    { k:"gp", t:"money", l:"Otras ganancias o pérdidas del año, sin extracto ni FIFO (€)" },
    { k:"perdAnt", t:"money", l:"Pérdidas pendientes de los 4 años anteriores (€)" },
  ],
  cuotas:[
    { k:"minE", t:"money", l:"Mínimo personal estatal (€)" },
    { k:"minA", t:"money", l:"Mínimo personal de Madrid (€)" },
  ],
};
function editorDe(ap, datos, c){
  if (ap === "personales") return editorPersonas();
  if (ap === "cuotas" && c.mg?.completos) return `<div class="editar"><div class="eyebrow">Mínimo personal</div><p class="muted" style="margin:6px 0 0">Se calcula solo con los datos personales del apartado A: <b class="num">${eur(c.mg.estatal)}</b> estatal y <b class="num">${eur(c.mg.madrid)}</b> de Madrid.</p></div>`;
  const campos = EDITABLES[ap]; if (!campos) return "";
  const s = { ...(datos?.settings || {}) }, hayExt = (datos?.bank?.files || []).length > 0;
  const html = campos.filter(f => !f.si || f.si(s)).map(f => {
    const id = `e-${f.k}`;
    if (f.soloSinExtractos && hayExt) return `<label>${esc(f.l)}<input id="${id}" value="${dinero(f.k === "ahorro" ? c.bk?.rcm ?? c.rcm0 : c.bk?.ret ?? c.retAh)}" readonly><small class="muted">Sale de los extractos subidos</small></label>`;
    if (f.t === "select") return `<label>${esc(f.l)}<select id="${id}" data-set="${f.k}" data-tipo="select">${f.op.map(([v, t]) => `<option value="${v}"${(s[f.k] || f.op[0][0]) === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
    const val = f.t === "int" || f.t === "year" ? (s[f.k] || "") : (s[f.k] == null || (s[f.k] === 0 && !["minE", "minA"].includes(f.k)) ? "" : nf.format(s[f.k]));
    return `<label>${esc(f.l)}<input id="${id}" data-set="${f.k}" data-tipo="${f.t}" inputmode="${f.t === "money" ? "decimal" : "numeric"}" value="${val}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ""}></label>`;
  }).join("");
  return `<div class="editar"><div class="eyebrow">✏️ Datos a mano</div><div class="campos">${html}</div></div>`;
}
function editorPersonas(){
  const pers = personasDe(sel.decl);
  return `<div class="editar"><div class="eyebrow">✏️ ${sel.decl.tipo === "conjunta" ? "Los dos cónyuges" : "Declarante"}</div>
    ${pers.map((p, i) => `<div class="persona"><div class="campos">
      <label>Nombre<input id="pp-${i}-nombre" data-pp="${i}" data-pk="nombre" value="${esc(p.nombre)}"></label>
      <label>Fecha de nacimiento<input type="date" id="pp-${i}-nacimiento" data-pp="${i}" data-pk="nacimiento" value="${esc(p.nacimiento || "")}"></label>
      <label>Grado de discapacidad reconocido (%)<input id="pp-${i}-disc" data-pp="${i}" data-pk="disc" inputmode="numeric" value="${+p.disc || ""}" placeholder="0 si no tiene"></label>
      <label class="check-l"><input type="checkbox" id="pp-${i}-ayuda" data-pp="${i}" data-pk="ayuda"${p.ayuda ? " checked" : ""}> Necesita ayuda de otra persona o tiene movilidad reducida</label>
    </div></div>`).join("")}
    <p class="muted" style="font-size:13px;margin:8px 0 0">Importes del Manual de Renta 2025. La edad que cuenta es la del 31 de diciembre.</p></div>`;
}
function conectarEdicion(v){
  v.querySelectorAll("[data-pp]").forEach(el => el.onchange = () => {
    const pers = JSON.parse(JSON.stringify(personasDe(sel.decl))), p = pers[+el.dataset.pp], k = el.dataset.pk;
    p[k] = k === "ayuda" ? el.checked : k === "disc" ? Math.min(100, Math.max(0, parseInt(el.value) || 0)) : el.value.trim();
    sel.decl.personas = pers; (sel.decl.editado ||= {})[sel.anio] ||= Date.now();
    Datos.guardar(D); setTimeout(pintarApp, 0);
  });
  v.querySelectorAll("[data-set]").forEach(el => el.onchange = () => cambiar((s, h) => {
    const k = el.dataset.set, t = el.dataset.tipo; let val;
    if (t === "check") val = el.checked;
    else if (t === "select") val = el.value;
    else if (t === "int") val = Math.max(0, parseInt(el.value) || 0);
    else if (t === "year"){ const y = parseInt(el.value); val = y >= 1990 && y <= 2100 ? y : 0; }
    else { const n = Lec.parseEs(el.value); val = k === "extraImp" ? n : k === "perdAnt" && n != null ? Math.abs(n) : (n ?? (k === "minE" ? h.P.minE : k === "minA" ? h.P.minA : 0)); }
    s.settings[k] = val;
  }));
}

// ---------------------------------------------------------------- ⚙️ Ajustes: Drive, copia, declaraciones y empezar de cero
let copiaPendiente = null;
function vistaAjustes(){
  const n = D.declaraciones.length;
  return `<div class="tarjeta"><div class="tit-fila"><h2>⚙️ Ajustes</h2><button class="btn" id="aj-volver">‹ Volver</button></div>
      <p class="muted" style="margin:0">Valen para toda la app: todas las declaraciones, años y alquileres.</p></div>
    <div class="tarjeta"><h2>☁️ Google Drive</h2><div id="caja-drive"></div></div>
    <div class="tarjeta b-instalar-caja"><h2>📲 Instalar la app</h2><p class="muted" style="margin-top:0">Para tenerla con su icono en el móvil o en el PC, como un programa más.</p><button class="btn b-instalar">📲 Instalar Mi Gestoría en este aparato</button></div>
    <div class="tarjeta"><h2>💾 Copia de seguridad</h2>
      <p class="muted" style="margin-top:0">Un solo archivo con todo. Guárdalo de vez en cuando aunque uses Drive. Los PDF adjuntos no van dentro: están en este aparato y en tu Drive.</p>
      <div class="chips"><button class="btn pri" id="aj-descargar">⬇️ Descargar la copia</button><button class="btn" id="aj-restaurar">⬆️ Restaurar una copia</button></div>
      <div id="aj-copia-msg" aria-live="polite"></div></div>
    <div class="tarjeta"><h2>👥 Declaraciones <span class="cuenta">${n}</span></h2>
      <ul class="lista decls-aj">${D.declaraciones.map(x => `<li data-decl="${esc(x.id)}">
        <span class="ava" style="background:${x.color}">${esc(ini(x.nombre))}</span>
        <input class="aj-nombre" value="${esc(x.nombre)}" aria-label="Nombre de la declaración">
        <select class="aj-tipo" aria-label="Tipo"><option value="individual"${x.tipo !== "conjunta" ? " selected" : ""}>Individual</option><option value="conjunta"${x.tipo === "conjunta" ? " selected" : ""}>Conjunta</option></select>
        <button class="btn peligro aj-borrar">Eliminar</button></li>`).join("")}</ul>
      <p class="muted" style="font-size:14px;margin-bottom:0">Al eliminar una declaración se borran sus años y sus alquileres de este aparato.</p></div>
    <div class="tarjeta"><h2>🧹 Empezar de cero</h2>
      <p class="muted" style="margin-top:0">Borra todas las declaraciones, años y alquileres de este aparato para empezar el año limpio. Antes se descarga una copia, por si acaso.</p>
      <label class="check"><input type="checkbox" id="aj-aprendido" checked> Conservar lo aprendido de los extractos (a qué piso y categoría va cada movimiento). Si vuelves a llamar a los pisos igual, lo recupera.</label>
      <button class="btn peligro" id="aj-cero" style="margin-top:10px">Borrar todo y empezar de cero</button>
      <p class="muted" style="font-size:14px">Mi Renta y Mi Alquiler no se tocan.${Nube.Drive.conectado() ? " En Drive, la versión anterior queda guardada como copia." : ""}</p></div>`;
}
function conectarAjustes(v){
  Nube.Drive.pintar();
  v.querySelector("#aj-volver").onclick = () => { sel.tab = "declaracion"; pintarApp(); };
  v.querySelector("#aj-descargar").onclick = () => { Nube.descargarCopia(); v.querySelector("#aj-copia-msg").innerHTML = `<div class="aviso ok">✓ Copia descargada.</div>`; };
  v.querySelector("#aj-restaurar").onclick = () => $("#f-copia-mg").click();
  const msg = v.querySelector("#aj-copia-msg");
  if (copiaPendiente) msg.innerHTML = `<div class="aviso">Esta copia es del <b>${new Date(copiaPendiente.fecha).toLocaleString("es-ES")}</b> y tiene ${copiaPendiente.datos.declaraciones.length} declaraciones (${esc(copiaPendiente.datos.declaraciones.map(x => x.nombre).join(", "))}). Sustituye a todo lo que hay ahora en este aparato.
    <div class="chips" style="margin-top:8px"><button class="btn pri" id="aj-si">Restaurar</button><button class="btn" id="aj-no">Cancelar</button></div></div>`;
  v.querySelector("#aj-si")?.addEventListener("click", () => { Datos.guardar(copiaPendiente.datos); copiaPendiente = null; D = Datos.leer(); pintarInicio(); $("#msg-traer").innerHTML = `<div class="aviso ok">✓ Copia restaurada.</div>`; });
  v.querySelector("#aj-no")?.addEventListener("click", () => { copiaPendiente = null; pintarApp(); });
  // Declaraciones
  v.querySelectorAll("[data-decl]").forEach(li => {
    const x = D.declaraciones.find(d => d.id === li.dataset.decl);
    li.querySelector(".aj-nombre").onchange = e => { const n = e.target.value.trim(); if (n){ x.nombre = n; Datos.guardar(D); } };
    li.querySelector(".aj-tipo").onchange = e => { x.tipo = e.target.value; Datos.guardar(D); };
    const b = li.querySelector(".aj-borrar");
    b.onclick = () => {
      if (!b.dataset.armado){ b.dataset.armado = "1"; b.textContent = "¿Seguro? Toca otra vez"; return; }
      const alq = x.enlaces?.miAlquiler;
      D.declaraciones = D.declaraciones.filter(d => d !== x);
      if (alq && !D.declaraciones.some(d => d.enlaces?.miAlquiler === alq)) D.alquiler.usuarios = D.alquiler.usuarios.filter(u => u.id !== alq);
      if (!D.declaraciones.length) D.desdeCero = true;
      if (D.ultima?.decl === x.id) D.ultima = null;
      Datos.guardar(D);
      if (sel.decl === x) pintarInicio(); else pintarApp();
    };
  });
  // Empezar de cero
  const bc = v.querySelector("#aj-cero");
  bc.onclick = async () => {
    if (!bc.dataset.armado){ bc.dataset.armado = "1"; bc.textContent = "¿Seguro? Se borra todo. Toca otra vez"; return; }
    Nube.descargarCopia();
    const aprendido = v.querySelector("#aj-aprendido").checked ? recogerAprendido() : null;
    try { await Nube.IDB.limpiar(); } catch (e) {}
    D = { v:1, declaraciones:[], alquiler:{ usuarios:[] }, ultima:null, origen:null, desdeCero:true, aprendido };
    Datos.guardar(D); sel = { decl:null, anio:null, tab:"declaracion" };
    pintarInicio();
    $("#msg-traer").innerHTML = `<div class="aviso ok">✓ Todo borrado. Se ha descargado una copia de lo que había${aprendido ? `, y he guardado lo aprendido (${aprendido.reglas.length + aprendido.reglasBanco.length} reglas)` : ""}.</div>`;
  };
}
// Lo aprendido de los extractos, con el nombre del piso en vez de su código (al empezar de cero los pisos son nuevos)
function recogerAprendido(){
  const out = { reglas:[], reglasBanco:[] };
  for (const u of D.alquiler.usuarios){
    const alias = Object.fromEntries((u.data?.inmuebles || []).map(m => [m.id, m.alias]));
    for (const r of u.data?.reglas || []) if (alias[r.inm]) out.reglas.push({ ...r, inmAlias:alias[r.inm], inm:null });
    for (const r of u.data?.reglasBanco || []) out.reglasBanco.push({ ...r, inmAlias:alias[r.inm] || null, inm:null });
  }
  return out;
}
$("#f-copia-mg").addEventListener("change", async ev => {
  const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
  const r = Nube.leerCopia(await f.text());
  if (r.error){ $("#aj-copia-msg").innerHTML = `<div class="aviso">${esc(f.name)}: ${esc(r.error)}</div>`; return; }
  copiaPendiente = r; pintarApp();
});

// ---------------------------------------------------------------- 🏠 Alquileres (módulo en js/alquileres.js)
const ctxAlq = c => ({ decl:sel.decl, anio:sel.anio, D, c, alqDe, guardar:() => { Datos.guardar(D); setTimeout(pintarApp, 0); }, pintar:pintarApp,
  irDeclaracion:() => { sel.tab = "declaracion"; pintarApp(); const d = document.getElementById("ap-inmobiliario"); if (d){ d.open = true; d.scrollIntoView({ behavior:"smooth" }); } } });

function pintarBarra(datos, c){
  const r = datos ? c.resultado : 0;
  const tipo = !datos || Math.abs(r) < .005 ? "cero" : r > 0 ? "pagar" : "devolver";
  $("#barra").innerHTML = `<div class="barra-in"><span class="que"><b>${tipo === "pagar" ? "A pagar" : tipo === "devolver" ? "A devolver" : "Resultado"}</b>Renta ${sel.anio} · ${esc(sel.decl.nombre)}</span>
    <span class="cifra ${tipo}">${eur(Math.abs(r))}</span></div>`;
}

// ---------------------------------------------------------------- eventos
document.querySelectorAll(".tab").forEach(t => t.onclick = () => { sel.tab = t.dataset.tab; pintarApp(); });
$("#b-ajustes").onclick = () => { sel.tab = "ajustes"; pintarApp(); window.scrollTo(0, 0); };
Nube.Drive.montar({ alTraer:() => { D = Datos.leer(); if ($("#app").hidden || !D.declaraciones.find(x => x.id === sel.decl?.id)) pintarInicio(); else { sel.decl = D.declaraciones.find(x => x.id === sel.decl.id); pintarApp(); } } });
$("#quien").onclick = pintarInicio;
$("#anio").onclick = () => {
  const ys = aniosDe(sel.decl);
  $("#dlg-anios").innerHTML = ys.map(y => `<button class="chip" data-y="${y}" aria-pressed="${y === sel.anio}">${y}</button>`).join("");
  $("#dlg-anios").querySelectorAll(".chip").forEach(b => b.onclick = () => { $("#dlg").close(); entrar(sel.decl.id, +b.dataset.y); });
  $("#dlg").showModal();
};
$("#dlg-cerrar").onclick = () => $("#dlg").close();

// ---------------------------------------------------------------- 📲 instalar la app
// Android y PC (Chrome, Edge): el navegador ofrece instalarla y el botón abre su ventana.
// iPhone y iPad (Safari): no hay ventana; el botón explica los dos toques que hacen falta.
let avisoInstalar = null;
const instalada = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function mostrarInstalar(){ document.querySelectorAll(".b-instalar").forEach(b => b.hidden = instalada()); }
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); avisoInstalar = e; mostrarInstalar(); });
window.addEventListener("appinstalled", () => { avisoInstalar = null; mostrarInstalar(); });
document.addEventListener("click", async e => {
  if (!e.target.closest(".b-instalar")) return;
  if (avisoInstalar){ avisoInstalar.prompt(); try { await avisoInstalar.userChoice; } catch (er) {} avisoInstalar = null; mostrarInstalar(); return; }
  $("#inst-txt").innerHTML = esIOS()
    ? `<ol class="pasos"><li>Abre esta página en <b>Safari</b>.</li><li>Toca el botón <b>Compartir</b> <span aria-hidden="true">⬆️</span> (abajo en el iPhone, arriba en el iPad).</li><li>Elige <b>«Añadir a pantalla de inicio»</b> y pulsa <b>Añadir</b>.</li></ol>`
    : /android/i.test(navigator.userAgent)
      ? `<ol class="pasos"><li>Abre esta página en <b>Chrome</b>.</li><li>Toca el menú <b>⋮</b> (arriba a la derecha).</li><li>Elige <b>«Instalar aplicación»</b> o <b>«Añadir a pantalla de inicio»</b>.</li></ol>`
      : `<ol class="pasos"><li>Abre esta página en <b>Chrome</b> o <b>Edge</b>.</li><li>Pulsa el icono de instalar <span aria-hidden="true">⊕</span> a la derecha de la barra de direcciones (o menú ⋮ → «Instalar Mi Gestoría»).</li><li>Se abrirá como un programa más, con su icono en el escritorio.</li></ol>`;
  $("#dlg-inst").showModal();
});
$("#inst-ok").onclick = () => $("#dlg-inst").close();
// Repinta los botones cada vez que cambia la pantalla
new MutationObserver(mostrarInstalar).observe(document.body, { childList:true, subtree:true });

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
arrancar();
})();
