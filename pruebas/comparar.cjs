// Compara dos fotos de control. Uso: node comparar.cjs antes.json despues.json
const fs = require("fs");
const [a, b] = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, "utf8")));
const dif = [];
const walk = (x, y, p) => {
  if (/errores$|hecha$/.test(p)) return;
  if (typeof x === "number" && typeof y === "number"){ if (Math.abs(x - y) > 0.005) dif.push(`${p}: ${x} → ${y}`); return; }
  if (x && typeof x === "object" && y && typeof y === "object"){ for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p ? p + " › " + k : k); return; }
  if (JSON.stringify(x) !== JSON.stringify(y)) dif.push(`${p}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`);
};
walk(a, b, "");
console.log(dif.length ? `✗ ${dif.length} diferencias:\n` + dif.join("\n") : "✓ Todo igual al céntimo");
process.exit(dif.length ? 1 : 0);
