# Right Now

An iPhone home-screen web app. Open it, tap what is going on, and it starts something short that helps.

- **Now**: 13 buttons (skip the gym, skip work, anxious, overthinking, low, tired, can't sleep, can't focus, craving, quitting, angry, big moment, feeling good) and Manifest it.
- **Protocols**: 55 methods in the app's own words, each with steps, why it might help, how good the evidence is, who it comes from and links to the source.
- **Me**: goal, notes to yourself for bad days, proof, what helps you, settings, backup.

Everything stays on the phone. No account, no server, no tracking.

## Credit

Most of the library starts with Andrew Huberman's free public teaching and his guests. His book is *Protocols: An Operating Manual for the Human Body*. This app does not contain the book. It is unofficial: not made, checked or endorsed by Andrew Huberman, Huberman Lab or Scicomm Media. It is self-help, not medical care.

## Work on it

Plain HTML, CSS and JavaScript. Nothing to install.

    python3 -m http.server 4188      open http://localhost:4188
    node --test                      run the tests
    node tools/stamp.mjs             run after every change, before publishing
    python3 tools/icon.py            redraw the icon

Offline mode runs on https. To try it on localhost, open `/?sw`.

- `js/flows.js`: what each button does. Each flow is a plain function that calls `ui.ask`, `ui.breathe` and so on.
- `js/protocols.js`: the library.
- `js/session.js`: runs a flow, with Back, Close and saving.
- `js/sound.js`: all sound. `js/tones.js` draws the breath and the background. `voice/lines.bin` holds the spoken lines, made with Kokoro (Apache 2.0), and `js/voice.js` says where each one starts. A new or changed guided line needs a new recording: `tools/voice.py` makes them all again (it says at the top what it needs), and a test fails if one is missing.
- `js/sky.js`: the sky. The sun follows the time of day and your breath.
- `js/store.js`: storage on the phone, and backups.
