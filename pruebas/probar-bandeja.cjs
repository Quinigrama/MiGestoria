// Rehace un extracto (Excel) con los movimientos de 2026 de los pisos + otros que no son de los pisos,
// lo pasa por la bandeja de Mi Gestoría y mira si propone el mismo piso y categoría que tenían. Datos privados.
// Uso: node probar-bandeja.cjs --alquiler copia-alquiler.json --carpeta carpeta-privada --anio 2026
const fs = require("fs"), path = require("path");
const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
globalThis.pdfjsLib = require("pdfjs-dist/legacy/build/pdf.js"); globalThis.XLSX = require("xlsx");
const MA = require(path.resolve(__dirname, "../js/motor-alquiler.js"));
const alq = JSON.parse(fs.readFileSync(arg("alquiler"), "utf8")); const datos = alq.datos[0].data, Y = arg("anio") || "2026", DIR = arg("carpeta");
fs.mkdirSync(DIR, { recursive:true });
const ext = datos.movs.filter(x => x.fecha?.startsWith(Y) && x.origen === "extracto");
console.log("movimientos de extracto en 2026:", ext.length, "de", datos.movs.filter(x => x.fecha?.startsWith(Y)).length);
const otros = [[Y + "-03-03", "COMPRA SUPERMERCADO DIA", -45.2], [Y + "-03-10", "BIZUM A SOBRINO", -20], [Y + "-04-01", "PENSION INSS", 1200], [Y + "-05-07", "RECIBO TELEFONICA MOVIL", -30.5]];
const filas = [["Fecha", "Fecha valor", "Concepto", "Importe", "Saldo"], ...ext.map(x => [x.fecha.split("-").reverse().join("/"), x.fecha.split("-").reverse().join("/"), x.concepto, (x.tipo === "gasto" ? -1 : 1) * x.importe, ""]),
  ...otros.map(([f, c, i]) => [f.split("-").reverse().join("/"), f.split("-").reverse().join("/"), c, i, ""])];
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), "Movimientos"); XLSX.writeFile(wb, path.join(DIR, "extracto-prueba.xlsx"));
// datos sin esos movimientos (para que no salgan como repetidos)
const sin = JSON.parse(JSON.stringify(datos)); sin.movs = sin.movs.filter(x => !ext.some(e => e.id === x.id)); sin.archivo = [];
const b = fs.readFileSync(path.join(DIR, "extracto-prueba.xlsx"));
const f = { name:"extracto-prueba.xlsx", type:"", size:b.length, arrayBuffer:async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
(async () => {
  const r = await MA.leerDocumentos([f], sin);
  console.log(JSON.stringify(r.res));
  let bien = 0, mal = [];
  for (const x of ext){ const p = r.propuestas.find(p => p.fecha === x.fecha && Math.abs(p.importe - x.importe) < .005 && p.concepto.includes(x.concepto.slice(0, 15)));
    if (p && p.incluir && p.inm === x.inm && p.cat === x.cat) bien++; else mal.push(`${x.fecha} ${x.concepto.slice(0, 40)} ${x.importe} → ${p ? (p.incluir ? "" : "[no marcado] ") + (p.inm === x.inm ? "piso ok" : "piso " + p.inm) + " / " + p.cat + " (era " + x.cat + ")" : "no encontrado"}`); }
  const ruido = r.propuestas.filter(p => otros.some(o => p.concepto.includes(o[1].slice(0, 10))));
  console.log(`acierto: ${bien} de ${ext.length}`); mal.slice(0, 12).forEach(m => console.log("  ·", m));
  console.log("los que no son de los pisos, sin marcar:", ruido.filter(p => !p.incluir).length, "de", ruido.length);
  // guardar y comprobar que las cuentas vuelven a ser las de antes
  const g = MA.guardarPropuestas(sin, r.propuestas); console.log("guardar:", JSON.stringify(g));
  const antes = datos.inmuebles.map(m => MA.cuentasPiso(datos, m.id, +Y).netoRed.toFixed(2)), despues = sin.inmuebles.map(m => MA.cuentasPiso(sin, m.id, +Y).netoRed.toFixed(2));
  console.log("neto reducido antes:", antes.join(" | ")); console.log("tras la bandeja:  ", despues.join(" | "));
  // segunda vez: ya estaba
  const r2 = await MA.leerDocumentos([f], sin); console.log("segunda vez:", JSON.stringify(r2.res));
})().catch(e => { console.error(e); process.exit(1); });
