
import cv2
from ultralytics import YOLO
import config

from open import process_entry_exit
from phone import process_phone_use
from Database.office import create_database


def start_camera(rtsp_url=None):

    source = rtsp_url if rtsp_url else config.VIDEO_PATH

    cap = cv2.VideoCapture(source)

    if not cap.isOpened():
        print("Could not connect to camera")
        return

    print("Camera connected")

    create_database()

    model = YOLO(config.MODEL_PATH)

    positions = {}

    state = {
        "last_alert": {},
        "phone_counter": {}
    }

    while True:

        success, frame = cap.read()

        if not success:
            print("Video ended")
            break

        frame = cv2.resize(frame, (960, 540))

        results = model.track(
            frame,
            conf=config.CONFIDENCE,
            classes=[0, 67],
            tracker="bytetrack.yaml",
            persist=True,
            imgsz=config.IMAGE_SIZE,
            device=config.DEVICE,
            verbose=False
        )

        process_entry_exit(results, positions)

        process_phone_use(results, state)

        output = results[0].plot()
        output = results[0].plot()

        cv2.line(output, (0, 250), (960, 250), (0, 0, 255), 2)

        cv2.imshow("AI CCTV Monitoring", output)

        cv2.imshow("AI CCTV Monitoring", output)

        if cv2.waitKey(25) & 0xFF == ord("q"):
            break

    cap.release()
    cv2.destroyAllWindows()
