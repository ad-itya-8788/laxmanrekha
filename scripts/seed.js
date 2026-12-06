import { db, transaction } from '../src/server/db.js';

const samples = [
  ['Earrings', 'earrings', 'Antique Gold Jhumka Earrings', 'antique-gold-jhumka-earrings', 34900, 'Gold-tone jhumkas with floral studs and pearl drops.'],
  ['Hair Accessories', 'hair-accessories', 'Pearl Claw Hair Clip', 'pearl-claw-hair-clip', 24900, 'An ivory claw clip with rows of glossy faux pearls.'],
  ['Bangles', 'bangles', 'Engraved Slim Bangles (Set of 2)', 'engraved-slim-bangles', 39900, 'A pair of slim gold-tone bangles with an engraved floral pattern.'],
  ['Bags', 'bags', 'Classic Shoulder Bag', 'classic-shoulder-bag', 79900, 'A burgundy shoulder bag with a gold-tone clasp.'],
];

try {
  await transaction(async client => {
    for (const [category, categorySlug, name, slug, price, description] of samples) {
      await client.query('INSERT INTO categories (name,slug) VALUES ($1,$2) ON CONFLICT DO NOTHING', [category, categorySlug]);
      const { rows: [product] } = await client.query(`INSERT INTO products (name,slug,price_paise,description,category_id,status,is_demo)
        SELECT $1,$2,$3,$4,id,'published',true FROM categories WHERE slug=$5
        ON CONFLICT (slug) DO NOTHING RETURNING id`, [name, slug, price, description, categorySlug]);
      if (!product) continue;
      await client.query('INSERT INTO product_images (product_id,filename,thumbnail,is_demo) VALUES ($1,$2,$3,true)', [product.id, categorySlug + '.webp', categorySlug + '-thumb.webp']);
    }
  });
  console.log('Demo catalog ready.');
} finally {
  await db.end();
}
