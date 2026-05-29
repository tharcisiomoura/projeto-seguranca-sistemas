const { Pool } = require('pg');
require('dotenv').config(); // Lê o arquivo .env automaticamente

// Cria uma central de conexões com os dados do arquivo oculto .env
const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_DATABASE,
});

module.exports = pool;