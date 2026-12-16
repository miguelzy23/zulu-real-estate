# Enlaces con etiqueta (UTM) — de dónde llega cada contacto

Una etiqueta UTM es un texto que se agrega al final de un enlace (`?utm_source=...`) para saber **de dónde vino la persona**.
La página la lee al cargar y, solo si la persona nos escribe por el formulario, la guarda en la columna **Origen** de la hoja
Contactos (y la muestra en el correo de aviso como "Llegó desde: ..."). Vercel Analytics también las lee para sus informes.

Si no hay etiqueta, la columna guarda el sitio del que llegó (por ejemplo `sitio: google.com`) o queda vacía si entró directo.

## Reglas para que los datos queden limpios
- Siempre en minúsculas, sin espacios ni tildes (`navidad-2026`, no `Navidad 2026`).
- Usar SIEMPRE los mismos nombres: `instagram`, no a veces `ig` y a veces `Instagram`.
- Tres partes: `utm_source` (la red o el sitio), `utm_medium` (el lugar o el tipo de enlace) y `utm_campaign` (el nombre del lote, del video o de la campaña).
- No poner datos personales ni nombres de clientes en la etiqueta.
- El enlace se puede apuntar a la portada o a una propiedad concreta (`/lote-222-montesereno-el-retiro?utm_...`).

## Enlaces listos (portada)
| Dónde se pone | Enlace |
|---|---|
| Perfil de Google (Google Business Profile) | `https://www.zulurealstate.com/?utm_source=google&utm_medium=perfil&utm_campaign=ficha` |
| Instagram, biografía | `https://www.zulurealstate.com/?utm_source=instagram&utm_medium=bio&utm_campaign=perfil` |
| Instagram, una historia o publicación | `https://www.zulurealstate.com/lote-222-montesereno-el-retiro?utm_source=instagram&utm_medium=historia&utm_campaign=lote-222` |
| YouTube, descripción de un video | `https://www.zulurealstate.com/finca-el-rincon-santa-fe-de-antioquia?utm_source=youtube&utm_medium=descripcion&utm_campaign=finca-el-rincon` |
| TikTok, biografía | `https://www.zulurealstate.com/?utm_source=tiktok&utm_medium=bio&utm_campaign=perfil` |
| WhatsApp Business (perfil o catálogo) | `https://www.zulurealstate.com/?utm_source=whatsapp&utm_medium=perfil&utm_campaign=catalogo` |
| Portal inmobiliario (Fincaraíz, Metrocuadrado...) | `https://www.zulurealstate.com/lote-222-montesereno-el-retiro?utm_source=fincaraiz&utm_medium=portal&utm_campaign=lote-222` |
| Firma del correo | `https://www.zulurealstate.com/?utm_source=correo&utm_medium=firma&utm_campaign=general` |
| Código QR en un letrero | `https://www.zulurealstate.com/lote-222-montesereno-el-retiro?utm_source=qr&utm_medium=letrero&utm_campaign=lote-222` |

## Cómo se leen los resultados
En la hoja Contactos, la columna **Origen** dice, por ejemplo, `instagram / historia / lote-222`: vino de una historia de Instagram sobre el Lote 222.
Para contar cuántos contactos trajo cada canal, usar un filtro o una tabla dinámica sobre esa columna.

## Privacidad
La etiqueta solo se guarda en la pestaña del navegador (sessionStorage) mientras está abierta y viaja únicamente si la persona envía el
formulario. Está declarado en la política de privacidad (secciones 2 y 8, versión 2026-12-16).
