import "@typo-hero/ui/base.css";
import "./lab.css";
import { libraries, packs, players, standards, themes } from "@typo-hero/web/plugins";
import { applySound, applyTheme, setUpApp } from "@typo-hero/ui";
import { mount } from "svelte";
import App from "./App.svelte";

// The game's own plug-ins, so a new pack is in the lab as soon as it is in the game.
setUpApp({ packs, standards, libraries, players, themes });
applyTheme();
applySound();

const target = document.getElementById("app");
if (!target) throw new Error("The page has no #app element.");

export default mount(App, { target });
