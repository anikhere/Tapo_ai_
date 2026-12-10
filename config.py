
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

VIDEO_PATH = os.path.join(BASE_DIR, "datasets/phones.mp4")

MODEL_PATH = "yolo26n.pt"

# Detection confidence
CONFIDENCE = 0.25
IMAGE_SIZE = 640
DEVICE = "cpu"

CCTV_MODEL = 'undefined'
