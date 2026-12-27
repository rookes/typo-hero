import "@typo-hero/ui/base.css";
import { applySound, applyTheme, setUpApp } from "@typo-hero/ui";
import { mount } from "svelte";
import App from "./App.svelte";
import { startOffline } from "./lib/offline.svelte";
import { libraries, packs, players, standards, themes } from "./plugins";

setUpApp({ packs, standards, libraries, players, themes });
applyTheme();
applySound();
startOffline();

const target = document.getElementById("app");
if (!target) throw new Error("The page has no #app element.");

export default mount(App, { target });
