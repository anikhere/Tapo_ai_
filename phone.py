import cv2
from ultralytics import YOLO
import config

model = YOLO(config.MODEL_PATH)

cap = cv2.VideoCapture(config.VIDEO_PATH)
while True:
    success,frame = cap.read()
    if not success:
        print(f'video ended')
        break
    frame = cv2.resize(frame,(960,540))
    results = model.track(
        frame,
        conf=0.20,
        classes=[0,67],
        tracker="bytetrack.yaml",
        persist=True,
        imgsz=config.IMAGE_SIZE,
        device="cpu",
        verbose=False
    )
    box = results[0].boxes
    people = []
    phones = []
    if box.id is not None:
        id = box.id.int().cpu().tolist()
        classes = box.cls.int().cpu().tolist()
        coordinates = box.xyxy.cpu().tolist()
        
        for obj_id,cls,coord in zip(id,classes,coordinates):
            x1,y1,x2,y2 = coord
            if cls == 0:
                people.append((obj_id,coord))
            elif cls == 67:
                phones.append((obj_id,coord))
    output = results[0].plot()
    if len(results[0].boxes)>0:
        print(f'Objects detected: {len(results[0].boxes)}')
        for ph_id,ph_coord in phones:
            px1, py1, px2, py2 = ph_coord
            phone_cx = (px1+px2)/2
            phone_cy = (px1+px2)/2
            for pe_id,p_coord in people:
                x1,y1,x2,y2 = p_coord
                if x1 <= phone_cx <= x2 and y1 <= phone_cy <= y2:
                   print(f"Phone {ph_id} may belong to Person {pe_id}")
            

    
    cv2.imshow('Phone Detection',output)
    if cv2.waitKey(25) & 0xFF == ord("q"):
        break
print(f'the phones {phones[:10]} the people are {people[:10]}')
cap.release()
cv2.destroyAllWindows()
