// Seed de categorías predefinidas (D-12). SQL directo: es dato, no lógica de
// app; idempotente (upsert por slug). Uso: pnpm db:seed
import { Pool } from "@neondatabase/serverless";

try {
  process.loadEnvFile(".env.local");
} catch {
  // en CI/producción DATABASE_URL viene del entorno
}

const CATEGORY_SEED = [
  ["proyecto", "Proyecto"],
  ["curso", "Curso"],
  ["aprendizaje", "Aprendizaje"],
  ["lectura", "Lectura"],
  ["personal", "Personal"],
  ["otro", "Otro"],
];

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL requerida para seed");
  process.exit(1);
}

const pool = new Pool({ connectionString: url });
try {
  for (const [slug, name] of CATEGORY_SEED) {
    await pool.query(
      `INSERT INTO categories (slug, name) VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name`,
      [slug, name],
    );
  }
  const { rows } = await pool.query(
    "SELECT slug FROM categories ORDER BY slug",
  );
  console.log(`categorías listas: ${rows.map((r) => r.slug).join(", ")}`);
} finally {
  await pool.end();
}
