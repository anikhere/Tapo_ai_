
from Database.office import insert_event
import time

OUTSIDE = 0
INSIDE = 1

line_y = 250
person_pos = {}
last_event = {}

COOLDOWN = 3


def check_direction(person_id, curr_y, session_id):

    cur_side = OUTSIDE if curr_y < line_y else INSIDE

    prev_side = person_pos.get(person_id)

    if prev_side is not None and prev_side != cur_side:

        current_time = time.time()

        if current_time - last_event.get(person_id, 0) >= COOLDOWN:

            if prev_side == OUTSIDE and cur_side == INSIDE:
                print("Entry")
                insert_event(
                    person_id, "ENTRY",
                    session_id=session_id
                )

            elif prev_side == INSIDE and cur_side == OUTSIDE:
                print("Exit")
                insert_event(
                    person_id, "EXIT",
                    session_id=session_id
                )

            last_event[person_id] = current_time

    person_pos[person_id] = cur_side
