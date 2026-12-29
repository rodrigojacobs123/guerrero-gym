# Guerrero Gym

App para iPhone que registra hábitos: ejercicio 5 días por semana (gym, cardio u otro deporte), los que cada quien agregue y los récords del gym. Un guerrero gana aura y músculo cuando se cumplen todos en la semana y los pierde cuando falla alguno.

La app no trae datos de nadie. Las marcas, los hábitos, los entrenamientos y las imágenes del guerrero viven en el teléfono y en un repositorio privado aparte, que se abre con un token guardado solo en el teléfono.

## Cómo correrla

Necesitas Node 24.

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`. Sin la carpeta `privado/`, la app funciona igual, pero sin la imagen del guerrero.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas de reglas, lectura del Excel, datos y sincronización |
| `npm run e2e` | Pruebas de pantalla en Chromium y WebKit. Con `npm run dev` abierto: `URL_PRUEBAS=http://localhost:5173 npm run e2e` |
| `npm run e2e:publicada` | Compila y prueba la app sin señal |
| `npm run resumen -- archivo.xlsx` | Aplica las reglas a un export de MacroFactor desde la terminal |
| `npm run publicar` | Prueba, revisa la privacidad, pide confirmar y publica |
| `npm run avisos:llaves` | Una sola vez: crea la llave de los recordatorios y la guarda como secreto en el repo privado |

## Dónde está cada cosa

| Carpeta | Contenido |
|---|---|
| `src/reglas/` | Las reglas del juego. Todos los números están en `config.ts` |
| `src/excel/` | Lectura del export de MacroFactor |
| `src/datos/` | Lo que se guarda en el teléfono y su sincronización |
| `src/guerrero/` | El personaje animado, con PixiJS |
| `src/pantallas/`, `src/componentes/`, `src/app/` | La interfaz |
| `arte/` | Scripts de Python que preparan las ilustraciones |

`privado/`, `docs/` y `.env` nunca entran a git: lo impide una revisión antes de cada commit. Actívala una vez con `git config core.hooksPath .githooks`.
