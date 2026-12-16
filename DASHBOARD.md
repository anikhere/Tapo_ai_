# Phone-use evidence + Next.js dashboard

1. Copy `recorder.py`, `phone.py` and `dashboard/` into the project root (phone.py replaces the old one).
2. Make the 4 edits listed in `pipeline.patch.py`.
3. `pip install imageio-ffmpeg`
4. Add `media/` and `dashboard/node_modules/` and `dashboard/.next/` to `.gitignore`.
5. From the project root run `python test.py` (keep the model file `yolo26n.pt` there).
6. In a second terminal: `cd dashboard && npm install && npm run dev`, then open http://127.0.0.1:3000

Needs Node 22.13 or newer. Only alerts recorded after this change have screenshots and clips.
The dashboard has no login, so it listens on this computer only. Do not expose it to a network without adding one.
