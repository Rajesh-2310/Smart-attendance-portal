import mysql.connector
import os
from dotenv import load_dotenv

load_dotenv()

def migrate():
    try:
        conn = mysql.connector.connect(
            host=os.getenv("DB_HOST", "localhost"),
            user=os.getenv("DB_USER", "root"),
            password=os.getenv("DB_PASSWORD", ""),
            database=os.getenv("DB_NAME", "smart_attendance")
        )
        cur = conn.cursor()
        
        print("Checking for 'photo' column...")
        cur.execute("SHOW COLUMNS FROM students LIKE 'photo'")
        result = cur.fetchone()
        
        if not result:
            print("Adding 'photo' column to students table...")
            cur.execute("ALTER TABLE students ADD COLUMN photo LONGTEXT")
            conn.commit()
            print("Column added successfully.")
        else:
            print("Column 'photo' already exists.")
            
        cur.close()
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    migrate()
