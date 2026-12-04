import React from "react";
import { isChunkLoadError, recoverChunkLoad } from "../../utils/chunkRecovery";

export default class PageErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error) { recoverChunkLoad(error); }

  render() {
    if (!this.state.error) return this.props.children;
    const update = isChunkLoadError(this.state.error);
    return <main role="alert" style={{ maxWidth: 540, margin: "15vh auto", padding: 24, fontFamily: "sans-serif", color: "#173b2b" }}>
      <h1>{update ? "Refresh to continue" : "This page couldn't load"}</h1>
      <p>{update ? "The website has been updated. Refresh the page to load the latest version." : "Please refresh the page and try again."}</p>
      <button onClick={() => window.location.reload()} style={{ padding: "12px 20px", cursor: "pointer" }}>Refresh page</button>
    </main>;
  }
}
