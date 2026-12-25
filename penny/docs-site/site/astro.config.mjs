import { readFileSync } from "node:fs";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

const { origin, base } = JSON.parse(readFileSync(new URL("site.json", import.meta.url), "utf8"));

export default defineConfig({
  site: origin,
  base,
  integrations: [
    starlight({
      title: "Penny",
      description: "How to use Penny for your thoughts, a desktop app that grows an idea into a tree and builds it.",
      favicon: "/icon.svg",
      logo: { src: "./public/icon.svg", alt: "" },
      customCss: ["./src/styles/penny.css"],
      // Penny has one look, a light one, so the site offers no choice of theme.
      components: {
        ThemeProvider: "./src/components/LightTheme.astro",
        ThemeSelect: "./src/components/NoThemeSelect.astro",
      },
      expressiveCode: { themes: ["github-light"] },
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/picturesuo/penny" }],
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Home", link: "/" },
            "install",
            "first-launch",
            "idea-tree",
            "your-first-task",
            "what-you-can-ask-for",
          ],
        },
        {
          label: "Using Penny",
          items: [
            "the-first-mate",
            "tasks-and-crewmates",
            "cards-and-decisions",
            "projects",
            "subscriptions-and-quota",
            "knowledge",
            "runbooks",
            "secrets",
            "the-crews-browser",
            "share-a-card",
            "integrations",
            "automation",
            "panels",
            "keyboard",
            "your-other-computers",
            "project-files",
            "when-your-ci-takes-few-runs-at-once",
            "an-intake-round",
            "from-firstmate",
          ],
        },
        {
          label: "Reference",
          items: [
            "privacy",
            "settings",
            "update-and-remove",
            "manage-in-your-organization",
            "glossary",
            "troubleshooting",
            "get-help",
          ],
        },
      ],
    }),
  ],
});
