import { useEffect, useState } from "react";
import { useRouter } from "next/router";
export default function StorefrontGuard({ children }) {
  const router = useRouter();
  const [status, setStatus] = useState({ loading: true, settings: null });
  useEffect(() => {
    if (router.pathname.startsWith("/admin")) { setStatus({ loading: false, settings: null }); return; }
    let active = true;
    fetch("/api/store-settings", { cache: "no-store" }).then((r) => r.json()).then((data) => {
      if (active) setStatus({ loading: false, settings: data.ok ? data.settings : null });
    }).catch(() => { if (active) setStatus({ loading: false, settings: null }); });
    return () => { active = false; };
  }, [router.pathname]);
  if (router.pathname.startsWith("/admin")) return children;
  if (status.loading) return <main className="store-status-loading" aria-label="Loading store"><span /></main>;
  const settings = status.settings;
  if (settings?.maintenanceMode) return (
    <main className="store-maintenance"><div className="store-maintenance-card">
      <span className="store-maintenance-mark">PGS</span><p className="store-maintenance-eyebrow">PAKISTANI GAME STORE</p>
      <h1>{settings.maintenanceTitle || "We’ll be back soon"}</h1>
      <p>{settings.maintenanceMessage || "Our store is temporarily unavailable while we make improvements."}</p>
      {settings.reopenNote && <strong>{settings.reopenNote}</strong>}<small>Thank you for your patience.</small>
    </div></main>
  );
  return <>{settings?.announcementActive && settings.announcement && <div className="store-announcement" role="status">{settings.announcement}</div>}{children}</>;
}
