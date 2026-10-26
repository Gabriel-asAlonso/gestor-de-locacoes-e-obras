import assert from "node:assert/strict";
import test from "node:test";
import { validateLogin, validateLoginField } from "../app/components/auth/login-validation.ts";

test("requires both login fields with actionable messages", () => {
  assert.deepEqual(validateLogin({ email: "", senha: "" }), {
    email: "Informe seu e-mail.",
    senha: "Informe sua senha.",
  });
});

test("rejects malformed login email", () => {
  assert.equal(validateLoginField("email", "usuario@invalido"), "Informe um e-mail válido, como nome@empresa.com.");
});

test("accepts valid login credentials", () => {
  assert.deepEqual(validateLogin({ email: " usuario@empresa.com ", senha: "segredo" }), {});
});

