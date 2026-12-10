
from Database.office import insert_event

OUTSIDE = 0
INSIDE = 1

line_y = 500
person_pos = {}


def check_direction(person_id, curr_y):

    cur_side = OUTSIDE if curr_y < line_y else INSIDE

    prev_side = person_pos.get(person_id)

    if prev_side is not None and prev_side != cur_side:

        if prev_side == OUTSIDE and cur_side == INSIDE:
            print("Entry")
            insert_event(person_id, "ENTRY")

        elif prev_side == INSIDE and cur_side == OUTSIDE:
            print("Exit")
            insert_event(person_id, "EXIT")

    print(person_id, "Previous:", prev_side, "Current:", cur_side)

    person_pos[person_id] = cur_side
