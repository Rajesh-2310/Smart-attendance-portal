import React, { useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";
import { loadFaceModels, euclideanDistance } from "../../utils/faceUtils";
import { auth, BACKEND_URL } from "../../firebase-config";

export default function Attendance() {
  const videoRef = useRef();
  const canvasRef = useRef();
  const studentsRef = useRef([]);
  const attendanceListRef = useRef([]);
  const runningRef = useRef(false);
  const subjectRef = useRef("");

  const [subject, setSubject] = useState("");
  const [attendanceList, setAttendanceList] = useState([]);
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Enter subject and click Start");

  useEffect(() => {
    loadFaceModels()
      .then(() => console.log("Face models loaded ✔"))
      .catch(console.error);
    return () => {
      runningRef.current = false;
      stopStream();
    };
  }, []);

  function stopStream() {
    const stream = videoRef.current?.srcObject;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
  }

  async function fetchStudents(sub) {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(
      `${BACKEND_URL}/api/students?subject=${encodeURIComponent(sub)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      const data = await res.json();
      const list = data.students || [];
      studentsRef.current = list;
      console.log(`Fetched ${list.length} students for subject "${sub}"`);
      return list;
    }
    console.error("Failed to fetch students:", res.status);
    return [];
  }

  async function fetchAttendance() {
    const sub = subjectRef.current;
    if (!sub) return;
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(
      `${BACKEND_URL}/api/attendance?subject=${encodeURIComponent(sub)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      const data = await res.json();
      const list = data.attendance || [];
      attendanceListRef.current = list;
      setAttendanceList(list);
    }
  }

  async function startAttendance() {
    if (!subject.trim()) { alert("Enter a subject code first"); return; }
    subjectRef.current = subject.trim();

    setStatusMsg("Loading students...");
    const students = await fetchStudents(subject.trim());
    if (students.length === 0) {
      setStatusMsg("No registered students found for this subject. Please register first.");
      return;
    }

    await fetchAttendance();

    setStatusMsg("Starting camera...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
    } catch (e) {
      alert("Camera error: " + e.message);
      return;
    }

    runningRef.current = true;
    setRunning(true);
    setStatusMsg("Running — looking for faces...");
    runRecognitionLoop();
  }

  function stopAttendance() {
    runningRef.current = false;
    setRunning(false);
    stopStream();
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    setStatusMsg("Stopped");
  }

  async function runRecognitionLoop() {
    const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
    const THRESHOLD = 0.6;

    const loop = async () => {
      if (!runningRef.current) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) { setTimeout(loop, 200); return; }
      if (video.readyState < HTMLVideoElement.HAVE_ENOUGH_DATA) {
        setTimeout(loop, 200);
        return;
      }

      let results;
      try {
        results = await faceapi
          .detectAllFaces(video, options)
          .withFaceLandmarks()
          .withFaceDescriptors();
      } catch (e) {
        console.error("Detection error:", e);
        setTimeout(loop, 500);
        return;
      }

      const displaySize = { width: video.videoWidth || video.width, height: video.videoHeight || video.height };
      faceapi.matchDimensions(canvas, displaySize);
      const resized = faceapi.resizeResults(results, displaySize);

      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (resized.length > 0) {
        console.log(`Detected ${resized.length} face(s)`);
      }

      for (const r of resized) {
        const desc = Array.from(r.descriptor);
        let best = { dist: Infinity, student: null };

        for (const k of studentsRef.current) {
          if (!Array.isArray(k.embedding)) continue;
          const d = euclideanDistance(desc, k.embedding);
          if (d < best.dist) best = { dist: d, student: k };
        }

        if (best.student) {
          console.log(`Best match: ${best.student.name}, dist: ${best.dist.toFixed(4)}`);
        }

        const box = r.detection.box;
        const matched = best.student && best.dist < THRESHOLD;
        const confidence = best.student ? Math.round((1 - best.dist) * 100) : 0;
        const label = matched
          ? `${best.student.name} [${confidence}%]`
          : best.student
            ? `Low match [${confidence}%]`
            : "Unknown";
        const color = matched ? "#34c759" : "#ff3b30";

        // Draw box
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(box.x, box.y, box.width, box.height);

        // Draw label pill
        ctx.font = "bold 15px Arial";
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = color;
        ctx.fillRect(box.x, box.y > 30 ? box.y - 30 : box.y + box.height, tw + 14, 28);
        ctx.fillStyle = "#fff";
        ctx.fillText(label, box.x + 7, box.y > 30 ? box.y - 10 : box.y + box.height + 20);

        // Mark attendance
        if (matched) {
          const alreadyMarked = attendanceListRef.current.some(a => String(a.roll) === String(best.student.roll));
          if (!alreadyMarked) {
            setStatusMsg(`Marking ${best.student.name} present...`);
            console.log(`Marking ${best.student.name} (id: ${best.student.id}) dist: ${best.dist.toFixed(4)}`);
            try {
              const token = await auth.currentUser.getIdToken();
              const payload = {
                student_id: best.student.id,
                subject: subjectRef.current,
                period: "Auto",
                timestamp: new Date().toISOString()
              };
              console.log("POST /api/attendance payload:", payload);
              const res = await fetch(
                `${BACKEND_URL}/api/attendance`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                  body: JSON.stringify(payload)
                }
              );
              const responseText = await res.text();
              if (res.ok) {
                console.log("✔ Attendance marked! Response:", responseText);
                setStatusMsg(`✔ ${best.student.name} marked present!`);
                // Add to local ref immediately to prevent duplicate calls
                attendanceListRef.current = [...attendanceListRef.current, { roll: best.student.roll, name: best.student.name }];
                fetchAttendance();
              } else {
                console.error("Attendance POST failed:", res.status, responseText);
                setStatusMsg(`Error marking attendance: ${res.status} — ${responseText}`);
              }
            } catch (err) {
              console.error("Attendance network error:", err);
              setStatusMsg(`Network error: ${err.message}`);
            }
          }
        }
      }

      setTimeout(loop, 150);
    };

    loop();
  }

  return (
    <div className="card">
      <h2>Take Attendance (Face Recognition)</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

        {/* Controls */}
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <input
            placeholder="Subject Code e.g. PYTHON-1"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            disabled={running}
            style={{ padding: "8px 12px", borderRadius: 6, border: "1px solid #ccc", fontSize: 14, minWidth: 220 }}
          />
          {!running ? (
            <button onClick={startAttendance} className="btn-primary">Start Recognition</button>
          ) : (
            <button onClick={stopAttendance} className="btn-danger">Stop Recognition</button>
          )}
          <span style={{ color: running ? "green" : "#888", fontSize: 13, fontStyle: "italic" }}>{statusMsg}</span>
        </div>

        {/* Camera + Attendance list */}
        <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>

          {/* Camera container */}
          <div style={{ position: "relative", width: 640, height: 480, flexShrink: 0, background: "#000", borderRadius: 10, overflow: "hidden", border: "2px solid #ddd" }}>
            <video
              ref={videoRef}
              width={640}
              height={480}
              autoPlay
              muted
              playsInline
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
            />
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", zIndex: 5 }}
            />
          </div>

          {/* Attendance table */}
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ marginTop: 0 }}>Attendance — {subject || "—"}</h3>
            <div style={{ maxHeight: 440, overflowY: "auto", border: "1px solid #eee", borderRadius: 8 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr style={{ background: "#f5f5f5" }}>
                    <th style={{ padding: "10px 12px", borderBottom: "1px solid #ddd", textAlign: "left" }}>Roll</th>
                    <th style={{ padding: "10px 12px", borderBottom: "1px solid #ddd", textAlign: "left" }}>Name</th>
                    <th style={{ padding: "10px 12px", borderBottom: "1px solid #ddd", textAlign: "left" }}>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceList.length === 0 ? (
                    <tr>
                      <td colSpan={3} style={{ padding: 20, textAlign: "center", color: "#aaa" }}>No students marked yet</td>
                    </tr>
                  ) : (
                    attendanceList.map(item => (
                      <tr key={item.id}>
                        <td style={{ padding: "9px 12px", borderBottom: "1px solid #f0f0f0" }}>{item.roll}</td>
                        <td style={{ padding: "9px 12px", borderBottom: "1px solid #f0f0f0" }}>{item.name}</td>
                        <td style={{ padding: "9px 12px", borderBottom: "1px solid #f0f0f0" }}>{new Date(item.timestamp).toLocaleTimeString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
