import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // Só usada pelo CLI (generate não conecta ao banco); em runtime a conexão
    // vem do driver adapter (PrismaPg) lendo DATABASE_URL.
    url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/drones',
  },
});
