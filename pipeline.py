import os
import uuid
import cv2
from ultralytics import YOLO
import config
from open import process_entry_exit
from phone import process_phone_use
from recorder import EventRecorder
from Database.office import (
    create_database,
    create_employee_table,
    create_tracking_mapping_table,
    update_active_tracks,
    save_camera_session
)


def start_camera(rtsp_url=None, headless=None):

    source = rtsp_url if rtsp_url else (config.RSTP_URL or config.VIDEO_PATH)
    is_live = bool(rtsp_url or config.RSTP_URL)

    if headless is None:
        headless = os.getenv("HEADLESS", "0") == "1"

    cap = cv2.VideoCapture(source)

    if not cap.isOpened():
        print("Could not connect to camera")
        return

    create_database()
    create_employee_table()
    create_tracking_mapping_table()
    session_id = str(uuid.uuid4())
    save_camera_session(session_id)

    print("Camera Session:", session_id)
    print("Camera connected")

    source_fps = cap.get(cv2.CAP_PROP_FPS)
    recorder = EventRecorder(
        media_dir=os.path.join(config.BASE_DIR, "media"),
        pre_seconds=5.0,
        post_seconds=5.0,
        source_fps=source_fps,
        is_live=is_live,
    )

    model = YOLO(config.MODEL_PATH)

    positions = {}

    state = {
        "last_alert": {},
        "phone_counter": {},
        "recorder": recorder,
        "current_frame": None,
    }

    try:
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
            boxes = results[0].boxes

            tracking_ids = []

            if boxes.id is not None:

                ids = boxes.id.int().cpu().tolist()
                classes = boxes.cls.int().cpu().tolist()

                for track_id, cls in zip(ids, classes):

                    if cls == 0:
                        tracking_ids.append(track_id)

            update_active_tracks(session_id, tracking_ids)

            output = results[0].plot()
            cv2.line(output, (0, 250), (960, 250), (0, 0, 255), 2)

            recorder.push_frame(output)
            state["current_frame"] = output

            process_entry_exit(results, positions, session_id)

            process_phone_use(results, state, session_id)

            if not headless:
                cv2.imshow("AI CCTV Monitoring", output)

                if cv2.waitKey(25) & 0xFF == ord("q"):
                    break
    finally:
        recorder.close()
        cap.release()
        if not headless:
            cv2.destroyAllWindows()


if __name__ == "__main__":
    start_camera()
