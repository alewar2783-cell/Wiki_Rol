import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Desactiva las reglas de formato: de eso se encarga Prettier
  prettier,
  {
    rules: {
      // CODESTYLE §5: la service_role solo puede usarse en src/server/admin/
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name='SUPABASE_SERVICE_ROLE_KEY']",
          message: "La service_role solo se usa en src/server/admin/ (CODESTYLE §5).",
        },
      ],
    },
  },
  {
    files: ["src/server/admin/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    // El informe de cobertura: los tests lo borran y lo vuelven a crear mientras corre el lint
    "coverage/",
    "next-env.d.ts",
    // La app sin conexión compilada (scripts/sin-conexion/compilar.mjs)
    "public/sin-conexion/**",
    // Ejercicios de práctica y base de datos: fuera del lint de la app
    "practica/**",
    "supabase/**",
  ]),
]);

export default eslintConfig;
