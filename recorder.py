import os
import shutil
import subprocess
import threading
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor

import cv2

try:
    import imageio_ffmpeg
except ImportError:
    imageio_ffmpeg = None


def _find_ffmpeg():
    ffmpeg_cmd = shutil.which("ffmpeg")
    if ffmpeg_cmd:
        return ffmpeg_cmd
    if imageio_ffmpeg is not None:
        try:
            return imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            return None
    return None


def _encode_h264(frames, output_path, fps):
    """Encode BGR frames to browser-playable H.264 MP4 atomically."""
    if not frames:
        return False

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    h, w = frames[0].shape[:2]
    # H.264 yuv420p requires even dimensions
    w_even = w - (w % 2)
    h_even = h - (h % 2)
    if w_even <= 0 or h_even <= 0:
        return False

    safe_fps = max(1.0, min(60.0, float(fps or 15.0)))
    root, ext = os.path.splitext(output_path)
    tmp_path = f"{root}.tmp{ext}"

    ffmpeg_exe = _find_ffmpeg()
    if ffmpeg_exe:
        cmd = [
            ffmpeg_exe,
            "-y",
            "-loglevel",
            "error",
            "-f",
            "rawvideo",
            "-vcodec",
            "rawvideo",
            "-pix_fmt",
            "bgr24",
            "-s",
            f"{w_even}x{h_even}",
            "-r",
            f"{safe_fps:.2f}",
            "-i",
            "-",
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            tmp_path,
        ]
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            for frame in frames:
                if frame.shape[1] != w_even or frame.shape[0] != h_even:
                    frame = frame[:h_even, :w_even]
                proc.stdin.write(frame.tobytes())
            proc.stdin.close()
            proc.wait(timeout=120)
            if proc.returncode == 0 and os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 0:
                os.replace(tmp_path, output_path)
                return True
        except Exception:
            proc.kill()
        finally:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    # Fallback to OpenCV VideoWriter (try H.264 FourCCs before mp4v)
    for codec in ("avc1", "H264", "X264", "mp4v"):
        fourcc = cv2.VideoWriter_fourcc(*codec)
        writer = cv2.VideoWriter(tmp_path, fourcc, safe_fps, (w_even, h_even))
        if not writer.isOpened():
            writer.release()
            continue
        for frame in frames:
            if frame.shape[1] != w_even or frame.shape[0] != h_even:
                frame = frame[:h_even, :w_even]
            writer.write(frame)
        writer.release()
        if os.path.exists(tmp_path) and os.path.getsize(tmp_path) > 0:
            os.replace(tmp_path, output_path)
            return True

    return False


class EventRecorder:
    """Maintains a rolling pre-event buffer and saves JPEG + 10s H.264 clips per alert."""

    def __init__(
        self,
        media_dir="media",
        pre_seconds=5.0,
        post_seconds=5.0,
        source_fps=None,
        is_live=False,
        max_buffer_frames=300,
    ):
        self.media_dir = os.path.abspath(media_dir)
        os.makedirs(self.media_dir, exist_ok=True)
        self.pre_seconds = float(pre_seconds)
        self.post_seconds = float(post_seconds)
        self.is_live = bool(is_live)
        self.source_fps = float(source_fps) if source_fps and 1.0 <= source_fps <= 120.0 else None
        self.max_buffer_frames = int(max_buffer_frames)

        self._lock = threading.Lock()
        self._pre_buffer = deque()
        self._active_jobs = {}
        self._executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="clip_enc")
        self._futures = []

    def _effective_fps(self, entries):
        if not self.is_live and self.source_fps:
            return self.source_fps
        if len(entries) >= 2:
            dt = entries[-1][0] - entries[0][0]
            if dt > 0.05:
                return max(5.0, min(30.0, (len(entries) - 1) / dt))
        return self.source_fps or 15.0

    def push_frame(self, frame):
        """Record a frame into the pre-buffer and any active post-event recordings."""
        if frame is None:
            return
        now = time.monotonic()
        frame_copy = frame.copy()
        completed = []

        with self._lock:
            self._pre_buffer.append((now, frame_copy))
            if not self.is_live and self.source_fps:
                max_pre = max(1, int(round(self.pre_seconds * self.source_fps)))
                while len(self._pre_buffer) > max_pre:
                    self._pre_buffer.popleft()
            else:
                cutoff = now - self.pre_seconds
                while self._pre_buffer and self._pre_buffer[0][0] < cutoff:
                    self._pre_buffer.popleft()
                while len(self._pre_buffer) > self.max_buffer_frames:
                    self._pre_buffer.popleft()

            for event_id, job in list(self._active_jobs.items()):
                job["entries"].append((now, frame_copy))
                job["post_count"] += 1
                done_by_count = (
                    not self.is_live
                    and self.source_fps
                    and job["post_count"] >= job["target_post_frames"]
                )
                done_by_time = (self.is_live or not self.source_fps) and (now >= job["end_time"])
                if done_by_count or done_by_time or len(job["entries"]) >= self.max_buffer_frames * 2:
                    completed.append((event_id, self._active_jobs.pop(event_id)))

        for event_id, job in completed:
            self._submit_encode(event_id, job)

    def trigger(self, event_id, frame=None):
        """Save event_<id>.jpg immediately and begin capturing post-event frames for .mp4."""
        if event_id is None:
            return
        now = time.monotonic()

        with self._lock:
            if frame is None and self._pre_buffer:
                snap = self._pre_buffer[-1][1].copy()
            else:
                snap = frame.copy() if frame is not None else None

            pre_entries = list(self._pre_buffer)

            target_post = (
                max(1, int(round(self.post_seconds * self.source_fps)))
                if (not self.is_live and self.source_fps)
                else None
            )
            self._active_jobs[event_id] = {
                "entries": pre_entries,
                "post_count": 0,
                "target_post_frames": target_post,
                "end_time": now + self.post_seconds,
            }

        if snap is not None:
            jpg_path = os.path.join(self.media_dir, f"event_{event_id}.jpg")
            cv2.imwrite(jpg_path, snap)

    def _submit_encode(self, event_id, job):
        entries = job["entries"]
        if not entries:
            return
        fps = self._effective_fps(entries)
        frames = [f for _, f in entries]
        mp4_path = os.path.join(self.media_dir, f"event_{event_id}.mp4")
        fut = self._executor.submit(_encode_h264, frames, mp4_path, fps)
        with self._lock:
            self._futures.append(fut)

    def flush(self):
        """Finalize all pending post-event clips and wait for encoding to complete."""
        with self._lock:
            remaining = list(self._active_jobs.items())
            self._active_jobs.clear()

        for event_id, job in remaining:
            self._submit_encode(event_id, job)

        with self._lock:
            futures = list(self._futures)
            self._futures.clear()

        for fut in futures:
            try:
                fut.result(timeout=120)
            except Exception as exc:
                print(f"Clip encoding error: {exc}")

    def close(self):
        self.flush()
        self._executor.shutdown(wait=True)
