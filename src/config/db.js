const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host:     process.env.DB_HOST || 'localhost',
  port:     parseInt(process.env.DB_PORT || '3306'),
  database: process.env.DB_NAME || 'manoa_trano',
  user:     process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: '+00:00',
});

const getDB = () => pool;

const testConnection = async () => {
  try {
    const conn = await pool.getConnection();
    console.log('MySQL connecte — base:', process.env.DB_NAME);
    conn.release();
  } catch (err) {
    console.error('Erreur connexion MySQL:', err.message);
    process.exit(1);
  }
};

module.exports = { getDB, testConnection };
