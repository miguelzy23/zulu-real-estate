/* Pruebas de regresión del formulario de la página (index.html) en un iframe, con fetch simulado y el script de Google simulado. */
(function () {
  var lista = document.getElementById('resultados'), pasadas = 0, falladas = 0;
  var dormir = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function igual(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'distinto') + ': esperado ' + JSON.stringify(b) + ' y fue ' + JSON.stringify(a)); }
  function cierto(c, m) { if (!c) throw new Error(m || 'se esperaba verdadero'); }
  function registrar(nombre, error) {
    var li = document.createElement('li'); li.className = error ? 'mal' : 'ok';
    li.textContent = (error ? 'FALLA  ' : 'ok     ') + nombre + (error ? ' -> ' + error.message : ''); lista.appendChild(li);
    if (error) falladas++; else pasadas++;
  }

  /* Carga la página en un iframe nuevo y espera a que haya propiedades y ficha. */
  async function cargar(ruta, conservarOrigen) {
    if (!conservarOrigen) { try { sessionStorage.removeItem('zulu-origen'); } catch (e) {} }   // el origen vive en sessionStorage, que comparten los iframes de esta página
    try { localStorage.setItem('zulu-idioma', /^\/en/.test(ruta) ? 'en' : 'es'); sessionStorage.setItem('zulu-idioma-visto', '1'); } catch (e) {}
    var f = document.createElement('iframe'); document.body.appendChild(f);
    await new Promise(function (r) { f.onload = r; f.src = ruta; });
    var w = f.contentWindow, d = w.document;
    for (var i = 0; i < 80 && !(d.querySelector('.card[data-id]') && d.getElementById('form')); i++) await dormir(100);
    cierto(d.querySelector('.card[data-id]'), 'la página no cargó propiedades');
    return { f: f, w: w, d: d, $: function (id) { return d.getElementById(id); }, cerrar: function () { f.remove(); } };
  }
  /* Instala el servidor simulado en la ventana del iframe. modos: ok | 500 | rechazo | sinhuella | otrahuella | html | red | cuelga | pierde (guarda y la respuesta no llega) */
  async function servidor(p) {
    var codigo = await (await fetch('/apps-script-contactos.gs')).text();
    var sim = ZuluSim.montar(codigo), real = p.w.fetch.bind(p.w), est = { modo: 'ok', llamadas: [] };
    p.w.fetch = function (url, opt) {
      if (String(url).indexOf('script.google.com') < 0) return real(url, opt);
      var cuerpo = JSON.parse(opt.body); est.llamadas.push(cuerpo);
      var m = est.modo;
      if (m === '500') return Promise.resolve(new p.w.Response('x', { status: 500 }));
      if (m === 'html') return Promise.resolve(new p.w.Response('<html>login</html>', { status: 200 }));
      if (m === 'red') return Promise.reject(new TypeError('Failed to fetch'));
      if (m === 'rechazo') return Promise.resolve(new p.w.Response(JSON.stringify({ ok: false, error: 'guardado' }), { status: 200 }));
      if (m === 'sinhuella') return Promise.resolve(new p.w.Response(JSON.stringify({ ok: true }), { status: 200 }));          // script viejo
      if (m === 'otrahuella') return Promise.resolve(new p.w.Response(JSON.stringify({ ok: true, repetido: true, huella: 'hOTRA' }), { status: 200 }));
      if (m === 'cuelga') return new Promise(function (_, rej) { opt.signal.addEventListener('abort', function () { rej(new p.w.DOMException('Aborted', 'AbortError')); }); });
      var r = ZuluSim.post(sim.api, cuerpo);                                  // el script real, con hoja simulada
      if (m === 'demora') return new Promise(function (res) { est.liberar = function () { res(new p.w.Response(JSON.stringify(r), { status: 200 })); }; });   // se guarda, la respuesta llega cuando el test la libera
      if (m === 'pierde') return Promise.reject(new TypeError('Failed to fetch'));   // se guardó, pero el navegador no vio la respuesta
      return Promise.resolve(new p.w.Response(JSON.stringify(r), { status: 200 }));
    };
    est.filas = function () { return sim.filas.slice(1); };
    return est;
  }
  function llenar(p, contacto, notas) {
    var f = p.$('form'); f.nombre.value = 'Ana Prueba'; f.contacto.value = contacto; f.notas.value = notas;
    if (!p.$('acepto').checked) p.$('acepto').click();
  }
  var enviar = async function (p) { p.$('form').requestSubmit(); await dormir(250); };
  var estado = function (p) { return { exito: !p.$('ok').hidden, error: !p.$('formError').hidden, boton: p.$('submit').textContent, activo: !p.$('submit').disabled }; };

  /* Cada prueba termina limpia aunque falle: se quitan los iframes que quedaron y la marca de modo de prueba. */
  async function prueba(nombre, fn) {
    try { await fn(); registrar(nombre); } catch (e) { registrar(nombre, e); }
    document.querySelectorAll('iframe').forEach(function (f) { f.remove(); });
    try { sessionStorage.removeItem('zulu-prueba'); sessionStorage.removeItem('zulu-origen'); } catch (e2) {}
  }
  var COL = { propId: 8, envio: 11, huella: 13, reemplaza: 14 };

  (async function () {
    await prueba('aviso de idioma: no tapa la ficha abierta por enlace directo; aparece y responde al cerrarla', async function () {
      var slug = (await (await fetch('/data/properties.json')).json()).filter(function (x) { return x.estado === 'publicado'; })[0].slug;
      localStorage.removeItem('zulu-idioma'); sessionStorage.removeItem('zulu-idioma-visto');
      var f = document.createElement('iframe'); document.body.appendChild(f);
      await new Promise(function (r) { f.onload = r; f.src = '/' + slug; });
      var w = f.contentWindow, d = w.document;
      for (var i = 0; i < 80 && d.getElementById('ficha-backdrop').hidden; i++) await dormir(100);
      await dormir(1900);
      var caja = d.getElementById('idiomaAviso'), ver = function () { return w.getComputedStyle(caja).display !== 'none'; };
      cierto(!d.getElementById('ficha-backdrop').hidden, 'la ficha no se abrió');
      cierto(!ver(), 'el aviso se ve encima de la ficha');
      d.getElementById('ficha-close').click(); await dormir(500);
      cierto(ver() && !caja.inert, 'tras cerrar la ficha el aviso debe verse y responder');
      caja.querySelector('[data-i="es"]').click(); await dormir(100);
      cierto(!ver(), 'elegir Español cierra el aviso'); igual(w.localStorage.getItem('zulu-idioma'), 'es');
      f.remove();
    });

    await prueba('campo trampa: invisible, fuera del teclado y no se envía vacío; lleno viaja como "control"', async function () {
      var p = await cargar('/index.html'), s = await servidor(p), campo = p.$('form').zl_control;
      cierto(campo.tabIndex === -1 && campo.getBoundingClientRect().right < 0, 'el campo trampa se ve o recibe foco');
      llenar(p, 'a@example.com', 'hola'); await enviar(p);
      cierto(!('control' in s.llamadas[0]), 'un envío normal no debe llevar "control"'); igual(s.filas().length, 1);
      var q = await cargar('/index.html'), t = await servidor(q);
      q.$('form').zl_control.value = 'robot'; llenar(q, 'b@example.com', 'hola'); await enviar(q);
      igual(t.llamadas[0].control, 'robot'); igual(t.filas().length, 0); cierto(estado(q).exito);
    });

    await prueba('entrada directa a /<slug>: "Quiero saber más" cierra la ficha, deja el formulario y conserva la propiedad (es)', async function () {
      var p = await cargar('/lote-222-montesereno-el-retiro.html');
      for (var i = 0; i < 40 && !p.$('ficha-contacto'); i++) await dormir(100);
      cierto(!p.d.getElementById('ficha-backdrop').hidden, 'la ficha debía estar abierta al entrar directo');
      p.$('ficha-contacto').click(); await dormir(900);
      igual([p.w.location.pathname, p.w.location.hash, p.d.getElementById('ficha-backdrop').hidden], ['/', '#contacto', true], 'ruta/hash/ficha');
      igual(p.$('consultaNombre').textContent, 'Lote 222 — Montesereno, El Retiro'); igual(p.d.body.style.overflow, '');
      p.w.history.back(); await dormir(400); cierto(p.d.getElementById('ficha-backdrop').hidden, 'atrás no debe reabrir la ficha');
      p.cerrar();
    });
    await prueba('entrada directa a /en/<slug>: lo mismo en inglés', async function () {
      var p = await cargar('/en/lote-222-montesereno-el-retiro.html');
      for (var i = 0; i < 40 && !p.$('ficha-contacto'); i++) await dormir(100);
      p.$('ficha-contacto').click(); await dormir(900);
      igual([p.w.location.pathname, p.w.location.hash, p.d.getElementById('ficha-backdrop').hidden], ['/en', '#contacto', true]);
      cierto(/Lot 222/.test(p.$('consultaNombre').textContent), 'la propiedad debe conservarse'); igual(p.d.querySelector('#consulta .consulta-txt span').textContent, 'About:');
      p.cerrar();
    });
    await prueba('validación: sin nombre/contacto o sin consentimiento no se envía nada', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p);
      await enviar(p); igual(s.llamadas.length, 0);
      var f = p.$('form'); f.nombre.value = 'Ana'; f.contacto.value = 'a@example.com'; await enviar(p);
      igual([s.llamadas.length, p.$('aceptoError').hidden], [0, false]); p.cerrar();
    });
    await prueba('fallo del servidor (500), respuesta no JSON, rechazo y red caída: error accesible, datos conservados, se puede reintentar', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'mensaje');
      for (var m of ['500', 'html', 'rechazo', 'red']) {
        s.modo = m; await enviar(p); var e = estado(p);
        igual([e.exito, e.error, e.boton, e.activo, p.$('formError').getAttribute('role')], [false, true, 'Reintentar', true, 'alert'], m);
        igual([p.$('form').contacto.value, p.$('form').notas.value], ['a@example.com', 'mensaje'], 'datos conservados (' + m + ')');
      }
      p.cerrar();
    });
    await prueba('tiempo agotado: error, no éxito, se puede reintentar', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm');
      var st = p.w.setTimeout; p.w.setTimeout = function (fn, ms) { return st.call(p.w, fn, ms === 20000 ? 60 : ms, arguments[2]); };
      s.modo = 'cuelga'; await enviar(p); await dormir(300); p.w.setTimeout = st;
      var e = estado(p); igual([e.exito, e.error, e.activo], [false, true, true]); p.cerrar();
    });
    await prueba('CASO 3: {ok:true} sin huella (script viejo) NO se presenta como guardado', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm');
      s.modo = 'sinhuella'; await enviar(p); var e = estado(p);
      igual([e.exito, e.error, e.boton], [false, true, 'Reintentar']); p.cerrar();
    });
    await prueba('CASO 3b: respuesta con huella distinta a la enviada NO se presenta como guardado', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm');
      s.modo = 'otrahuella'; await enviar(p); var e = estado(p); igual([e.exito, e.error], [false, true]); p.cerrar();
    });
    await prueba('éxito: la huella coincide, se muestra el código y el payload trae id, huella, idioma', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm'); await enviar(p);
      var e = estado(p), c = s.llamadas[0];
      igual([e.exito, e.boton], [true, 'Enviado']); cierto(/Código de tu consulta: [A-Z0-9]{8}/.test(p.$('okRef').textContent), 'código visible');
      cierto(c.envio_id && /^h/.test(c.huella) && c.idioma === 'es', 'envio_id, huella e idioma'); igual(s.filas().length, 1); p.cerrar();
    });
    await prueba('ORIGEN: las etiquetas UTM del enlace viajan en el formulario como "fuente / medio / campaña", aunque se abra y cierre una ficha (que cambia la dirección)', async function () {
      var p = await cargar('/index.html?utm_source=instagram&utm_medium=bio&utm_campaign=navidad'); var s = await servidor(p);
      p.d.querySelector('.card[data-id]').click(); await dormir(500); p.$('ficha-close').click(); await dormir(300);
      llenar(p, 'a@example.com', 'm'); await enviar(p);
      igual(s.llamadas[0].origen, 'instagram / bio / navidad'); igual(s.filas()[0][15], 'instagram / bio / navidad', 'queda en la columna Origen'); p.cerrar();
    });
    await prueba('ORIGEN: sin etiquetas ni sitio de origen distinto, el envío no lleva origen y la columna queda vacía', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm'); await enviar(p);
      igual(s.llamadas[0].origen, undefined, 'no se manda'); igual(s.filas()[0][15], '', 'columna vacía'); p.cerrar();
    });
    await prueba('ORIGEN: se limpia lo raro y lo largo, y la primera etiqueta de la sesión se conserva', async function () {
      var p = await cargar('/index.html?utm_source=ins%3Cscript%3Ea%C3%B1o&utm_medium=%3D1%2B1&utm_campaign=' + new Array(80).join('z')); var s = await servidor(p); llenar(p, 'a@example.com', 'm'); await enviar(p);
      var o = s.llamadas[0].origen; cierto(!/[<>=+]/.test(o), 'sin símbolos raros: ' + o); cierto(o.indexOf('año') > 0, 'conserva letras con tilde y ñ: ' + o);
      cierto(o.split(' / ').every(function (x) { return x.length <= 40; }), 'cada parte recortada a 40: ' + o); p.cerrar();
      var p2 = await cargar('/index.html?utm_source=google&utm_medium=gbp', true); var s2 = await servidor(p2); llenar(p2, 'b@example.com', 'm'); await enviar(p2);
      igual(s2.llamadas[0].origen, o, 'otra carga en la misma sesión no pisa la primera etiqueta'); p2.cerrar();
    });
    await prueba('reintento IDÉNTICO tras respuesta perdida: mismo id, 1 sola fila', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'm');
      s.modo = 'pierde'; await enviar(p); igual(s.filas().length, 1, 'se guardó pero no se vio la respuesta');
      s.modo = 'ok'; await enviar(p);
      igual([estado(p).exito, s.filas().length, s.llamadas[0].envio_id === s.llamadas[1].envio_id, s.llamadas[0].huella === s.llamadas[1].huella, 'reemplaza' in s.llamadas[1]], [true, 1, true, true, false]); p.cerrar();
    });
    await prueba('CASO 1: cambiar SOLO de propiedad cambia la huella y el ID (y apunta a lo anterior)', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'a@example.com', 'mismo mensaje');
      p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(100);
      s.modo = '500'; await enviar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-002"] a.more[href="#contacto"]').click(); await dormir(100);
      s.modo = 'ok'; await enviar(p);
      var a = s.llamadas[0], b = s.llamadas[1];
      igual([a.propiedad_id, b.propiedad_id], ['ZUL-2026-001', 'ZUL-2026-002']);
      cierto(a.huella !== b.huella, 'la huella debía cambiar'); cierto(a.envio_id !== b.envio_id, 'el envio_id debía cambiar'); igual(b.reemplaza, a.envio_id);
      igual(s.filas().length, 1); igual(s.filas()[0][COL.propId], 'ZUL-2026-002'); p.cerrar();
    });
    await prueba('CASO 2: original guardado -> corrección que falla antes de guardar -> reintento de la corrección conserva "reemplaza"', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'ana@example.com', 'original');
      s.modo = 'pierde'; await enviar(p); var id1 = s.llamadas[0].envio_id; igual(s.filas().length, 1, 'el original quedó guardado');
      llenar(p, 'ana.correcta@example.com', 'mensaje corregido');
      s.modo = '500'; await enviar(p); var c1 = s.llamadas[1]; igual(c1.reemplaza, id1, 'la corrección apunta al original'); igual(s.filas().length, 1, 'la corrección aún no se guardó');
      s.modo = 'ok'; await enviar(p); var c2 = s.llamadas[2];
      igual([c2.envio_id, c2.huella, c2.reemplaza], [c1.envio_id, c1.huella, id1], 'el reintento de la corrección conserva id, huella y reemplaza');
      igual([estado(p).exito, s.filas().length], [true, 2]); var f = s.filas();
      igual([f[0][2], f[1][2], f[1][COL.reemplaza]], ['ana@example.com', 'ana.correcta@example.com', id1], 'ambas filas, la segunda marcada'); p.cerrar();
    });
    await prueba('varias correcciones acumulan los ids anteriores en "reemplaza"', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); llenar(p, 'uno@example.com', 'a');
      s.modo = '500'; await enviar(p); llenar(p, 'dos@example.com', 'b'); await enviar(p); llenar(p, 'tres@example.com', 'c'); await enviar(p);
      var ids = s.llamadas.map(function (c) { return c.envio_id; });
      igual(s.llamadas[2].reemplaza, ids[0] + ',' + ids[1]); p.cerrar();
    });

    /* ---- Analítica (Vercel Web Analytics): eventos simulados, sin datos personales ---- */
    function espiar(p) { var ev = []; p.w.va = function () { ev.push(Array.prototype.slice.call(arguments)); }; return ev; }
    var nombres = function (ev) { return ev.map(function (e) { return e[1].name; }); };
    function sinNavegar(p) { p.d.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) e.preventDefault(); }); }
    var PERMITIDAS = ['lang', 'property_id', 'location', 'operation', 'role', 'has_property', 'category', 'field', 'test'];

    await prueba('ANALÍTICA: un clic en "Quiero saber más" de una tarjeta genera UN solo evento property_contact_click (es)', async function () {
      var p = await cargar('/index.html'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(150);
      igual(ev.length, 1, 'un clic = un evento'); igual(ev[0], ['event', { name: 'property_contact_click', data: { lang: 'es', property_id: 'ZUL-2026-001', location: 'tarjeta', operation: 'venta' } }]); p.cerrar();
    });
    await prueba('ANALÍTICA: lo mismo en inglés (lang = en) y con una propiedad en alquiler', async function () {
      var p = await cargar('/en/index.html'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-006"] a.more[href="#contacto"]').click(); await dormir(150);
      igual(ev.length, 1); igual(ev[0][1].data, { lang: 'en', property_id: 'ZUL-2026-006', location: 'tarjeta', operation: 'alquiler' }); p.cerrar();
    });
    await prueba('ANALÍTICA: el botón de la ficha (dinámico, entrada directa) genera un solo evento con location ficha', async function () {
      var p = await cargar('/lote-222-montesereno-el-retiro.html'); var ev = espiar(p);
      for (var i = 0; i < 40 && !p.$('ficha-contacto'); i++) await dormir(100);
      p.$('ficha-contacto').click(); await dormir(500);
      igual(ev.length, 1); igual(ev[0][1].data, { lang: 'es', property_id: 'ZUL-2026-001', location: 'ficha', operation: 'venta' }); p.cerrar();
    });
    await prueba('ANALÍTICA: WhatsApp: un clic = un evento whatsapp_click con la ubicación (flotante, pie, favoritos)', async function () {
      var p = await cargar('/index.html'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.wa-group a.wa').click(); await dormir(80);
      p.d.querySelector('.foot-channels a.chan[href^="https://wa.me/"]').click(); await dormir(80);
      var fav = p.$('favBarWa'); fav.setAttribute('href', 'https://wa.me/573107311282?text=lista'); fav.click(); await dormir(80);
      igual(nombres(ev), ['whatsapp_click', 'whatsapp_click', 'whatsapp_click']);
      igual(ev.map(function (e) { return e[1].data.location; }), ['flotante', 'pie', 'favoritos']); igual(ev[0][1].data.lang, 'es'); p.cerrar();
    });
    await prueba('ANALÍTICA: enlaces que no son de WhatsApp ("Hablemos", "#") no generan evento de WhatsApp', async function () {
      var p = await cargar('/index.html'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.nav-cta').click(); p.d.querySelector('.foot-channels a.chan[href="#"]').click(); await dormir(100);
      igual(ev.length, 0); p.cerrar();
    });
    await prueba('ANALÍTICA: validación fallida genera solo contact_form_error (validation), nunca éxito', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); var ev = espiar(p);
      await enviar(p); var f = p.$('form'); f.nombre.value = 'Ana'; await enviar(p); f.contacto.value = 'a@example.com'; await enviar(p);
      igual(nombres(ev), ['contact_form_error', 'contact_form_error', 'contact_form_error']);
      igual(ev.map(function (e) { return e[1].data.field; }), ['name', 'contact', 'consent']); cierto(ev.every(function (e) { return e[1].data.category === 'validation'; }));
      igual(s.llamadas.length, 0); p.cerrar();
    });
    await prueba('ANALÍTICA: respuestas NO confirmadas dan un error con su categoría y jamás éxito; el éxito llega una sola vez', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); var ev = espiar(p); llenar(p, 'a@example.com', 'mensaje');
      var casos = [['500', 'http_error'], ['html', 'invalid_response'], ['rechazo', 'server_rejected'], ['red', 'network'], ['sinhuella', 'no_confirmation'], ['otrahuella', 'mismatch']];
      for (var i = 0; i < casos.length; i++) { s.modo = casos[i][0]; await enviar(p); }
      var st = p.w.setTimeout; p.w.setTimeout = function (fn, ms) { return st.call(p.w, fn, ms === 20000 ? 60 : ms, arguments[2]); };
      s.modo = 'cuelga'; await enviar(p); await dormir(300); p.w.setTimeout = st;
      igual(ev.map(function (e) { return e[1].data.category; }), casos.map(function (c) { return c[1]; }).concat(['timeout']));
      cierto(nombres(ev).every(function (n) { return n === 'contact_form_error'; }), 'ningún éxito antes de confirmar');
      s.modo = 'ok'; await enviar(p);
      igual(nombres(ev).filter(function (n) { return n === 'contact_form_success'; }).length, 1, 'un solo éxito'); igual(nombres(ev).length, 8); p.cerrar();
    });
    await prueba('ANALÍTICA: el éxito lleva solo contexto no sensible (rol, propiedad pública)', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(100);
      llenar(p, 'a@example.com', 'm'); await enviar(p);
      igual(ev[1], ['event', { name: 'contact_form_success', data: { lang: 'es', role: 'busco', property_id: 'ZUL-2026-001', has_property: true } }]); p.cerrar();
    });
    await prueba('ANALÍTICA: ningún dato personal, código, id de envío, huella ni URL en ningún evento', async function () {
      var p = await cargar('/lote-222-montesereno-el-retiro.html'); var s = await servidor(p); var ev = espiar(p); sinNavegar(p);
      for (var i = 0; i < 40 && !p.$('ficha-contacto'); i++) await dormir(100);
      p.$('ficha-contacto').click(); await dormir(300);
      var f = p.$('form'); f.nombre.value = 'Ana Secreta Pérez'; f.contacto.value = 'ana.secreta@example.com'; f.notas.value = 'mensaje privado 998877'; p.$('acepto').click();
      s.modo = '500'; await enviar(p); s.modo = 'ok'; await enviar(p); p.d.querySelector('.wa-group a.wa').click(); await dormir(100);
      var texto = JSON.stringify(ev), codigo = (p.$('okRef').textContent.match(/[A-Z0-9]{8}$/) || [''])[0];
      ['Ana', 'Secreta', 'example.com', '@', 'mensaje privado', '998877', '://', 'wa.me', 'zulurealstate', s.llamadas[0].envio_id, s.llamadas[0].huella].forEach(function (x) { cierto(texto.indexOf(x) < 0, 'el evento contiene "' + x + '"'); });
      cierto(codigo.length === 8 && texto.indexOf(codigo) < 0, 'el código de consulta no debe viajar');
      ev.forEach(function (e) { Object.keys(e[1].data).forEach(function (k) { cierto(PERMITIDAS.indexOf(k) >= 0, 'clave no permitida: ' + k); var t = typeof e[1].data[k]; cierto(t === 'string' || t === 'boolean' || t === 'number', 'tipo ' + t); }); });
      cierto(ev.length >= 4, 'se esperaban varios eventos'); p.cerrar();
    });
    await prueba('ANALÍTICA: con ?prueba=1 los eventos llevan test:true (y sin ese parámetro no), para separar pruebas de visitas reales', async function () {
      var p = await cargar('/index.html?prueba=1'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.wa-group a.wa').click(); await dormir(80); igual(ev[0][1].data.test, true); igual(p.w.location.href.indexOf('prueba=1') > 0, true); p.cerrar();
      try { sessionStorage.removeItem('zulu-prueba'); } catch (e) {}
      var q = await cargar('/index.html'); var ev2 = espiar(q); sinNavegar(q);
      q.d.querySelector('.wa-group a.wa').click(); await dormir(80); igual('test' in ev2[0][1].data, false); q.cerrar();
    });
    var salirPrueba = function () { try { sessionStorage.removeItem('zulu-prueba'); } catch (e) {} };
    await prueba('ANALÍTICA: la marca ?prueba=1 se guarda AL CARGAR: abrir una ficha (que quita el parámetro) antes del primer evento no la pierde', async function () {
      salirPrueba(); var p = await cargar('/index.html?prueba=1'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-001"] .card-open').click(); await dormir(900);
      igual(p.w.location.search, '', 'abrir la ficha cambió la dirección y quitó el parámetro');
      p.d.querySelector('.wa-group a.wa').click(); await dormir(80);
      igual([ev.length, ev[0][1].data.test], [1, true]); p.cerrar(); salirPrueba();
    });
    await prueba('ANALÍTICA: ?prueba=0 sale del modo de prueba; sin marca no hay test; la marca no pasa a otra pestaña de visitas reales', async function () {
      salirPrueba(); var p = await cargar('/index.html?prueba=1'); p.cerrar();
      var q = await cargar('/index.html?prueba=0'); var ev = espiar(q); sinNavegar(q);
      q.d.querySelector('.wa-group a.wa').click(); await dormir(80); igual('test' in ev[0][1].data, false, '?prueba=0 desactiva'); q.cerrar(); salirPrueba();
    });
    await prueba('ANALÍTICA: el éxito usa la copia del envío confirmado aunque durante la espera cambien el rol o la propiedad', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(100);
      llenar(p, 'a@example.com', 'm'); s.modo = 'demora'; p.$('form').requestSubmit(); await dormir(200);
      igual(estado(p).exito, false, 'aún sin respuesta');
      p.d.querySelector('input[name="rol"][value="tengo"]').click(); p.$('consultaQuitar').click(); await dormir(100);
      s.liberar(); await dormir(300);
      igual(estado(p).exito, true); var exitos = ev.filter(function (e) { return e[1].name === 'contact_form_success'; });
      igual(exitos.length, 1); igual(exitos[0][1].data, { lang: 'es', role: 'busco', property_id: 'ZUL-2026-001', has_property: true }, 'atribuido al envío confirmado, no al formulario actual'); p.cerrar();
    });
    await prueba('ANALÍTICA: respuesta demorada y el visitante cambia de propiedad: se atribuye la propiedad del envío', async function () {
      var p = await cargar('/index.html'); var s = await servidor(p); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(100);
      llenar(p, 'a@example.com', 'm'); s.modo = 'demora'; p.$('form').requestSubmit(); await dormir(200);
      p.d.querySelector('.card[data-id="ZUL-2026-002"] a.more[href="#contacto"]').click(); await dormir(100);
      s.liberar(); await dormir(300);
      igual(ev.filter(function (e) { return e[1].name === 'contact_form_success'; })[0][1].data.property_id, 'ZUL-2026-001'); igual(s.llamadas[0].propiedad_id, 'ZUL-2026-001'); p.cerrar();
    });
    /* ---- Etiqueta visible del modo de prueba ---- */
    await prueba('ETIQUETA: con ?prueba=1 aparece "Modo de prueba" + "Salir" (es) y "Test mode" + "Exit" (en); sin la marca no aparece', async function () {
      var p = await cargar('/index.html?prueba=1'); var e = p.$('modoPrueba'); cierto(e, 'debía aparecer');
      igual([e.querySelector('span').textContent, e.querySelector('button').textContent], ['Modo de prueba', 'Salir']); p.cerrar();
      var q = await cargar('/en/index.html'); igual(q.$('modoPrueba') && q.$('modoPrueba').querySelector('span').textContent, 'Test mode', 'la marca sigue activa en la pestaña');
      igual(q.$('modoPrueba').querySelector('button').textContent, 'Exit'); q.cerrar();
      salirPrueba(); var r = await cargar('/index.html'); igual(r.$('modoPrueba'), null, 'un visitante normal no la ve'); r.cerrar();
    });
    await prueba('ETIQUETA: es accesible (role status, botón con nombre, objetivo táctil >= 44 px) y sigue al abrir una ficha', async function () {
      salirPrueba(); var p = await cargar('/index.html?prueba=1'); var e = p.$('modoPrueba'), b = e.querySelector('button');
      igual([e.getAttribute('role'), b.getAttribute('aria-label')], ['status', 'Salir del modo de prueba']);
      cierto(b.getBoundingClientRect().height >= 44, 'el botón debe medir al menos 44 px');
      p.d.querySelector('.card[data-id="ZUL-2026-001"] .card-open').click(); await dormir(800); cierto(p.d.getElementById('modoPrueba'), 'sigue visible con la ficha abierta'); p.cerrar();
    });
    await prueba('ETIQUETA: "Salir" la quita y apaga la marca (sin recargar); el siguiente evento ya no lleva test; salir no genera eventos', async function () {
      salirPrueba(); var p = await cargar('/index.html?prueba=1'); var ev = espiar(p); sinNavegar(p);
      p.d.querySelector('.wa-group a.wa').click(); await dormir(80); igual(ev[0][1].data.test, true);
      p.$('modoPrueba').querySelector('button').click(); await dormir(80);
      igual([p.$('modoPrueba'), ev.length], [null, 1], 'se quitó y no hubo evento nuevo');
      p.d.querySelector('.wa-group a.wa').click(); await dormir(80); igual('test' in ev[1][1].data, false, 'ya no es prueba'); p.cerrar();
    });
    await prueba('ETIQUETA: ?prueba=0 la quita; el formulario funciona con la etiqueta visible', async function () {
      salirPrueba(); var p = await cargar('/index.html?prueba=1'); p.cerrar();
      var q = await cargar('/index.html?prueba=0'); igual(q.$('modoPrueba'), null); q.cerrar();
      var r = await cargar('/index.html?prueba=1'); var s = await servidor(r); llenar(r, 'a@example.com', 'm'); await enviar(r);
      igual([estado(r).exito, s.filas().length, !!r.$('modoPrueba')], [true, 1, true]); r.cerrar();
    });
    await prueba('SIN ANALÍTICA (ausente o bloqueada): formulario, WhatsApp y botones de propiedad siguen funcionando', async function () {
      var variantes = [['ausente', function (w) { w.va = undefined; }], ['lanza error', function (w) { w.va = function () { throw new Error('bloqueado'); }; }], ['no es función', function (w) { w.va = 'x'; }]];
      for (var i = 0; i < variantes.length; i++) {
        var p = await cargar('/index.html'); variantes[i][1](p.w); var s = await servidor(p); sinNavegar(p);
        var errores = []; p.w.addEventListener('error', function (e) { errores.push(e.message); });
        p.d.querySelector('.wa-group a.wa').click(); await dormir(50);
        p.d.querySelector('.card[data-id="ZUL-2026-001"] a.more[href="#contacto"]').click(); await dormir(100);
        igual(p.$('consultaNombre').textContent, 'Lote 222 — Montesereno, El Retiro', 'la propiedad sigue seleccionándose (' + variantes[i][0] + ')');
        await enviar(p); llenar(p, 'a@example.com', 'm'); await enviar(p);
        igual([estado(p).exito, s.filas().length, errores.length], [true, 1, 0], variantes[i][0]); p.cerrar();
      }
    });

    /* ---- Zoom de la galería de fotos ----
       TODO LO DE ESTE BLOQUE ES SIMULADO: eventos de puntero sintéticos, descargas HD controladas a mano, tamaño de pantalla y
       densidad de píxeles (DPR) impuestos al iframe, en un navegador de escritorio. NO demuestra que el pellizco ni el doble toque
       funcionen en Safari/iPhone: eso solo se comprueba en un móvil real (ver README). */
    async function galeria(ruta, o) {
      o = o || {};
      var p = await cargar(ruta);
      p.f.style.width = o.ancho || '420px'; p.f.style.height = '800px'; await dormir(300);
      Object.defineProperty(p.w, 'devicePixelRatio', { configurable: true, get: function () { return o.dpr || 3; } });
      if (o.reducir) { var mm = p.w.matchMedia.bind(p.w); p.w.matchMedia = function (q) { return /prefers-reduced-motion/.test(q) ? { matches: true, media: q, addEventListener: function () {}, removeEventListener: function () {} } : mm(q); }; }
      p.falsas = [];   // Image() falsas: la descarga HD "termina" cuando el test llama a falsa.onload()
      p.w.Image = function () { var f = { onload: null, onerror: null, naturalWidth: 3200, naturalHeight: 2400, _src: '' }; Object.defineProperty(f, 'src', { get: function () { return this._src; }, set: function (v) { this._src = v; } }); p.falsas.push(f); return f; };
      for (var i = 0; i < 80 && !p.d.querySelector('.tag-fotos'); i++) await dormir(100);
      cierto(p.d.querySelector('.tag-fotos'), 'la ficha no abrió');
      return p;
    }
    var abrirFotos = async function (p) { p.d.querySelector('.tag-fotos').click(); await dormir(300); };
    var fotoEl = function (p) { return p.$('lightbox-img'); };
    var srcFoto = function (p) { return fotoEl(p).getAttribute('src'); };
    var escala = function (p) { var m = fotoEl(p).style.transform.match(/scale\(([\d.]+)/); return m ? +m[1] : 1; };
    var masZoom = function (p, n) { for (var i = 0; i < (n || 1); i++) p.$('lightbox-mas').click(); };
    var tecla = function (p, k, extra) { p.w.dispatchEvent(new p.w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, extra || {}))); };

    await prueba('HD (simulado): una descarga que termina tras cerrar y reabrir la galería no reemplaza ninguna foto, y se invalida al cerrar', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro'); await abrirFotos(p);
      p.$('lightbox-next').click(); await dormir(100); masZoom(p, 2); await dormir(300);
      igual(p.falsas.length, 1, 'se pidió una descarga HD'); cierto(/hd\/dron-02/.test(p.falsas[0]._src), 'es la HD de la foto 2');
      var tarde = p.falsas[0].onload; p.$('lightbox-close').click(); await dormir(100);
      igual(p.falsas[0].onload, null, 'al cerrar se invalida la descarga pendiente');
      await abrirFotos(p); masZoom(p, 2); await dormir(300);
      tarde(); await dormir(150);   // la descarga vieja termina recién ahora
      cierto(/assets\/lote-222\/dron-01\.jpg$/.test(srcFoto(p)), 'la foto 1 conserva su archivo: ' + srcFoto(p));
      p.$('lightbox-next').click(); await dormir(300); masZoom(p, 2); await dormir(300);
      cierto(/hd\/dron-02\.jpg$/.test(srcFoto(p)), 'la foto 2 sí usa su HD ya descargada: ' + srcFoto(p)); p.cerrar();
    });
    await prueba('HD (simulado): una descarga de OTRA propiedad que termina tarde no reemplaza la foto de la galería abierta', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro'); await abrirFotos(p);
      p.$('lightbox-next').click(); await dormir(100); masZoom(p, 2); await dormir(300);
      var tardeA = p.falsas[0].onload;
      p.$('lightbox-close').click(); await dormir(100); p.$('ficha-close').click(); await dormir(300);
      var tarjeta = p.d.querySelector('.card[data-id="ZUL-2026-006"]'); cierto(tarjeta, 'no está la tarjeta de Barú'); tarjeta.click(); await dormir(600);
      await abrirFotos(p); masZoom(p, 2); await dormir(300);
      igual(p.falsas.length, 2, 'la galería de Barú pide su propia HD'); cierto(/hd\/vb-01/.test(p.falsas[1]._src), 'HD de la foto 1 de Barú');
      tardeA(); await dormir(150);
      cierto(/baru\/vb-01\.jpg$/.test(srcFoto(p)), 'sigue la foto de Barú: ' + srcFoto(p));
      p.falsas[1].onload(); await dormir(200);
      cierto(/baru\/hd\/vb-01\.jpg$/.test(srcFoto(p)), 'la HD propia sí se aplica: ' + srcFoto(p)); p.cerrar();
    });
    await prueba('galería (simulado): navegar rápido entre fotos y cerrar/reabrir deja foto y contador correctos, sin zoom heredado', async function () {
      var p = await galeria('/villa-marina-de-baru-cartagena'); await abrirFotos(p);
      var fotos = JSON.parse(p.d.querySelector('.ficha-media').dataset.fotos), idx = 0, total = fotos.length;
      for (var i = 0; i < 12; i++) { var atras = i % 3 === 0; p.$(atras ? 'lightbox-prev' : 'lightbox-next').click(); idx = (idx + (atras ? -1 : 1) + total) % total; if (i % 2) masZoom(p, 1); }
      p.$('lightbox-next').click(); idx = (idx + 1) % total; await dormir(250);
      igual(p.$('lightbox-counter').textContent, (idx + 1) + ' / ' + total, 'contador');
      cierto(srcFoto(p).indexOf(fotos[idx]) >= 0, 'la foto mostrada es la ' + (idx + 1) + ': ' + srcFoto(p)); igual(escala(p), 1, 'el zoom no se hereda al cambiar de foto');
      masZoom(p, 2); p.$('lightbox-close').click(); await dormir(150); await abrirFotos(p);
      igual([p.$('lightbox-counter').textContent, escala(p)], ['1 / ' + total, 1], 'al reabrir empieza en la foto 1 y sin zoom'); p.cerrar();
    });
    await prueba('límites (simulado): el zoom máximo sigue al tamaño real mostrado y a la densidad de píxeles; sin resolución de sobra no hay zoom', async function () {
      var casos = [['390px', 3], ['390px', 2], ['1100px', 1], ['1100px', 2]];
      for (var c = 0; c < casos.length; c++) {
        var p = await galeria('/lote-222-montesereno-el-retiro', { ancho: casos[c][0], dpr: casos[c][1] }); await abrirFotos(p);
        var im = fotoEl(p), fisicos = im.offsetWidth * casos[c][1], m = im.naturalWidth / fisicos * 1.15, esperado = m < 1.25 ? 1 : Math.min(4, m);
        masZoom(p, 14); await dormir(300);
        cierto(Math.abs(escala(p) - esperado) < 0.03, casos[c][0] + ' @' + casos[c][1] + 'x: esperado ' + esperado.toFixed(2) + ' y fue ' + escala(p));
        cierto(escala(p) >= 1, 'nunca por debajo de 1');
        igual(p.$('lightbox-mas').getAttribute('aria-disabled'), 'true', 'el botón + queda marcado en su límite (' + casos[c][0] + ' @' + casos[c][1] + 'x)'); p.cerrar();
      }
    });
    await prueba('HD (simulado): el reemplazo conserva tamaño, escala y posición (sin saltos) y sube el límite de zoom sin cambiar el actual', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro'); await abrirFotos(p);
      var st = p.d.createElement('style'); st.textContent = '.lightbox img{transition:none!important}'; p.d.head.appendChild(st);   // medir estados finales: con la pestaña sin pintar la animación quedaría a medias
      p.$('lightbox-next').click(); await dormir(300); masZoom(p, 1); await dormir(300);
      var im = fotoEl(p), maxAntes = (function () { masZoom(p, 10); return escala(p); })();
      p.$('lightbox-menos').click(); await dormir(300); cierto(escala(p) > 1.15, 'sigue ampliada para que se pida la HD');
      var s1 = escala(p), t1 = im.style.transform, r1 = im.getBoundingClientRect(), w1 = im.offsetWidth, h1 = im.offsetHeight;
      p.falsas[0].onload(); await dormir(300);
      cierto(/hd\/dron-02\.jpg$/.test(srcFoto(p)), 'se aplicó la HD: ' + srcFoto(p));
      igual([im.style.transform, im.offsetWidth, im.offsetHeight, escala(p)], [t1, w1, h1, s1], 'transform, tamaño y escala iguales tras el reemplazo');
      var r2 = im.getBoundingClientRect(); cierto(Math.abs(r2.left - r1.left) < .5 && Math.abs(r2.top - r1.top) < .5 && Math.abs(r2.width - r1.width) < .5, 'misma posición en pantalla');
      masZoom(p, 10); cierto(escala(p) > maxAntes + 0.2, 'con la HD el límite de zoom sube (' + maxAntes.toFixed(2) + ' -> ' + escala(p).toFixed(2) + ')'); p.cerrar();
    });
    await prueba('teclado y foco (simulado): foco inicial en Cerrar, Tab da la vuelta, + − 0 y flechas, Escape cierra y devuelve el foco', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro'); var abre = p.d.querySelector('.tag-fotos'); abre.focus(); await abrirFotos(p);
      igual(p.d.activeElement.id, 'lightbox-close', 'foco inicial');
      p.$('lightbox-mas').focus(); tecla(p, 'Tab'); igual(p.d.activeElement.id, 'lightbox-close', 'Tab desde el último vuelve al primero');
      tecla(p, 'Tab', { shiftKey: true }); igual(p.d.activeElement.id, 'lightbox-mas', 'Shift+Tab desde el primero va al último');
      tecla(p, '+'); await dormir(300); cierto(escala(p) > 1, '+ acerca');
      var n = p.$('lightbox-counter').textContent; tecla(p, 'ArrowRight'); await dormir(300);
      igual(p.$('lightbox-counter').textContent, n, 'con zoom las flechas mueven la foto, no la cambian');
      tecla(p, '-'); tecla(p, '-'); await dormir(300); igual(escala(p), 1, '− vuelve a 1');
      tecla(p, '+'); tecla(p, '0'); await dormir(300); igual(escala(p), 1, '0 reinicia');
      tecla(p, 'ArrowRight'); await dormir(200); igual(p.$('lightbox-counter').textContent.charAt(0), '2', 'sin zoom la flecha cambia de foto');
      tecla(p, 'Escape'); await dormir(200); cierto(p.$('lightbox').hidden, 'Escape cierra'); igual(p.d.activeElement === abre, true, 'el foco vuelve al botón que abrió la galería'); p.cerrar();
    });
    await prueba('accesibilidad (simulado): alt descriptivo, anuncio único tras un pellizco y límites anunciados', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro'); await abrirFotos(p); await dormir(400);
      var alt = fotoEl(p).alt; cierto(/Lote 222/.test(alt) && /foto 1 de 4/.test(alt), 'alt descriptivo: ' + alt);
      igual(p.$('lightbox-estado').getAttribute('aria-live'), 'polite', 'región educada');
      var cambios = 0, mo = new p.w.MutationObserver(function () { cambios++; }); mo.observe(p.$('lightbox-estado'), { childList: true, characterData: true, subtree: true });
      var cx = p.w.innerWidth / 2, cy = p.w.innerHeight / 2, pe = function (t, id, x, y) { fotoEl(p).dispatchEvent(new p.w.PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); };
      pe('pointerdown', 1, cx - 30, cy); pe('pointerdown', 2, cx + 30, cy);
      for (var i = 1; i <= 14; i++) { pe('pointermove', 1, cx - 30 - i * 2, cy); pe('pointermove', 2, cx + 30 + i * 2, cy); }
      pe('pointerup', 1, cx - 58, cy); pe('pointerup', 2, cx + 58, cy); igual(cambios, 0, 'durante el pellizco no se anuncia nada');
      await dormir(1000); igual(cambios, 1, 'un solo anuncio al terminar'); cierto(/^Zoom [\d,]+×$/.test(p.$('lightbox-estado').textContent), 'texto: ' + p.$('lightbox-estado').textContent);
      masZoom(p, 12); await dormir(300); cierto(/^Zoom [\d,]+×\. Zoom máximo$/.test(p.$('lightbox-estado').textContent), 'anuncia nivel y límite: ' + p.$('lightbox-estado').textContent);
      p.$('lightbox-next').click(); await dormir(500); cierto(/foto 2 de 4/.test(p.$('lightbox-estado').textContent), 'anuncia la foto actual: ' + p.$('lightbox-estado').textContent); p.cerrar();
    });
    await prueba('movimiento reducido (simulado): sin transición del zoom y sin desvanecimiento de la pista', async function () {
      var p = await galeria('/lote-222-montesereno-el-retiro', { reducir: true }); await abrirFotos(p); masZoom(p, 1); await dormir(100);
      igual(fotoEl(p).style.transition, 'none', 'el zoom no se anima con movimiento reducido');
      var regla = false; [].forEach.call(p.d.styleSheets, function (h) { try { [].forEach.call(h.cssRules, function (r) { if (r.conditionText && /prefers-reduced-motion/.test(r.conditionText) && /\.lightbox-hint/.test(r.cssText) && /transition:\s*none/.test(r.cssText)) regla = true; }); } catch (e) {} });
      cierto(regla, 'la pista no se desvanece con movimiento reducido (regla CSS)'); p.cerrar();
    });

    /* ---- Barra superior en celular: se desvanece, ya no cae deslizándose sobre el texto ---- */
    function irA(p, y) { p.d.documentElement.style.scrollBehavior = 'auto'; p.w.scrollTo(0, y); }   // instantáneo (la página usa desplazamiento suave)
    /* Estas pruebas dependen de que la página se esté pintando (requestAnimationFrame): si la pestaña está oculta, fallan con un aviso claro. */
    async function pintando(p) { var vivo = await new Promise(function (r) { var t = setTimeout(function () { r(false); }, 800); p.w.requestAnimationFrame(function () { clearTimeout(t); r(true); }); }); if (!vivo) throw new Error('la pestaña no se está pintando (déjala visible y repite)'); }
    async function bajarSubir(p, ancho, alto) {
      var st = p.d.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; p.d.head.appendChild(st);   // estados finales, sin depender del tiempo
      p.f.style.width = ancho; p.f.style.height = alto; await dormir(400); await pintando(p);
      irA(p, 300); await dormir(250); irA(p, 1000); await dormir(500);
      var nav = p.$('nav'), cs = p.w.getComputedStyle(nav), oculta = { clase: nav.classList.contains('is-hidden'), opacidad: cs.opacity, visibilidad: cs.visibility, transform: cs.transform };
      irA(p, 900); await dormir(500);
      var cs2 = p.w.getComputedStyle(nav), vuelve = { clase: nav.classList.contains('is-hidden'), opacidad: cs2.opacity, visibilidad: cs2.visibility, transform: cs2.transform, fondo: cs2.backgroundColor };
      return { oculta: oculta, vuelve: vuelve };
    }
    await prueba('BARRA (celular, 420 px): al bajar se desvanece sin deslizarse; al subir reaparece sin deslizarse y con fondo opaco', async function () {
      var p = await cargar('/index.html'); var r = await bajarSubir(p, '420px', '700px');
      igual([r.oculta.clase, r.oculta.opacidad, r.oculta.visibilidad, r.oculta.transform], [true, '0', 'hidden', 'none'], 'oculta: sin desplazamiento');
      igual([r.vuelve.clase, r.vuelve.opacidad, r.vuelve.visibilidad, r.vuelve.transform], [false, '1', 'visible', 'none'], 'visible otra vez, sin desplazamiento');
      var alfa = parseFloat((r.vuelve.fondo.match(/rgba?\([^)]*?,\s*([\d.]+)\)$/) || [0, 1])[1]); cierto(alfa >= 0.9, 'fondo opaco (alfa ' + alfa + ')'); p.cerrar();
    });
    await prueba('BARRA (computador, 1200 px): sin cambios, sigue deslizándose hacia arriba al esconderse', async function () {
      var p = await cargar('/index.html'); var r = await bajarSubir(p, '1200px', '700px');
      igual([r.oculta.clase, r.oculta.opacidad, r.oculta.visibilidad], [true, '1', 'visible']); cierto(r.oculta.transform !== 'none', 'en computador se desliza');
      igual(r.vuelve.clase, false, 'al subir vuelve a mostrarse'); p.cerrar();
    });
    await prueba('BARRA: no se esconde mientras el foco (teclado) está dentro de ella', async function () {
      var p = await cargar('/index.html'); p.f.style.width = '420px'; p.f.style.height = '700px'; await dormir(300); await pintando(p);
      p.$('navToggle').focus(); irA(p, 300); await dormir(200); irA(p, 2400); await dormir(600);
      igual(p.$('nav').classList.contains('is-hidden'), false, 'con el foco en la barra no debe esconderse'); p.cerrar();
    });

    document.getElementById('resumen').innerHTML = '<b>' + pasadas + ' pasaron, ' + falladas + ' fallaron</b>';
    document.title = (falladas ? 'FALLAN ' + falladas : 'TODAS PASAN ' + pasadas) + ' · pruebas del formulario';
  })();
})();
