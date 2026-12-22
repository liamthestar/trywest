import { readFileSync, writeFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { Page } from "./Page";

// Puts the English page into the HTML, so it shows before any script runs.
const file = new URL("../dist/index.html", import.meta.url);
writeFileSync(file, readFileSync(file, "utf8").replace("<!--page-->", () => renderToString(<Page />)));
