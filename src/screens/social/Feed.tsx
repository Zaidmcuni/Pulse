/**
 * Owner: Ali
 * Purpose: Feed screen (/feed)
 * FRs: FR-39, FR-40
 * Contract: signatures below are LOCKED (RULES.md section 2). Implement the bodies only.
 */

import type { ReactElement } from "react";
import { Link } from "react-router-dom";
import { store } from "../../data/store";
import { useStoreRevision } from "../../data/useStoreRevision";
import { SocialPosts } from "./SocialPosts";
import "./Social.css";

export default function Feed(): ReactElement {
  useStoreRevision();
  const postCount = store.listFeed().length;
  return (
    <section className="social-page" aria-labelledby="feed-title">
      <header className="page-masthead">
        <div className="page-masthead-copy">
          <p className="page-eyebrow">CREW ACTIVITY</p>
          <h1 id="feed-title">Feed</h1>
        </div>
        <div className="page-masthead-actions">
          {postCount > 0 && (
            <span className="page-count-pill">{postCount} {postCount === 1 ? "session" : "sessions"}</span>
          )}
          <Link to="/dances" className="btn btn-primary">Start a dance</Link>
        </div>
      </header>
      <SocialPosts viewerId={store.getActiveProfile()?.id} emptyMessage="Your feed is empty. Finish a dance and share your result to get started." />
    </section>
  );
}
