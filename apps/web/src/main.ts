import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { startOffline } from "./lib/offline.svelte";
import { applyTheme } from "./lib/theme";

applyTheme();
startOffline();

const target = document.getElementById("app");
if (!target) throw new Error("The page has no #app element.");

export default mount(App, { target });
