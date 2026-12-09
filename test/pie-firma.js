// test/pie-firma.js
//
// Prueba en seco del pie de firma de los mensajes de WhatsApp. Carga el
// archivo real Codigo.gs con stubs de PropertiesService/UrlFetchApp, llama a
// enviarAlertaWhatsApp() y revisa el payload que se habria enviado a
// Green-API. No sale ninguna peticion de red.
//
// Uso: node test/pie-firma.js

var fs = require('fs');
var path = require('path');
var assert = require('assert');

var src = fs.readFileSync(path.join(__dirname, '..', 'Codigo.gs'), 'utf8');

var PROPS = {
  GREENAPI_ID_INSTANCE: '0000000000',
  GREENAPI_API_TOKEN: 'token-de-prueba',
  GREENAPI_GROUP_CHATID: '000000000000000000@g.us',
  GREENAPI_API_URL: 'https://api.ejemplo.invalid'
};
var enviados = [];
global.PropertiesService = {
  getScriptProperties: function () {
    return { getProperty: function (k) { return PROPS.hasOwnProperty(k) ? PROPS[k] : null; } };
  }
};
global.UrlFetchApp = {
  fetch: function (url, options) {
    enviados.push(JSON.parse(options.payload));
    return {
      getResponseCode: function () { return 200; },
      getContentText: function () { return '{"idMessage":"prueba"}'; }
    };
  }
};
global.Logger = { log: function () {} };
global.MailApp = { sendEmail: function () { throw new Error('MailApp no debe llamarse en esta prueba'); } };
global.SpreadsheetApp = { openById: function () { throw new Error('sin hoja en la prueba en seco'); } };

(0, eval)(src);

var PIE = '_Ecosistema de Vigilancia Digital \u00b7 Servicio Farmac\u00e9utico \u00b7 QF JPSN_';

enviarAlertaWhatsApp('Cuerpo de prueba');
assert.strictEqual(enviados.length, 1, 'debe intentar exactamente un envio');
var texto = enviados[0].message;
assert.ok(texto.indexOf('Cuerpo de prueba') > -1, 'el cuerpo del mensaje debe conservarse');
// sinFirma: sin la linea de titulo del bot, pero el pie siempre va
var conFirma = texto;
assert.ok(texto.slice(-PIE.length) === PIE, 'el mensaje debe terminar con el pie de firma');
assert.ok(texto.indexOf('Cuerpo de prueba\n\n' + PIE) > -1, 'el pie va separado del cuerpo por una linea en blanco');
assert.ok(/@g\.us$/.test(enviados[0].chatId), 'solo se envia a grupos (@g.us)');
enviados.length = 0;
enviarAlertaWhatsApp('Cuerpo de prueba', { sinFirma: true });
var sinFirma = enviados[0].message;
assert.ok(sinFirma.indexOf('Bot PROA') === -1, 'sinFirma quita la linea de titulo del bot');
assert.ok(conFirma.indexOf('Bot PROA') > -1, 'sin la opcion, el titulo del bot sigue');
assert.ok(sinFirma.slice(-PIE.length) === PIE, 'el pie va tambien con sinFirma');
assert.strictEqual(sinFirma, 'Cuerpo de prueba\n\n' + PIE);
enviados.length = 1;
console.log('OK - el mensaje termina con: ' + PIE);

// Filtro con la lista de respaldo (la hoja no existe en la prueba en seco):
// los antimicrobianos agregados en octubre 2026 deben disparar alerta, con
// los nombres tal como aparecen en el formulario.
function evento(nombreAm1) {
  return { namedValues: { 'Nombre Antimicrobiano 1': [nombreAm1], 'Dosis en miligramos o UI AB1': ['100'] } };
}
[
  'CASPOFUNGINA 50, 70 - UT-1', 'ANFOTERICINA B LIPOSOMAL - UT-1', 'TYGECICLINA - UT-1',
  'DORIPENEM - UT-1', 'RIFAMPICINA - UT-1', 'POLIMIXINA B - UT-1', 'DAPTOMICINA - UT-1'
].forEach(function (n) {
  assert.strictEqual(filtrarAntimicrobianosRestringidos(evento(n)).length, 1, n + ' debe generar alerta');
});
['CEFTRIAXONA - UT-1', 'MEROPENEM - UT-1', 'PIPERACILINA / TAZOBACTAM - UT-1'].forEach(function (n) {
  assert.strictEqual(filtrarAntimicrobianosRestringidos(evento(n)).length, 0, n + ' no debe generar alerta');
});
['VANCOMICINA - UT-1', 'LINEZOLID - UT-1'].forEach(function (n) {
  var antes = enviados.length;
  notificarNuevaRespuesta(evento(n));
  assert.strictEqual(enviados.length, antes, n + ' sola no debe enviar alerta');
});
console.log('OK - filtro: los 7 antimicrobianos nuevos alertan, los no restringidos no');
