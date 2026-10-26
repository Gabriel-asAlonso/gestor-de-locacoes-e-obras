export type LoginField = "email" | "senha";
export type LoginErrors = Partial<Record<LoginField, string>>;
export type LoginValues = Record<LoginField, string>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginField(field: LoginField, value: string): string | undefined {
  if (field === "email") {
    const email = value.trim();
    if (!email) return "Informe seu e-mail.";
    if (!EMAIL_PATTERN.test(email)) return "Informe um e-mail válido, como nome@empresa.com.";
    return undefined;
  }

  return value ? undefined : "Informe sua senha.";
}

export function validateLogin(values: LoginValues): LoginErrors {
  const errors: LoginErrors = {};
  const emailError = validateLoginField("email", values.email);
  const passwordError = validateLoginField("senha", values.senha);
  if (emailError) errors.email = emailError;
  if (passwordError) errors.senha = passwordError;
  return errors;
}

