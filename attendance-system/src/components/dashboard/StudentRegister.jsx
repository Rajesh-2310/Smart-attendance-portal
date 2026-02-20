import React, { useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";
import { loadFaceModels, getSingleFaceDescriptorFromVideo } from "../../utils/faceUtils";
import { auth, BACKEND_URL } from "../../firebase-config";

export default function StudentRegister() {
  const videoRef = useRef();
  const canvasRef = useRef();
  const [name, setName] = useState("");
  const [roll, setRoll] = useState("");
  const [subject, setSubject] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [branch, setBranch] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isMounted = true;

    loadFaceModels()
      .then(() => {
        if (isMounted) {
          startVideo();
          runDetectionLoop();
        }
      })
      .catch(console.error);

    return () => {
      isMounted = false;
      stopVideo();
    };
  }, []);

  async function runDetectionLoop() {
    const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
    const loop = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.paused || video.ended) return;

      const detection = await faceapi.detectSingleFace(video, options);

      const displaySize = { width: video.width, height: video.height };
      faceapi.matchDimensions(canvas, displaySize);

      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (detection) {
        const resized = faceapi.resizeResults(detection, displaySize);
        const box = resized.box;
        ctx.strokeStyle = "#34c759";
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x, box.y, box.width, box.height);

        ctx.fillStyle = "#34c759";
        ctx.font = "bold 14px Inter, sans-serif";
        const labelText = "Ready to capture";
        const textWidth = ctx.measureText(labelText).width;

        ctx.beginPath();
        ctx.roundRect(box.x, box.y - 30, textWidth + 16, 26, 6);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.fillText(labelText, box.x + 8, box.y - 12);
      }

      requestAnimationFrame(loop);
    };
    loop();
  }

  async function startVideo() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // ✅ don’t call .play() if autoPlay is already set in JSX
      }
    } catch (e) {
      alert("Camera access required: " + e.message);
    }
  }

  function stopVideo() {
    const s = videoRef.current?.srcObject;
    if (s) {
      s.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  }

  async function handleCapture(e) {
    e.preventDefault();
    setMessage("Capturing...");

    const descriptor = await getSingleFaceDescriptorFromVideo(videoRef.current);
    if (!descriptor) {
      setMessage("No face detected. Try again with clear face & lighting.");
      return;
    }

    // Capture the current frame as a base64 string
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(videoRef.current, 0, 0);
    const photoBase64 = canvas.toDataURL("image/jpeg", 0.7);

    // get id token to authenticate with backend
    const token = await auth.currentUser.getIdToken();

    const payload = {
      name,
      roll,
      subject,
      student_class: studentClass,
      branch,
      phone,
      embedding: descriptor,
      photo: photoBase64
    };

    try {
      const res = await fetch(
        `${BACKEND_URL}/api/students`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      if (res.ok) {
        setMessage("Student registered successfully!");
        setName("");
        setRoll("");
        setSubject("");
        setStudentClass("");
        setBranch("");
        setPhone("");
      } else {
        const t = await res.json();
        setMessage("Error: " + (t.error || res.statusText));
      }
    } catch (err) {
      setMessage("Network error: " + err.message);
    }
  }

  return (
    <div className="card">
      <h2>Register Student (capture face)</h2>
      <div className="flex" style={{ position: "relative" }}>
        <div style={{ position: "relative", width: "320px", height: "240px" }}>
          <video
            ref={videoRef}
            width="320"
            height="240"
            autoPlay
            muted
            playsInline
            style={{ borderRadius: 8, position: "absolute", top: 0, left: 0 }}
          />
          <canvas
            ref={canvasRef}
            width="320"
            height="240"
            style={{ position: "absolute", top: 0, left: 0, borderRadius: 8 }}
          />
        </div>
        <form onSubmit={handleCapture} className="form">
          <input
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            placeholder="Roll Number"
            value={roll}
            onChange={(e) => setRoll(e.target.value)}
            required
          />
          <input
            placeholder="Class (e.g. 3rd Year)"
            value={studentClass}
            onChange={(e) => setStudentClass(e.target.value)}
            required
          />
          <input
            placeholder="Branch (e.g. CSE)"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            required
          />
          <input
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <input
            placeholder="Subject Code (e.g. CS101)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
          <button type="submit">Capture & Register</button>
          <p>{message}</p>
        </form>
      </div>
    </div>
  );
}
