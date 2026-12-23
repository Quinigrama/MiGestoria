// Compara las cuentas de los alquileres de Mi Gestoría con la foto de Mi Alquiler.
// Uso: node probar-alquiler.cjs --alquiler copia-alquiler.json --foto foto-control.json
// Diferencia esperada (ARREGLO de la fase 4): la vivienda habitual ya no resta gastos.
const fs = require("fs"), path = require("path");
const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const MA = require(path.resolve(__dirname, "../js/motor-alquiler.js"));
const alq = JSON.parse(fs.readFileSync(arg("alquiler"), "utf8")), foto = JSON.parse(fs.readFileSync(arg("foto"), "utf8"));
const CAMPOS = ["ingresos","limDed","exceso","otros","neto","amI","amM","netoAm","redPct","reduccion","netoRed","imputacion","dias","tot","n"];
let dif = [];
for (const u of alq.datos){
  const fu = foto.miAlquiler[u.name]; if (!fu) continue;
  for (const m of u.data.inmuebles){ const fp = fu.pisos[m.alias]; if (!fp) { dif.push("sin foto " + m.alias); continue; }
    for (const y of Object.keys(fp)){ const c = MA.cuentasPiso(u.data, m.id, y);
      for (const k of CAMPOS) if (Math.abs((c[k]||0) - (fp[y][k]||0)) > .005) dif.push(`${u.name} · ${m.alias} · ${y} · ${k}: ${fp[y][k]} → ${c[k]}`); } }
  // lo que va a la declaración
  for (const y of Object.keys(fu.paraMiRenta.years)){ const a = fu.paraMiRenta.years[y].declaraciones, b = MA.paraDeclaracion(u.data, y).declaraciones;
    a.forEach((dc, i) => dc.inmuebles.forEach((x, j) => { const z = b[i].inmuebles[j]; for (const k of ["ing","intRep","gastos","amort","pct","redPct","imputacion"]) if (Math.abs((x[k]||0)-(z[k]||0)) > .005) dif.push(`paraDecl ${u.name} ${y} ${x.nombre} ${k}: ${x[k]} → ${z[k]}`); })); }
}
console.log(dif.length ? dif.join("\n") : "✓ Todo igual al céntimo");
