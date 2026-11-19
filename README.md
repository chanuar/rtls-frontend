# RTLS floor plan

Pick a tag and follow it from the pharmacy counter to the stockroom. Then rewind the same trip to see where it stopped and where the radio signal went quiet. This is the React and TypeScript interface for an indoor real-time location system (RTLS).

![Demo replay on the pharmacy floor plan, with a tag route and its heatmap](https://raw.githubusercontent.com/chanuar/chanuar.com/055908eed1b36fd0ca0ede29ff6248e6c6220b9d/public/projects/rtls.jpg)

## Take the demo for a walk

Use Node 24.21.0 and npm 11.19.0. Copy `.env.example` to `.env`, set `VITE_DEMO=true`, then run:

```sh
npm ci
npm run dev
```

Open [the local floor plan](http://localhost:5173). The amber **DEMO** badge means all three tags and six anchors are simulated in the browser. The controls are in Spanish.

1. **Plano** shows each tag's latest position. Select one to see its trail. A faded marker tells you how long ago its signal was last seen.
2. **Reproducción** lets you pick a period and load it with **Cargar jornada**. Scrub through the route or turn on the heatmap to see which half-metre cells collected the most samples. Gaps longer than ten seconds stay visible in the replay.
3. **Diagnóstico** shows how many anchors contributed and how closely the measured distances fit the estimated position. Open **Ficha del tag** for a summary of that tag's activity and signal coverage.

## Connect the positioning engine

Set `VITE_DEMO=false` and restart Vite. The app connects to the [RTLS backend](https://github.com/chanuar/rtls-backend) at `http://localhost:8000` by default. Set `VITE_API_URL` to use another host. Live positions arrive over WebSocket. Recorded routes and heatmaps come from the REST API.
