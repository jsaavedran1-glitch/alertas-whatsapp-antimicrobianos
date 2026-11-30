# Subir el bot con clasp (sin pegar archivos)

Desde la v1.36.27 los tres archivos del proyecto de Apps Script **PROA ALERTAS** (`Codigo.gs`, `IA_PROA.gs` y `appsscript.json`) se suben desde este repositorio con [clasp](https://github.com/google/clasp), la herramienta oficial de Google. Reemplaza el copiar y pegar en el editor, que dejaba al bot caído sin aviso cuando el pegado quedaba incompleto o faltaba uno de los dos archivos.

`npm run subir` hace, en orden:

1. Corre las pruebas locales (`test/dry-run.js` y `test/pie-firma.js`). Si una falla, no sube nada.
2. Baja el proyecto en vivo a una carpeta temporal y lo compara con el repositorio: muestra la versión en vivo y la del repositorio de cada archivo.
3. **Se detiene sin subir** en estos casos:
   - el proyecto en vivo tiene archivos que no están en el repositorio, porque `clasp push` los borraría, o le falta alguno;
   - un archivo tiene en vivo la misma versión del repositorio, o una más nueva, pero otro contenido, o se editó en el editor después de la última subida. En ese caso hay que traer esos cambios al repositorio primero;
   - `appsscript.json` (permisos y zona horaria) es distinto en vivo.

   `npm run subir -- --forzar` sube aun con diferencias de contenido. Nunca sube si sobran o faltan archivos.
4. Sube los archivos, los vuelve a bajar para confirmar que quedaron iguales y guarda la huella en `.ultima-subida.json`.

Los activadores no cambian: dependen del nombre de las funciones, no de cómo llegó el código.

## Configuración (una sola vez, en el computador)

1. Instala [Node.js LTS](https://nodejs.org) y [Git](https://git-scm.com).
2. Clona el repositorio e instala clasp:
   ```
   git clone https://github.com/jsaavedran1-glitch/alertas-whatsapp-antimicrobianos
   cd alertas-whatsapp-antimicrobianos
   npm install
   ```
3. Con la cuenta dueña de PROA ALERTAS, activa la **API de Google Apps Script** en https://script.google.com/home/usersettings.
4. Inicia sesión: `npx clasp login`. Se abre el navegador; elige esa misma cuenta y acepta los permisos. La credencial queda en tu computador (`~/.clasprc.json`) y **nunca va al repositorio**.
5. En el editor de PROA ALERTAS: **Configuración del proyecto** (engranaje) → **IDs** → copia el **ID de la secuencia de comandos** y reemplaza `PEGAR_AQUI_EL_ID_DEL_PROYECTO_PROA_ALERTAS` en `.clasp.json`. El ID no es secreto.
6. Los archivos del editor deben llamarse **`Codigo`** e **`IA_PROA`**, sin tilde. Si uno se llama `Código`, cámbiale el nombre en el editor (⋮ → Cambiar nombre). La comparación te avisa si no coinciden.
7. Revisa sin cambiar nada: `npm run comparar`.

## Cada vez que haya una versión nueva

```
git pull
npm run subir
git add .ultima-subida.json && git commit -m "Subida a Apps Script" && git push
```

Después, como siempre, `probarUltimaSolicitud()` o `probarInformeProa()` en el editor confirman la versión en el registro de ejecución.
