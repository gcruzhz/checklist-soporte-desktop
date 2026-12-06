# Parche escritorio 2.5.29: módulos activables por el admin (misma web
# del repo cloud; main.js/preload.js/detect.js NO cambian).
# - package.json 2.5.28 -> 2.5.29 (ya aplicado antes de los tests node,
# que lo verifican en 277A/278A/279A).
# - docs/CHANGELOG.md: entrada 2.5.29 (el veredicto del humo y los
# artefactos se agregan después de correr el humo y los builds).
# Uso: python3 patch_20279_desktop.py (corre desde scripts/)
import os

BASE = '/home/hatch/workspace/android/checklist-desktop'
CL = os.path.join(BASE, 'docs/CHANGELOG.md')
cl = open(CL, encoding='utf-8').read()

assert '## 2.5.29 — 2026-12-05' not in cl, 'la entrada 2.5.29 ya existe'
assert 'Cambios de la app de escritorio (Electron) por versión, 2.3.0 → 2.5.28.' in cl
cl = cl.replace('Cambios de la app de escritorio (Electron) por versión, 2.3.0 → 2.5.28.',
                'Cambios de la app de escritorio (Electron) por versión, 2.3.0 → 2.5.29.', 1)
assert '\n## 2.5.28 — 2026-12-05\n' in cl, 'no se encontró el encabezado 2.5.28'
entry = """## 2.5.29 — 2026-12-05

- **Módulos activables por el admin (misma web del repo cloud):** en Usuarios hay un panel nuevo «🧩 Módulos» con un interruptor por cada una de las 9 secciones de Inicio — Por preparar, Recibir renta, Entrega Renta, Mantenimientos Preventivos, Responsiva, Acuse Sistemas, Carta Responsiva, Solucionar problemas y Ver pantalla remota (noveno módulo) —. Al apagar un módulo, su botón desaparece de Inicio para los usuarios normales y la guarda de ruta los devuelve a Inicio con aviso; el admin lo sigue viendo atenuado y marcado «Deshabilitado». La config vive en `config/modulos` con suscripción en vivo y caché en localStorage; reglas publicadas. Tests node `tests/test20279.js` en cloud: **1336 OK / 0 FAIL**. Humo `scripts/smoke-279-modulos.js`: **PENDIENTE**. Versión 2.5.29. La web es la misma del repo cloud (bundle de Firebase md5 `bc4d5e99ba4b244750b950787086de8e`, con las funciones nuevas getModulos/setModulo/subscribeModulos; `www/index.html` md5 `0414be902bcf022a2e11a1563ccaf9df`).

"""
cl = cl.replace('\n## 2.5.28 — 2026-12-05\n', '\n' + entry + '## 2.5.28 — 2026-12-05\n', 1)
open(CL, 'w', encoding='utf-8').write(cl)
print('docs/CHANGELOG.md: entrada 2.5.29 agregada')
