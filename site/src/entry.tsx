import "@west/shared/ui/theme.css";
import "./site.css";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Page } from "./Page";

const root = document.getElementById("root")!;
if (root.firstElementChild) hydrateRoot(root, <Page />);
else createRoot(root).render(<Page />);
