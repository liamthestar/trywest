import "@west/shared/ui/theme.css";
import "./app.css";
import { createRoot } from "react-dom/client";
import { Bar } from "./Bar";
import { WestProvider } from "./lib/west";
import { Main } from "./Main";
import { Marks } from "./Marks";
import { Panel } from "./Panel";
import { Sidekick } from "./Sidekick";

const kind = location.hash.slice(1) || "main";
document.documentElement.dataset.window = kind;
document.documentElement.dataset.platform = window.west.platform;

createRoot(document.getElementById("root")!).render(
  <WestProvider>{kind === "panel" ? <Panel /> : kind === "bar" ? <Bar /> : kind === "sidekick" ? <Sidekick /> : kind === "marks" ? <Marks /> : <Main />}</WestProvider>,
);
