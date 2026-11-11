import { expect, test } from "@playwright/test";
import { mockApi, respond } from "./fixtures";

test("closed account page keeps records and links to recovery", async ({ page }) => {
  await mockApi(page);
  await page.goto("/account-closed");
  await expect(page.getByRole("heading", { name: "Your Marketlift account is closed" })).toBeVisible();
  await expect(page.getByText(/not been permanently deleted/i)).toBeVisible();
  await page.getByRole("link", { name: /Recover my account|Recuperar minha conta/ }).click();
  await expect(page).toHaveURL(/\/recover-account$/);
});

test("recovery flow only confirms after the emailed code is validated", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/account-recovery/request/", route =>
    respond(route, {
      success: true,
      detail: "If this closed account is eligible, a recovery code has been emailed.",
    }),
  );
  await page.route("http://127.0.0.1:8123/api/v1/auth/account-recovery/confirm/", route => {
    const body = route.request().postDataJSON() as { email?: string; code?: string };
    if (body.code === "123456" && body.email === "owner@example.com") {
      return respond(route, { success: true });
    }
    return respond(route, { detail: "Invalid or expired account recovery code." }, 400);
  });
  await page.goto("/recover-account");
  await page.getByRole("textbox", { name: /Account email|E-mail da conta/ }).fill("owner@example.com");
  await page.getByRole("button", { name: /Send recovery code|Enviar código de recuperação/ }).click();
  await expect(page.getByRole("textbox", { name: /Six-digit code|Código de seis dígitos/ })).toBeVisible();
  await page.getByRole("textbox", { name: /Six-digit code|Código de seis dígitos/ }).fill("123456");
  await page.getByRole("button", { name: /Recover my account|Recuperar minha conta/ }).click();
  await expect(page.getByText(/Account recovered|Conta recuperada/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign in|Entrar/ })).toBeVisible();
});

test("private account settings still require sign-in", async ({ page }) => {
  await mockApi(page);
  await page.goto("/account/settings");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Faccount%2Fsettings/);
});
