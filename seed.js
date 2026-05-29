/* seed.js — Insère les données de démonstration dans la base */
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'manoa_trano',
    multipleStatements: true
  });

  const hash = await bcrypt.hash('password123', 10);

  const agents = [
    [1, 'Ravo Rakoto',    'ravo@manoa.mg',    '+261 34 00 00001', hash, 'agent', '#8b5cf6', 'Agent Senior',      'Antananarivo', JSON.stringify(['fr','mg'])],
    [2, 'Hasina Razafy',  'hasina@manoa.mg',  '+261 34 00 00002', hash, 'agent', '#06b6d4', 'Conseillère',       'Toamasina',    JSON.stringify(['fr'])],
    [3, 'Tojo Andria',    'tojo@manoa.mg',    '+261 34 00 00003', hash, 'agent', '#10b981', 'Expert Foncier',     'Fianarantsoa', JSON.stringify(['fr','mg'])],
    [4, 'Miora Rahaja',   'miora@manoa.mg',   '+261 34 00 00004', hash, 'agent', '#f59e0b', 'Spécialiste Villa',  'Antananarivo', JSON.stringify(['fr','en'])],
    [5, 'Lanto Rakotobe', 'lanto@manoa.mg',   '+261 34 00 00005', hash, 'agent', '#ef4444', 'Commercial',         'Mahajanga',    JSON.stringify(['mg'])]
  ];

  for (const a of agents) {
    await conn.execute(
      `INSERT IGNORE INTO users (id, name, email, phone, password_hash, user_type, avatar_color, title, location, languages, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`, a
    );
  }

  console.log(`✓ ${agents.length} agents insérés (mot de passe: password123)`);

  /* Propriétés de démonstration */
  const props = [
    ['Villa moderne avec piscine',        'Superbe villa contemporaine',               450000000, 'Antananarivo', 'villa',  5, 4, 350, -18.9137, 47.5361, 1],
    ['Appartement centre-ville',           'Appartement lumineux',                      180000000, 'Antananarivo', 'appartement', 3, 2, 120, -18.9000, 47.5200, 1],
    ['Terrain constructible',              'Beau terrain de 500m²',                      80000000, 'Toamasina',    'terrain', 0, 0, 500, -18.1500, 49.4000, 2],
    ['Maison familiale 4 chambres',        'Grande maison avec jardin',                 250000000, 'Fianarantsoa', 'maison', 4, 2, 200, -21.4500, 47.0800, 3],
    ['Bureau équipé centre-ville',          'Bureau climatisé 80m²',                    120000000, 'Antananarivo', 'bureau', 0, 1, 80, -18.9100, 47.5250, 1],
    ['Villa de luxe bord de mer',          'Villa pieds dans l\'eau',                   800000000, 'Mahajanga',   'villa',  6, 5, 500, -15.7200, 46.3200, 5],
    ['Appartement meublé 2 pièces',         'Appartement cosy',                         95000000,  'Antananarivo', 'appartement', 2, 1, 65, -18.9050, 47.5280, 2],
    ['Terrain agricole 2ha',               'Terrain fertile avec accès eau',            150000000, 'Toamasina',   'terrain', 0, 0, 20000, -18.2000, 49.3500, 2],
    ['Maison de ville rénovée',             'Maison entièrement rénovée',               190000000, 'Antananarivo', 'maison', 3, 2, 150, -18.9200, 47.5400, 4],
    ['Studio meublé',                       'Studio 30m² centre-ville',                  45000000,  'Antananarivo', 'appartement', 1, 1, 30, -18.8950, 47.5220, 1],
    ['Villa avec jardin tropical',         'Villa 4 chambres avec grande piscine',      550000000, 'Antananarivo', 'villa',  4, 3, 400, -18.9300, 47.5100, 3],
    ['Bureau avec salle de réunion',        'Bureau professionnel 120m²',               200000000, 'Antananarivo', 'bureau', 0, 2, 120, -18.9150, 47.5300, 4],
    ['Terrain viabilisé',                  'Terrain prêt à construire',                  65000000, 'Fianarantsoa',  'terrain', 0, 0, 400, -21.4300, 47.0600, 5],
    ['Appartement duplex',                  'Duplex 5 pièces avec terrasse',            320000000, 'Antananarivo', 'appartement', 4, 3, 200, -18.9080, 47.5180, 2],
    ['Maison traditionnelle rénovée',       'Maison en brique traditionnelle',          110000000, 'Mahajanga',   'maison', 2, 1, 100, -15.7100, 46.3100, 5]
  ];

  for (const p of props) {
    await conn.execute(
      `INSERT IGNORE INTO properties (title, description, price, location, type, bedrooms, bathrooms, area, lat, lng, user_id, status, images, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', '[]', NOW())`, p
    );
  }

  console.log(`✓ ${props.length} propriétés insérées`);

  /* Utilisateur test (buyer) */
  await conn.execute(
    `INSERT IGNORE INTO users (id, name, email, phone, password_hash, user_type, avatar_color, created_at)
     VALUES (100, 'Test User', 'test@manoa.mg', '+261 34 00 00099', ?, 'buyer', '#6366f1', NOW())`, [hash]
  );
  console.log('✓ Utilisateur test créé (test@manoa.mg / password123)');

  await conn.end();
  console.log('\n✅ Seed terminé — redémarre le backend et connecte-toi avec:\n   test@manoa.mg / password123');
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
