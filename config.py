import os

try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))
except ImportError:
    pass

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

VIDEO_PATH = os.getenv("VIDEO_PATH") or os.path.join(BASE_DIR, "datasets/factory.mp4")
if not os.path.isabs(VIDEO_PATH):
    VIDEO_PATH = os.path.join(BASE_DIR, VIDEO_PATH)

MODEL_PATH = os.getenv("MODEL_PATH") or os.path.join(BASE_DIR, "yolo26n.pt")

RSTP_URL = os.getenv("RTSP_URL", "")
CONFIDENCE = float(os.getenv("CONFIDENCE", "0.25"))
IMAGE_SIZE = int(os.getenv("IMAGE_SIZE", "640"))
DEVICE = os.getenv("DEVICE", "cpu")
