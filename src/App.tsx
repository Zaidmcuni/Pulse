/**
 * Owner: Mohamed (Step 0)
 * Purpose: App shell, routes for every PULSE screen, and editorial navigation (220px left rail on web, 4-tab bottom bar on mobile)
 */

import type { ReactElement } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import BadgesPage from "./badges/BadgesPage";
import { WorkoutHistory } from "./health/HealthSummary";
import DancePlay from "./screens/dance/DancePlay";
import GetReady from "./screens/dance/GetReady";
import ExtractTool from "./screens/dev/ExtractTool";
import DancerProfile from "./screens/profile/DancerProfile";
import AccountPage from "./screens/setup/AccountPage";
import LoginScreen from "./screens/setup/LoginScreen";
import ProfileSetup from "./screens/setup/ProfileSetup";
import { RequireAuth } from "./screens/setup/RequireAuth";
import SignupScreen from "./screens/setup/SignupScreen";
import WatchConnect from "./screens/setup/WatchConnect";
import WhoIsDancing from "./screens/setup/WhoIsDancing";
import Catalogue from "./screens/social/Catalogue";
import Feed from "./screens/social/Feed";
import GroupDetail from "./screens/social/GroupDetail";
import Groups from "./screens/social/Groups";
import ProfilePage from "./screens/social/ProfilePage";
import Results from "./screens/social/Results";
import SongPage from "./screens/social/SongPage";
import { AvatarMenu } from "./shell/AvatarMenu";
import { CrewTabs } from "./shell/CrewTabs";
import { MeSettings } from "./shell/MeSettings";
import "./shell/shell.css";

function FeedIcon(): ReactElement {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 6h16M4 12h11M4 18h14" />
    </svg>
  );
}

function RecordIcon(): ReactElement {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ProgressIcon(): ReactElement {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 18V12M10 18V7M16 18V10M22 18V4" />
    </svg>
  );
}

function ProfileIcon(): ReactElement {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5" />
    </svg>
  );
}

export default function App(): ReactElement {
  const { pathname } = useLocation();
  const isDanceSessionRoute = /^\/dance\/[^/]+\/(ready|play)$/.test(pathname);
  const isAuthRoute = pathname === "/login" || pathname === "/signup" || pathname === "/who";
  const hideNav = isDanceSessionRoute || isAuthRoute;
  const inFeed = pathname === "/feed" || pathname.startsWith("/groups");
  const inDance = pathname === "/dances" || pathname.startsWith("/dances/");
  const inProgress = pathname === "/me/workouts" || pathname === "/badges";
  const inProfile = pathname === "/me" || pathname === "/watch" || pathname === "/account" || pathname.startsWith("/profile");

  return (
    <div className={`app-shell${hideNav ? " is-immersive" : ""}`}>
      {!hideNav && (
        <header className="app-header">
          <NavLink to="/dances" className="app-brand">
            <span className="app-brand-dot" aria-hidden="true" />
            PULSE
          </NavLink>
          <nav className="app-tabs" aria-label="Main navigation">
            <NavLink to="/feed" className={() => `app-tab${inFeed ? " active" : ""}`}>
              <FeedIcon />
              <span>Feed</span>
            </NavLink>
            <NavLink to="/dances" className={() => `app-tab${inDance ? " active" : ""}`}>
              <RecordIcon />
              <span>Dance</span>
            </NavLink>
            <NavLink to="/me/workouts" className={() => `app-tab${inProgress ? " active" : ""}`}>
              <ProgressIcon />
              <span>Progress</span>
            </NavLink>
            <NavLink to="/me" className={() => `app-tab${inProfile ? " active" : ""}`} end>
              <ProfileIcon />
              <span>Profile</span>
            </NavLink>
          </nav>
          <AvatarMenu />
        </header>
      )}

      <main className="app-main">
        <Routes>
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/signup" element={<SignupScreen />} />
          <Route path="/who" element={<WhoIsDancing />} />
          <Route path="/" element={<RequireAuth><Navigate to="/me" replace /></RequireAuth>} />
          <Route path="/profile/setup" element={<RequireAuth><ProfileSetup /></RequireAuth>} />
          <Route path="/watch" element={<RequireAuth><WatchConnect /></RequireAuth>} />
          <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/dances" element={<RequireAuth><Catalogue /></RequireAuth>} />
          <Route path="/dances/:id" element={<RequireAuth><SongPage /></RequireAuth>} />
          <Route path="/dance/:id/ready" element={<RequireAuth><GetReady /></RequireAuth>} />
          <Route path="/dance/:id/play" element={<RequireAuth><DancePlay /></RequireAuth>} />
          <Route path="/results/:resultId" element={<RequireAuth><Results /></RequireAuth>} />
          <Route path="/feed" element={<RequireAuth><CrewTabs><Feed /></CrewTabs></RequireAuth>} />
          <Route path="/me" element={<RequireAuth><ProfilePage /><MeSettings /></RequireAuth>} />
          <Route path="/me/workouts" element={<RequireAuth><WorkoutHistory /></RequireAuth>} />
          <Route path="/badges" element={<RequireAuth><BadgesPage /></RequireAuth>} />
          <Route path="/u/:playerId" element={<RequireAuth><DancerProfile /></RequireAuth>} />
          <Route path="/u/:playerId/badges" element={<RequireAuth><BadgesPage /></RequireAuth>} />
          <Route path="/groups" element={<RequireAuth><CrewTabs><Groups /></CrewTabs></RequireAuth>} />
          <Route path="/groups/:id" element={<RequireAuth><CrewTabs><GroupDetail /></CrewTabs></RequireAuth>} />
          <Route path="/dev/extract" element={<ExtractTool />} />
          <Route path="*" element={<RequireAuth><Navigate to="/dances" replace /></RequireAuth>} />
        </Routes>
      </main>

      {!hideNav && (
        <nav className="bottom-nav" aria-label="Main navigation (bottom)">
          <NavLink to="/feed" className={() => `bottom-nav-link${inFeed ? " active" : ""}`}>
            <FeedIcon />
            <span>Feed</span>
          </NavLink>
          <NavLink to="/dances" className={() => `bottom-nav-link${inDance ? " active" : ""}`}>
            <RecordIcon />
            <span>Dance</span>
          </NavLink>
          <NavLink to="/me/workouts" className={() => `bottom-nav-link${inProgress ? " active" : ""}`}>
            <ProgressIcon />
            <span>Progress</span>
          </NavLink>
          <NavLink to="/me" className={() => `bottom-nav-link${inProfile ? " active" : ""}`} end>
            <ProfileIcon />
            <span>Profile</span>
          </NavLink>
        </nav>
      )}
    </div>
  );
}
