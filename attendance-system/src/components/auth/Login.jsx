import React, { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../firebase-config";
import { useNavigate } from "react-router-dom";

export default function Login(){
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const nav = useNavigate();

  async function handle(e){
    e.preventDefault();
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      // optionally confirm teacher profile exists - but backend will check on protected routes
      nav("/dashboard");
    } catch(err){
      console.error(err);
      alert("Login failed: " + err.message);
    }
  }

  return (
    <div className="auth-container">
      <form className="card" onSubmit={handle}>
        <h2>Teacher Login</h2>
        <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email" type="email" required/>
        <input value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password" type="password" required/>
        <button type="submit">Login</button>
        <p>No account? <a href="/register">Register</a></p>
      </form>
    </div>
  );
}
