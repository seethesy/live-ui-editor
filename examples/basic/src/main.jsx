import { createRoot } from "react-dom/client";
import { LiveEditProvider, localStorageAdapter } from "live-ui-editor";
import "live-ui-editor/styles.css";
import "./app.css";
import { App } from "./App";

// This demo keeps edits in your browser. In a real app use restAdapter()
// with your backend, and set canEdit from the signed-in user's role.
const adapter = localStorageAdapter("live-ui-editor.example");

createRoot(document.getElementById("root")).render(
  <LiveEditProvider adapter={adapter} canEdit userId="demo-editor">
    <App />
  </LiveEditProvider>,
);
