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
5. En marcha:
   - ✅ 5a · Alquileres ordenado: Inicio (avisos y lo que deja cada piso), Pisos (ficha con Cuentas, Datos, Contrato, Movimientos y Amortización) y Movimientos; alta paso a paso y «Empezar desde cero».
   - ✅ 5b · Bandeja única: los extractos de la cuenta de los pisos, recibos y facturas van a Alquileres · Por revisar, con piso y categoría propuestos (y lo aprende al corregir).
   - ✅ 5c · ⚙️ Ajustes: una sola copia de seguridad, Google Drive con un solo archivo (MiGestoria/mi-gestoria-datos.json) y los documentos, declaraciones (cambiar nombre o tipo, eliminar) y «Empezar de cero» conservando lo aprendido. PDF adjuntos en apuntes y contratos.
   - ✅ 5d · Declaración conjunta: reducción de 3.400 € (primero a la base general, el resto a la del ahorro) y apartado A de datos personales con el mínimo por edad y discapacidad de cada cónyuge, estatal y de Madrid (importes del Manual de Renta 2025).

## Estructura
- `js/motor-irpf.js` — cálculo del IRPF, copiado de Mi Renta con `herramientas/extraer-motor.py` (no editar a mano). Lleva un AÑADIDO marcado: la reducción por tributación conjunta.
- `js/motor-alquiler.js` — cuentas de los alquileres, copiadas de Mi Alquiler con `herramientas/extraer-alquiler.py` (con un ARREGLO marcado: la vivienda habitual no resta gastos).
- `js/minimos.js` — mínimo personal por edad y discapacidad (estatal y Madrid) y reducción por conjunta.
- `js/nube.js` — copia de seguridad, Google Drive (mismo acceso que Mi Renta: drive.file) y documentos adjuntos (IndexedDB).
- `js/alquileres.js` — pantallas del módulo de Alquileres (Inicio, Pisos con su ficha, Movimientos y formularios).
- `js/lectores.js` — lectores de nóminas, certificados, extractos de bancos, patrimonio y FIFO, copiados tal cual de Mi Renta con `herramientas/extraer-lectores.py` (no editar a mano).
- `js/datos.js` — declarantes y ejercicios; trae los datos de Mi Renta / Mi Alquiler.
- `js/apartados.js` — apartados y casillas (solo números comprobados en el Manual de Renta).
- `js/app.js` — pantallas.
- `pruebas/` — comprobación al céntimo antes de publicar.
