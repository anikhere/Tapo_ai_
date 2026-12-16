import time
from Database.office import insert_event

PERSON, PHONE = 0, 67
MIN_HITS = 10   # frames with a phone before alerting
COOLDOWN = 30   # seconds between alerts for one person


def process_phone_use(results, state, session_id):
    """Returns [(person_id, person_box)] for alerts saved on this frame."""
    boxes = results[0].boxes
    people, phones = [], []

    if boxes.id is not None:
        for obj_id, cls, box in zip(boxes.id.int().tolist(),
                                    boxes.cls.int().tolist(),
                                    boxes.xyxy.tolist()):
            if cls == PERSON:
                people.append((obj_id, box))
            elif cls == PHONE:
                phones.append(box)

    matched = {}
    for px1, py1, px2, py2 in phones:
        cx, cy = (px1 + px2) / 2, (py1 + py2) / 2
        near = [(abs(cx - (b[0] + b[2]) / 2), pid, b) for pid, b in people
                if b[0] < cx < b[2] and b[1] < cy < b[1] + (b[3] - b[1]) * 0.60]
        if near:  # one phone belongs to one person only
            _, pid, box = min(near)
            matched[pid] = box

    counter, last = state["phone_counter"], state["last_alert"]
    alerts = []
    for pid, box in matched.items():
        counter[pid] = min(counter.get(pid, 0) + 1, MIN_HITS)
        now = time.time()
        if counter[pid] >= MIN_HITS and now - last.get(pid, 0) > COOLDOWN:
            insert_event(pid, "PHONE_USE", session_id=session_id)
            last[pid] = now
            alerts.append((pid, box))
            print(f"Phone use saved for Person {pid}")

    # Decay instead of reset, so one missed detection does not restart the count
    for pid in list(counter):
        if pid not in matched:
            counter[pid] = max(counter[pid] - 1, 0)

    return alerts
