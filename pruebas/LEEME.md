# Pruebas de Mi Gestoría

Sirven para comprobar, antes de publicar cada cambio, que **los resultados no se mueven ni un céntimo**.
Las copias de seguridad y las fotos llevan datos personales: se guardan fuera del repositorio (el `.gitignore` lo impide).

Necesitan Node y `npm i jsdom pdfjs-dist@3.11.174 xlsx@0.18.5` en esta carpeta, y `pip install reportlab pypdf` para `hacer-pdfs.py`.

| Herramienta | Qué hace |
|---|---|
| `foto.cjs` | Saca una «foto» de todos los cálculos de Mi Renta y Mi Alquiler con unas copias de seguridad. |
| `comparar.cjs` | Compara dos fotos y avisa de cualquier diferencia de más de medio céntimo. |
| `hacer-pdfs.py` | Rehace en PDF las nóminas de un año desde la copia de Mi Renta (más una protegida y un certificado de prueba). La carpeta que crea lleva datos personales. |
| `probar-subida.cjs` | Sube esos PDF con los lectores de Mi Gestoría y comprueba que salen las mismas nóminas y el mismo resultado, que no se duplican, la contraseña y el certificado de otro año. |
| `probar-alquiler.cjs` | Compara las cuentas de cada piso y lo que pasa a la declaración con la foto de Mi Alquiler. |
| `probar-bandeja.cjs` | Rehace un extracto con los movimientos del año de los pisos (más otros ajenos), lo pasa por la bandeja y comprueba piso, categoría y que las cuentas salen iguales al guardar. La carpeta lleva datos personales. |
| `probar-app.cjs` | Abre Mi Gestoría en un navegador simulado con esas copias, entra en cada declarante y ejercicio, y compara el resultado con la foto. |

```bash
node foto.cjs --renta copia-renta.txt --alquiler copia-alquiler.json --app-renta ../../MiRenta/index.html --app-alquiler ../../MiAlquiler/index.html > foto-control.json
node probar-app.cjs --renta copia-renta.txt --alquiler copia-alquiler.json --foto foto-control.json
```

Diferencias esperadas desde la fase 4: la vivienda habitual de los padres ya no resta gastos (antes salía un neto negativo en 2024 y 2025),
y la declaración de los padres recibe sola sus alquileres.
Desde la fase 5d, una declaración conjunta lleva la reducción de 3.400 € y, con los datos personales, el mínimo por edad y discapacidad de los dos: su resultado ya no es el de una individual. El valor catastral de un piso vacío se apunta a mano en sus datos.
