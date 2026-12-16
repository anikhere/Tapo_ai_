import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "office.db")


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

    # Check existing columns
    cursor.execute("PRAGMA table_info(activity_logs)")
    columns = [column[1] for column in cursor.fetchall()]

    # Add missing columns safely
    if "employee_id" not in columns:
        cursor.execute("""
            ALTER TABLE activity_logs
            ADD COLUMN employee_id TEXT
        """)

    if "session_id" not in columns:
        cursor.execute("""
            ALTER TABLE activity_logs
            ADD COLUMN session_id TEXT
        """)

    if "flagged" not in columns:
        cursor.execute("""
            ALTER TABLE activity_logs
            ADD COLUMN flagged INTEGER NOT NULL DEFAULT 0
        """)

    if "review_note" not in columns:
        cursor.execute("""
            ALTER TABLE activity_logs
            ADD COLUMN review_note TEXT
        """)

    conn.commit()
    conn.close()


def insert_event(person_id, activity, confidence=None, session_id=None):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    employee_id = None

    if session_id:
        cursor.execute("""
            SELECT employee_id
            FROM tracking_mappings
            WHERE session_id = ? AND tracking_id = ?
        """, (session_id, person_id))

        result = cursor.fetchone()

        if result:
            employee_id = result[0]

    cursor.execute("""
        INSERT INTO activity_logs
        (person_id, activity, confidence, employee_id, session_id)
        VALUES (?, ?, ?, ?, ?)
    """, (person_id, activity, confidence, employee_id, session_id))

    event_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return event_id
def get_events():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        SELECT
            id,
            person_id,
            activity,
            timestamp,
            confidence,
            employee_id
        FROM activity_logs
    """)
    events = cursor.fetchall()
    # cursor.execute("SELECT datetime('now', 'localtime')")
    # print(cursor.fetchone())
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

def add_employee(employee_id, employee_name, badge_code):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO employees (employee_id, employee_name, badge_code)
        VALUES (?, ?, ?)
    """, (employee_id, employee_name, badge_code))

    conn.commit()
    conn.close()

def create_tracking_mapping_table():

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tracking_mappings (
            session_id TEXT NOT NULL,
            tracking_id INTEGER NOT NULL,
            employee_id TEXT NOT NULL,
            PRIMARY KEY (session_id, tracking_id)
        )
    """)

    conn.commit()
    conn.close()

def map_tracking_to_employee(session_id, tracking_id, employee_id):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO tracking_mappings
        (session_id, tracking_id, employee_id)
        VALUES (?, ?, ?)

        ON CONFLICT(session_id, tracking_id)
        DO UPDATE SET employee_id = excluded.employee_id
    """, (session_id, tracking_id, employee_id))

    conn.commit()
    conn.close()


def update_active_tracks(session_id, tracking_ids):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS active_tracks (
            session_id TEXT,
            tracking_id INTEGER,
            last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (session_id, tracking_id)
        )
    """)

    for tracking_id in tracking_ids:
        cursor.execute("""
            INSERT INTO active_tracks
            (session_id, tracking_id, last_seen)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(session_id, tracking_id)
            DO UPDATE SET last_seen = CURRENT_TIMESTAMP
        """, (session_id, tracking_id))

    conn.commit()
    conn.close()

def get_active_tracks(session_id):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        SELECT tracking_id
        FROM active_tracks
        WHERE session_id = ?
        AND last_seen >= datetime('now', '-10 seconds')
    """, (session_id,))

    tracks = cursor.fetchall()
    conn.close()

    return [track[0] for track in tracks]

def save_camera_session(session_id):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS camera_sessions (
            id INTEGER PRIMARY KEY,
            session_id TEXT
        )
    """)

    cursor.execute("DELETE FROM camera_sessions")

    cursor.execute("""
        INSERT INTO camera_sessions (session_id)
        VALUES (?)
    """, (session_id,))

    conn.commit()
    conn.close()


def get_camera_session():

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
    SELECT name FROM sqlite_master
    WHERE type='table'
    """)

    print("TABLES:", cursor.fetchall())

    cursor.execute("""
        SELECT session_id FROM camera_sessions LIMIT 1
    """)

    result = cursor.fetchone()
    conn.close()

    return result[0] if result else None

def get_employees():

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        SELECT employee_id, employee_name
        FROM employees
    """)

    employees = cursor.fetchall()
    conn.close()

    return employees

def get_tracking_mappings(session_id):

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("""
        SELECT tracking_id, employee_id
        FROM tracking_mappings
        WHERE session_id = ?
    """, (session_id,))

    mappings = cursor.fetchall()
    conn.close()

    return mappings

if __name__ == "__main__":
    create_database()
    print("Database ready")
    print(get_events())