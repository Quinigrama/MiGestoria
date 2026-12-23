// Carga Mi Gestoría en un navegador simulado (jsdom) con los datos de Mi Renta / Mi Alquiler
// metidos como si estuvieran en el mismo navegador, entra en cada declaración y ejercicio,
// y compara el resultado de la barra con la foto de control. Uso:
//   node probar-app.cjs --renta copia-renta.txt --alquiler copia-alquiler.json --foto foto-control.json
const fs = require("fs"), path = require("path");
const { JSDOM } = require(require.resolve("jsdom", { paths:[process.cwd(), __dirname, "/home/claude/control"] }));
const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const raiz = path.resolve(__dirname, "..");
const renta = JSON.parse(fs.readFileSync(arg("renta"), "utf8")), alq = JSON.parse(fs.readFileSync(arg("alquiler"), "utf8"));
const foto = arg("foto") ? JSON.parse(fs.readFileSync(arg("foto"), "utf8")) : null;
let html = fs.readFileSync(path.join(raiz, "index.html"), "utf8")
  .replace(/<link[^>]+fonts[^>]*>/g, "")
  .replace(/<script src="https:[^"]+"><\/script>/g, "")   // pdf.js y SheetJS: no hacen falta para comprobar cifras
  .replace(/<script src="([^"]+)"><\/script>/g, (m, s) => `<script>${fs.readFileSync(path.join(raiz, s), "utf8")}</script>`);
const dom = new JSDOM(html, { runScripts:"dangerously", url:"https://quinigrama.github.io/MiGestoria/",
  beforeParse(w){
    w.localStorage.setItem("miRenta:users", JSON.stringify({ list:renta.users.map(u => ({ id:u.id, name:u.name })) }));
    for (const u of renta.users) w.localStorage.setItem("miRenta:v1:" + u.id, JSON.stringify(u.data));
    w.localStorage.setItem("miAlquiler:users", JSON.stringify({ list:alq.datos.map(u => ({ id:u.id, name:u.name })) }));
    for (const u of alq.datos) w.localStorage.setItem("miAlquiler:data:" + u.id, JSON.stringify(u.data));
    w.HTMLDialogElement && (w.HTMLDialogElement.prototype.showModal = function(){ this.open = true; });
    w.scrollTo = () => {}; w.MotorIRPF = undefined; w.Element.prototype.scrollIntoView = () => {};
  } });
const w = dom.window, d = w.document; let fallos = 0;
const errs = []; w.addEventListener("error", e => errs.push(e.message));
const num = t => +t.replace(/[^\d,-]/g, "").replace(",", ".");
console.log("Inicio:", d.querySelector("#inicio h1")?.textContent, "·", [...d.querySelectorAll(".decl b")].map(b => b.textContent).join(" / "));
for (const b of [...d.querySelectorAll(".decl")]){
  const id = b.dataset.id, nombre = b.querySelector("b").textContent;
  const anios = [...d.querySelectorAll("#chips-anio .chip")].map(c => +c.dataset.y);
  for (const y of anios){
    // elegir año y entrar
    d.querySelector(`#chips-anio .chip[data-y="${y}"]`)?.click();
    d.querySelector(`.decl[data-id="${id}"]`).click();
    for (const t of ["documentos", "alquileres", "declaracion"]) d.querySelector(`.tab[data-tab="${t}"]`).click();
    const barra = d.querySelector("#barra").textContent.replace(/\s+/g, " ").trim();
    const cifra = num(d.querySelector("#barra .cifra").textContent) * (d.querySelector("#barra .cifra.pagar") ? 1 : -1);
    const esperado = foto?.miRenta?.[nombre]?.anios?.[y]?.resultado;
    let marca = "";
    if (esperado != null){ const ok = Math.abs(esperado - cifra) < .005 || (Math.abs(esperado) < .005 && Math.abs(cifra) < .005); marca = ok ? "✓" : "✗ esperado " + esperado; if (!ok) fallos++; }
    console.log(`  ${nombre} ${y}: ${barra} ${marca}  [${d.querySelectorAll(".ap").length} apartados]`);
    d.querySelector("#quien").click();
  }
}
if (errs.length){ console.log("Errores JS:", errs); fallos++; }
console.log(fallos ? `✗ ${fallos} diferencias` : "✓ La app da los mismos resultados que Mi Renta");
w.close(); process.exit(fallos ? 1 : 0);
