import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./ui/base.css";
import "./ui/phone.css";
import "./ui/wide.css";
import { render } from "preact";
import { start } from "./state/store";
import { App } from "./ui/App";
import { installKeys } from "./ui/keys";
import { watchLayout } from "./ui/layout";

start();
installKeys();
watchLayout();
render(<App />, document.getElementById("app")!);
