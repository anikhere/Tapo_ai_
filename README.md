# Office AI CCTV Monitoring System

End-to-end AI CCTV monitoring with Ultralytics YOLO + ByteTrack, SQLite (`office.db`), H.264 event clip recording, a Streamlit live dashboard (`dash.py`), and a password-protected Next.js security review console (`dashboard/`).

## Prerequisites (Windows)

- **Python** 3.11+ (tested on Python 3.14)
- **Node.js** 22.13+ (uses built-in `node:sqlite`; tested on Node 24)
- Optional: A video file at `datasets/factory.mp4` or an RTSP camera URL in `.env`

## Quick Setup (Windows PowerShell)

### 1. Configure Environment Variables

```powershell
copy .env.example .env
```

Edit `.env` and set a strong `DASHBOARD_PASSWORD` (required to sign in to the Next.js dashboard, APIs, and media endpoints).

### 2. Install Python Dependencies

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Install Next.js Dashboard Dependencies

```powershell
cd dashboard
npm install
cd ..
```

## Running the System

### Run Pipeline Test (`test.py`)

Runs the detection/tracking pipeline on `datasets/factory.mp4` (or generates a synthetic/sample test clip if `datasets/factory.mp4` is missing) and produces phone alerts in `office.db` plus evidence screenshots (`media/event_<id>.jpg`) and H.264 video clips (`media/event_<id>.mp4`):

```powershell
.\venv\Scripts\python.exe test.py
```

### Run Live / Video Pipeline (`pipeline.py`)

```powershell
.\venv\Scripts\python.exe pipeline.py
```

Press `q` in the OpenCV preview window to stop, or set `HEADLESS=1` in `.env` for headless execution.

### Run Next.js Security Review Dashboard (`dashboard/`)

```powershell
cd dashboard
npm run build
npm run start
```

Open `http://localhost:3000` and sign in with `DASHBOARD_PASSWORD` from `.env`.

For development with hot reload:

```powershell
cd dashboard
npm run dev
```

### Run Streamlit Live Dashboard (`dash.py`)

```powershell
.\venv\Scripts\streamlit.exe run dash.py
```

## Project Structure

- `pipeline.py` — Video/RTSP capture, YOLO (`yolo26n.pt`) + ByteTrack tracking, active track updates
- `phone.py` — Phone-use detection (`PHONE_USE` events) and media recorder trigger
- `entry_exit.py`, `open.py` — Line-crossing `ENTRY` and `EXIT` detection
- `recorder.py` — 5s pre-event + 5s post-event ring buffer saving `media/event_<id>.jpg` and H.264 `.mp4`
- `Database/office.py` — SQLite schema and query helpers (`office.db`)
- `dash.py` — Streamlit monitoring dashboard
- `dashboard/` — Next.js App Router security-review console (`node:sqlite`, plain CSS, password auth)
- `test.py` — End-to-end pipeline verification script
