import { defineConfig, devices } from "@playwright/test";

// Chromium covers Chrome and Edge, WebKit on an iPhone covers Safari.
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: { command: "node server.mjs", url: "http://127.0.0.1:4173/", reuseExistingServer: !process.env.CI },
  projects: [
    { name: "Chromium desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "WebKit iPhone", use: { ...devices["iPhone 13"] } },
  ],
});
