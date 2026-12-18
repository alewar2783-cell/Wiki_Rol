// Inicia sesión por la pantalla de login con Playwright y devuelve las cookies (F12e).
import { chromium } from "@playwright/test";

export async function sesionCookies({ baseUrl, email, password }) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(baseUrl + "/");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL("**/panel", { timeout: 30000 });
    return await ctx.cookies();
  } finally {
    await browser.close();
  }
}
