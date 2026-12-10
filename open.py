import cv2
from ultralytics import YOLO
import config
from entry_exit import check_direction
from Database.office import *
model = YOLO(config.MODEL_PATH)
cap = cv2.VideoCapture(config.VIDEO_PATH)

print("Video opened:", cap.isOpened())
print("FPS:", cap.get(cv2.CAP_PROP_FPS))
print("Width:", cap.get(cv2.CAP_PROP_FRAME_WIDTH))
print("Height:", cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
positions = {}
while True:
    success, frame = cap.read()

    if not success:
        print("Video ended")
        break
    else:
            frame = cv2.resize(frame, (960,540))
            results = model.track(
            frame,
            conf=config.CONFIDENCE,
            tracker = 'bytetrack.yaml',
            persist=True,
            classes=[0],
            imgsz=config.IMAGE_SIZE,
            device="cpu",
            verbose=False
            )
            boxes = results[0].boxes

    if boxes.id is not None:

        ids = boxes.id.int().cpu().tolist()
        coordinates = boxes.xyxy.cpu().tolist()

        for person_id, box in zip(ids, coordinates):

            x1, y1, x2, y2 = box

            curr_y = (y1 + y2) / 2

            print(person_id, curr_y)

            print("People detected:", len(results[0].boxes))
            prev_y = positions.get(person_id)

            if prev_y is not None:
                 check_direction(person_id, curr_y)
            positions[person_id] = curr_y
        output = results[0].plot()
        cv2.imshow("Sample Video", output)

    

    if cv2.waitKey(25) & 0xFF == ord("q"):
        break
print(list(positions.items())[:10])
print(get_events())
cap.release()
cv2.destroyAllWindows()
