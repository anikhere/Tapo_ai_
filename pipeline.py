import cv2
from ultralytics import YOLO
import config
import uuid
from open import process_entry_exit
from phone import process_phone_use
from recorder import Recorder
from Database.office import (
    create_database,
    create_employee_table,
    create_tracking_mapping_table,
    update_active_tracks,
    save_camera_session
)

def start_camera(rtsp_url=None):

    source = rtsp_url if rtsp_url else config.VIDEO_PATH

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

    model = YOLO(config.MODEL_PATH)

    positions = {}

    is_file = not str(source).lower().startswith(("rtsp", "http"))
    recorder = Recorder((cap.get(cv2.CAP_PROP_FPS) or 25) if is_file else None)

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
        boxes = results[0].boxes

        tracking_ids = []

        if boxes.id is not None:

            ids = boxes.id.int().cpu().tolist()
            classes = boxes.cls.int().cpu().tolist()

            for track_id, cls in zip(ids, classes):

                if cls == 0:
                    tracking_ids.append(track_id)

        update_active_tracks(session_id, tracking_ids)

        process_entry_exit(results, positions,session_id)

        output = results[0].plot()
        recorder.add(output)

        for person_id, box in process_phone_use(results, state, session_id):
            recorder.trigger(person_id, session_id, output, box)

        cv2.line(output, (0, 250), (960, 250), (0, 0, 255), 2)

        

        cv2.imshow("AI CCTV Monitoring", output)

        if cv2.waitKey(25) & 0xFF == ord("q"):
            break

    recorder.close()
    cap.release()
    cv2.destroyAllWindows()
if __name__ == "__main__":
    start_camera()