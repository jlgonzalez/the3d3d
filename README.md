# VÉRTIGO 3D

Carrera 3D estereoscópica para navegador móvil, jugable en **apaisado**. La
pantalla se divide en dos mitades (ojo izquierdo / ojo derecho); mirando de
cerca y **bizqueando** (técnica cross-eye) las dos imágenes se funden en una
sola con profundidad real, sin gafas ni cartón.

Estilo de juego: carreras "tunnel racer" de alta velocidad al estilo
*Extreme-G* / *WipEout*, pilotando una nave antigravedad por un circuito
tubular cerrado con curvas peraltadas, aros de turbo y obstáculos.

## Cómo jugar

1. Abre `index.html` en un navegador (necesita servirse por HTTP, no
   `file://`, porque usa ES modules — ver abajo).
2. Gira el móvil a horizontal.
3. Aleja el móvil de la cara y cruza la mirada hasta fusionar los dos puntos
   guía del menú en uno solo: ese es el enfoque 3D correcto.
4. Arrastra el dedo por la pantalla para pilotar. Un segundo dedo activa el
   turbo.
5. Completa 3 vueltas lo más rápido posible. El mejor tiempo se guarda en el
   dispositivo.

El menú permite ajustar la intensidad del efecto 3D, intercambiar qué ojo va
en cada mitad (por si prefieres visión paralela en vez de cruzada) y
silenciar el sonido.

## Stack técnico

- [Three.js](https://threejs.org/) para el render 3D (WebGL), vendorizado
  localmente en `vendor/three.module.min.js` — sin dependencias de CDN.
- Sin build step: HTML + CSS + ES modules servidos tal cual.
- Sonido sintetizado con WebAudio (sin archivos de audio).

## Desarrollo local

Como usa `import` de ES modules, necesitas servir los ficheros por HTTP:

```bash
npx serve .
# o
python3 -m http.server 8000
```

Y abrir la URL en un navegador (o en las herramientas de dispositivo móvil
del navegador, en modo apaisado).

## Estructura

```
index.html        Estructura, menús, HUD
style.css          Estilos responsive / apaisado
js/main.js         Orquestación: escena, loop de juego, resize
js/track.js        Curva del circuito, malla del túnel, boost pads, obstáculos
js/ship.js         Física de la nave, colisiones, vueltas
js/controls.js      Entrada táctil / teclado
js/stereo.js        Rig de dos cámaras y render split-screen
js/hud.js           HUD duplicado por ojo, menús
js/audio.js         Audio procedural (WebAudio)
vendor/             three.js vendorizado
```
