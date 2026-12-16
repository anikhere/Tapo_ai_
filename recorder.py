"""Saves a screenshot and an H.264 clip (5s before + 5s after) for each phone alert."""
import os
import sqlite3
import time
from collections import deque

import cv2
import imageio_ffmpeg

from Database.office import DB_PATH

MEDIA_DIR = "media"
SECONDS = 5


class Recorder:
    def __init__(self, fps=None):
        os.makedirs(MEDIA_DIR, exist_ok=True)
        with sqlite3.connect(DB_PATH) as db:
            have = [c[1] for c in db.execute("PRAGMA table_info(activity_logs)")]
            for col, kind in (("screenshot", "TEXT"), ("clip", "TEXT"),
                              ("flagged", "INTEGER DEFAULT 0"), ("note", "TEXT")):
                if col not in have:
                    db.execute(f"ALTER TABLE activity_logs ADD COLUMN {col} {kind}")
        self.fps = fps  # None for live streams: measured from frame times
        self.buffer = deque(maxlen=int((fps or 10) * SECONDS))
        self.pending = []

    def add(self, frame):
        """Call once per processed frame, before trigger()."""
        item = (time.time(), frame.copy())
        self.buffer.append(item)
        for job in self.pending[:]:
            job["frames"].append(item)
            job["left"] -= 1
            if job["left"] <= 0:
                self._save(job)

    def trigger(self, person_id, session_id, frame, box):
        with sqlite3.connect(DB_PATH) as db:
            event_id = db.execute(
                "SELECT MAX(id) FROM activity_logs WHERE person_id=? AND session_id=? "
                "AND activity='PHONE_USE'", (person_id, session_id)).fetchone()[0]
            shot = frame.copy()
            x1, y1, x2, y2 = map(int, box)
            cv2.rectangle(shot, (x1, y1), (x2, y2), (0, 180, 255), 3)
            name = f"event_{event_id}.jpg"
            cv2.imwrite(os.path.join(MEDIA_DIR, name), shot)
            db.execute("UPDATE activity_logs SET screenshot=? WHERE id=?", (name, event_id))
        self.pending.append({"id": event_id, "frames": list(self.buffer),
                             "left": self.buffer.maxlen})

    def _save(self, job):
        self.pending.remove(job)
        frames = job["frames"]
        span = frames[-1][0] - frames[0][0]
        fps = self.fps or max(1, (len(frames) - 1) / span if span else 10)
        name = f"event_{job['id']}.mp4"
        height, width = frames[0][1].shape[:2]
        writer = imageio_ffmpeg.write_frames(
            os.path.join(MEDIA_DIR, name), (width, height), fps=fps,
            pix_fmt_in="bgr24", codec="libx264", macro_block_size=2)
        writer.send(None)
        for _, frame in frames:
            writer.send(frame.tobytes())
        writer.close()
        with sqlite3.connect(DB_PATH) as db:
            db.execute("UPDATE activity_logs SET clip=? WHERE id=?", (name, job["id"]))

    def close(self):
        """Write clips still waiting when the video ends."""
        for job in self.pending[:]:
            self._save(job)
