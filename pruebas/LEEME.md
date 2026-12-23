# Pruebas de Mi Gestoría

Sirven para comprobar, antes de publicar cada cambio, que **los resultados no se mueven ni un céntimo**.
Las copias de seguridad y las fotos llevan datos personales: se guardan fuera del repositorio (el `.gitignore` lo impide).

Necesitan Node y `npm i jsdom` en esta carpeta.

| Herramienta | Qué hace |
|---|---|
| `foto.cjs` | Saca una «foto» de todos los cálculos de Mi Renta y Mi Alquiler con unas copias de seguridad. |
| `comparar.cjs` | Compara dos fotos y avisa de cualquier diferencia de más de medio céntimo. |
| `probar-app.cjs` | Abre Mi Gestoría en un navegador simulado con esas copias, entra en cada declarante y ejercicio, y compara el resultado con la foto. |

```bash
node foto.cjs --renta copia-renta.txt --alquiler copia-alquiler.json --app-renta ../../MiRenta/index.html --app-alquiler ../../MiAlquiler/index.html > foto-control.json
node probar-app.cjs --renta copia-renta.txt --alquiler copia-alquiler.json --foto foto-control.json
```

Diferencias esperadas (fase 4, alquileres): la vivienda habitual de Golfo de Salónica no debe restar gastos
y Chipiona necesita el valor catastral del recibo del IBI para la imputación.
