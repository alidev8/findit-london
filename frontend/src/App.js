import { useCallback, useEffect, useState } from "react";
import Hero           from "./Hero";
import Login          from "./Login";
import UserDashboard  from "./Userdashboard";
import AdminDashboard from "./AdminDashboard";
import LostItemForm   from "./Lostitemform";
import FoundItemForm  from "./Founditemform";
import HowItWorks     from "./Howitworks";
import Community      from "./Community";
import Contact        from "./Contact";
import ItemDetail     from "./ItemDetail";
import { apiGet, SESSION_EXPIRED_EVENT } from "./Api";

/* Tiny hash router: keeps the browser Back button and refresh working */
function parseHash() {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [a, b, c] = parts;
  switch (a) {
    case "login":        return { page: "login", tab: "login" };
    case "signup":       return { page: "login", tab: "signup" };
    case "dashboard":    return { page: "dashboard" };
    case "admin":        return { page: "admin" };
    case "report":       return { page: b === "found" ? "found" : "lost" };
    case "how-it-works": return { page: "how-it-works" };
    case "community":    return { page: "community" };
    case "contact":      return { page: "contact" };
    case "item":         return (b === "lost" || b === "found") && Number(c) ? { page: "item-detail", item: { type: b, id: Number(c) } } : { page: "hero" };
    default:             return { page: "hero" };
  }
}

function hashFor(route) {
  switch (route.page) {
    case "login":        return route.tab === "signup" ? "#/signup" : "#/login";
    case "dashboard":    return "#/dashboard";
    case "admin":        return "#/admin";
    case "lost":         return "#/report/lost";
    case "found":        return "#/report/found";
    case "how-it-works": return "#/how-it-works";
    case "community":    return "#/community";
    case "contact":      return "#/contact";
    case "item-detail":  return `#/item/${route.item.type}/${route.item.id}`;
    default:             return "#/";
  }
}

function loadUser() {
  try {
    const token = localStorage.getItem("token");
    const raw = localStorage.getItem("user");
    return token && raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function clearSession() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("user");
  } catch { /* storage unavailable */ }
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [user, setUser]   = useState(loadUser);
  const [afterLogin, setAfterLogin] = useState(null);

  const navigate = useCallback((next) => {
    const h = hashFor(next);
    if (window.location.hash !== h) window.location.hash = h;
    else setRoute(next);
  }, []);

  // Browser back/forward and manual URL edits
  useEffect(() => {
    const onHash = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setUser(null);
    navigate({ page: "hero" });
  }, [navigate]);

  // Server says the token is no longer valid → sign out cleanly
  useEffect(() => {
    const onExpired = () => { clearSession(); setUser(null); navigate({ page: "login", tab: "login" }); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [navigate]);

  // Re-check a restored session once on load (users only; admin calls self-check)
  useEffect(() => {
    if (user && user.role === "user") apiGet("/user/me").catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Navigation helpers
  const goHero       = () => navigate({ page: "hero" });
  const goLogin      = (tab = "signup") => navigate({ page: "login", tab });
  const goDash       = () => {
    if (!user) { goLogin("login"); return; }
    navigate({ page: user.role === "admin" ? "admin" : "dashboard" });
  };
  const requireLogin = (next) => {
    if (user) navigate(next);
    else { setAfterLogin(next); goLogin("login"); }
  };
  const goLost       = () => requireLogin({ page: "lost" });
  const goFound      = () => requireLogin({ page: "found" });
  const goHowItWorks = () => navigate({ page: "how-it-works" });
  const goCommunity  = () => navigate({ page: "community" });
  const goContact    = () => navigate({ page: "contact" });
  const goItemDetail = (type, id) => navigate({ page: "item-detail", item: { type, id } });
  const goBack       = () => (window.history.length > 1 ? window.history.back() : goHero());

  // After login
  const handleLogin = (data) => {
    const userData = {
      user_id: data.profile?.user_id,
      name:    data.profile?.name || "User",
      email:   data.email,
      city:    data.profile?.city  || "",
      phone:   data.profile?.phone || "",
      role:    data.role,
    };
    try { localStorage.setItem("user", JSON.stringify(userData)); } catch { /* ignore */ }
    setUser(userData);
    if (afterLogin && data.role !== "admin") { navigate(afterLogin); setAfterLogin(null); }
    else navigate({ page: data.role === "admin" ? "admin" : "dashboard" });
  };

  const navProps = {
    onHome:       goHero,
    onHowItWorks: goHowItWorks,
    onCommunity:  goCommunity,
    onContact:    goContact,
    onLogin:      () => goLogin("login"),
    onSignUp:     () => goLogin("signup"),
    onDashboard:  goDash,
    onLogout:     handleLogout,
    user,
  };

  const { page } = route;

  // Protected pages
  if ((page === "dashboard" || page === "lost" || page === "found") && !user)
    return <Login onBack={goHero} defaultTab="login" onLogin={handleLogin} notice="Please sign in to continue." />;
  if (page === "admin" && user?.role !== "admin")
    return <Login onBack={goHero} defaultTab="login" onLogin={handleLogin} notice="Admin sign-in required." />;
  if (page === "dashboard" && user?.role === "admin")
    return <AdminDashboard adminName={user.name} onLogout={handleLogout} onHome={goHero} />;

  if (page === "item-detail" && route.item)
    return <ItemDetail itemType={route.item.type} itemId={route.item.id} onBack={goBack} user={user} onLogin={() => goLogin("login")} />;

  if (page === "login")
    return <Login key={route.tab} onBack={goHero} defaultTab={route.tab} onLogin={handleLogin} />;

  if (page === "dashboard")
    return (
      <UserDashboard
        user={user}
        onLogout={handleLogout}
        onBrowse={goHero}
        onReportLost={goLost}
        onReportFound={goFound}
        onItemClick={goItemDetail}
      />
    );

  if (page === "admin")
    return <AdminDashboard adminName={user.name} onLogout={handleLogout} onHome={goHero} />;

  if (page === "lost")
    return <LostItemForm onBack={goDash} onSwitchToFound={goFound} onDone={goItemDetail} />;

  if (page === "found")
    return <FoundItemForm onBack={goDash} onSwitchToLost={goLost} onDone={goItemDetail} />;

  if (page === "how-it-works")
    return <HowItWorks {...navProps} onReportLost={goLost} onSignUp={() => goLogin("signup")} />;

  if (page === "community")
    return <Community {...navProps} onSignUp={() => goLogin("signup")} onBrowse={goHero} />;

  if (page === "contact")
    return <Contact {...navProps} />;

  return (
    <Hero
      onNavigateLogin={goLogin}
      user={user}
      onDashboard={goDash}
      onLogout={handleLogout}
      onReportLost={goLost}
      onReportFound={goFound}
      onHowItWorks={goHowItWorks}
      onCommunity={goCommunity}
      onContact={goContact}
      onItemClick={goItemDetail}
    />
  );
}
