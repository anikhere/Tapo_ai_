from Database.office import insert_event
OUTSIDE = 0
INSIDE = 1
line_y = 500
person_pos = {}
def check_direction(person_id,curr_y):
    cur_side = 0 if curr_y<line_y else 1
    prev_side = person_pos.get(person_id)
    if prev_side is not None and prev_side != curr_y:
        if prev_side == 0 and cur_side == 1:
            print(f'Entry')
            insert_event(person_id=person_id,activity='ENTER')
        elif prev_side == 1 and cur_side == 0:
            print(f'Exit')
            insert_event(person_id=person_id,activity='EXIT')
    print(person_id, "Previous:", prev_side, "Current:", cur_side)
    person_pos[person_id] = cur_side