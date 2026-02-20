import React, { useState } from "react";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth, BACKEND_URL } from "../../firebase-config";
import { useNavigate } from "react-router-dom";
import "./auth.css"; // create a small css file or style inline

export default function Register() {
  const [form, setForm] = useState({
    name: "", subject: "", college: "", department: "", email: "", phone: "", password: ""
  });
  const nav = useNavigate();

  function onChange(e) { setForm({ ...form, [e.target.name]: e.target.value }); }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const userCred = await createUserWithEmailAndPassword(auth, form.email, form.password);
      const token = await userCred.user.getIdToken();
      // send profile to backend
      await fetch(`${BACKEND_URL}/api/teachers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          name: form.name,
          subject: form.subject,
          college: form.college,
          department: form.department,
          phone: form.phone,
          email: form.email
        })
      });
      alert("Registered! You can login now.");
      nav("/login");
    } catch (err) {
      console.error(err);
      alert("Error: " + (err.message || err));
    }
  }

  return (
    <div className="auth-container">
      <form className="card" onSubmit={handleSubmit}>
        <h2>Teacher Register</h2>
        <input name="name" placeholder="Full name" value={form.name} onChange={onChange} required />
        <input name="subject" placeholder="Subject" value={form.subject} onChange={onChange} required />
        <input name="college" placeholder="College" value={form.college} onChange={onChange} required />
        <input name="department" placeholder="Department" value={form.department} onChange={onChange} required />
        <input name="phone" placeholder="Phone" value={form.phone} onChange={onChange} required />
        <input name="email" placeholder="Email" value={form.email} onChange={onChange} type="email" required />
        <input name="password" placeholder="Password" value={form.password} onChange={onChange} type="password" required />
        <button type="submit">Register</button>
        <p>Already registered? <a href="/login">Login</a></p>
      </form>
    </div>
  );
}
