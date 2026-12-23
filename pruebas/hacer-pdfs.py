"""Rehace en PDF las nóminas de un año a partir de las líneas que guardó Mi Renta, más una protegida y un
certificado de prueba. Uso: python3 hacer-pdfs.py copia-renta.txt 2026 carpeta  (datos personales: nunca al repo)"""
import json, sys, os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
b = json.load(open(sys.argv[1])); Y = sys.argv[2]; DIR = sys.argv[3]; os.makedirs(DIR, exist_ok=True)
d = b["users"][0]["data"]; e = d["drafts"].get(Y) or d["saved"][Y]
for i, r in enumerate(e["data"]["rows"]):
    c = canvas.Canvas(os.path.join(DIR, r["file"]), pagesize=A4); y = 800
    for line in r["lines"]:
        for x, w, t in line: c.setFont("Helvetica", 7); c.drawString(max(5, x), y, t)
        y -= 12
        if y < 30: c.showPage(); y = 800
    c.save()
    if i == 0:  # una copia protegida con contraseña
        from pypdf import PdfReader, PdfWriter
        w = PdfWriter(); [w.add_page(p) for p in PdfReader(os.path.join(DIR, r["file"])).pages]; w.encrypt("12345678Z")
        w.write(os.path.join(DIR, "protegida.pdf"))
# Certificado de retenciones de prueba (empresa ficticia)
c = canvas.Canvas(os.path.join(DIR, "certificado 2025.pdf"), pagesize=A4); y = 800
for t in ["CERTIFICADO DE RETENCIONES E INGRESOS A CUENTA DEL IRPF", "Ejercicio 2025", "Razón social: EMPRESA DE PRUEBA, SL",
          "Rendimientos del trabajo. Dinerarias     17.771,43     814,97",
          "Importe de los gastos deducibles (art. 19.2)     1.151,42", "Atrasos de ejercicios anteriores     0,00"]:
    c.setFont("Helvetica", 9); c.drawString(40, y, t); y -= 16
c.save()
print("hecho:", DIR)
