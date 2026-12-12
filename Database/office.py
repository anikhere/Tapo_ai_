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

def create_employee_table():

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS employees (
            employee_id TEXT PRIMARY KEY,
            employee_name TEXT NOT NULL,
            badge_code TEXT UNIQUE
        )
    """)

    conn.commit()
    conn.close()


if __name__ == "__main__":
    create_database()
    print("Database ready")
    print(get_events())