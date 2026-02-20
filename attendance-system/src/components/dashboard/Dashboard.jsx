import React, { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../../firebase-config";
import StudentRegister from "./StudentRegister";
import Attendance from "./Attendance";
import StudentManager from "./StudentManager";
import "./dashboard.css";

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [active, setActive] = useState("students"); // students | attendance | manage

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      if (!u) {
        window.location.href = "/login";
      } else {
        setUser(u);
      }
    });
    return () => unsub();
  }, []);

  async function logout() { await signOut(auth); window.location.href = "/login"; }

  if (!user) return <div>Loading...</div>;

  return (
    <div className="dashboard">
      <header className="topbar">
        <h1>Attendance System</h1>
        <div>
          <button onClick={() => setActive("students")} className={active === "students" ? "active" : ""}>Register</button>
          <button onClick={() => setActive("attendance")} className={active === "attendance" ? "active" : ""}>Take Attendance</button>
          <button onClick={() => setActive("manage")} className={active === "manage" ? "active" : ""}>Manage Students</button>
          <button onClick={logout} className="logout-btn">Logout</button>
        </div>
      </header>
      <main>
        {active === "students" && <StudentRegister user={user} />}
        {active === "attendance" && <Attendance user={user} />}
        {active === "manage" && <StudentManager user={user} />}
      </main>
    </div>
  );
}
