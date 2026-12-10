import sqlite3
DB_PATH = "office.db"

def create_database():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
       CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            person_id INTEGER NOT NULL,
            activity TEXT NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            confidence REAL
       )


""")
    conn.commit()
    conn.close()

def insert_event(person_id,activity,confidence=None):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("""
       INSERT INTO activity_logs (person_id,activity,confidence)
       VALUES (?,?,?)

""",(person_id,activity,confidence))
    conn.commit()
    conn.close()
def get_events():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT * FROM activity_logs')
    events = cursor.fetchall()
    cursor.execute("SELECT datetime('now', 'localtime')")
    print(cursor.fetchone())
    conn.close()
    return events


# create_database()
# print("Table created")

# insert_event(1, "ENTRY", 0.95)
print("Event inserted successfully")
print(get_events())
insert_event(11, "ENTRY", 0.95)

print("Today's records:")

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

cursor.execute("""
    SELECT * FROM activity_logs
    WHERE DATE(timestamp) = DATE('now', 'localtime')
""")

print(cursor.fetchall())

conn.close()

