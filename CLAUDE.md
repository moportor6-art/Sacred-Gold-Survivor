# Sacred Gold Survivor — reglas del proyecto

- **Responder siempre en español.**
- Fangame sin ánimo de lucro: nada de anuncios, donaciones, Ko-fi ni ventas.
- Plan y estado: `docs/ROADMAP.md` (✅ hecho · ❌ pendiente). Trabajar versión por versión y en orden.
- Base técnica: la del repo hermano `moportor6-art/D2-Resurrected-Survivor` (HTML5 Canvas + JS sin
  dependencias, Electron, Capacitor, actualizador por manifiesto). Ver la skill `portar-desde-d2`.
- **Siempre sprites originales** de Sacred Gold, escalados con IA; nunca sustitutos ni generados.
- Saltos y teletransportes permitidos solo con los 5 filtros de seguridad del roadmap.
- Recursos por tandas: extraer y escalar solo lo que necesita la versión siguiente.
- Los archivos del juego original (`.pak`, etc.) **nunca** se suben al repo; solo los atlas generados.
  Ningún archivo de más de 100 MB.

## Skills del proyecto (`.claude/skills/`)

| Skill | Cuándo |
| --- | --- |
| `extraer-recursos` | Leer `.pak` y sacar sprites, tiles, audio, textos o cinemáticas |
| `upscaling-sprites` | Escalar con IA cualquier tanda de sprites |
| `portar-desde-d2` | Reutilizar código o sistemas del D2 |
| `publicar-version` | Cerrar cualquier versión (pruebas, roadmap, push, release y mensaje final) |
