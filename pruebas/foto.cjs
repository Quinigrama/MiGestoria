// Foto de control: abre Mi Renta y Mi Alquiler con una copia de seguridad y apunta todos sus resultados.
// Uso: node foto.cjs --renta copia-mirenta.json --alquiler copia-mialquiler.json --app-renta ruta/index.html --app-alquiler ruta/index.html --hoy 2026-12-23 > foto.json
const { JSDOM, VirtualConsole } = require("jsdom");
const fs = require("fs");
const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const HOY = Date.parse((arg("hoy") || "2026-12-23") + "T12:00:00");
const r2 = v => typeof v === "number" ? Math.round(v * 100) / 100 : v;

function abrir(htmlPath, ls, gancho = ""){
  let html = fs.readFileSync(htmlPath, "utf8").replace(/<script src=[^>]*><\/script>/g, "");
  // Gancho de prueba: deja ver por fuera las funciones de cálculo (el código va dentro de una función)
  if (gancho){ const i = html.lastIndexOf("})();\n</script>"); if (i < 0) throw new Error("No encuentro el final del programa"); html = html.slice(0, i) + gancho + "\n" + html.slice(i); }
  const errores = [];
  const vc = new VirtualConsole(); vc.on("jsdomError", e => errores.push(e.message));
  const dom = new JSDOM(html, { runScripts:"dangerously", url:"https://quinigrama.github.io/x/", virtualConsole:vc, pretendToBeVisual:true,
    beforeParse(w){
      for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, v);
      // Fecha fija: la foto no cambia según el día en que se haga
      const D = w.Date;
      class F extends D { constructor(...a){ a.length ? super(...a) : super(HOY); } static now(){ return HOY; } }
      w.Date = F;
      w.fetch = () => Promise.reject(new Error("sin red"));
    } });
  return { w:dom.window, errores };
}

// ---------- Mi Renta ----------
const CAMPOS = ["RIsal","RI","RIcomp","SS","gastos","otros2000","RN","red","trabNeto","alqIng","alqNeto","alqRed","alqNetoRed","alqImp",
  "rcm0","gp0","compGP","compRCM","BLG","BA","cE","cA","cuotaInt","dedSmi","dedDI","dedEf","CL","RET","retAh","retResc","resultado"];
function fotoRenta(copia, app){
  const users = copia.users || [];
  const out = {};
  for (const u of users){
    const ls = { "miRenta:users": JSON.stringify({ list:users.map(x => ({ id:x.id, name:x.name })), cur:u.id }) };
    for (const x of users) ls["miRenta:v1:" + x.id] = JSON.stringify(x.data || {});
    const { w, errores } = abrir(app, ls, "window.__prueba = { loadYear, compute, filas:() => state.rows.length };");
    const years = [...new Set([...Object.keys(u.data?.saved || {}), ...Object.keys(u.data?.drafts || {})])].map(Number).sort();
    const res = {};
    for (const y of years){
      if (errores.length) throw new Error("Mi Renta no arranca: " + errores.join(" / "));
    w.__prueba.loadYear(y); const c = w.__prueba.compute();
      const f = {}; for (const k of CAMPOS) if (c[k] !== undefined) f[k] = r2(c[k]);
      f.nominas = w.__prueba.filas();
      res[y] = f;
    }
    out[u.name] = { anios:res, errores };
    w.close();
  }
  return out;
}

// ---------- Mi Alquiler ----------
const CUENTAS = ["ingresos","limDed","exceso","otros","neto","amI","amM","netoAm","redPct","reduccion","netoRed","imputacion","dias","tot","n"];
function fotoAlquiler(copia, app){
  const lista = copia.users || (copia.datos || []).map(x => ({ id:x.id, name:x.name }));
  const out = {};
  for (const u of lista){
    const ls = { "miAlquiler:users": JSON.stringify({ list:lista.map(x => ({ id:x.id, name:x.name })), cur:u.id }) };
    for (const x of copia.datos || []) ls["miAlquiler:data:" + x.id] = JSON.stringify(x.data);
    const { w, errores } = abrir(app, ls);
    const r = JSON.parse(w.eval(`JSON.stringify((() => {
      const ys = [...new Set(db.movs.map(x => +x.fecha?.slice(0,4)).filter(Boolean))].sort();
      const pisos = {};
      for (const m of db.inmuebles){ pisos[m.alias || m.id] = {}; for (const y of ys){ const c = cuentas(m, y); const o = {}; for (const k of ${JSON.stringify(CUENTAS)}) o[k] = c[k]; pisos[m.alias || m.id][y] = o; } }
      const pr = paraMiRenta(); delete pr.at;
      return { pisos, paraMiRenta:pr };
    })())`));
    const rr = o => Array.isArray(o) ? o.map(rr) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, rr(v)])) : r2(o);
    out[u.name] = { ...rr(r), errores };
    w.close();
  }
  return out;
}

const foto = { hecha:new Date().toISOString(), fechaCalculo:new Date(HOY).toISOString().slice(0,10) };
if (arg("renta")) foto.miRenta = fotoRenta(JSON.parse(fs.readFileSync(arg("renta"), "utf8")), arg("app-renta"));
if (arg("alquiler")) foto.miAlquiler = fotoAlquiler(JSON.parse(fs.readFileSync(arg("alquiler"), "utf8")), arg("app-alquiler"));
process.stdout.write(JSON.stringify(foto, null, 1));
