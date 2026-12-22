import "@west/shared/ui/theme.css";
import "./app.css";
import { createRoot } from "react-dom/client";
import { Bar } from "./Bar";
import { WestProvider } from "./lib/west";
import { Main } from "./Main";
import { Panel } from "./Panel";

const kind = location.hash.slice(1) || "main";
document.documentElement.dataset.window = kind;
document.documentElement.dataset.platform = window.west.platform;

createRoot(document.getElementById("root")!).render(
  <WestProvider>{kind === "panel" ? <Panel /> : kind === "bar" ? <Bar /> : <Main />}</WestProvider>,
);
