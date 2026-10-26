# Calendar space explorer

Interactive, illustrative 3D scenes. No live ephemeris or astronomical catalog is used. Scales, planetary orbits, galaxy structure and cosmic-web layout are simplified and explicitly labeled in the UI.

The engine and Earth surface texture are embedded in the calendar HTML, loaded only when the space view opens. Deploying the HTML via `deploy-update.ps1` is sufficient; no new server routes or dependencies are required.

Build from the workspace root:

```powershell
npm install --prefix scratch --no-audit --no-fund three@0.180.0 esbuild@0.25.10
node space/build.cjs
```

Three.js and OrbitControls: https://github.com/mrdoob/three.js/tree/r180 (MIT; see THIRD-PARTY-LICENSE.txt).

Earth surface texture: https://github.com/mrdoob/three.js/blob/r180/examples/textures/planets/earth_atmos_2048.jpg (Three.js example asset). It is used as a sphere surface, not an image gallery.

Performance: capped pixel ratio (1.5), 30 fps maximum motion, point-cloud batches, shared renderer, scene disposal, and rendering stopped when the view, browser tab or canvas is hidden. Paused scenes render only on interaction/resize. Reduced-motion preference starts paused.
