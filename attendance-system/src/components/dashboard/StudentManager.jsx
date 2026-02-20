import React, { useEffect, useState } from "react";
import { auth, BACKEND_URL } from "../../firebase-config";

export default function StudentManager() {
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState("");

    useEffect(() => {
        fetchStudents();
    }, []);

    async function fetchStudents() {
        setLoading(true);
        try {
            const token = await auth.currentUser.getIdToken();
            const res = await fetch(
                `${BACKEND_URL}/api/students`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                }
            );
            if (res.ok) {
                const data = await res.json();
                setStudents(data.students || []);
            } else {
                setMessage("Failed to load students");
            }
        } catch (err) {
            setMessage("Error: " + err.message);
        } finally {
            setLoading(false);
        }
    }

    async function handleDelete(id) {
        if (!window.confirm("Are you sure you want to delete this student and their attendance records?")) return;

        try {
            const token = await auth.currentUser.getIdToken();
            const res = await fetch(
                `${BACKEND_URL}/api/students/${id}`,
                {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` },
                }
            );
            if (res.ok) {
                setStudents(students.filter((s) => s.id !== id));
                setMessage("Student deleted successfully");
            } else {
                setMessage("Delete failed");
            }
        } catch (err) {
            setMessage("Delete error: " + err.message);
        }
    }

    if (loading) return <div className="card">Loading students...</div>;

    return (
        <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h2>Registered Students Management</h2>
                <button onClick={fetchStudents} className="btn-secondary">Refresh</button>
            </div>
            <p style={{ color: "green" }}>{message}</p>

            <div className="student-grid" style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "20px",
                marginTop: "20px"
            }}>
                {students.length === 0 ? (
                    <p>No students registered yet.</p>
                ) : (
                    students.map((s) => (
                        <div key={s.id} className="student-card" style={{
                            border: "1px solid #ddd",
                            borderRadius: "8px",
                            padding: "15px",
                            backgroundColor: "#fff",
                            boxShadow: "0 2px 4px rgba(0,0,0,0.1)"
                        }}>
                            <div style={{ textAlign: "center", marginBottom: "15px" }}>
                                {s.photo ? (
                                    <img
                                        src={s.photo}
                                        alt={s.name}
                                        style={{ width: "120px", height: "120px", borderRadius: "50%", objectFit: "cover", border: "3px solid #eee" }}
                                    />
                                ) : (
                                    <div style={{
                                        width: "120px",
                                        height: "120px",
                                        borderRadius: "50%",
                                        backgroundColor: "#f0f0f0",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "40px",
                                        color: "#ccc"
                                    }}>👤</div>
                                )}
                            </div>

                            <div style={{ fontSize: "14px" }}>
                                <h3 style={{ margin: "0 0 10px 0", color: "#333" }}>{s.name}</h3>
                                <p style={{ margin: "5px 0" }}><strong>Roll:</strong> {s.roll}</p>
                                <p style={{ margin: "5px 0" }}><strong>Class:</strong> {s.class}</p>
                                <p style={{ margin: "5px 0" }}><strong>Branch:</strong> {s.branch}</p>
                                <p style={{ margin: "5px 0" }}><strong>Subject:</strong> {s.subject}</p>
                                <p style={{ margin: "5px 0" }}><strong>Phone:</strong> {s.phone}</p>
                            </div>

                            <button
                                onClick={() => handleDelete(s.id)}
                                className="btn-danger"
                                style={{ width: "100%", marginTop: "15px" }}
                            >
                                Delete Student
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
