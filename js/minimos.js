// =====================================================================
// Mínimo personal (contribuyente, edad y discapacidad), estatal y de la Comunidad de Madrid.
// Importes del Manual práctico de Renta 2025 (arts. 57, 60 y 61 Ley IRPF; arts. 2 y 2 quater
// del Texto Refundido de Madrid, D. Leg. 1/2010). En conjunta: un solo mínimo del contribuyente,
// pero los aumentos por edad y discapacidad se cuentan por cada cónyuge.
// Aún no incluye descendientes ni ascendientes.
// =====================================================================
(function (raiz) {
"use strict";
const IMPORTES = {
  estatal:{ general:5550, mas65:1150, mas75:1400, disc33:3000, disc65:9000, asistencia:3000 },
  madrid:{ general:5956.65, mas65:1234.26, mas75:1502.58, disc33:3219.81, disc65:9659.44, asistencia:3219.81 },
};
const REDUCCION_CONJUNTA = 3400;    // matrimonio (modalidad 1ª de unidad familiar)
const r2 = v => Math.round(v * 100) / 100;

// Edad al terminar el año (el 31 de diciembre es la fecha que cuenta)
const edadEn = (nacimiento, anio) => { const y = +String(nacimiento || "").slice(0, 4); return y ? anio - y : null; };
// ¿Están completos los datos para calcular? (fecha de nacimiento de todos)
const completos = personas => Array.isArray(personas) && personas.length > 0 && personas.every(p => edadEn(p.nacimiento, 2000) != null);

function minimos(personas, anio){
  const det = [], tot = { estatal:0, madrid:0 };
  const suma = (concepto, e, m) => { det.push({ concepto, estatal:r2(e), madrid:r2(m) }); tot.estatal += e; tot.madrid += m; };
  const E = IMPORTES.estatal, M = IMPORTES.madrid;
  suma("Mínimo del contribuyente", E.general, M.general);
  for (const p of personas || []){
    const edad = edadEn(p.nacimiento, anio), nombre = (p.nombre || "").split(" ")[0] || "Titular";
    if (edad >= 65) suma(`${nombre}: mayor de 65 años`, E.mas65, M.mas65);
    if (edad >= 75) suma(`${nombre}: mayor de 75 años`, E.mas75, M.mas75);
    const g = +p.disc || 0;
    if (g >= 65) suma(`${nombre}: discapacidad del ${g}\u00a0%`, E.disc65, M.disc65);
    else if (g >= 33) suma(`${nombre}: discapacidad del ${g}\u00a0%`, E.disc33, M.disc33);
    if (g >= 65 || (g >= 33 && p.ayuda)) suma(`${nombre}: gastos de asistencia`, E.asistencia, M.asistencia);
  }
  return { estatal:r2(tot.estatal), madrid:r2(tot.madrid), detalle:det };
}

const Minimos = { minimos, completos, edadEn, IMPORTES, REDUCCION_CONJUNTA };
raiz.MGMinimos = Minimos;
if (typeof module !== "undefined" && module.exports) module.exports = Minimos;
})(typeof globalThis !== "undefined" ? globalThis : this);
