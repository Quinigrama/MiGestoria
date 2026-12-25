// =====================================================================
// Mi Gestoría — copia de seguridad, Google Drive y documentos adjuntos (fase 5c)
// Drive: carpeta «MiGestoria» con UN archivo de datos (mi-gestoria-datos.json) y los documentos
// ordenados por declaración y año. Igual que Mi Renta (mismo permiso drive.file: solo ve lo que crea).
// Documentos adjuntos: guardados en este aparato (IndexedDB) y, con Drive conectado, también allí.
// =====================================================================
(function (raiz) {
"use strict";
const Datos = raiz.MGDatos;

// ---------------------------------------------------------------- documentos en este aparato
const IDB = (() => {
  let p = null;
  const abrir = () => p ||= new Promise((ok, ko) => { const r = indexedDB.open("miGestoria", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const tx = async (modo, fn) => { const d = await abrir(); return new Promise((ok, ko) => { const t = d.transaction("docs", modo), s = t.objectStore("docs"), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }); };
  return { put:(id, b) => tx("readwrite", s => s.put(b, id)), get:id => tx("readonly", s => s.get(id)), del:id => tx("readwrite", s => s.delete(id)), limpiar:() => tx("readwrite", s => s.clear()) };
})();
async function guardarDoc(meta, archivo, carpeta){
  try { await IDB.put(meta.id, archivo); } catch (e) {}
  Drive.subirDoc(archivo, carpeta, meta.hash);
}
async function abrirDoc(meta){
  let b = null; try { b = await IDB.get(meta.id); } catch (e) {}
  if (!b) return false;
  const url = URL.createObjectURL(b); window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

// ---------------------------------------------------------------- copia de seguridad (un archivo con todo)
const hoy = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const copia = () => ({ app:"miGestoria", v:1, fecha:new Date().toISOString(), datos:Datos.leer() });
function descargarCopia(){
  const blob = new Blob([JSON.stringify(copia(), null, 1)], { type:"application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mi-gestoria-copia-${hoy()}.json`;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function leerCopia(texto){
  let d; try { d = JSON.parse(texto); } catch (e) { return { error:"no es una copia de Mi Gestoría (no se puede leer)." }; }
  if (!d || d.app !== "miGestoria" || !d.datos || d.datos.v !== 1) return { error:"no es una copia de Mi Gestoría. Las de Mi Renta y Mi Alquiler se traen desde la pantalla de inicio." };
  return { datos:d.datos, fecha:d.fecha };
}

// ---------------------------------------------------------------- Google Drive
const Drive = (() => {
  const CLIENT_ID = "775415077551-v99g3415vpmd6vra392smfmv0q8meav3.apps.googleusercontent.com"; // el de Mi Renta y Mi Voz (misma web)
  const SCOPE = "https://www.googleapis.com/auth/drive.file";
  const API = "https://www.googleapis.com/drive/v3", UPL = "https://www.googleapis.com/upload/drive/v3";
  const ROOT = "MiGestoria", DATA = "mi-gestoria-datos.json";
  const K = { on:"miGestoriaDrive:on", who:"miGestoriaDrive:who", st:"miGestoriaDrive:estado", chg:"miGestoriaDrive:cambio" };
  const LS = { get:(k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
               set:(k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del:k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const alojada = location.protocol === "https:" && /github\.io$/.test(location.hostname);
  let token = null, exp = 0, tc = null, pend = null, ocupado = false, timer = null, aplicando = false, eleccion = null, forzar = false;
  let ultimo = { msg:"", tipo:"" }, alCambiar = () => {}, alTraer = () => {};
  const carpetas = new Map(), cola = [];
  const fallo = (code, msg) => Object.assign(new Error(msg || code), { code });
  const conToken = () => !!token && Date.now() < exp - 60000;
  const estado = () => { try { return JSON.parse(LS.get(K.st, "{}")) || {}; } catch (e) { return {}; } };
  const ponEstado = o => LS.set(K.st, JSON.stringify(o));
  const hayCambios = () => +LS.get(K.chg, 0) > (estado().at || 0);
  const conectado = () => !!LS.get(K.on);
  const sello = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; };
  const limpio = t => String(t || "").replace(/[\/\\:*?"<>|]+/g, "-").trim() || "Sin nombre";

  const cargarGis = () => new Promise((ok, ko) => {
    if (window.google?.accounts?.oauth2) return ok();
    const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
    sc.onload = () => ok(); sc.onerror = () => ko(fallo("net")); document.head.append(sc);
  });
  function iniciar(){
    if (tc || !window.google?.accounts?.oauth2) return;
    tc = google.accounts.oauth2.initTokenClient({ client_id:CLIENT_ID, scope:SCOPE,
      callback:r => { const p = pend; pend = null; if (!p) return;
        if (r.error || !r.access_token) return p.ko(fallo("denied"));
        if (google.accounts.oauth2.hasGrantedAllScopes && !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)){ forzar = true; return p.ko(fallo("scope")); }
        forzar = false; token = r.access_token; exp = Date.now() + (+r.expires_in || 3600) * 1000; LS.set(K.on, "1"); p.ok(token); },
      error_callback:e => { const p = pend; pend = null; p && p.ko(fallo(e && e.type === "popup_closed" ? "closed" : "denied")); } });
  }
  function pedirToken(){
    if (conToken()) return Promise.resolve(token);
    if (!tc) return Promise.reject(fallo("gis"));
    return new Promise((ok, ko) => {
      if (pend) pend.ko(fallo("closed")); pend = { ok, ko };
      const o = { prompt:conectado() && !forzar ? "" : "consent" }; const who = LS.get(K.who, ""); if (who) o.hint = who;
      tc.requestAccessToken(o);
    });
  }
  async function api(url, opt = {}){
    if (!conToken()) throw fallo("auth");
    let r; try { r = await fetch(url, { ...opt, headers:{ ...(opt.headers || {}), Authorization:"Bearer " + token } }); } catch (e) { throw fallo("net"); }
    if (r.status === 401){ token = null; throw fallo("auth"); }
    if (!r.ok){
      let reason = "", message = "";
      try { const e = (await r.json())?.error || {}; reason = e.errors?.[0]?.reason || e.status || ""; message = e.message || ""; } catch (e) {}
      const det = "Drive respondió " + r.status + (reason ? " · " + reason : "");
      if (/storageQuotaExceeded|quotaExceeded/i.test(reason)) throw fallo("full", det);
      if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason) || /has not been used|is disabled/i.test(message)) throw fallo("api", det);
      if (/insufficientPermissions|insufficientScopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(reason)){ token = null; forzar = true; throw fallo("scope", det); }
      if (r.status === 429 || /rateLimit/i.test(reason)) throw fallo("rate", det);
      throw fallo("http", det);
    }
    return r;
  }
  const q = t => "'" + String(t).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
  const lista = async (query, campos) => (await (await api(API + "/files?spaces=drive&orderBy=modifiedTime%20desc&pageSize=10&fields=" + encodeURIComponent("files(" + campos + ")") + "&q=" + encodeURIComponent(query))).json()).files || [];
  async function carpeta(ruta){
    let padre = null, clave = "";
    for (const nombre of ruta){
      clave += "/" + nombre; if (carpetas.has(clave)){ padre = carpetas.get(clave); continue; }
      const f = await lista("name=" + q(nombre) + " and mimeType='application/vnd.google-apps.folder' and trashed=false" + (padre ? " and " + q(padre) + " in parents" : ""), "id");
      let id = f[0]?.id;
      if (!id){ const r = await api(API + "/files?fields=id", { method:"POST", headers:{ "Content-Type":"application/json; charset=UTF-8" }, body:JSON.stringify({ name:nombre, mimeType:"application/vnd.google-apps.folder", ...(padre ? { parents:[padre] } : {}) }) }); id = (await r.json()).id; }
      carpetas.set(clave, id); padre = id;
    }
    return padre;
  }
  async function subir(id, meta, blob, mime){
    const b = "migestoria" + Math.random().toString(36).slice(2);
    const body = new Blob(["--" + b + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(meta) + "\r\n", "--" + b + "\r\nContent-Type: " + mime + "\r\n\r\n", blob, "\r\n--" + b + "--"]);
    return (await api(UPL + "/files" + (id ? "/" + id : "") + "?uploadType=multipart&fields=id,modifiedTime,size", { method:id ? "PATCH" : "POST", headers:{ "Content-Type":"multipart/related; boundary=" + b }, body })).json();
  }
  async function quienSoy(){ try { const u = (await (await api(API + "/about?fields=user(emailAddress)")).json()).user; if (u?.emailAddress) LS.set(K.who, u.emailAddress); } catch (e) { if (e.code === "scope" || e.code === "api") throw e; } }

  const hayDatos = () => Datos.leer().declaraciones.length > 0;
  const blobDatos = () => new Blob([JSON.stringify(copia())], { type:"application/json" });
  async function traer(rem){
    let d; try { d = await (await api(API + "/files/" + rem.id + "?alt=media")).json(); } catch (e) { if (e.code) throw e; d = null; }
    if (!d || d.app !== "miGestoria" || !d.datos) throw fallo("bad");
    aplicando = true; try { Datos.guardar(d.datos); alTraer(); } finally { aplicando = false; }
    const now = Date.now(); LS.set(K.chg, now); ponEstado({ id:rem.id, mod:rem.modifiedTime, at:now });
    return "Traído de Drive.";
  }
  async function poner(rem, root){
    const r = await subir(rem?.id, rem ? {} : { name:DATA, parents:[root] }, blobDatos(), "application/json");
    ponEstado({ id:r.id, mod:r.modifiedTime, at:Date.now() });
    return "Datos guardados en Drive.";
  }
  async function sincronizarDatos(){
    const root = await carpeta([ROOT]);
    const rem = (await lista("name=" + q(DATA) + " and " + q(root) + " in parents and trashed=false", "id,modifiedTime,size"))[0];
    const st = estado(), mios = hayCambios(), suyos = !!rem && rem.modifiedTime !== st.mod;
    if (suyos && !mios) return traer(rem);
    if (suyos && mios){ if (!st.mod && !hayDatos()) return traer(rem); eleccion = { rem, root }; return null; }
    if (mios || !rem) return poner(rem, root);
    return "Todo al día con Drive.";
  }
  async function resolver(quedar){
    const { rem, root } = eleccion; eleccion = null;
    if (quedar === "drive"){
      await subir(null, { name:"mi-gestoria-datos-este-aparato-" + sello() + ".json", parents:[root] }, blobDatos(), "application/json");
      return (await traer(rem)) + " Lo que tenías en este aparato queda guardado en Drive como copia.";
    }
    await api(API + "/files/" + rem.id + "/copy?fields=id", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ name:"mi-gestoria-datos-drive-" + sello() + ".json", parents:[root] }) });
    return (await poner(rem, root)) + " La versión que había en Drive queda guardada como copia.";
  }
  async function ponerDoc(d){
    const fid = await carpeta([ROOT, ...d.ruta.map(limpio)]);
    if (d.hash && (await lista(q(fid) + " in parents and trashed=false and appProperties has { key='h' and value=" + q(d.hash) + " }", "id")).length) return false;
    const mismo = (await lista("name=" + q(d.nombre) + " and " + q(fid) + " in parents and trashed=false", "id"))[0];
    const props = d.hash ? { appProperties:{ h:d.hash } } : {};
    await subir(mismo?.id, mismo ? props : { name:d.nombre, parents:[fid], ...props }, d.archivo, d.archivo.type || "application/octet-stream");
    return true;
  }
  async function subirCola(){ let n = 0; while (cola.length){ const d = cola[0]; pintar(`Subiendo ${d.nombre} a Drive…`); if (await ponerDoc(d)) n++; cola.shift(); } return n; }

  async function sincronizar({ interactivo, quedar } = {}){
    if (!alojada || ocupado) return;
    if (interactivo){
      try { await cargarGis(); iniciar(); await pedirToken(); }
      catch (e){ decir(e.code === "closed" ? "Has cerrado la ventana de Google sin conectar." : e.code === "net" || e.code === "gis" ? "No se ha podido cargar el acceso de Google. Revisa la conexión." : e.code === "scope" ? MSG_PERMISO : "Google no ha dado permiso para usar Drive.", "err"); return; }
    } else if (!conToken()) return pintar();
    ocupado = true; clearTimeout(timer); pintar("Sincronizando con Drive…");
    try {
      if (!LS.get(K.who)) await quienSoy();
      const m = quedar ? await resolver(quedar) : await sincronizarDatos();
      const n = eleccion ? 0 : await subirCola();
      ocupado = false;
      if (eleccion) decir("", ""); else decir([m, n ? `${n} documento${n > 1 ? "s" : ""} guardado${n > 1 ? "s" : ""} en la carpeta ${ROOT}.` : ""].filter(Boolean).join(" "), "ok");
    } catch (e){
      ocupado = false;
      decir(e.code === "auth" ? "La conexión con Google ha caducado. Toca «Sincronizar» para seguir."
        : e.code === "net" ? "Sin conexión con Google. Toca «Sincronizar» cuando vuelvas a tener conexión."
        : e.code === "full" ? "Tu Google Drive está lleno: no cabe la copia."
        : e.code === "api" ? "La API de Google Drive no está activada en el proyecto de Google de la app (" + e.message + ")."
        : e.code === "scope" ? MSG_PERMISO
        : e.code === "rate" ? "Google Drive está recibiendo demasiadas peticiones. Espera un minuto y vuelve a sincronizar."
        : e.code === "bad" ? "El archivo de Drive no es una copia válida de Mi Gestoría. No he tocado nada."
        : "No se pudo sincronizar (" + (e.message || "error") + ").", "err");
    }
  }
  const MSG_PERMISO = "No se marcó la casilla de Google Drive en la ventana de Google. Toca «Sincronizar» y márcala para permitir el acceso.";
  function marcarCambio(){
    if (aplicando) return;
    LS.set(K.chg, Date.now());
    if (!conectado()) return;
    pintar();
    if (conToken()){ clearTimeout(timer); timer = setTimeout(() => sincronizar(), 15000); }
  }
  function subirDoc(archivo, ruta, hash){
    if (!alojada || !conectado() || !archivo) return false;
    cola.push({ archivo, ruta, hash, nombre:archivo.name });
    pintar();
    if (conToken()){ clearTimeout(timer); timer = setTimeout(() => sincronizar(), 1500); }
    return true;
  }
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && timer && conToken()){ clearTimeout(timer); sincronizar(); } });
  function desconectar(){
    try { if (token && window.google) google.accounts.oauth2.revoke(token, () => {}); } catch (e) {}
    token = null; carpetas.clear(); cola.length = 0; eleccion = null; [K.on, K.who, K.st].forEach(LS.del); clearTimeout(timer);
    decir("Desconectado de Google Drive. Tus archivos siguen en la carpeta " + ROOT + " de tu Drive.", "");
  }
  // ---- interfaz (la caja vive en Ajustes; el chip, en la cabecera)
  function decir(msg, tipo){ ultimo = { msg, tipo }; pintar(); }
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  function pintar(trabajando){
    const caja = document.getElementById("caja-drive"), chip = document.getElementById("chip-drive");
    const on = conectado(), quien = LS.get(K.who, ""), pendiente = on && (hayCambios() || cola.length), mal = ultimo.tipo === "err";
    if (chip){ chip.hidden = !alojada || !on; chip.textContent = ocupado ? "☁️…" : eleccion || mal || !conToken() || pendiente ? "☁️ !" : "☁️ ✓"; chip.title = ocupado ? "Sincronizando con Drive" : !conToken() ? "Toca para sincronizar con Drive" : pendiente ? "Hay cambios por subir a Drive" : "Al día con Drive"; chip.classList.toggle("aviso-chip", !!(eleccion || mal || pendiente || !conToken())); }
    if (!caja) return;
    let h;
    if (!alojada) h = `<p class="muted">Drive solo funciona desde la app en <b>quinigrama.github.io/MiGestoria</b>. Aquí usa la copia de seguridad.</p>`;
    else if (!on) h = `<p class="muted" style="margin-top:0">Guarda en la carpeta <b>${ROOT}</b> de tu Google Drive todos tus datos (declaraciones, años y alquileres) en un solo archivo, y los documentos que subas. Así tienes lo mismo en el móvil y en el PC.</p>
      <p class="muted">Solo puede ver los archivos que crea Mi Gestoría, nada más de tu Drive.</p>
      <button class="btn pri" data-gd="sync">Conectar con Google Drive</button>`;
    else {
      const st = estado();
      h = `<p class="muted" style="margin-top:0">${quien ? `Conectado como <b>${esc(quien)}</b>. ` : "Conectado. "}Datos: ${ROOT}/${DATA}.${st.at ? ` Última sincronización: ${new Date(st.at).toLocaleString("es-ES")}.` : ""}</p>
        ${cola.length ? `<p class="muted">${cola.length} documento${cola.length > 1 ? "s" : ""} esperando para subir.</p>` : ""}
        <p class="muted">Al abrir la app en otro aparato, toca «Sincronizar» para traer lo último. Mientras la tengas abierta, los cambios se suben solos.</p>
        ${eleccion ? `<div class="aviso"><b>Hay cambios en este aparato y en Drive.</b> ¿Con cuáles te quedas? La otra versión se guarda como copia en Drive: no se pierde nada.
          <div class="chips" style="margin-top:8px"><button class="btn pri" data-gd="aqui">Los de este aparato</button><button class="btn" data-gd="drive">Los de Drive (${new Date(eleccion.rem.modifiedTime).toLocaleString("es-ES")})</button></div></div>` : ""}
        <div class="chips"><button class="btn pri" data-gd="sync"${ocupado ? " disabled" : ""}>⇅ Sincronizar ahora</button><button class="btn" data-gd="off"${ocupado ? " disabled" : ""}>Desconectar</button></div>`;
    }
    caja.innerHTML = h + `<p class="muted estado-drive ${trabajando ? "" : ultimo.tipo}" aria-live="polite">${esc(trabajando || ultimo.msg || "")}</p>`;
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-gd]"); if (a){ const k = a.dataset.gd;
      if (k === "sync") sincronizar({ interactivo:true }); else if (k === "off") desconectar(); else if (k === "aqui") sincronizar({ interactivo:true, quedar:"aqui" }); else if (k === "drive") sincronizar({ interactivo:true, quedar:"drive" }); return; }
    if (e.target.closest("#chip-drive")) sincronizar({ interactivo:true });
  });
  function montar(opciones){ alTraer = opciones?.alTraer || alTraer; pintar(); if (alojada && conectado()) cargarGis().then(iniciar).catch(() => {}); }
  return { montar, marcarCambio, subirDoc, pintar, alojada, conectado };
})();

const Nube = { Drive, IDB, guardarDoc, abrirDoc, descargarCopia, leerCopia };
raiz.MGNube = Nube;
})(typeof globalThis !== "undefined" ? globalThis : this);
