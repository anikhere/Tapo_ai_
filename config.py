
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

VIDEO_PATH = os.path.join(BASE_DIR, "datasets/factory.mp4")

MODEL_PATH = "yolo26n.pt"

RSTP_URL = ""
CONFIDENCE = 0.25
IMAGE_SIZE = 640
DEVICE = "cpu"

