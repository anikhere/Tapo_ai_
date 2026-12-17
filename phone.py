import time
from Database.office import insert_event


def process_phone_use(results, state, session_id):

    boxes = results[0].boxes

    people = []
    phones = []
    matched_people = set()

    if boxes.id is not None:

        ids = boxes.id.int().cpu().tolist()
        classes = boxes.cls.int().cpu().tolist()
        coordinates = boxes.xyxy.cpu().tolist()
        confidences = (
            boxes.conf.cpu().tolist()
            if boxes.conf is not None
            else [None] * len(ids)
        )

        for obj_id, cls, coord, conf in zip(ids, classes, coordinates, confidences):

            if cls == 0:
                people.append((obj_id, coord))

            elif cls == 67:
                phones.append((obj_id, coord, conf))

    for ph_id, ph_coord, ph_conf in phones:

        px1, py1, px2, py2 = ph_coord

        phone_cx = (px1 + px2) / 2
        phone_cy = (py1 + py2) / 2

        for pe_id, p_coord in people:

            x1, y1, x2, y2 = p_coord

            person_height = y2 - y1
            upper_body = y1 + (person_height * 0.60)

            if x1 < phone_cx < x2 and y1 < phone_cy < upper_body:

                matched_people.add(pe_id)

                state["phone_counter"][pe_id] = (
                    state["phone_counter"].get(pe_id, 0) + 1
                )

                if state["phone_counter"][pe_id] >= 10:

                    current_time = time.time()

                    last_alert = state["last_alert"]

                    if pe_id not in last_alert or current_time - last_alert[pe_id] > 30:

                        event_id = insert_event(
                            pe_id,
                            "PHONE_USE",
                            confidence=ph_conf,
                            session_id=session_id
                        )
                        last_alert[pe_id] = current_time

                        recorder = state.get("recorder")
                        if recorder is not None:
                            recorder.trigger(event_id, state.get("current_frame"))

                        print(f"Phone use saved for Person {pe_id} (event {event_id})")

    for pe_id in list(state["phone_counter"].keys()):

        if pe_id not in matched_people:
            state["phone_counter"][pe_id] = 0
