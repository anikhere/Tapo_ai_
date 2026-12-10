
import cv2
import time
from ultralytics import YOLO
import config
from Database.office import insert_event

model = YOLO(config.MODEL_PATH)

last_alert = {}
phone_counter = {}

cap = cv2.VideoCapture(config.VIDEO_PATH)

while True:
    success, frame = cap.read()

    if not success:
        print("Video ended")
        break

    frame = cv2.resize(frame, (960, 540))

    results = model.track(
        frame,
        conf=0.20,
        classes=[0, 67],
        tracker="bytetrack.yaml",
        persist=True,
        imgsz=config.IMAGE_SIZE,
        device="cpu",
        verbose=False
    )

    box = results[0].boxes

    people = []
    phones = []
    matched_people = set()

    if box.id is not None:
        ids = box.id.int().cpu().tolist()
        classes = box.cls.int().cpu().tolist()
        coordinates = box.xyxy.cpu().tolist()

        for obj_id, cls, coord in zip(ids, classes, coordinates):

            if cls == 0:
                people.append((obj_id, coord))

            elif cls == 67:
                phones.append((obj_id, coord))

    output = results[0].plot()

    for ph_id, ph_coord in phones:

        px1, py1, px2, py2 = ph_coord

        phone_cx = (px1 + px2) / 2
        phone_cy = (py1 + py2) / 2

        for pe_id, p_coord in people:

            x1, y1, x2, y2 = p_coord

            person_height = y2 - y1
            upper_body = y1 + (person_height * 0.60)

            if x1 < phone_cx < x2 and y1 < phone_cy < upper_body:

                matched_people.add(pe_id)

                phone_counter[pe_id] = phone_counter.get(pe_id, 0) + 1

                if phone_counter[pe_id] >= 10:

                    current_time = time.time()

                    if pe_id not in last_alert or current_time - last_alert[pe_id] > 30:

                        insert_event(pe_id, "PHONE_USE")

                        last_alert[pe_id] = current_time

                        print(f"Phone use event saved for Person {pe_id}")

    # Reset counter when no phone match occurs in this frame
    for pe_id in list(phone_counter.keys()):

        if pe_id not in matched_people:
            phone_counter[pe_id] = 0

    cv2.imshow("Phone Detection", output)

    if cv2.waitKey(25) & 0xFF == ord("q"):
        break

cap.release()
cv2.destroyAllWindows()
