#!/usr/bin/env node
// Sube Codigo.gs, IA_PROA.gs y appsscript.json al proyecto de Apps Script "PROA ALERTAS" con clasp, en lugar de pegarlos
// a mano en el editor (v1.36.27). Ver docs/clasp.md.
//
//   npm run comparar   -> pruebas + compara el proyecto en vivo con el repositorio (no cambia nada)
//   npm run subir      -> lo mismo y, si todo cuadra, sube los tres archivos y verifica que quedaron iguales
//
// Se detiene sin subir si: fallan las pruebas; .clasp.json no tiene el ID del proyecto; el proyecto en vivo tiene archivos
// que no estan en el repositorio (clasp push los BORRARIA) o le falta alguno; o el proyecto en vivo tiene una version
// distinta de la ultima subida y no es la del repositorio (alguien edito en el editor: hay que traer esos cambios al
// repositorio primero). "--forzar" sube aun con esas diferencias de contenido, nunca con archivos de mas o de menos.
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');

var RAIZ = path.join(__dirname, '..');
var ARCHIVOS = ['Codigo.gs', 'IA_PROA.gs', 'appsscript.json'];
var subir = process.argv.indexOf('--subir') > -1, forzar = process.argv.indexOf('--forzar') > -1;

function correr(cmd, args, cwd) {
  var r = cp.spawnSync(cmd, args, { cwd: cwd || RAIZ, encoding: 'utf8', shell: process.platform === 'win32' });
  return { ok: r.status === 0, salida: (r.stdout || '') + (r.stderr || '') };
}
function parar(msg) { console.error('\n✋ ' + msg + '\nNo se subió nada.'); process.exit(1); }
// el clasp del repositorio (npm install), aunque el pull corra en la carpeta temporal; si no esta, el instalado globalmente
function clasp(args, cwd) {
  var local = path.join(RAIZ, 'node_modules', '.bin', process.platform === 'win32' ? 'clasp.cmd' : 'clasp');
  return correr(fs.existsSync(local) ? local : 'clasp', args, cwd);
}
function version(texto, variable) { var m = texto.match(new RegExp('var ' + variable + ' = ["\']([^"\']+)["\']')); return m ? m[1] : '?'; }
// El editor agrega un espacio a las lineas vacias al pegar (visto el 2026-11-30: 54 lineas " " en IA_PROA): los espacios al
// final de linea no cuentan como diferencia.
function normal(t) { return t.replace(/\r\n/g, '\n').split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).join('\n').replace(/\s+$/, ''); }

// 1. Pruebas
['test/dry-run.js', 'test/pie-firma.js'].forEach(function (p) {
  var r = correr(process.execPath, [p]);
  if (!r.ok) { console.error(r.salida.split('\n').filter(function (l) { return /FALLO/.test(l); }).join('\n')); parar('Fallan las pruebas de ' + p + '.'); }
});
console.log('✅ Pruebas locales: todas pasan');

// 2. ID del proyecto
var conf = JSON.parse(fs.readFileSync(path.join(RAIZ, '.clasp.json'), 'utf8'));
if (!/^[\w-]{20,}$/.test(conf.scriptId || '') || /^PEGAR/.test(conf.scriptId)) parar('Falta el ID del proyecto en .clasp.json (Configuración del proyecto → IDs → ID de la secuencia de comandos).');

// 3. Proyecto en vivo, en una carpeta temporal
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proa-en-vivo-'));
fs.writeFileSync(path.join(tmp, '.clasp.json'), JSON.stringify(Object.assign({}, conf, { rootDir: '.' })));
var r = clasp(['pull'], tmp);
if (!r.ok) parar('clasp pull falló:\n' + r.salida + '\n¿Hiciste "npx clasp login" con la cuenta dueña del proyecto y activaste la API de Apps Script (https://script.google.com/home/usersettings)?');
var enVivo = fs.readdirSync(tmp).filter(function (f) { return f !== '.clasp.json'; });
var sobran = enVivo.filter(function (f) { return ARCHIVOS.indexOf(f) < 0; }), faltan = ARCHIVOS.filter(function (f) { return enVivo.indexOf(f) < 0; });
if (sobran.length || faltan.length) {
  parar('Los archivos del proyecto en vivo no son los del repositorio.\n  En vivo: ' + enVivo.join(', ') +
    (sobran.length ? '\n  Sobran (clasp push los borraría): ' + sobran.join(', ') : '') +
    (faltan.length ? '\n  Faltan: ' + faltan.join(', ') : '') +
    '\nSi es solo el nombre (p. ej. "Código.gs"), cámbialo en el editor a "Codigo" y vuelve a correr.');
}

// 4. Comparacion
var ultimaSubida = path.join(RAIZ, '.ultima-subida.json'), previa = fs.existsSync(ultimaSubida) ? JSON.parse(fs.readFileSync(ultimaSubida, 'utf8')) : null;
var distintos = [], editadosEnVivo = [];
// el mensaje de "editado" depende de si ya hubo una subida con este script
ARCHIVOS.forEach(function (f) {
  var vivo = normal(fs.readFileSync(path.join(tmp, f), 'utf8')), repo = normal(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  // el manifiesto se compara por contenido, no por formato ("dependencies": {\n  } en vivo = {} en el repositorio)
  if (f === 'appsscript.json') { try { if (JSON.stringify(JSON.parse(vivo)) === JSON.stringify(JSON.parse(repo))) vivo = repo; } catch (e) {} }
  var v = f === 'Codigo.gs' ? 'VERSION_BOT' : f === 'IA_PROA.gs' ? 'VERSION_INFORME' : null;
  var etiqueta = v ? ' (en vivo v' + version(vivo, v) + ', repositorio v' + version(repo, v) + ')' : '';
  if (vivo === repo) { console.log('   ' + f + ': igual' + etiqueta); return; }
  distintos.push(f);
  console.log('   ' + f + ': DISTINTO' + etiqueta);
  if (f === 'appsscript.json') console.log('--- en vivo ---\n' + vivo + '\n--- repositorio ---\n' + repo + '\n---');
  // si ya se habia subido con este script y el vivo no es lo subido, alguien lo edito en el editor
  if (previa && previa[f] && previa[f] !== require('crypto').createHash('sha1').update(vivo).digest('hex')) editadosEnVivo.push(f);
  // primera subida (sin registro): misma version o una mas nueva en vivo, pero con otro contenido = cambios hechos en el editor
  var mayorOIgual = function (a, b) { a = a.split('.').map(Number); b = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i]; } return true; };
  if (!previa && v && version(vivo, v) !== '?' && mayorOIgual(version(vivo, v), version(repo, v))) editadosEnVivo.push(f);
});
if (!distintos.length) {
  // deja la huella de lo que hay en vivo, para detectar despues ediciones hechas en el editor
  var huella = {};
  ARCHIVOS.forEach(function (f) { huella[f] = require('crypto').createHash('sha1').update(normal(fs.readFileSync(path.join(RAIZ, f), 'utf8'))).digest('hex'); });
  fs.writeFileSync(path.join(RAIZ, '.ultima-subida.json'), JSON.stringify(huella, null, 2) + '\n');
  console.log('\n✅ El proyecto en vivo ya es igual al repositorio. Nada que subir.'); process.exit(0);
}
if (!subir) { console.log('\nPara subir: npm run subir'); process.exit(0); }
if (editadosEnVivo.length && !forzar) {
  parar((previa ? 'Estos archivos se editaron en el editor de Apps Script después de la última subida: '
    : 'Estos archivos tienen en vivo la misma versión del repositorio (o una más nueva) pero otro contenido: alguien los editó en el editor: ') + editadosEnVivo.join(', ') +
    '.\nTrae esos cambios al repositorio antes de subir (o usa "npm run subir -- --forzar" para reemplazarlos).');
}
if (distintos.indexOf('appsscript.json') > -1 && !forzar) {
  parar('appsscript.json (permisos y zona horaria) es distinto en vivo. Revisa la diferencia y usa "npm run subir -- --forzar" si el del repositorio es el correcto.');
}

// 5. Subir y verificar
r = clasp(['push', '--force']);
if (!r.ok) parar('clasp push falló:\n' + r.salida);
fs.rmSync(tmp, { recursive: true, force: true });
tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'proa-en-vivo-'));
fs.writeFileSync(path.join(tmp, '.clasp.json'), JSON.stringify(Object.assign({}, conf, { rootDir: '.' })));
r = clasp(['pull'], tmp);
var registro = {};
ARCHIVOS.forEach(function (f) {
  var vivo = r.ok ? normal(fs.readFileSync(path.join(tmp, f), 'utf8')) : '';
  if (vivo !== normal(fs.readFileSync(path.join(RAIZ, f), 'utf8'))) { console.error('⚠️ ' + f + ' no quedó igual después de subir. Revísalo en el editor.'); process.exitCode = 1; }
  registro[f] = require('crypto').createHash('sha1').update(vivo).digest('hex');
});
fs.writeFileSync(ultimaSubida, JSON.stringify(registro, null, 2) + '\n');
console.log('\n✅ Subido y verificado: ' + distintos.join(', ') + '. Los activadores no cambian; ejecuta probarUltimaSolicitud() en el editor si quieres confirmarlo.');
