from entry_exit import check_direction


def process_entry_exit(results, positions, session_id):

    boxes = results[0].boxes

    if boxes.id is None:
        return

    ids = boxes.id.int().cpu().tolist()
    classes = boxes.cls.int().cpu().tolist()
    coordinates = boxes.xyxy.cpu().tolist()

    for person_id, cls, box in zip(ids, classes, coordinates):

        if cls != 0:
            continue

        x1, y1, x2, y2 = box
        curr_y = (y1 + y2) / 2
        print(person_id, "Y position:", curr_y)

        prev_y = positions.get(person_id)

        if prev_y is not None:
            check_direction(person_id, curr_y, session_id)

        positions[person_id] = curr_y
