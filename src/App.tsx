"use client";

import { useAuth } from "wasp/client/auth";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import "./App.css";
import "./onboarding/connection.css";
import { pendingConnection } from "./onboarding/connectionReturn";
import { Header } from "./shared/components/Header";
import { useEffect } from "react";
import { PrivacyProvider } from "./privacy/PrivacyProvider";
import { ThemeProvider } from "./theme/ThemeProvider";
import { InstallBanner } from "./pwa/InstallBanner";

export function App() {
  const { data: user } = useAuth();
  const { pathname } = useLocation();
  const requestId = user && pathname === "/" ? pendingConnection() : null;
  useEffect(() => {
    if (import.meta.env.DEV) return;
    if (!("serviceWorker" in navigator)) return;
    const register = async () => {
      try {
        await navigator.serviceWorker.register("/service-worker.js");
      } catch (error) {
        console.error("Failed to register service worker", error);
      }
    };
    register();
  }, []);

  return (
    <>
      <ThemeProvider>
        <PrivacyProvider>
          <div
            className={
              user
                ? "memoato-app-shell memoato-app-shell--signed-in"
                : "memoato-app-shell"
            }
          >
            <Header />
            <main
              id="main-content"
              tabIndex={-1}
              className="memoato-page-content"
            >
              {requestId ? <Navigate replace to={"/connect?request=" + requestId} /> : <Outlet />}
            </main>
          </div>
          <InstallBanner />
        </PrivacyProvider>
      </ThemeProvider>
    </>
  );
}
