import path from "node:path";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      // Workers AI risponde solo da Cloudflare: i test non ci arrivano mai, quelli che servono sostituiscono `AI.run`.
      remoteBindings: false,
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations(path.join(import.meta.dirname, "migrations")),
          // Nei test le push sono spente: i test che le provano passano una chiave propria.
          VAPID_PRIVATE_KEY: "",
          // Email (Resend): chiave finta; i test che le provano sostituiscono fetch.
          RESEND_API_KEY: "re_prova",
          // Bot Telegram: chat e segreto finti; senza token non parte nessun messaggio verso Telegram.
          TELEGRAM_CHAT_ID: "4242",
          TELEGRAM_WEBHOOK_SECRET: "segreto-di-prova",
          // Le chat di wrangler.jsonc sono quelle vere: nei test si usa solo TELEGRAM_CHAT_ID.
          TELEGRAM_CHAT_IDS: "",
          // Dashboard admin: nei test è admin solo chi si registra con questi username (capo_prova e terzo_prova collegati a Telegram).
          ADMIN_USERNAMES: "capo_prova=@Capo_TG, @Vice_Prova, terzo_prova = terzo_tg",
        },
      },
    })),
  ],
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
