from flask import Flask, request, jsonify
from flask_cors import CORS
import firebase_admin
from firebase_admin import credentials, auth as firebase_auth
import os, json
from database import get_connection
from dotenv import load_dotenv
load_dotenv()

app = Flask(__name__)
# Allow all origins for local development
CORS(app)

@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
    return response

@app.route("/api/<path:path>", methods=["OPTIONS"])
def options_handler(path):
    return "", 204


# initialize firebase admin
sa_path = os.getenv("FIREBASE_SA_PATH", "serviceAccount.json")
cred = credentials.Certificate(sa_path)
firebase_admin.initialize_app(cred)

def verify_token(req):
    auth_header = req.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None, ("Missing token", 401)
    id_token = auth_header.split(" ")[1]
    try:
        decoded = firebase_auth.verify_id_token(id_token)
        return decoded, None
    except Exception as e:
        return None, (str(e), 401)

@app.route("/api/teachers", methods=["POST"])
def register_teacher():
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    data = request.json
    uid = decoded.get("uid")
    conn = get_connection()
    cur = conn.cursor()
    # upsert: if firebase_uid exists skip
    cur.execute("SELECT id FROM teachers WHERE firebase_uid=%s", (uid,))
    r = cur.fetchone()
    if not r:
        cur.execute("INSERT INTO teachers (firebase_uid, name, subject, college, department, email, phone) VALUES (%s,%s,%s,%s,%s,%s,%s)",
                    (uid, data.get("name"), data.get("subject"), data.get("college"), data.get("department"), data.get("email"), data.get("phone")))
        conn.commit()
    cur.close()
    return jsonify({"success": True})

@app.route("/api/students", methods=["POST"])
def add_student():
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    data = request.json
    name = data.get("name")
    roll = data.get("roll")
    subject = data.get("subject")
    student_class = data.get("student_class") # 'class' is a keyword in python
    branch = data.get("branch")
    phone = data.get("phone")
    embedding = data.get("embedding")  # should be array
    photo = data.get("photo") # Base64 string
    
    if not all([name, roll, subject, embedding, student_class, branch, phone]):
        return jsonify({"error":"Missing fields"}), 400
    conn = get_connection()
    cur = conn.cursor()
    emb_json = json.dumps(embedding)
    cur.execute("INSERT INTO students (name, roll, subject, embedding, class, branch, phone, photo) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                (name, roll, subject, emb_json, student_class, branch, phone, photo))
    conn.commit()
    cur.close()
    return jsonify({"success": True})

@app.route("/api/students", methods=["GET"])
def get_students():
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    subject = request.args.get("subject")
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    if subject:
        cur.execute("SELECT id, name, roll, subject, embedding, class, branch, phone, photo FROM students WHERE subject=%s", (subject,))
    else:
        cur.execute("SELECT id, name, roll, subject, embedding, class, branch, phone, photo FROM students")
    rows = cur.fetchall()
    # parse embedding JSON
    for r in rows:
        try:
            r["embedding"] = json.loads(r["embedding"])
        except:
            r["embedding"] = None
    cur.close()
    return jsonify({"students": rows})

@app.route("/api/attendance", methods=["GET"])
def get_attendance():
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    subject = request.args.get("subject")
    date = request.args.get("date") # optional, default to today
    
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    
    query = """
        SELECT a.id, a.timestamp, a.period, s.name, s.roll, s.class, s.branch
        FROM attendance a
        JOIN students s ON a.student_id = s.id
        WHERE 1=1
    """
    params = []
    if subject:
        query += " AND a.subject = %s"
        params.append(subject)
    if date:
        query += " AND DATE(a.timestamp) = %s"
        params.append(date)
    else:
        query += " AND DATE(a.timestamp) = CURDATE()"
        
    cur.execute(query, tuple(params))
    rows = cur.fetchall()
    cur.close()
    return jsonify({"attendance": rows})

@app.route("/api/attendance", methods=["POST"])
def add_attendance():
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    data = request.json
    student_id = data.get("student_id")
    subject = data.get("subject")
    period = data.get("period", "Auto")
    timestamp_raw = data.get("timestamp")  # ISO string like 2026-02-19T15:15:29.736Z

    if not student_id:
        return jsonify({"error": "student_id required"}), 400

    # Convert ISO timestamp → MySQL DATETIME format
    try:
        from datetime import datetime
        if timestamp_raw:
            # Handle both 'Z' and '+00:00' suffixes
            ts = timestamp_raw.replace("Z", "+00:00")
            dt = datetime.fromisoformat(ts)
            timestamp = dt.strftime("%Y-%m-%d %H:%M:%S")
        else:
            timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    except Exception:
        from datetime import datetime
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    try:
        uid = decoded.get("uid")
        conn = get_connection()
        cur = conn.cursor()
        cur.execute("SELECT id FROM teachers WHERE firebase_uid=%s", (uid,))
        t_row = cur.fetchone()
        teacher_id = t_row[0] if t_row else None
        cur.execute(
            "INSERT INTO attendance (student_id, subject, teacher_id, period, timestamp) VALUES (%s,%s,%s,%s,%s)",
            (student_id, subject, teacher_id, period, timestamp)
        )
        conn.commit()
        cur.close()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/students/<int:student_id>", methods=["DELETE"])
def delete_student(student_id):
    decoded, err = verify_token(request)
    if err: return jsonify({"error": err[0]}), err[1]
    
    conn = get_connection()
    cur = conn.cursor()
    # First delete attendance records to be clean (although DB has SET NULL)
    cur.execute("DELETE FROM attendance WHERE student_id = %s", (student_id,))
    cur.execute("DELETE FROM students WHERE id = %s", (student_id,))
    conn.commit()
    cur.close()
    return jsonify({"success": True})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
