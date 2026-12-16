# Ejecutor reconciliado (copia para 2.5.35)

Copia de `../../ejecutor/` con el canon único de
`../RECONCILIACION.md` (ids renombrados a los del motor; comandos,
parsers, UAC, timeouts y registro sin tocar). Diagnósticos de solo
lectura y reparaciones de lista blanca, `execFile` sin shell.
En escritorio va a `checklist-desktop/tecnico-ia/ejecutor/` y lo
expone `../desktop/tecnico-ia-desktop.js` por IPC.

Tests: `node tests/ejecutor.test.js` → **46 pass, 0 fail**.
Sin probar en Windows real (ver `../PLAN-APLICACION.md`, riesgos).
