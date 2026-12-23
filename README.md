# Mi Gestoría

Tu renta y tus alquileres en una sola app, al estilo del programa RENTA de Hacienda. Todo se guarda solo en tu dispositivo.

**Abrir:** https://quinigrama.github.io/MiGestoria/

- Al arrancar pregunta **¿De quién es la renta?** y siempre muestra arriba de quién es lo que ves.
- Pestañas: 📥 Documentos (arrastrar y listo) · 📋 Declaración (apartados con sus casillas y ✏️ datos a mano) · 🏠 Alquileres.
- Lo que subes o cambias aquí no se pisa al pulsar «Actualizar desde Mi Renta y Mi Alquiler».
- El resultado (a pagar / a devolver) se ve siempre abajo.

## Fases
1. ✅ Foto de control con los datos reales.
2. ✅ Esqueleto: declarantes, apartados de solo lectura, motor de Mi Renta, datos traídos de Mi Renta y Mi Alquiler.
3. ✅ Subir documentos aquí (se reconocen solos) y editar la declaración a mano.
4. ✅ Módulo de alquileres con sus cuentas, conectado a la declaración de cada titular (vasos comunicantes). Botón 📲 para instalar.
5. Subir aquí los documentos de los alquileres, cálculo de la declaración conjunta, migración completa y despedida de Mi Renta y Mi Alquiler.

## Estructura
- `js/motor-irpf.js` — cálculo del IRPF, copiado tal cual de Mi Renta con `herramientas/extraer-motor.py` (no editar a mano).
- `js/motor-alquiler.js` — cuentas de los alquileres, copiadas de Mi Alquiler con `herramientas/extraer-alquiler.py` (con un ARREGLO marcado: la vivienda habitual no resta gastos).
- `js/lectores.js` — lectores de nóminas, certificados, extractos de bancos, patrimonio y FIFO, copiados tal cual de Mi Renta con `herramientas/extraer-lectores.py` (no editar a mano).
- `js/datos.js` — declarantes y ejercicios; trae los datos de Mi Renta / Mi Alquiler.
- `js/apartados.js` — apartados y casillas (solo números comprobados en el Manual de Renta).
- `js/app.js` — pantallas.
- `pruebas/` — comprobación al céntimo antes de publicar.
