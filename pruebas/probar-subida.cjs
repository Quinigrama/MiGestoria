const fs = require("fs"), path = require("path");
// Uso: node probar-subida.cjs --renta copia-renta.txt --docs carpeta-con-los-pdf
// (la carpeta se crea con hacer-pdfs.py; lleva datos personales: nunca al repositorio)
const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const NM = "";
globalThis.pdfjsLib = require("pdfjs-dist/legacy/build/pdf.js");
globalThis.XLSX = require("xlsx");
const R = path.resolve(__dirname, "../js") + "/";
const Motor = require(R + "motor-irpf.js"), Lec = require(R + "lectores.js");
const archivo = p => { const b = fs.readFileSync(p); return { name:path.basename(p), type:p.endsWith(".pdf")||/\.pdf$/i.test(p) ? "application/pdf" : "", arrayBuffer:async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const b = JSON.parse(fs.readFileSync(arg("renta"), "utf8")); const d = b.users[0].data;
const ori = JSON.parse(JSON.stringify((d.drafts["2026"] || d.saved["2026"]).data));
const near = (a, c) => Math.abs(a - c) < .005;
let fallos = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) fallos++; };
(async () => {
  // 1) Quitar las nóminas de 2026 y volver a subirlas en PDF
  const sin = JSON.parse(JSON.stringify(ori)); sin.rows = [];
  const pdfs = ori.rows.map(r => archivo(path.join(arg("docs"), r.file)));
  let { anios, out } = await Lec.subir(pdfs, { 2026:sin }, 2026);
  const filas = anios[2026].rows;
  ok(filas.length === 11, `11 nóminas leídas (${filas.length}) → ${out.map(o => o.to || o.txt).filter((v, i, a) => a.indexOf(v) === i).join(", ")}`);
  ok(ori.rows.every(r => filas.some(f => f.mes === r.mes && near(f.dev, r.dev) && near(f.irpf, r.irpf) && near(f.ss, r.ss))), "cada nómina con el mismo mes, devengado, IRPF y SS que en Mi Renta");
  const c = Motor.calcular(anios[2026], 2026), c0 = Motor.calcular(ori, 2026);
  ok(near(c.resultado, c0.resultado), `resultado 2026 igual: ${c.resultado.toFixed(2)} (Mi Renta ${c0.resultado.toFixed(2)})`);
  // 2) Repetir un archivo con otro nombre → no se duplica
  const b0 = fs.readFileSync(path.join(arg("docs"), ori.rows[0].file));
  const r2 = await Lec.subir([{ name:"copia-enero.pdf", type:"application/pdf", arrayBuffer:async () => b0.buffer.slice(b0.byteOffset, b0.byteOffset + b0.length) }], anios, 2026);
  ok(r2.anios[2026].rows.length === 11, "el mismo PDF con otro nombre no se duplica: " + r2.out[0].txt);
  // 3) Nómina con contraseña
  const sin1 = JSON.parse(JSON.stringify(ori)); sin1.rows = sin1.rows.slice(1);
  let pedidas = 0;
  const r3 = await Lec.subir([archivo(path.join(arg("docs"), "protegida.pdf"))], { 2026:sin1 }, 2026, { pedirClave:async (n, otra) => (pedidas++, otra ? "12345678Z" : "mala") });
  ok(r3.anios[2026].rows.length === 11 && pedidas === 2, `PDF con contraseña: pide la clave, avisa si está mal y la abre (${pedidas} intentos)`);
  // 4) Certificado de 2025 subido estando en 2026 → va a 2025
  const r4 = await Lec.subir([archivo(path.join(arg("docs"), "certificado 2025.pdf"))], { 2026:ori }, 2026);
  const ct = r4.anios[2025]?.settings?.certs?.[0];
  ok(ct && near(ct.dev, 17771.43) && near(ct.irpf, 814.97) && near(ct.ss, 1151.42), "certificado de 2025 reconocido y guardado en 2025: " + (r4.out[0].to + " · " + r4.out[0].txt));
  ok(r4.anios[2026].rows.length === 11, "2026 no se toca al subir un certificado de otro año");
  // 5) Extracto de banco en CSV
  fs.writeFileSync(path.join(arg("docs"), "prueba-banco.csv"), "Fecha;Concepto;Importe;Saldo\n15/03/2026;ABONO DIVIDENDO TELEFONICA;100,00;1100,00\n15/03/2026;RETENCION IRPF DIVIDENDO;-19,00;1081,00\n");
  const r5 = await Lec.subir([archivo(path.join(arg("docs"), "prueba-banco.csv"))], { 2026:Lec.vacio() }, 2026);
  ok(r5.anios[2026].bank.files.length === 1, "extracto de banco en CSV: " + r5.out[0].to + " · " + r5.out[0].txt + " · cobros: " + r5.anios[2026].bank.rows.map(r => r.tipo + " " + r.importe).join(", "));
  // 6) Editar a mano
  const e = Lec.editar(ori, 2026, s => { s.settings.perdAnt = 100; });
  ok(e.settings.perdAnt === 100 && e.rows.length === 11, "editar a mano cambia solo lo que se toca");
  console.log(fallos ? `✗ ${fallos} fallos` : "✓ Subida de documentos correcta");
  process.exit(fallos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
