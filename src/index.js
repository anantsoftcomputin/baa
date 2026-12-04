import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App";
import PageErrorBoundary from "./components/common/PageErrorBoundary";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <PageErrorBoundary>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    </PageErrorBoundary>
  </React.StrictMode>
);
