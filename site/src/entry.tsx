import "@fontsource/m-plus-rounded-1c/latin-500.css";
import "@fontsource/m-plus-rounded-1c/latin-700.css";
import "@fontsource/m-plus-rounded-1c/latin-800.css";
import "@fontsource/m-plus-rounded-1c/latin-ext-500.css";
import "@fontsource/m-plus-rounded-1c/latin-ext-700.css";
import "@fontsource/m-plus-rounded-1c/latin-ext-800.css";
import "@west/shared/ui/theme.css";
import "./site.css";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Page } from "./Page";

const root = document.getElementById("root")!;
if (root.firstElementChild) hydrateRoot(root, <Page />);
else createRoot(root).render(<Page />);
