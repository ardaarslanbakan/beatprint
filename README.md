<p align="center"><img src="public/logo.svg" width="200" alt="Beatprint logo: a faceted dancer in front of a coral disc" /></p>
<h1 align="center">Beatprint</h1>
<p align="center">Drop in a song. Dance what it sounds like.</p>

<p align="center"><img src="docs/dance.gif" alt="Five crystal dancers performing a routine on a neon dance floor" /></p>

Beatprint is a dance game that runs in the browser and works with any music file. It listens to the track, finds the beat and the sections, and builds a dance routine to match. You follow the dancer, and your webcam scores how closely you hit each move.

![Playing a song: the dancers, the score, and the upcoming moves along the bottom](docs/play.jpg)

## What it does

- **Any song becomes a level.** Tempo, beats, sections and intensity come from the audio itself. Parts that sound alike get the same moves, so you can learn the chorus.
- **Seven dance styles:** pop, disco, hip-hop, rock, latin, flowing and electro. Each has its own shapes, footwork and groove.
- **44 gestures that act out lyrics**, from a wave to a star jump.
- **Eight 3D scenes**, each with three colour moods and props that change from song to song. The scene can follow the lyrics.
- **Webcam scoring** with stars, streaks and a breakdown by section. You can also just follow along without a camera.

| | |
|---|---|
| ![Glowing forest](docs/scene-forest.jpg) | ![Deep space](docs/scene-space.jpg) |
| ![Snow](docs/scene-snow.jpg) | ![City rooftop](docs/scene-city.jpg) |

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm run dev
```

Open the address it prints, then choose a song or press **Try the demo beat**. `npm test` checks the analysis and choreography, and `npm run build` makes a production build.

Your song and the camera picture stay on your computer. The speech and body-tracking models are downloaded from the internet on first use.

![The song page with a live preview of the routine](docs/song.jpg)

## Choreography by Claude

A plan can tell the game what a song is about: which scene and style suit it, how each section moves, and which gesture lands on which line. On the song page, **Copy brief for Claude** copies a description of the song. Paste it into Claude, then paste the answer back.

`public/songs/plans` holds plans for 15 songs. The recordings are not included. If you own them, put the MP3s in `public/songs` using the file names in `index.json`, and they appear on the home page.

## How it works

| Folder | What's there |
|---|---|
| `src/analysis` | Beat, tempo and section detection, in a web worker |
| `src/choreo` | Moves, styles, the routine generator and the animator |
| `src/game` | The 3D stage, dancers, scenes, scoring and the game loop |
| `src/theme` | Lyrics transcription and scene choice |

The dancers are not animated from motion capture or model files. Each body is built from code every frame, over joints posed by the choreography. `lab.html` freezes any scene or move while you work on it, for example `/lab.html?scene=disco&gesture=jump&close=2`.

Built with [three.js](https://threejs.org), [MediaPipe](https://ai.google.dev/edge/mediapipe), [Transformers.js](https://huggingface.co/docs/transformers.js) and [Vite](https://vite.dev).

## Licence

[MIT](LICENSE). The songs named in `public/songs` belong to their owners and are not included.
