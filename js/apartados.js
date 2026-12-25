// =====================================================================
// Apartados de la declaración, en el orden del programa RENTA.
// Cada fila: casilla (solo si está comprobada en el Manual de Renta 2025), concepto y de dónde sale.
// casilla: null = número aún por confirmar (se completa en la fase 3).
// =====================================================================
(function (raiz) {
"use strict";
const neg = v => v ? -v : 0;
// Formato español con punto de miles también en números de 4 cifras
const miles = v => { const [e, d] = Math.abs(v).toFixed(2).split("."); return (v < 0 ? "−" : "") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + d; };

const APARTADOS = [
  { id:"personales", letra:"A", titulo:"Datos personales y mínimo personal",
    origen:"Quién declara, fecha de nacimiento y discapacidad",
    filas:c => {
      const m = c.mg; if (!m) return [{ nota:"Sin datos personales." }];
      if (!m.completos) return [{ nota:"Pon abajo la fecha de nacimiento" + (m.conjunta ? " de los dos" : "") + " para calcular el mínimo por edad y discapacidad. Mientras, se usa el mínimo general." }];
      return [
        ...m.detalle.map(d => ({ casilla:null, concepto:d.concepto, v:d.estatal, fuente:"Madrid: " + miles(d.madrid) + " €" })),
        { casilla:null, concepto:"Mínimo personal y familiar (estatal)", v:m.estatal, total:true },
        { casilla:null, concepto:"Mínimo personal y familiar (Comunidad de Madrid)", v:m.madrid, total:true },
      ];
    } },
  { id:"trabajo", letra:"B", titulo:"Rendimientos del trabajo",
    origen:"Nóminas y certificado de retenciones de la empresa",
    filas:c => [
      { casilla:null, concepto:"Retribuciones dinerarias (total devengado)", v:c.RIsal, fuente:c.cert ? "certificado de retenciones de la empresa" : (c.real?.dev ? "nóminas del año" + (c.proj?.meses ? ` + ${c.proj.meses} estimada${c.proj.meses > 1 ? "s" : ""}` : "") : "") },
      c.resc ? { casilla:null, concepto:"Rescate del plan de pensiones", v:c.resc } : null,
      c.rescRed ? { casilla:null, concepto:"Reducción del 40 % (aportaciones hasta 2006)", v:neg(c.rescRed) } : null,
      { casilla:null, concepto:"Rendimiento íntegro del trabajo", v:c.RIcomp, total:true },
      { casilla:null, concepto:"Cotizaciones a la Seguridad Social", v:neg(c.SS) },
      { casilla:null, concepto:"Otros gastos deducibles (2.000 €)", v:neg(c.otros2000) },
      { casilla:null, concepto:"Rendimiento neto del trabajo", v:c.RN, total:true },
      { casilla:null, concepto:"Reducción por obtención de rendimientos del trabajo", v:neg(c.red) },
      { casilla:null, concepto:"Rendimiento neto reducido del trabajo", v:c.trabNeto, total:true },
      { casilla:null, concepto:"Retenciones de la nómina", v:c.RET, aparte:true },
    ] },
  { id:"mobiliario", letra:"C", titulo:"Rendimientos del capital mobiliario",
    origen:"Extractos de Ibercaja, Openbank y Trade Republic",
    filas:c => [
      { casilla:null, concepto:"Dividendos e intereses, menos gastos de custodia (neto)", v:c.rcm0, total:true },
      c.staking ? { casilla:null, concepto:"De ellos: staking de cripto", v:c.staking } : null,
      c.rescSeg ? { casilla:null, concepto:"De ellos: rendimiento del seguro rescatado", v:c.rescSeg } : null,
      { casilla:"0597", concepto:"Retenciones del capital mobiliario", v:c.retAh, aparte:true },
    ] },
  { id:"inmobiliario", letra:"C", titulo:"Capital inmobiliario e imputación de rentas",
    origen:"Mi Alquiler (pisos, contratos, gastos y amortizaciones)",
    filas:c => {
      const f = [];
      for (const m of c.inms || []){
        f.push({ grupo:m.nombre });
        f.push({ casilla:null, concepto:"Ingresos íntegros (su parte)", v:m.ing });
        if (m.intRep) f.push({ casilla:"0107", concepto:"Intereses, reparación y conservación del ejercicio", v:neg(m.intRep) });
        f.push({ casilla:null, concepto:"Resto de gastos", v:neg(m.gastos) });
        f.push({ casilla:null, concepto:"Amortización (inmueble y muebles)", v:neg(m.amort) });
        f.push({ casilla:null, concepto:"Rendimiento neto", v:m.neto, total:true });
        if (m.red) f.push({ casilla:null, concepto:`Reducción por alquiler de vivienda (${Math.round(m.redPct * 100)} %)`, v:neg(m.red) });
        if (m.imp) f.push({ casilla:"0089", concepto:"Renta inmobiliaria imputada (días vacío)", v:m.imp });
      }
      if (!f.length) f.push({ nota:"Esta declaración no tiene inmuebles con rentas en este ejercicio." });
      f.push({ casilla:null, concepto:"Rendimiento neto reducido del capital inmobiliario", v:c.alqNetoRed, total:true });
      if (c.alqImp) f.push({ casilla:null, concepto:"Total rentas imputadas", v:c.alqImp, total:true });
      return f;
    } },
  { id:"ganancias", letra:"F", titulo:"Ganancias y pérdidas patrimoniales",
    origen:"Ventas de acciones y fondos, cripto",
    filas:c => [
      { casilla:null, concepto:"Saldo de ganancias y pérdidas del año", v:c.gp0, total:true },
      c.compGP ? { casilla:null, concepto:"Pérdidas de años anteriores que se compensan", v:neg(c.compGP) } : null,
      c.compRCM ? { casilla:null, concepto:"Pérdidas anteriores compensadas con rendimientos (25 %)", v:neg(c.compRCM) } : null,
      c.pendFut ? { casilla:null, concepto:"Pérdidas que quedan para los 4 años siguientes", v:c.pendFut, aparte:true } : null,
    ] },
  { id:"bases", letra:"G", titulo:"Bases imponibles y liquidables",
    origen:"Suma de los apartados anteriores",
    filas:c => [
      { casilla:"0435", concepto:"Base imponible general", v:c.BIG ?? c.BLG },
      c.redConjG ? { casilla:null, concepto:"Reducción por tributación conjunta", v:neg(c.redConjG) } : null,
      c.redConj ? null : { nota:"Sin reducciones de la base (conjunta o planes de pensiones): la base liquidable general es igual a la imponible." },
      { casilla:null, concepto:"Base liquidable general", v:c.BLG, total:true },
      c.redConjA ? { casilla:null, concepto:"Base imponible del ahorro", v:c.BIA } : null,
      c.redConjA ? { casilla:null, concepto:"Resto de la reducción por conjunta", v:neg(c.redConjA) } : null,
      { casilla:"0510", concepto:"Base liquidable del ahorro", v:c.BA, total:true },
    ] },
  { id:"cuotas", letra:"H", titulo:"Cuotas íntegras y deducciones",
    origen:"Escalas estatal y de la Comunidad de Madrid, mínimo personal",
    filas:c => [
      { casilla:"0545", concepto:"Cuota íntegra estatal", v:c.cE },
      { casilla:"0546", concepto:"Cuota íntegra autonómica (Madrid)", v:c.cA },
      { casilla:null, concepto:"Cuota íntegra total", v:c.cuotaInt, total:true },
      c.dedEf ? { casilla:null, concepto:"Deducción por obras de eficiencia energética", v:neg(c.dedEf) } : null,
      { casilla:null, concepto:"Cuota líquida total", v:c.cuotaInt - c.dedEf, total:true },
    ] },
  { id:"liquidacion", letra:"M", titulo:"Liquidación y resultado",
    origen:"Cuota, deducciones de la cuota líquida y retenciones",
    filas:c => [
      { casilla:null, concepto:"Cuota líquida total", v:c.cuotaInt - c.dedEf },
      c.dedDI ? { casilla:"0588", concepto:"Deducción por doble imposición internacional", v:neg(c.dedDI) } : null,
      c.dedSmi ? { casilla:null, concepto:"Deducción por obtención de rendimientos del trabajo", v:neg(c.dedSmi) } : null,
      { casilla:null, concepto:"Cuota resultante de la autoliquidación", v:c.CL, total:true },
      { casilla:null, concepto:"Retenciones del trabajo", v:neg(c.RET) },
      { casilla:null, concepto:"Retenciones del capital mobiliario", v:neg(c.retAh) },
      c.retResc ? { casilla:null, concepto:"Retención del rescate del plan", v:neg(c.retResc) } : null,
      { casilla:"0609", concepto:"Total pagos a cuenta", v:c.RET + c.retAh + c.retResc, aparte:true },
      { casilla:"0670", concepto:"Resultado de la declaración", v:c.resultado, resultado:true },
    ] },
];

const Apartados = { APARTADOS, filas:(a, c) => a.filas(c).filter(Boolean) };
raiz.MGApartados = Apartados;
if (typeof module !== "undefined" && module.exports) module.exports = Apartados;
})(typeof globalThis !== "undefined" ? globalThis : this);
