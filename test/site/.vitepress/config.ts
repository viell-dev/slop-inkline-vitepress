import { defineConfig } from "vitepress";
import { withInkline } from "vitepress-plugin-inkline-obsidian";

export default withInkline(
  defineConfig({
    title: "Inkline fixture",
    description: "A synthetic site for the plugin's tests.",
    themeConfig: {
      search: { provider: "local" },
    },
  }),
  { shorthand: { folder: "@/inks" } },
);
