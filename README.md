# ![RTLS floor plan](docs/header.svg)

Follow a tag across a pharmacy in real time, then rewind its route. This React and TypeScript interface lets you compare the path on the floor plan with the periods when the radio signal went quiet.

[Run the browser demo](#run-the-browser-demo) · [Connect the positioning engine](#connect-the-positioning-engine)

![The Spanish replay view in demo mode. A tag’s route crosses the pharmacy floor plan over a green heatmap, with the tag and period controls above and the playback slider below.](docs/replay.jpg)

## Run the browser demo

Use Node 24.21.0 and npm 11.19.0. Copy `.env.example` to `.env` and set `VITE_DEMO=true`. Keep `VITE_TEST_LAYOUT=false` for the pharmacy floor plan shown above.

```sh
npm ci
npm run dev
```

Open [the local floor plan](http://localhost:5173). The **Datos de demostración** badge identifies the browser simulation, which has three tags and six anchors. The controls are in Spanish.

### Replay the route in the screenshot

1. Open **Plano**, choose **Reproducción** and pick a tag above the map. Choose a period. The route loads automatically. Press **Actualizar** to fetch the same period again.
2. Drag the playback slider to follow the tag. Switch from **Ajustar plano** to **Ver detalle** to inspect individual zones. Gaps longer than ten seconds break the route.
3. Enable **Mapa de calor del periodo** to see how many position samples fell in each half-metre cell. **Estadísticas de la jornada**, under the map, shows distance, stops and time spent in each zone.

For live tracking, choose **En vivo**. The map names each person and counts who is in each zone; pick someone under **Personas** to follow their trail, and use the timeline under the map to rewind the last 30 minutes. **Diagnóstico** shows how many anchors contributed and how closely the measured ranges fit the estimated position. **Ficha del tag** summarizes activity and signal coverage for the selected tag.

## Read a shift from two angles

**Análisis** shows one lane per tag. Hover over a colored segment in **Jornada por zona** to see where the tag was and when. A blank interval is a gap in the record. The demo below uses three synthetic tags.

![Three demo tags moving through pharmacy zones during a shift, with totals by tag and zone](docs/analysis.webp)

**Diagnóstico** lets you inspect one tag over the same period. Compare the RMS residual chart with the last received position. A low residual means the distances agree with the estimate. Measuring accuracy requires a known point on the floor.

![Demo signal diagnostics with the RMS residual over time and the most recent position beside it](docs/signal.webp)

## Connect the positioning engine

Set `VITE_DEMO=false` and restart Vite. The app connects to the [RTLS positioning engine](https://github.com/chanuar/rtls-backend) at `http://localhost:8000` by default. Set `VITE_API_URL` to use another host. Live positions arrive over WebSocket. Recorded routes and heatmaps come from the REST API.
