import { Product } from './models.js';

export const SEED_PRODUCTS = [
  ['Wireless Headphones', 'Over-ear Bluetooth headphones with 30h battery.', 79.99, 25, 'Electronics'],
  ['Mechanical Keyboard', 'RGB mechanical keyboard, brown switches.', 59.5, 40, 'Electronics'],
  ['USB-C Charger 65W', 'Fast GaN charger for laptops and phones.', 29.99, 100, 'Electronics'],
  ['Smart Watch', 'Fitness tracking, heart-rate monitor, GPS.', 149, 8, 'Electronics'],
  ['Clean Code', 'A handbook of agile software craftsmanship.', 34.99, 50, 'Books'],
  ['The Pragmatic Programmer', 'Your journey to mastery.', 39.99, 30, 'Books'],
  ['Software Testing Basics', 'Intro to test design and automation.', 24.5, 3, 'Books'],
  ['Cotton T-Shirt', 'Soft 100% cotton crew-neck tee.', 14.99, 200, 'Clothing'],
  ['Denim Jacket', 'Classic fit denim jacket.', 64.0, 15, 'Clothing'],
  ['Running Shoes', 'Lightweight breathable running shoes.', 89.9, 20, 'Clothing'],
  ['Ceramic Coffee Mug', '350ml handmade ceramic mug.', 9.99, 150, 'Home'],
  ['LED Desk Lamp', 'Dimmable lamp with USB charging port.', 27.0, 0, 'Home'],
];

export async function seedProducts() {
  if (await Product.countDocuments()) return false;
  await Product.insertMany(SEED_PRODUCTS.map(([name, description, price, stock, category]) => ({ name, description, price, stock, category })));
  return true;
}
