// =====================================================================
// Datos de Mi Gestoría: declaraciones (quién declara) con sus ejercicios,
// y los alquileres de la familia. Todo se guarda solo en este aparato.
// Fase 2: los datos se traen de Mi Renta y Mi Alquiler (mismo navegador o copias).
// =====================================================================
(function (raiz) {
"use strict";
const CLAVE = "miGestoria:v1";
const COLORES = ["#1D5D7C", "#8E3B46", "#2B7A4F", "#6B5CA5", "#B9852B", "#C26A3D"];
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const vacio = () => ({ v:1, declaraciones:[], alquiler:{ usuarios:[] }, ultima:null, origen:null });

function leer(){
  try { const d = JSON.parse(localStorage.getItem(CLAVE) || "null"); if (d && d.v === 1) return { ...vacio(), ...d }; } catch (e) {}
  return vacio();
}
function guardar(d){ try { localStorage.setItem(CLAVE, JSON.stringify(d)); return true; } catch (e) { return false; } }

// ---- Fuentes: lo que guardan Mi Renta y Mi Alquiler en este navegador (misma web) ----
function rentaDelNavegador(){
  try {
    const u = JSON.parse(localStorage.getItem("miRenta:users") || "null");
    if (!u || !Array.isArray(u.list)) return null;
    return { app:"miRenta", v:2, users:u.list.map(x => {
      let data = null; try { data = JSON.parse(localStorage.getItem("miRenta:v1:" + x.id) || "null"); } catch (e) {}
      return { id:x.id, name:x.name, data:data || { saved:{}, drafts:{} } };
    }) };
  } catch (e) { return null; }
}
function alquilerDelNavegador(){
  try {
    const u = JSON.parse(localStorage.getItem("miAlquiler:users") || "null");
    if (!u || !Array.isArray(u.list)) return null;
    return { app:"miAlquiler", v:2, users:u.list, datos:u.list.map(x => {
      let data = null; try { data = JSON.parse(localStorage.getItem("miAlquiler:data:" + x.id) || "null"); } catch (e) {}
      return { id:x.id, name:x.name, data };
    }).filter(x => x.data) };
  } catch (e) { return null; }
}
// Reconoce una copia de seguridad (texto) de cualquiera de las dos apps
function reconocerCopia(texto){
  let d; try { d = JSON.parse(texto); } catch (e) { return { tipo:"error", msg:"no es una copia de seguridad (no se puede leer)" }; }
  if (d && d.app === "miRenta"){
    if (!Array.isArray(d.users)) d = { app:"miRenta", v:2, users:[{ id:"u1", name:"Usuario 1", data:{ saved:d.saved || {}, drafts:d.drafts || {} } }] };
    return { tipo:"renta", datos:d };
  }
  if (d && d.app === "miAlquiler" && Array.isArray(d.datos)) return { tipo:"alquiler", datos:d };
  return { tipo:"error", msg:"no es una copia de Mi Renta ni de Mi Alquiler" };
}

// ---- Construye las declaraciones a partir de las dos apps ----
// Cada usuario de Mi Renta es una declaración. Si en Mi Alquiler hay un usuario con el mismo nombre
// (sin mirar mayúsculas ni tildes), se enlazan y de ahí sale si es individual o conjunta.
function construir(renta, alquiler, antes){
  const d = vacio();
  d.ultima = antes?.ultima || null;
  const alqUsers = (alquiler?.datos || []).map(x => ({ id:x.id, nombre:x.name || x.data?.nombre || "Usuario", data:x.data }));
  const tipoDe = nombre => {
    const a = alqUsers.find(x => norm(x.nombre) === norm(nombre));
    return a?.data?.declaracion?.tipo === "conjunta" ? "conjunta" : "individual";
  };
  (renta?.users || []).forEach((u, i) => {
    const anios = {};
    const ys = new Set([...Object.keys(u.data?.saved || {}), ...Object.keys(u.data?.drafts || {})]);
    for (const y of ys){ const e = u.data?.drafts?.[y] || u.data?.saved?.[y]; if (e?.data) anios[y] = e.data; }
    d.declaraciones.push({ id:"r-" + u.id, nombre:u.name || "Usuario", tipo:tipoDe(u.name), color:COLORES[i % COLORES.length],
      enlaces:{ miRenta:u.id, miAlquiler:alqUsers.find(x => norm(x.nombre) === norm(u.name))?.id || null }, anios });
  });
  // Quien solo está en Mi Alquiler también tiene su declaración (aún sin ejercicios)
  for (const a of alqUsers){
    if (d.declaraciones.some(x => norm(x.nombre) === norm(a.nombre))) continue;
    d.declaraciones.push({ id:"a-" + a.id, nombre:a.nombre, tipo:a.data?.declaracion?.tipo === "conjunta" ? "conjunta" : "individual",
      color:COLORES[d.declaraciones.length % COLORES.length], enlaces:{ miRenta:null, miAlquiler:a.id }, anios:{} });
  }
  // Los ejercicios cambiados aquí (documentos subidos o datos a mano) no se pisan al actualizar desde Mi Renta
  d.conservados = [];
  for (const a of antes?.declaraciones || []){
    if (!a.editado || !Object.keys(a.editado).length) continue;
    let x = d.declaraciones.find(z => norm(z.nombre) === norm(a.nombre));
    if (!x){ x = { ...a, anios:{} }; d.declaraciones.push(x); }
    x.editado = { ...a.editado };
    for (const y of Object.keys(a.editado)){ if (a.anios[y]){ x.anios[y] = a.anios[y]; d.conservados.push(a.nombre + " " + y); } }
  }
  // Los alquileres cambiados aquí (valor catastral, situación…) tampoco se pisan
  for (const a of antes?.alquiler?.usuarios || []){
    if (!a.editado) continue;
    const i = alqUsers.findIndex(z => z.id === a.id || norm(z.nombre) === norm(a.nombre));
    if (i >= 0) alqUsers[i] = a; else alqUsers.push(a);
    d.conservados.push("alquileres de " + a.nombre);
  }
  d.alquiler = { usuarios:alqUsers };
  if (antes?.aprendido) d.aprendido = antes.aprendido;
  d.origen = { fecha:new Date().toISOString(), renta:!!renta, alquiler:!!alquiler };
  return d;
}

const Datos = { CLAVE, leer, guardar, rentaDelNavegador, alquilerDelNavegador, reconocerCopia, construir, norm };
raiz.MGDatos = Datos;
if (typeof module !== "undefined" && module.exports) module.exports = Datos;
})(typeof globalThis !== "undefined" ? globalThis : this);
