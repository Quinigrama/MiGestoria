// =====================================================================
// Mi Gestoría — interfaz. Fase 2: esqueleto de solo lectura.
// Arranque: ¿De quién es la renta? → Documentos / Declaración / Alquileres,
// con el resultado siempre visible abajo.
// =====================================================================
(function () {
"use strict";
const { MotorIRPF:Motor, MGDatos:Datos, MGApartados:Ap } = window;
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
  if (!D.declaraciones.length){
    // Primera vez: si Mi Renta / Mi Alquiler están en este mismo navegador, se traen solos.
    const r = Datos.rentaDelNavegador(), a = Datos.alquilerDelNavegador();
    if (r || a){ D = Datos.construir(r, a, D); Datos.guardar(D); }
  }
  pintarInicio();
}

function aniosDe(decl){
  const ys = Object.keys(decl.anios).map(Number).sort((a, b) => b - a);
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
      <p class="muted">Para empezar, trae tus datos de Mi Renta y Mi Alquiler. No se pierde nada: las dos apps siguen funcionando igual.</p>
      <div class="traer">
        <button class="btn pri" id="b-subir">📂 Subir las copias de seguridad</button>
      </div>
      <p class="muted pie-inicio">Sirven las copias <b>mi-renta-copia-….txt</b> y <b>mi-alquiler-copia-….json</b>. Puedes elegir las dos a la vez.</p>
      <div id="msg-traer"></div>`;
    $("#b-subir").onclick = () => $("#f-copias").click();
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
      <div class="eyebrow" style="margin-top:6px">Ejercicio</div>
      <div class="chips" style="margin-top:8px" id="chips-anio">
        ${[...new Set(D.declaraciones.flatMap(aniosDe))].sort((a, b) => b - a).map(y =>
          `<button class="chip" data-y="${y}" aria-pressed="${y === anioSel}">${y}</button>`).join("")}
      </div>
      <p class="muted pie-inicio">Datos traídos de Mi Renta y Mi Alquiler el ${new Date(D.origen?.fecha || Date.now()).toLocaleDateString("es-ES")}.
        <button class="btn" id="b-actualizar" style="margin-top:8px;width:100%">🔄 Actualizar desde Mi Renta y Mi Alquiler</button></p>
      <div id="msg-traer"></div>`;
    caja.querySelectorAll(".decl").forEach(b => b.onclick = () => entrar(b.dataset.id, anioSel));
    caja.querySelectorAll(".chip").forEach(b => b.onclick = () => { anioSel = +b.dataset.y; pintar(); });
    $("#b-actualizar").onclick = actualizar;
  };
  pintar();
}

function actualizar(){
  const r = Datos.rentaDelNavegador(), a = Datos.alquilerDelNavegador();
  if (!r && !a){ $("#f-copias").click(); return; }
  D = Datos.construir(r, a, D); Datos.guardar(D);
  pintarInicio();
  $("#msg-traer").innerHTML = `<div class="aviso ok">✓ Datos actualizados desde este navegador.</div>`;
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
  D.ultima = { decl:id, anio:sel.anio }; Datos.guardar(D);
  $("#inicio").hidden = true; $("#app").hidden = false;
  pintarApp(); window.scrollTo(0, 0);
}

function calculo(){
  const datos = sel.decl.anios[sel.anio];
  return { datos, c:Motor.calcular(datos || {}, sel.anio) };
}

function pintarApp(){
  const x = sel.decl;
  $("#quien").innerHTML = `<span class="ava" style="background:${x.color}">${esc(ini(x.nombre))}</span><span>${esc(x.nombre)}</span>`;
  $("#anio").textContent = "Renta " + sel.anio;
  document.querySelectorAll(".tab").forEach(t => t.setAttribute("aria-selected", t.dataset.tab === sel.tab));
  const { datos, c } = calculo();
  const vista = $("#vista");
  if (sel.tab === "declaracion") vista.innerHTML = vistaDeclaracion(datos, c);
  else if (sel.tab === "documentos") vista.innerHTML = vistaDocumentos(datos, c);
  else vista.innerHTML = vistaAlquileres();
  // En PC se ven todos los apartados abiertos; en el móvil, plegados para no hacer scroll infinito
  if (window.matchMedia?.("(min-width:900px)").matches) vista.querySelectorAll(".ap").forEach(d => d.open = true);
  vista.querySelectorAll(".ap-link").forEach(b => b.onclick = () => { const d = document.getElementById("ap-" + b.dataset.ap); d.open = true; d.scrollIntoView({ behavior:"smooth" }); });
  pintarBarra(datos, c);
}

function totalAp(id, c){
  return { trabajo:c.trabNeto, mobiliario:c.rcm0, inmobiliario:c.alqNetoRed + c.alqImp, ganancias:c.gp0, bases:c.BLG + c.BA, cuotas:c.cuotaInt, liquidacion:c.resultado }[id];
}

function vistaDeclaracion(datos, c){
  let aviso = "";
  if (!datos) aviso = `<div class="aviso">Todavía no hay datos de <b>${esc(sel.decl.nombre)}</b> para ${sel.anio}. ${sel.decl.enlaces.miAlquiler && !sel.decl.enlaces.miRenta ? "Sus alquileres ya están en la pestaña 🏠 Alquileres; en la fase 4 pasarán aquí solos." : "Sube sus documentos en Mi Renta y pulsa «Actualizar» al elegir declarante."}</div>`;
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
      <summary><span class="letra">${a.letra}</span><span><h2>${esc(a.titulo)}</h2><span class="orig">${esc(a.origen)}</span></span>
        <span class="tot">${eur(totalAp(a.id, c) || 0)}</span><span class="mas" aria-hidden="true">›</span></summary>
      <div class="filas">${filas}</div></details>`;
  }).join("");
  return `${aviso}<div class="decl-layout"><nav class="indice" aria-label="Apartados">${indice}</nav><div>${aps}
    <p class="muted" style="font-size:14px">Las casillas con «—» aún no tienen el número comprobado en el Manual de Renta; se completan en la siguiente fase. Las cifras son las mismas que calcula Mi Renta.</p></div></div>`;
}

function vistaDocumentos(datos, c){
  const nom = (datos?.rows || []).length, certs = c.certs || [], ext = (datos?.bank?.files || []);
  return `<div class="tarjeta"><h2>📥 Documentos de ${esc(sel.decl.nombre)} · ${sel.anio}</h2>
    <p class="muted">De momento los documentos se siguen subiendo en Mi Renta y Mi Alquiler; aquí ves lo que ya hay. En la fase 3 se subirán directamente aquí, igual de fácil: arrastrar y listo.</p>
    <ul class="lista">
      <li><span>🧾 Nóminas</span><b class="num">${nom}</b></li>
      <li><span>📄 Certificado de retenciones de la empresa</span><b>${certs.length ? esc(certs.map(x => x.pagador).join(", ")) : "—"}</b></li>
      <li><span>🏦 Extractos de bancos y brókers</span><b class="num">${ext.length}</b></li>
      <li><span>🏠 Inmuebles con datos de Mi Alquiler</span><b class="num">${(c.inms || []).length}</b></li>
    </ul></div>
    <div class="tarjeta"><h2>Apps de origen</h2><p class="muted" style="margin:0">Abrir para subir documentos y luego volver aquí y pulsar «Actualizar».</p>
      <div class="chips" style="margin-top:10px"><a class="btn" href="../MiRenta/">Mi Renta ↗</a><a class="btn" href="../MiAlquiler/">Mi Alquiler ↗</a></div></div>`;
}

const SIT = { arrendado:["Alquilado", ""], habitual:["Vivienda habitual", "hab"], disposicion:["A disposición (vacío)", "disp"] };
function vistaAlquileres(){
  const u = D.alquiler.usuarios.find(x => x.id === sel.decl.enlaces.miAlquiler);
  if (!u) return `<div class="tarjeta"><h2>🏠 Alquileres</h2><p class="muted">${esc(sel.decl.nombre)} no tiene inmuebles en Mi Alquiler.</p></div>`;
  const tit = Object.fromEntries((u.data.titulares || []).map(t => [t.id, t.nombre]));
  const pisos = (u.data.inmuebles || []).map(p => {
    const s = SIT[p.situacion] || [p.situacion || "—", ""];
    const con = (u.data.contratos || []).filter(k => k.inmueble === p.id && k.estado === "vigente");
    return `<div class="tarjeta piso"><h3>${esc(p.alias || p.direccion)}</h3>
      <span class="etq ${s[1]}">${esc(s[0])}</span>
      <ul class="lista">
        <li><span>Titulares</span><span>${(p.tit || []).map(t => `${esc((tit[t.t] || "?").split(" ")[0])} ${t.pct} %`).join(" · ") || "—"}</span></li>
        <li><span>Valor catastral</span><span class="num">${p.cat?.total ? eur(p.cat.total) : "<span class='muted'>falta (recibo del IBI)</span>"}</span></li>
        ${con.map(k => `<li><span>Contrato vigente</span><span class="num">${eur(k.renta)}/mes · hasta ${esc(k.fin || "—")}</span></li>`).join("")}
      </ul></div>`;
  }).join("");
  return `<div class="tarjeta"><h2>🏠 Alquileres de ${esc(u.nombre)}</h2><p class="muted" style="margin:0">Lo que hay en Mi Alquiler. En la fase 4 este módulo hará aquí mismo las cuentas (contratos, gastos, amortizaciones) y pasará el resultado a la declaración de cada titular.</p></div>
    <div class="pisos">${pisos}</div>`;
}

function pintarBarra(datos, c){
  const r = datos ? c.resultado : 0;
  const tipo = !datos || Math.abs(r) < .005 ? "cero" : r > 0 ? "pagar" : "devolver";
  $("#barra").innerHTML = `<div class="barra-in"><span class="que"><b>${tipo === "pagar" ? "A pagar" : tipo === "devolver" ? "A devolver" : "Resultado"}</b>Renta ${sel.anio} · ${esc(sel.decl.nombre)}</span>
    <span class="cifra ${tipo}">${eur(Math.abs(r))}</span></div>`;
}

// ---------------------------------------------------------------- eventos
document.querySelectorAll(".tab").forEach(t => t.onclick = () => { sel.tab = t.dataset.tab; pintarApp(); });
$("#quien").onclick = pintarInicio;
$("#anio").onclick = () => {
  const ys = aniosDe(sel.decl);
  $("#dlg-anios").innerHTML = ys.map(y => `<button class="chip" data-y="${y}" aria-pressed="${y === sel.anio}">${y}</button>`).join("");
  $("#dlg-anios").querySelectorAll(".chip").forEach(b => b.onclick = () => { $("#dlg").close(); entrar(sel.decl.id, +b.dataset.y); });
  $("#dlg").showModal();
};
$("#dlg-cerrar").onclick = () => $("#dlg").close();

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
arrancar();
})();
